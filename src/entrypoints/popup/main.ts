import { sites } from '../../sites/index';
import { type SiteContext, preferenceKey } from '../../core/site';
import { defaults, permitted, type Rules } from '../../core/rules';

const site = document.querySelector<HTMLInputElement>('#site')!;
const master = document.querySelector<HTMLInputElement>('#global')!;
const status = document.querySelector('#status')!;
const storage = chrome.storage.local;
document.querySelector('button')!.onclick = () => void chrome.runtime.openOptionsPage();

async function currentSite(): Promise<SiteContext | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return;
  return chrome.tabs.sendMessage(tab.id, 'trackpadify:site', { frameId: 0 }).catch(() => undefined);
}
async function render() {
  const context = await currentSite();
  const key = context && preferenceKey(context.id, context.host);
  const values = await storage.get(['global', 'embedded', ...(key ? [key] : [])]);
  const rules = (values.embedded as Rules | undefined) ?? defaults;
  master.checked = values.global !== false;
  master.disabled = false;
  if (context)
    document.querySelector('#name')!.textContent =
      context.id === 'embedded' ? context.host : sites[context.id];
  const supported = context && (context.id !== 'embedded' || rules.enabled);
  const allowed = context && permitted(rules, context.host);
  const update = () => {
    site.disabled = !supported || !allowed || !master.checked;
    site.checked = !!key && !site.disabled && values[key] !== false;
    status.textContent = !master.checked
      ? 'Paused on all sites.'
      : !supported
        ? 'Unavailable here. Check site access or refresh the tab.'
        : !allowed
          ? 'Excluded by your domain rules.'
          : site.checked
            ? 'Gestures enabled on this site.'
            : 'Gestures off on this site.';
  };
  update();
  async function save(input: HTMLInputElement, name: string) {
    input.disabled = true;
    try {
      await storage.set({ [name]: input.checked });
      values[name] = input.checked;
      update();
    } catch {
      input.checked = !input.checked;
      status.textContent = 'Could not save. Try again.';
    } finally {
      input.disabled = false;
    }
  }
  master.onchange = () => void save(master, 'global');
  if (key) site.onchange = () => void save(site, key);
}
void render().catch(() => {
  status.textContent = 'Could not load settings.';
});
