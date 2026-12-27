import type { SiteId } from '../sites/index';

export const preferenceKey = (id: SiteId) => `enabled:${id}`;

export function watchSite(id: SiteId, signal: AbortSignal, setEnabled: (enabled: boolean) => void) {
  const key = preferenceKey(id);
  const storage = chrome.storage.local;
  // Subscribe first. A pending read must never undo a more recent toggle.
  let changed = false;
  function onChange(changes: Record<string, chrome.storage.StorageChange>) {
    const change = changes[key];
    if (!change) return;
    changed = true;
    setEnabled(change.newValue !== false);
  }
  storage.onChanged.addListener(onChange);
  signal.addEventListener('abort', () => storage.onChanged.removeListener(onChange), {
    once: true,
  });
  void storage
    .get(key)
    .then((values) => {
      if (!changed && !signal.aborted) setEnabled(values[key] !== false);
    })
    .catch(console.error);
}
