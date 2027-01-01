import { installMapPan } from './map-pan';

const map = '.gm-style';
const controls = 'button, a, input, textarea, select, [role=button], [role=dialog], .gm-style-iw';

export function installEmbedded(
  signal: AbortSignal,
  underPin?: (button: Element, map: Element, event: WheelEvent) => Element | undefined,
) {
  function surfaceFor(event: WheelEvent) {
    let target = event.composedPath()[0];
    // The Maps web component retargets wheel events at its closed shadow host.
    if (target instanceof HTMLElement && target.localName === 'gmp-map') {
      target =
        chrome.dom.openOrClosedShadowRoot(target)?.elementFromPoint(event.clientX, event.clientY) ??
        target;
    }
    if (!(target instanceof Element)) return;
    const surface = target.closest(map);
    if (!surface) return;
    const control = target.closest(controls);
    if (control && surface.contains(control)) {
      if (control.matches('button,[role=button]')) return underPin?.(control, surface, event);
      return;
    }
    for (let el: Element | null = target; el && el !== surface; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY))
        return;
    }
    return target;
  }

  const pan = installMapPan(signal, surfaceFor);
  const reset = () => window.dispatchEvent(new Event('trackpadify:reset'));
  let enabled = false;
  signal.addEventListener('abort', reset, { once: true });
  window.addEventListener(
    'wheel',
    (event) => {
      if (enabled && event.ctrlKey)
        surfaceFor(event)
          ?.closest(map)
          ?.dispatchEvent(new Event('trackpadify:zoom', { bubbles: true, composed: true }));
    },
    { capture: true, passive: true, signal },
  );
  return (value: boolean) => {
    enabled = value;
    pan(value);
    if (!value) reset();
  };
}
