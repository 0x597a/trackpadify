import { defineContentScript } from 'wxt/utils/define-content-script';

const option = 'isFractionalZoomEnabled';
interface EmbeddedMap {
  get: (this: EmbeddedMap, key: string) => unknown;
  set(key: string, value: boolean): void;
  getDiv(): HTMLElement;
}

export default defineContentScript({
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    let surfaces = new WeakSet<Element>();
    const changed = new Set<WeakRef<EmbeddedMap>>();
    function enable(surface: Element, map: EmbeddedMap) {
      if (map.get(option) !== false) return;
      map.set(option, true);
      surfaces.add(surface);
      changed.add(new WeakRef(map));
    }
    function reset() {
      for (const map of changed) map.deref()?.set(option, false);
      surfaces = new WeakSet();
      changed.clear();
    }
    window.addEventListener('trackpadify:reset', reset);
    window.addEventListener('trackpadify:zoom', ({ target }) => {
      if (!(target instanceof Element) || surfaces.has(target)) return;
      for (const map of changed) if (!map.deref()) changed.delete(map);
      if (target.localName === 'gmp-map') {
        const { innerMap } = target as Element & { innerMap?: EmbeddedMap };
        if (innerMap) enable(target, innerMap);
        return;
      }
      if (!target.matches('.gm-style')) return;
      const surface = target;
      const { google } = window as Window & {
        google?: { maps?: { Map?: { prototype: EmbeddedMap } } };
      };
      const proto = google?.maps?.Map?.prototype;
      if (!proto || Object.hasOwn(proto, 'get') || typeof proto.get !== 'function') return;

      // The host need not expose its map instance. Catch the first Maps option read during
      // this wheel event, then immediately restore the inherited MVCObject.get.
      const get = proto.get;
      const restore = () => {
        if (proto.get === read) Reflect.deleteProperty(proto, 'get');
      };
      function read(this: EmbeddedMap, key: string) {
        restore();
        if (this.getDiv().contains(surface)) enable(surface, this);
        return get.call(this, key);
      }
      proto.get = read;
      setTimeout(restore, 0);
    });
  },
});
