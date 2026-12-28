import { installMapPan } from '../core/map-pan';

// A map may be a WebGL canvas, a raster tile layer, or a transparent hit area.
// Keep search results, controls and place cards on their native scroll path.
const controls = `input, textarea, select, button, a[href], [contenteditable=true],
  [role=dialog], [role=feed], [role=listbox], [role=menu], [role=search],
  [role=button], [role=tooltip]`;

function mapSurface(event: WheelEvent) {
  const origin = event.composedPath()[0];
  const target = origin instanceof Element ? origin : event.target;
  if (!(target instanceof Element)) return;
  if (target.closest(controls)) return;
  const direct = target.closest('canvas.mAWRAc, .Dn7b2c');
  if (direct) return direct;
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

export function installMaps(signal: AbortSignal) {
  // The value before "a" varies by location (e.g. 0a, 3a or 76a).
  return installMapPan(signal, mapSurface, () =>
    /,-?\d+(?:\.\d+)?a,\d+(?:\.\d+)?y(?:,|\/|$)/.test(window.location.pathname),
  );
}
