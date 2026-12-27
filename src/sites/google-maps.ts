// A map may be a WebGL canvas, a raster tile layer, or a transparent hit area.
// Keep search results, controls and place cards on their native scroll path.
const controls = [
  'input',
  'textarea',
  'select',
  'button',
  'a[href]',
  '[contenteditable=true]',
  '[role=dialog]',
  '[role=feed]',
  '[role=listbox]',
  '[role=menu]',
  '[role=search]',
  '[role=button]',
  '[role=tooltip]',
].join(',');

function mapSurface(event: WheelEvent) {
  const origin = event.composedPath?.()[0];
  const target = origin instanceof Element ? origin : event.target;
  if (!(target instanceof Element)) return;
  const direct = target.closest('canvas.mAWRAc, .Dn7b2c');
  if (direct) return direct;
  if (target.closest(controls)) return;
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY))
      return;
  }
  // A composited map can replace the canvas with a standalone hit layer.
  // Check the current target every time, including after a renderer change.
  const { clientX: x, clientY: y } = event;
  const bounds = target.getBoundingClientRect();
  if (
    target !== document.body &&
    target !== document.documentElement &&
    bounds.width >= 240 &&
    bounds.height >= 160 &&
    (target.matches('canvas, [role="application"]') ||
      ['grab', 'grabbing', 'move'].includes(getComputedStyle(target).cursor) ||
      (bounds.width >= window.innerWidth * 0.55 && bounds.height >= window.innerHeight * 0.65))
  )
    return target;
  for (const layer of document.querySelectorAll('canvas, #scene, [role="application"]')) {
    const r = layer.getBoundingClientRect();
    if (r.width < 240 || r.height < 160 || x < r.left || x >= r.right || y < r.top || y >= r.bottom)
      continue;
    if (
      layer.contains(target) ||
      target.contains(layer) ||
      document.elementsFromPoint(x, y).includes(layer) ||
      layer.parentElement?.contains(target)
    )
      return target;
  }
}

// Register synchronously at document_start, before Maps registers its own handlers.
export function captureScroll() {
  let handle: ReturnType<typeof panHandler> | undefined;
  const listen = (event: WheelEvent) => handle?.wheel(event);
  const move = (event: MouseEvent) => handle?.ignoreHover(event);
  window.addEventListener('mousemove', move, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('wheel', listen, { capture: true, passive: false });
  return {
    mount(this: void, signal: AbortSignal) {
      handle = panHandler(signal);
      signal.addEventListener(
        'abort',
        () => {
          handle = undefined;
        },
        { once: true },
      );
    },
    dispose(this: void) {
      window.removeEventListener('wheel', listen, true);
      window.removeEventListener('mousemove', move, true);
      window.removeEventListener('pointermove', move, true);
    },
  };
}

function panHandler(signal: AbortSignal) {
  let x = 0,
    y = 0,
    last = -Infinity;
  let anchorX = 0,
    anchorY = 0;
  let drag: { surface: Element; x: number; y: number; timer: number } | undefined;

  function send(surface: Element, type: string, clientX: number, clientY: number) {
    surface.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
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
    const current = drag;
    drag = undefined;
    window.clearTimeout(current.timer);
    send(current.surface, 'mouseup', current.x, current.y);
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
    { capture: true, signal },
  );

  function wheel(event: WheelEvent) {
    if (
      event.defaultPrevented ||
      event.deltaMode !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      event.buttons
    ) {
      if (event.ctrlKey || event.buttons) finish();
      return;
    }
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
    // The value before "a" varies by location (e.g. 0a, 3a or 76a).
    const panorama = /,-?\d+(?:\.\d+)?a,\d+(?:\.\d+)?y(?:,|\/|$)/.test(
      window.location?.pathname ?? '',
    );
    if (drag && panorama && Math.abs(drag.x - anchorX) >= window.innerWidth * 0.3) finish();
    if (!drag) {
      x += event.deltaX;
      y += event.deltaY;
      // Short clicks can trigger Maps' double-click zoom.
      const distance = Math.max(Math.abs(x), Math.abs(y));
      if (distance < 16) return;
      anchorX = panorama ? window.innerWidth / 2 : event.clientX;
      anchorY = panorama ? window.innerHeight / 2 : event.clientY;
      send(surface, 'mousedown', anchorX, anchorY);
      // Maps uses the first move as its origin. Bound that dead zone even
      // when a fast swipe begins with a large packet.
      send(surface, 'mousemove', anchorX - (x * 8) / distance, anchorY - (y * 8) / distance);
      drag = { surface, x: anchorX - x, y: anchorY - y, timer: 0 };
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
  return { wheel, ignoreHover };
}
