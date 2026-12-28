import { defineContentScript } from 'wxt/utils/define-content-script';

const option = 'isFractionalZoomEnabled';
interface BookingMap {
  get: (this: BookingMap, key: string) => unknown;
  set(key: string, value: boolean): void;
  getDiv(): HTMLElement;
}

export default defineContentScript({
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    let changed: WeakRef<BookingMap> | undefined;
    function reset() {
      changed?.deref()?.set(option, false);
      changed = undefined;
    }
    window.addEventListener('trackpadify:reset', reset);
    window.addEventListener('trackpadify:zoom', ({ target }) => {
      if (!(target instanceof Element) || !target.matches('.gm-style')) return;
      if (changed?.deref()?.getDiv().contains(target)) return;
      const { google } = window as Window & {
        google?: { maps?: { Map?: { prototype: BookingMap } } };
      };
      const proto = google?.maps?.Map?.prototype;
      if (!proto || Object.hasOwn(proto, 'get') || typeof proto.get !== 'function') return;

      // Booking exposes no map instance. Catch the first Maps option read during
      // this wheel event, then immediately restore the inherited MVCObject.get.
      const get = proto.get;
      const restore = () => {
        if (proto.get === read) Reflect.deleteProperty(proto, 'get');
      };
      function read(this: BookingMap, key: string) {
        restore();
        if (this.getDiv().contains(target as Element) && get.call(this, option) === false) {
          reset();
          this.set(option, true);
          changed = new WeakRef(this);
        }
        return get.call(this, key);
      }
      proto.get = read;
      setTimeout(restore, 0);
    });
  },
});
