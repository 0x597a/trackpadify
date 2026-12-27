import { defineContentScript } from 'wxt/utils/define-content-script';
import { watchSite } from '../core/site';
import { sites } from '../sites/index';
import { mountMaps } from '../sites/google-maps';

export default defineContentScript({
  matches: sites['google-maps'].matches,
  runAt: 'document_start',
  main(ctx) {
    ctx.onInvalidated(watchSite('google-maps', mountMaps));
  },
});
