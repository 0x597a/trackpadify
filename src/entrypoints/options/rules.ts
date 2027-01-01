import { defaults, parseDomains, type Policy } from '../../core/rules';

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
  const domains = form.querySelector('textarea')!;
  const button = form.querySelector('button')!;
  const status = form.querySelector('output')!;
  const policy = (await storage.get({ embedded: defaults })).embedded as Policy;
  const lists = { allow: policy.allow.join('\n'), block: policy.block.join('\n') };
  let current = policy.mode;
  mode.value = current;
  domains.value = lists[current];
  enabled.checked = policy.enabled && (await chrome.permissions.contains({ origins }));
  mode.onchange = () => {
    lists[current] = domains.value;
    current = mode.value as Policy['mode'];
    domains.value = lists[current];
  };
  form.oninput = () => {
    status.value = 'Unsaved changes';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const on = enabled.checked;
    lists[current] = domains.value;
    let next: Policy;
    try {
      next = {
        enabled: on,
        mode: current,
        allow: parseDomains(lists.allow),
        block: parseDomains(lists.block),
      };
    } catch {
      status.value = 'Check both lists. Enter domains or URLs without wildcards.';
      return;
    }
    button.disabled = true;
    try {
      if (on) {
        if (!(await chrome.permissions.request({ origins }))) {
          status.value = 'Access declined. Rules were not saved.';
          enabled.checked = false;
          return;
        }
        const registered = await chrome.scripting.getRegisteredContentScripts({ ids });
        const missing = scripts.filter((s) => !registered.some((r) => r.id === s.id));
        if (missing.length) await chrome.scripting.registerContentScripts(missing);
      }
      await storage.set({ embedded: next });
      if (!on) {
        const registered = await chrome.scripting.getRegisteredContentScripts({ ids });
        if (registered.length)
          await chrome.scripting.unregisterContentScripts({ ids: registered.map((s) => s.id) });
        if (await chrome.permissions.contains({ origins }))
          await chrome.permissions.remove({ origins });
      }
      status.value = on && !policy.enabled ? 'Saved. Refresh open tabs.' : 'Saved';
      Object.assign(policy, next);
      domains.value = next[current].join('\n');
    } catch (err) {
      console.error(err);
      status.value = 'Could not apply rules. Check site access.';
    } finally {
      button.disabled = false;
    }
  };
}
