import { defineContentScript } from 'wxt/utils/define-content-script';
import { watchSite } from '../core/site';
import { installEmbedded } from '../core/embedded';

export default defineContentScript({
  runAt: 'document_start',
  main({ signal }) {
    watchSite(
      'booking',
      signal,
      installEmbedded(
        signal,
        '[data-testid="map-wrapper"] .gm-style, [data-testid="map-wrapper-cs"] .gm-style',
      ),
    );
  },
});
