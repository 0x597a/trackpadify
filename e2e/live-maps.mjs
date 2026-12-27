import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import manifest from '../extension/manifest.json' with { type: 'json' };

const dir = resolve('extension');
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
try {
  const page = await context.newPage();
  console.log(
    'Environment',
    process.platform,
    process.arch,
    context.browser()?.version(),
    'Trackpadify',
    manifest.version,
  );
  const state = () => {
    const url = new URL(page.url());
    const match = url.pathname.match(/\/@(-?[\d.]+),(-?[\d.]+),([\d.]+)z/);
    assert.ok(
      match && ['www.google.com.tw', 'www.google.com'].includes(url.hostname),
      'Expected a real Google Maps view with coordinates',
    );
    return { lat: Number(match[1]), lon: Number(match[2]), zoom: Number(match[3]) };
  };
  const result = await page.goto('https://www.google.com.tw/maps/@25.15,121.1,14z?hl=zh-TW', {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  console.log('Google response', result?.status(), new URL(page.url()).hostname);
  if (new URL(page.url()).pathname.startsWith('/sorry/') || !result?.ok())
    throw new Error('Maps access blocked');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('canvas, #scene, .Dn7b2c')].some(
        (el) => el.clientWidth > 600 && el.clientHeight > 350,
      ),
    null,
    { timeout: 30000 },
  );
  const x = 850,
    y = 490;
  await page.mouse.move(x, y);
  await sleep(10000);
  const initial = state();
  console.log('Settled after 10s', initial);
  assert.equal(initial.zoom, 14);
  const failures = [];
  await page.evaluate(() => {
    window.trace = [];
    for (const type of ['mousedown', 'mousemove', 'mouseup'])
      document.addEventListener(type, (e) => window.trace.push([type, e.clientX, e.clientY]), true);
  });
  const scale = (256 * 2 ** initial.zoom) / 360;
  const mercator = (lat) => (Math.asinh(Math.tan((lat * Math.PI) / 180)) * 180) / Math.PI;
  async function pan(label, dx, dy, count, drift = false) {
    await page.mouse.move(x, y);
    await page.evaluate(() => {
      window.trace = [];
    });
    const before = state();
    const surface = await page.evaluate(
      ([x, y]) =>
        document
          .elementsFromPoint(x, y)
          .slice(0, 4)
          .map((el) => [el.tagName, el.className, el.clientWidth, el.clientHeight]),
      [x, y],
    );
    for (let i = 0; i < count; i++) {
      await page.mouse.wheel(dx, dy);
      if (drift && i % 4 === 3) await page.mouse.move(x + i, y + 1);
    }
    await sleep(2500);
    const after = state();
    const trace = await page.evaluate(() => window.trace);
    const start = trace.findIndex((e) => e[0] === 'mousedown');
    const end = trace.findIndex((e) => e[0] === 'mouseup');
    const drag = trace.slice(start, end + 1);
    const reversals = drag.filter(
      ([, ax, ay], i) => i && ((ax - drag[i - 1][1]) * dx > 0 || (ay - drag[i - 1][2]) * dy > 0),
    ).length;
    const px = Math.round((after.lon - before.lon) * scale);
    const py = Math.round((mercator(before.lat) - mercator(after.lat)) * scale);
    const expected = [dx * count, dy * count];
    console.log(
      JSON.stringify({
        label,
        before,
        after,
        surface,
        expected,
        px,
        py,
        reversals,
        end: drag.slice(-4),
      }),
    );
    if (
      after.zoom !== initial.zoom ||
      start < 0 ||
      end <= start ||
      reversals ||
      Math.abs(px - expected[0]) > 18 ||
      Math.abs(py - expected[1]) > 18
    )
      failures.push(label);
    if (drift) {
      await sleep(1200);
      assert.deepEqual(state(), after, 'Map kept moving after release');
    }
  }
  await pan('vertical', 0, 4, 24);
  await pan('horizontal', 4, 0, 24);
  await pan('diagonal return', -4, -4, 24);
  await sleep(5000);
  await pan('small deltas after idle', 0, 2, 32);
  await pan('reverse', 0, -2, 32);
  await pan('fast diagonal with cursor drift', 24, -20, 20, true);
  await pan('fast vertical release', 0, 24, 24, true);
  await page.goto(
    'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=37.808,-122.4177&heading=10&pitch=0&fov=90',
    { waitUntil: 'domcontentloaded', timeout: 60000 },
  );
  await sleep(11000);
  const heading = () => {
    const view = new URL(page.url()).pathname.split('/@').at(-1).split('/')[0];
    console.log('Street View', view);
    const match = view.match(/,([\d.]+)h/);
    assert.ok(match, 'Expected Street View heading');
    return Number(match[1]);
  };
  let angle = heading();
  await page.mouse.move(660, 420);
  console.log(
    'Street layers',
    await page.evaluate(() =>
      document
        .elementsFromPoint(660, 420)
        .slice(0, 5)
        .map((el) => [el.tagName, el.className]),
    ),
  );
  // Each uninterrupted sweep should go past a half turn. Multiple
  // short swipes alone miss the projection limit of a single drag.
  for (const direction of [1, -1]) {
    let total = 0;
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 72; j++) await page.mouse.wheel(direction * 32, 0);
      await sleep(2500);
      const current = heading();
      const degrees = ((current - angle) * direction + 360) % 360;
      total += degrees;
      console.log('Street rotation', direction, degrees, total);
      assert.ok(degrees > 180 && degrees < 300, 'Expected continuous rotation past 180 degrees');
      angle = current;
    }
    assert.ok(total > 360, 'Expected a full turn');
  }
  assert.deepEqual(failures, [], 'Expected panning without zoom after map initialization');
  console.log('PASS: real Maps displacement, direction and zoom');
} finally {
  await context.close();
}
