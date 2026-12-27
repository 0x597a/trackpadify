import { sites, type SiteId } from '../../sites/index';
import { preferenceKey } from '../../core/site';

const error = document.querySelector<HTMLElement>('[role=alert]')!;
const list = document.querySelector('#sites')!;
for (const id of Object.keys(sites) as SiteId[]) {
  const key = preferenceKey(id);
  const label = document.createElement('label');
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.role = 'switch';
  toggle.disabled = true;
  label.append(sites[id].name, toggle);
  list.append(label);
  void chrome.storage.local
    .get(key)
    .then((values) => {
      toggle.checked = values[key] !== false;
      toggle.disabled = false;
    })
    .catch(() => {
      error.hidden = false;
    });
  toggle.addEventListener('change', () => {
    error.hidden = true;
    toggle.disabled = true;
    void chrome.storage.local
      .set({ [key]: toggle.checked })
      .catch(() => {
        toggle.checked = !toggle.checked;
        error.hidden = false;
      })
      .finally(() => {
        toggle.disabled = false;
      });
  });
}
