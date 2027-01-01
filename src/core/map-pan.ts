// Install capture listeners before Maps initializes, even while storage loads.
export function installMapPan(
  signal: AbortSignal,
  mapSurface: (event: WheelEvent) => Element | undefined,
  isPanorama = () => false,
) {
  const capture = { capture: true, signal };
  let enabled = false;
  let x = 0,
    y = 0,
    last = -Infinity;
  let drag: { surface: Element; anchorX: number; x: number; y: number; timer: number } | undefined;

  function send(surface: Element, type: string, clientX: number, clientY: number) {
    surface.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        composed: true,
        cancelable: true,
        view: window,
        buttons: type === 'mouseup' ? 0 : 1,
        clientX: Math.round(clientX),
        clientY: Math.round(clientY),
      }),
    );
  }
  function finish() {
    x = y = 0;
    if (!drag) return;
    const { surface, x: clientX, y: clientY, timer } = drag;
    drag = undefined;
    window.clearTimeout(timer);
    send(surface, 'mouseup', clientX, clientY);
  }
  // The virtual drag diverges from the real pointer. A hover event between
  // wheel packets would pull Maps back to the cursor and corrupt its velocity.
  function ignoreHover(event: MouseEvent) {
    if (
      drag &&
      event.isTrusted &&
      !event.buttons &&
      !(event instanceof PointerEvent && event.pointerType !== 'mouse')
    )
      event.stopImmediatePropagation();
  }
  signal.addEventListener('abort', finish, { once: true });
  window.addEventListener('blur', finish, { signal });
  window.addEventListener(
    'mousedown',
    (e) => {
      if (e.isTrusted) finish();
    },
    capture,
  );
  window.addEventListener('mousemove', ignoreHover, capture);
  window.addEventListener('pointermove', ignoreHover, capture);
  window.addEventListener('wheel', wheel, { ...capture, passive: false });

  function wheel(event: WheelEvent) {
    if (!enabled) return;
    if (event.ctrlKey || event.buttons) return finish();
    if (
      event.defaultPrevented ||
      event.deltaMode !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    // A zero packet or a transient overlay must not release a moving drag.
    if (!(event.deltaX || event.deltaY)) return;
    const surface = mapSurface(event);
    if (!surface) return;
    // Later events in a wheel sequence may not be cancelable. They must still
    // stop here so Maps does not interpret the remainder as a zoom gesture.
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();

    if (drag?.surface.isConnected === false) {
      // A detached node can no longer bubble mouseup to the document.
      drag.surface = surface;
      finish();
    }
    if (event.timeStamp - last > 180) finish();
    last = event.timeStamp;
    // A panorama projects a flat drag onto a sphere. Re-anchor long
    // swipes so the virtual pointer never runs out of horizontal range.
    const panorama = isPanorama();
    if (drag && panorama && Math.abs(drag.x - drag.anchorX) >= window.innerWidth * 0.3) finish();
    if (!drag) {
      x += event.deltaX;
      y += event.deltaY;
      // Short clicks can trigger Maps' double-click zoom.
      const distance = Math.max(Math.abs(x), Math.abs(y));
      if (distance < 16) return;
      const anchorX = panorama ? window.innerWidth / 2 : event.clientX;
      const anchorY = panorama ? window.innerHeight / 2 : event.clientY;
      send(surface, 'mousedown', anchorX, anchorY);
      // Maps uses the first move as its origin. Bound that dead zone even
      // when a fast swipe begins with a large packet.
      send(surface, 'mousemove', anchorX - (x * 8) / distance, anchorY - (y * 8) / distance);
      drag = { surface, anchorX, x: anchorX - x, y: anchorY - y, timer: 0 };
      x = y = 0;
    } else {
      window.clearTimeout(drag.timer);
      drag.x -= event.deltaX;
      drag.y -= event.deltaY;
    }
    send(drag.surface, 'mousemove', drag.x, drag.y);
    const current = drag;
    current.timer = window.setTimeout(() => {
      // Give Maps a stationary sample before releasing. macOS already
      // delivers momentum in the wheel stream.
      send(current.surface, 'mousemove', current.x, current.y);
      current.timer = window.setTimeout(finish, 100);
    }, 80);
  }
  return (value: boolean) => {
    enabled = value;
    if (!enabled) finish();
  };
}
