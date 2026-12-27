import { defineContentScript } from 'wxt/utils/define-content-script';
import { watchSite } from '../core/site';
import { sites } from '../sites/index';
import { captureScroll } from '../sites/google-maps';

export default defineContentScript({
  matches: sites['google-maps'].matches,
  runAt: 'document_start',
  main(ctx) {
    const scroll = captureScroll();
    ctx.onInvalidated(watchSite('google-maps', scroll.mount));
    ctx.onInvalidated(scroll.dispose);
  },
});
