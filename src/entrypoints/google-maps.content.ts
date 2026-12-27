import { defineContentScript } from 'wxt/utils/define-content-script';
import { watchSite } from '../core/site';
import { installMaps } from '../sites/google-maps';

export default defineContentScript({
  runAt: 'document_start',
  main({ signal }) {
    watchSite('google-maps', signal, installMaps(signal));
  },
});
