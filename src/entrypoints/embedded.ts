import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { installEmbedded } from '../core/embedded';
import { applies, defaults, type Policy } from '../core/rules';

export default defineUnlistedScript(() => {
  // The dedicated Google Maps handler runs in top-level tabs only.
  if (
    window === top &&
    /^(?:(?:www|maps)\.)?google\.[a-z.]+$/.test(location.hostname) &&
    (location.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/.test(location.pathname))
  )
    return;
  const origins = location.ancestorOrigins;
  const outer = origins.length ? origins[origins.length - 1] : location.origin;
  if (!outer || !/^https?:\/\//.test(outer)) return;
  const host = new URL(outer).hostname;
  const storage = chrome.storage.local;
  let active: AbortController | undefined;
  function apply(policy: Policy = defaults) {
    if (applies(policy, host)) {
      if (active) return;
      active = new AbortController();
      installEmbedded(active.signal)(true);
    } else {
      active?.abort();
      active = undefined;
    }
  }
  let changed = false;
  storage.onChanged.addListener(({ embedded }) => {
    if (!embedded) return;
    changed = true;
    apply(embedded.newValue as Policy | undefined);
  });
  void storage.get('embedded').then(({ embedded }) => {
    if (!changed) apply(embedded as Policy | undefined);
  });
});
