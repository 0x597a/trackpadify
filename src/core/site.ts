import type { SiteId } from '../sites/index';
import { defaults, permitted, type Rules } from './rules';
export interface SiteContext {
  id: SiteId | 'embedded';
  host: string;
}
export const preferenceKey = (id: SiteContext['id'], host = '') =>
  id === 'embedded' ? 'host:' + host : 'enabled:' + id;
export function watchSite(
  id: SiteId | 'embedded',
  signal: AbortSignal,
  setEnabled: (enabled: boolean) => void,
) {
  const { hostname, ancestorOrigins } = window.location;
  const outer = ancestorOrigins?.[ancestorOrigins.length - 1];
  const host = outer ? (/^https?:/.test(outer) ? new URL(outer).hostname : '') : hostname;
  const key = preferenceKey(id, host);
  function identify(
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    reply: (context: SiteContext) => void,
  ) {
    if (message === 'trackpadify:site') reply({ id, host });
  }
  chrome.runtime.onMessage.addListener(identify);
  signal.addEventListener('abort', () => chrome.runtime.onMessage.removeListener(identify), {
    once: true,
  });
  const storage = chrome.storage.local;
  const values: Record<string, unknown> = {};
  function update() {
    const rules = (values.embedded as Rules | undefined) ?? defaults;
    const enabled =
      values.global !== false && values[key] !== false && (id !== 'embedded' || rules.enabled);
    setEnabled(enabled && permitted(rules, host));
  }
  let ready = false;
  function change(changes: Record<string, chrome.storage.StorageChange>) {
    if (!keys.some((name) => changes[name])) return;
    for (const name of keys) if (changes[name]) values[name] = changes[name].newValue;
    if (ready) update();
  }
  const keys = [key, 'embedded', 'global'];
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
