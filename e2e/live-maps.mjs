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
  assert.deepEqual(failures, []);
  await page.goto('https://www.google.com.tw/maps/@25.0337,121.5645,18z?hl=en', {
    waitUntil: 'domcontentloaded',
  });
  await sleep(11000);
  const peg = page
    .locator('button[aria-label*="Street View"],button[aria-label*="Pegman"],#pegman')
    .first();
  const rect = await peg.boundingBox({ timeout: 4000 });
  console.log('Peg', rect);
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(650, 390, { steps: 20 });
  await sleep(2000);
  await page.mouse.up();
  await sleep(9000);

  await page.mouse.move(660, 420);
  // Compass rotation is opposite the camera heading. Sample during the
  // gesture because Maps updates the URL only after the drag ends.
  const compass = page.locator('[aria-valuenow][style*="rotate("]').first();
  const read = async () => {
    const value = await compass.getAttribute('aria-valuenow', { timeout: 4000 });
    assert.ok(value);
    return Number(value);
  };

  await page.setViewportSize({ width: 1806, height: 1010 });
  await sleep(2000);
  await page.mouse.move(900, 501);
  const tail = [56, 48, 40, 32, 24, 20, 16, 12, 9, 7, 5, 4, 3, 2, 1, 1];
  await page.evaluate(() => {
    window.events = [];
    for (const name of ['mousedown', 'mousemove', 'mouseup'])
      document.addEventListener(name, (e) => window.events.push([name, e.clientX]), true);
  });
  // Keep the loaded panorama and change only the camera altitude in the URL.
  const original = page.url();
  for (const mode of [1, -1]) {
    const variant = original.replace(/,\d+a,/, ',76a,');
    assert.match(variant, /,76a,75y,/);
    await page.evaluate((url) => history.replaceState(history.state, '', url), variant);

    await page.evaluate(() => {
      window.events = [];
    });
    let previous = await read();
    const steps = [];
    let total = 0;
    const sample = async () => {
      const current = await read();
      const delta = ((previous - current + 540) % 360) - 180;
      total += delta;
      steps.push(delta);
      previous = current;
    };
    for (let i = 1; i <= 144; i++) {
      await page.mouse.wheel((i <= 80 ? 48 : 96) * mode, 0);
      if (i % 8 === 0) await sample();
    }
    for (const x of tail) await page.mouse.wheel(x * mode, 0);
    await sleep(700);
    await sample();
    const info = await page.evaluate(() => ({
      downs: window.events.filter((e) => e[0] === 'mousedown').length,
      last: window.events.slice(-4),
      moves: window.events.filter((e) => e[0] === 'mousemove').length,
    }));
    console.log('Trace', JSON.stringify({ mode, steps, total, info }));
    assert.ok(info.downs > 1, 'Street View never re-anchored');
    assert.ok(
      steps.every((step) => step * mode > 0 && Math.abs(step) < 120),
      'Rotation stalled or reversed',
    );
    assert.ok(total * mode > 360, 'Expected a full turn in one sweep');
  }
} finally {
  await context.close();
}
