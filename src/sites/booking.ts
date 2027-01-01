import { installEmbedded } from '../core/embedded';

// Booking uses real buttons for property pins. Send the virtual drag to
// Google's hit layer underneath, never to the button or a neighbouring map.
function underPin(button: Element, map: Element, event: WheelEvent) {
  if (!button.querySelector('[data-testid="marker-base"]')) return;
  return (
    document
      .elementsFromPoint(event.clientX, event.clientY)
      .find(
        (el) =>
          el instanceof HTMLDivElement &&
          map.contains(el) &&
          !button.contains(el) &&
          el.clientWidth >= map.clientWidth * 0.9 &&
          el.clientHeight >= map.clientHeight * 0.9,
      ) ?? map
  );
}
export function installBooking(signal: AbortSignal) {
  return installEmbedded(signal, underPin);
}
