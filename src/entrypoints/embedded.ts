import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { installEmbedded } from '../core/embedded';
import { watchSite } from '../core/site';

export default defineUnlistedScript(() => {
  // The dedicated Google Maps handler runs in top-level tabs only.
  if (
    window === top &&
    /^(?:(?:www|maps)\.)?google\.[a-z.]+$/.test(location.hostname) &&
    (location.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/.test(location.pathname))
  )
    return;
  // Register once before page listeners. Changing rules must not reorder wheel handlers.
  const { signal } = new AbortController();
  watchSite('embedded', signal, installEmbedded(signal));
});
