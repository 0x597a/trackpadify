import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';

const script = readFileSync('extension/content-scripts/google-maps.js', 'utf8');
type Input = WheelEventInit & { target?: object; timeStamp?: number; defaultPrevented?: boolean };

type Changes = Record<string, { newValue?: boolean }>;
async function harness(enabled = true, beforeRead?: Changes) {
  let notify: ((changes: Changes) => void) | undefined;
  let mounts = 0;
  let abort: () => void;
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
  await runInNewContext(script, {
    Event,
    CustomEvent,
    AbortController: class extends AbortController {
      constructor() {
        super();
        abort = () => this.abort();
      }
    },
    document: new EventTarget(),
    chrome: {
      runtime: { id: 'test', onMessage: { addListener() {}, removeListener() {} } },
      storage: {
        local: {
          get(keys: string[]) {
            if (beforeRead) notify?.(beforeRead);
            return Promise.resolve({ [keys[0]!]: enabled });
          },
          onChanged: {
            addListener(fn: (changes: Changes) => void) {
              notify = fn;
            },
            removeListener() {
              notify = undefined;
            },
          },
        },
      },
    },

    Element: Surface,
    window: {
      location: { hostname: 'www.google.com', pathname: '/maps/' },
      postMessage() {},
      addEventListener(
        type: string,
        fn: (event: object) => void,
        options: AddEventListenerOptions,
      ) {
        if (type !== 'wheel') return;
        assert.equal(options.passive, false);
        mounts++;
        handler = fn;
        options.signal?.addEventListener('abort', () => {
          handler = undefined;
        });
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
  assert.ok(notify);
  return {
    notify,
    invalidate() {
      abort();
      assert.equal(handler, undefined);
      assert.equal(notify, undefined);
      assert.equal(timer, undefined);
    },
    get mounts() {
      return mounts;
    },
    events,
    wheel(overrides: Input | Input[], finish = true) {
      assert.ok(handler);
      for (const input of [overrides].flat())
        handler({
          composedPath: () => [],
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
      while (finish && timer) {
        const fire = timer;
        timer = undefined;
        fire();
      }
      return events;
    },
  };
}
async function wheel(input: Input | Input[]) {
  return (await harness()).wheel(input);
}
await test('diagonal pan', async () =>
  assert.deepEqual(await wheel({}), [
    'prevent',
    'stop',
    ['mousedown', 100, 100, 1],
    ['mousemove', 92, 103, 1],
    ['mousemove', 76, 108, 1],
    ['mousemove', 76, 108, 1],
    ['mouseup', 76, 108, 0],
  ]));
for (const [name, value] of Object.entries({
  pinch: { ctrlKey: true },
  sidebar: { target: {} },
  lines: { deltaMode: 1 },
  shift: { shiftKey: true },
  option: { altKey: true },
  command: { metaKey: true },
  drag: { buttons: 1 },
  handled: { defaultPrevented: true },

  idle: { deltaX: 0, deltaY: 0 },
}))
  await test(name, async () => assert.deepEqual(await wheel(value), []));

await test('small deltas produce one drag instead of repeated clicks', async () => {
  const events = await wheel(
    Array.from({ length: 8 }, (_, i) => ({ deltaX: 2, deltaY: 0, timeStamp: 10 * i })),
  );
  assert.deepEqual(events.filter(Array.isArray), [
    ['mousedown', 100, 100, 1],
    ['mousemove', 92, 100, 1],
    ['mousemove', 84, 100, 1],
    ['mousemove', 84, 100, 1],
    ['mouseup', 84, 100, 0],
  ]);
});
await test('discard residual movement between gestures', async () => {
  assert.equal(
    (await wheel([0, 400].map((timeStamp) => ({ timeStamp, deltaX: 10, deltaY: 0 })))).filter(
      Array.isArray,
    ).length,
    0,
  );
});

await test('a separate gesture releases the previous drag first', async () => {
  const events = (await wheel([{ deltaX: 40 }, { deltaX: 80, timeStamp: 300 }])).filter(
    Array.isArray,
  );
  assert.equal(events.length, 9);
  assert.deepEqual(events[3], ['mouseup', 60, 108, 0]);
  assert.deepEqual(events[4], ['mousedown', 100, 100, 1]);
  assert.deepEqual(events[8], ['mouseup', 20, 108, 0]);
});

await test('site changes are isolated, reversible and never attach twice', async () => {
  const h = await harness(false);
  assert.deepEqual(h.wheel({}), []);
  h.notify({ 'enabled:other': { newValue: true } });
  assert.deepEqual(h.wheel({}), []);
  h.notify({ 'enabled:google-maps': { newValue: true } });
  h.notify({ 'enabled:google-maps': { newValue: true } });
  assert.equal(h.mounts, 1);
  h.wheel({}, false);
  h.notify({ 'enabled:google-maps': { newValue: false } });
  const count = h.events.length;
  assert.equal(h.wheel({}).length, count);
  assert.deepEqual(h.events.at(-1), ['mouseup', 76, 108, 0]);
  h.notify({ 'enabled:google-maps': {} });
  assert.equal(h.mounts, 1);
  assert.ok(h.wheel({}).length > count);
});
await test('a stale initial read cannot re-enable a disabled site', async () => {
  const h = await harness(true, { 'enabled:google-maps': { newValue: false } });
  assert.deepEqual(h.wheel({}), []);
});

await test('continuous scroll stays in one drag even with non-cancelable events', async () => {
  const events = await wheel([
    { deltaX: 0, deltaY: 16 },
    { deltaX: 0, deltaY: 3, cancelable: false },
    { deltaX: 5, deltaY: 1 },
  ]);
  assert.equal(events.filter((e) => e === 'stop').length, 3);
  assert.equal(events.filter((e) => e === 'prevent').length, 2);
  assert.deepEqual(events.filter(Array.isArray), [
    ['mousedown', 100, 100, 1],
    ['mousemove', 100, 92, 1],
    ['mousemove', 100, 84, 1],
    ['mousemove', 100, 81, 1],
    ['mousemove', 95, 80, 1],
    ['mousemove', 95, 80, 1],
    ['mouseup', 95, 80, 0],
  ]);
});
await test('pinch interrupts a drag without consuming the pinch', async () => {
  const events = await wheel([{}, { ctrlKey: true }]);
  assert.equal(events.filter((e) => e === 'stop').length, 1);
  assert.deepEqual(events.at(-1), ['mouseup', 76, 108, 0]);
});

await test('zero packets and transient overlays cannot trigger an early fling', async () => {
  const h = await harness();
  h.wheel([{}, { deltaX: 0, deltaY: 0 }, { target: {} }], false);
  assert.deepEqual(h.events.at(-1), ['mousemove', 76, 108, 1]);
  h.wheel({});
  assert.deepEqual(h.events.filter(Array.isArray).slice(-3), [
    ['mousemove', 52, 116, 1],
    ['mousemove', 52, 116, 1],
    ['mouseup', 52, 116, 0],
  ]);
});

await test('invalidating the content script releases the drag and detaches listeners', async () => {
  const h = await harness();
  h.wheel({}, false);
  h.invalidate();
  assert.deepEqual(h.events.at(-1), ['mouseup', 76, 108, 0]);
});

await test('global pause preserves the site switch and releases a drag', async () => {
  const h = await harness();
  h.wheel({}, false);
  h.notify({ global: { newValue: false } });
  assert.equal(h.events.at(-1)?.[0], 'mouseup');
  const n = h.events.length;
  assert.equal(h.wheel({}).length, n);
  h.notify({ 'enabled:google-maps': { newValue: false } });
  h.notify({ global: { newValue: true } });
  assert.equal(h.wheel({}).length, n);
  h.notify({ 'enabled:google-maps': { newValue: true } });
  assert.ok(h.wheel({}).length > n);
});
