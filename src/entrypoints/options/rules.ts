import { defaults, domains, type Rules } from '../../core/rules';

const manifest = chrome.runtime.getManifest();
const origins = manifest.optional_host_permissions!;
const excludeMatches = manifest.content_scripts!.find((entry) =>
  entry.js?.includes('content-scripts/booking.js'),
)!.matches!;
const shared = {
  matches: origins,
  excludeMatches,
  allFrames: true,
  runAt: 'document_start',
} as const;
const scripts: chrome.scripting.RegisteredContentScript[] = [
  { ...shared, id: 'embedded-pan', world: 'ISOLATED', js: ['embedded.js'] },
  { ...shared, id: 'embedded-zoom', world: 'MAIN', js: ['content-scripts/map-zoom.js'] },
];
const ids = scripts.map((script) => script.id);

export async function renderRules() {
  const storage = chrome.storage.local;
  const form = document.querySelector<HTMLFormElement>('#rules')!;
  const enabled = form.querySelector<HTMLInputElement>('#enabled')!;
  const mode = form.querySelector('select')!;

  const entries = form.querySelector<HTMLElement>('#entries')!;
  const field = form.querySelector('textarea')!;
  const button = form.querySelector('button')!;
  const status = form.querySelector('output')!;
  const saved = (await storage.get({ embedded: defaults })).embedded as Rules;
  const lists = { allow: saved.allow.join('\n'), block: saved.block.join('\n') };
  let current: Rules['mode'] = 'off';
  function switchMode() {
    if (current !== 'off') lists[current] = field.value;
    current = mode.value as Rules['mode'];
    entries.hidden = current === 'off';
    if (current !== 'off') field.value = lists[current];
  }
  mode.value = saved.mode;
  switchMode();
  mode.onchange = switchMode;
  enabled.checked = saved.enabled && (await chrome.permissions.contains({ origins }));
  form.oninput = () => {
    status.value = 'Unsaved changes';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    switchMode();
    const on = enabled.checked;
    let next: Rules;
    try {
      next = {
        enabled: on,
        mode: current,
        allow: domains(lists.allow),
        block: domains(lists.block),
      };
    } catch {
      status.value = 'Check both lists for invalid domains.';
      return;
    }
    button.disabled = true;
    try {
      if (on && !(await chrome.permissions.request({ origins }))) {
        status.value = 'Access declined. Settings unchanged.';
        enabled.checked = false;
        return;
      }
      const registered = await chrome.scripting.getRegisteredContentScripts({ ids });
      if (on) {
        const missing = scripts.filter((script) => !registered.some((r) => r.id === script.id));
        if (missing.length) await chrome.scripting.registerContentScripts(missing);
      }
      await storage.set({ embedded: next });
      if (!on) {
        if (registered.length)
          await chrome.scripting.unregisterContentScripts({ ids: registered.map((s) => s.id) });
        if (await chrome.permissions.contains({ origins }))
          await chrome.permissions.remove({ origins });
      }
      status.value = on && !saved.enabled ? 'Saved. Refresh open tabs.' : 'Saved';
      Object.assign(saved, next);
      if (current !== 'off') field.value = next[current].join('\n');
    } catch (err) {
      console.error(err);
      status.value = 'Could not apply settings. Check site access.';
    } finally {
      button.disabled = false;
    }
  };
}
