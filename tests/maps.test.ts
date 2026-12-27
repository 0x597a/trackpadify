import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import manifest from '../extension/manifest.json' with { type: 'json' };

const script = readFileSync('extension/maps.js', 'utf8');
type Input = Partial<
  Pick<
    WheelEvent,
    | 'ctrlKey'
    | 'deltaMode'
    | 'buttons'
    | 'defaultPrevented'
    | 'cancelable'
    | 'deltaX'
    | 'deltaY'
    | 'timeStamp'
  >
> & { target?: object };

function wheel(overrides: Input | Input[]) {
  let handler: ((event: object) => void) | undefined;
  let timer: (() => void) | undefined;
  const events: (string | [string, number, number, number])[] = [];
  class Surface {
    closest(selector: string) {
      return selector.includes('canvas.mAWRAc') ? this : null;
    }
    dispatchEvent(e: MouseEvent) {
      events.push([e.type, e.clientX, e.clientY, e.buttons]);
    }
  }
  runInNewContext(script, {
    Element: Surface,
    window: {
      addEventListener(
        type: string,
        fn: (event: object) => void,
        options: AddEventListenerOptions,
      ) {
        if (type !== 'wheel') return;
        assert.equal(options.passive, false);
        handler = fn;
      },
      setTimeout(fn: () => void) {
        timer = fn;
        return 1;
      },
      clearTimeout() {
        timer = undefined;
      },
    },
    MouseEvent: class {
      constructor(type: string, args: MouseEventInit) {
        Object.assign(this, args, { type });
      }
    },
  });
  assert.ok(handler);
  for (const input of [overrides].flat())
    handler({
      target: new Surface(),
      timeStamp: 0,
      cancelable: true,
      deltaMode: 0,
      deltaX: 24,
      deltaY: -8,
      clientX: 100,
      clientY: 100,
      preventDefault() {
        events.push('prevent');
      },
      stopImmediatePropagation() {
        events.push('stop');
      },
      ...input,
    });
  timer?.();
  return events;
}
await test('diagonal pan', () =>
  assert.deepEqual(wheel({}), [
    'prevent',
    'stop',
    ['mousedown', 100, 100, 1],
    ['mousemove', 88, 104, 1],
    ['mousemove', 76, 108, 1],
    ['mouseup', 76, 108, 0],
  ]));
for (const [name, value] of Object.entries({
  pinch: { ctrlKey: true },
  sidebar: { target: {} },
  lines: { deltaMode: 1 },
  drag: { buttons: 1 },
  handled: { defaultPrevented: true },
  locked: { cancelable: false },
  idle: { deltaX: 0, deltaY: 0 },
}))
  await test(name, () => assert.deepEqual(wheel(value), []));

await test('small deltas produce one drag instead of repeated clicks', () => {
  const events = wheel(
    Array.from({ length: 8 }, (_, i) => ({ deltaX: 2, deltaY: 0, timeStamp: 10 * i })),
  );
  assert.deepEqual(events.filter(Array.isArray), [
    ['mousedown', 100, 100, 1],
    ['mousemove', 92, 100, 1],
    ['mousemove', 84, 100, 1],
    ['mouseup', 84, 100, 0],
  ]);
});
await test('discard residual movement between gestures', () => {
  assert.equal(
    wheel([0, 400].map((timeStamp) => ({ timeStamp, deltaX: 10, deltaY: 0 }))).filter(Array.isArray)
      .length,
    0,
  );
});

await test('Manifest V3 loads only the tested Maps script at document start', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.content_scripts, [
    {
      matches: ['https://www.google.com/maps/*', 'https://maps.google.com/*'],
      js: ['maps.js'],
      run_at: 'document_start',
    },
  ]);
  assert.equal(Object.hasOwn(manifest, 'permissions'), false);
  assert.equal(Object.hasOwn(manifest, 'host_permissions'), false);
});

await test('a second drag releases the previous one first', () => {
  const events = wheel([{ deltaX: 40 }, { deltaX: 80 }]).filter(Array.isArray);
  assert.equal(events.length, 8);
  assert.deepEqual(events[3], ['mouseup', 60, 108, 0]);
  assert.deepEqual(events[4], ['mousedown', 100, 100, 1]);
  assert.deepEqual(events[7], ['mouseup', 20, 108, 0]);
});
