import { renderRules } from './rules';
import { sites, type SiteId } from '../../sites/index';
import { preferenceKey } from '../../core/site';

const error = document.querySelector<HTMLElement>('[role=alert]')!;
const list = document.querySelector('#sites')!;
const storage = chrome.storage.local;

async function render() {
  const ids = Object.keys(sites) as SiteId[];
  const values = await storage.get(['global', ...ids.map((id) => preferenceKey(id))]);
  for (const id of ['global', ...ids] as const) {
    const key = id === 'global' ? 'global' : preferenceKey(id);
    const label = document.createElement('label');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.role = 'switch';
    toggle.checked = values[key] !== false;
    toggle.addEventListener('change', async () => {
      error.hidden = true;
      toggle.disabled = true;
      try {
        await storage.set({ [key]: toggle.checked });
      } catch {
        toggle.checked = !toggle.checked;
        error.hidden = false;
      } finally {
        toggle.disabled = false;
      }
    });
    storage.onChanged.addListener((changes) => {
      if (changes[key]) toggle.checked = changes[key].newValue !== false;
    });
    label.append(id === 'global' ? 'Trackpadify enabled' : sites[id], toggle);
    list.append(label);
  }
}
void Promise.all([render(), renderRules()]).catch(() => {
  error.hidden = false;
});
