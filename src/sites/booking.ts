import { installMapPan } from '../core/map-pan';

// Booking wraps the map and the scrollable results in the same dialog.
const map = '[data-testid="map-wrapper"] .gm-style, [data-testid="map-wrapper-cs"] .gm-style';
const controls = 'button, a, input, textarea, select, [role=button], [role=dialog], .gm-style-iw';

export function installBooking(signal: AbortSignal) {
  return installMapPan(signal, (event) => {
    const target = event.composedPath()[0];
    if (!(target instanceof Element)) return;
    const surface = target.closest(map);
    if (!surface) return;
    const control = target.closest(controls);
    if (!control || !surface.contains(control)) return target;
  });
}
