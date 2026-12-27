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
  async function pan(label, dx, dy, count) {
    const before = state();
    const surface = await page.evaluate(
      ([x, y]) =>
        document
          .elementsFromPoint(x, y)
          .slice(0, 4)
          .map((el) => [el.tagName, el.className, el.clientWidth, el.clientHeight]),
      [x, y],
    );
    for (let i = 0; i < count; i++) await page.mouse.wheel(dx, dy);
    await sleep(2500);
    const after = state();
    console.log(JSON.stringify({ label, before, after, surface }));
    if (
      after.zoom !== initial.zoom ||
      before.zoom !== after.zoom ||
      (dx && (after.lon - before.lon) * Math.sign(dx) <= 0.00001) ||
      (dy && (before.lat - after.lat) * Math.sign(dy) <= 0.00001)
    )
      failures.push(label);
  }
  await pan('vertical', 0, 4, 24);
  await pan('horizontal', 4, 0, 24);
  await pan('diagonal return', -4, -4, 24);
  await sleep(5000);
  await pan('small deltas after idle', 0, 2, 32);
  await pan('reverse', 0, -2, 32);
  assert.deepEqual(failures, [], 'Expected panning without zoom after map initialization');
  console.log('PASS: all five real Maps pans preserved zoom');
} finally {
  await context.close();
}
