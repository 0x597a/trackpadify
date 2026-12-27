import type { SiteId } from '../sites/index';

export function preferenceKey(id: SiteId) {
  return `enabled:${id}`;
}

// Subscribe before reading so a late storage response cannot undo a recent toggle.
export function watchSite(id: SiteId, mount: (signal: AbortSignal) => void) {
  const key = preferenceKey(id);
  const storage = chrome.storage.local;
  let active: AbortController | undefined;
  let initial = true;
  function update(value: unknown) {
    if (value === false) {
      active?.abort();
      active = undefined;
    } else if (!active) {
      active = new AbortController();
      mount(active.signal);
    }
  }
  function changed(changes: Record<string, chrome.storage.StorageChange>) {
    if (!Object.hasOwn(changes, key)) return;
    initial = false;
    update(changes[key]?.newValue);
  }
  storage.onChanged.addListener(changed);
  void storage
    .get(key)
    .then((values) => {
      if (initial) update(values[key]);
    })
    .catch(console.error);
  return () => {
    initial = false;
    storage.onChanged.removeListener(changed);
    active?.abort();
  };
}
