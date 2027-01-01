import { defineContentScript } from 'wxt/utils/define-content-script';
import { watchSite } from '../core/site';
import { installBooking } from '../sites/booking';

export default defineContentScript({
  runAt: 'document_start',
  main({ signal }) {
    watchSite('booking', signal, installBooking(signal));
  },
});
