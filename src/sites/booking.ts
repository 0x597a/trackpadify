import { installMapPan } from '../core/map-pan';

// Booking wraps the map and the scrollable results in the same dialog.
const map = '[data-testid="map-wrapper"] .gm-style, [data-testid="map-wrapper-cs"] .gm-style';
const controls = 'button, a, input, textarea, select, [role=button], [role=dialog], .gm-style-iw';

export function installBooking(signal: AbortSignal) {
  function surfaceFor(event: WheelEvent) {
    const target = event.composedPath()[0];
    if (!(target instanceof Element)) return;
    const surface = target.closest(map);
    if (!surface) return;
    const control = target.closest(controls);
    if (!control || !surface.contains(control)) return target;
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
          ?.dispatchEvent(new Event('trackpadify:zoom', { bubbles: true }));
    },
    { capture: true, passive: true, signal },
  );
  return (value: boolean) => {
    enabled = value;
    pan(value);
    if (!value) reset();
  };
}
