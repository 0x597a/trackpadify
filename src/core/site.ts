import type { SiteId } from '../sites/index';
import { defaults, permitted, type Rules } from './rules';
export const preferenceKey = (id: SiteId) => 'enabled:' + id;
export function watchSite(
  id: SiteId | 'embedded',
  signal: AbortSignal,
  setEnabled: (enabled: boolean) => void,
) {
  const key = id === 'embedded' ? null : preferenceKey(id);
  const { hostname, ancestorOrigins } = window.location;
  const outer = ancestorOrigins?.[ancestorOrigins.length - 1];
  const host = outer ? (/^https?:/.test(outer) ? new URL(outer).hostname : '') : hostname;
  const storage = chrome.storage.local;
  const values: Record<string, unknown> = {};
  function update() {
    const rules = (values.embedded as Rules | undefined) ?? defaults;
    const enabled = key ? values[key] !== false : rules.enabled;
    setEnabled(enabled && permitted(rules, host));
  }
  let ready = false;
  function change(changes: Record<string, chrome.storage.StorageChange>) {
    if (!changes.embedded && !(key && changes[key])) return;
    for (const name of keys) if (changes[name]) values[name] = changes[name].newValue;
    if (ready) update();
  }
  const keys = key ? [key, 'embedded'] : ['embedded'];
  storage.onChanged.addListener(change);
  signal.addEventListener('abort', () => storage.onChanged.removeListener(change), { once: true });
  void storage
    .get(keys)
    .then((initial) => {
      if (signal.aborted) return;
      for (const name of keys) if (!Object.hasOwn(values, name)) values[name] = initial[name];
      ready = true;
      update();
    })
    .catch(console.error);
}
