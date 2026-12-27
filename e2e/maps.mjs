import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const dir = resolve('extension');
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
try {
  const page = await context.newPage();
  // Intercept navigation locally. Never send test events or requests to Google.
  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html>
 <style>body{margin:0}canvas,#overlay{position:absolute;inset:0;width:900px;height:650px}
 aside{position:absolute;width:150px;height:400px;overflow:auto}</style>
 <canvas class="unknown"></canvas><div id="overlay"></div>
 <aside role="feed"><div style="height:2000px">Results</div></aside>
 <script>
 window.trace=[];
 for (const name of ['mousedown','mousemove','mouseup','wheel']) {
   window.addEventListener(name,e=>window.trace.push([name,e.clientX,e.clientY]),true);
 }
 </script>`,
    }),
  );
  for (const url of [
    'https://www.google.com.tw/maps/',
    'https://maps.google.co.jp/',
    'https://www.google.de/maps?hl=de',
    'https://google.co.uk/maps',
  ]) {
    await page.goto(url);
    await page.mouse.move(350, 350);
    await page.evaluate(() => {
      window.trace = [];
    });
    // A burst of small pixel deltas should move the map and never reach native zoom.
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 4);
    await page.waitForFunction(() => window.trace.some((e) => e[0] === 'mouseup'), null, {
      timeout: 5000,
    });
    const trace = await page.evaluate(() => window.trace);
    assert.equal(trace.filter((e) => e[0] === 'wheel').length, 0, url);
    assert.equal(trace.filter((e) => e[0] === 'mousedown').length, 1, url);
    assert.deepEqual(trace.at(-1), ['mouseup', 350, 302], url);
    // Maps can replace the first rendering surface with a new input layer.
    await page.evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
      document.querySelector('canvas').remove();
      document.querySelector('#overlay').remove();
      const layer = document.createElement('canvas');
      layer.className = 'H1VXrf JRr1M DnOnV';
      document.body.prepend(layer);
      document.querySelector('aside').style.zIndex = '1';
      window.addEventListener(
        'wheel',
        () => {
          window.zoomed = true;
        },
        { capture: true },
      );
      window.trace = [];
    });
    await page.mouse.wheel(48, 0);
    await page.waitForFunction(
      () => window.trace.some((e) => e[0] === 'mouseup' || e[0] === 'wheel'),
      null,
      { timeout: 3000 },
    );
    assert.equal(await page.evaluate(() => !!window.zoomed), false, 'native zoom after layer swap');
    assert.deepEqual(await page.evaluate(() => window.trace.at(-1)), ['mouseup', 302, 350]);
    await page.evaluate(() => {
      window.trace = [];
    });
    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(24, 0);
      await page.mouse.move(351 + i, 350);
    }
    await page.evaluate(() =>
      document
        .querySelector('canvas')
        .dispatchEvent(new WheelEvent('wheel', { bubbles: true, clientX: 360, clientY: 350 })),
    );
    const motion = await page.evaluate(() => window.trace);
    assert.equal(
      motion.some((e) => e[0] === 'mouseup'),
      false,
      'premature release',
    );
    await page.waitForFunction(() => window.trace.some((e) => e[0] === 'mouseup'));
    const path = await page.evaluate(() => window.trace.filter((e) => e[0] !== 'wheel'));
    assert.ok(
      path.every((e, i) => !i || e[1] <= path[i - 1][1]),
      'cursor pulled map backwards ' + JSON.stringify(path),
    );
    assert.deepEqual(path.at(-1), ['mouseup', 110, 350]);
    await page.mouse.move(80, 100);
    await page.mouse.wheel(0, 60);
    await page.waitForFunction(() => document.querySelector('aside').scrollTop > 0, null, {
      timeout: 3000,
    });
    console.log('panning and sidebar OK', url);
  }
  await page.goto('https://www.google.com.tw/maps/@25,121,3a,90y,10h,90t/');
  await page.mouse.move(510, 350);
  for (const dx of [32, -32]) {
    await page.evaluate(() => {
      window.trace = [];
    });
    for (let i = 0; i < 60; i++) await page.mouse.wheel(dx, 0);
    await page.waitForFunction(() => window.trace.at(-1)?.[0] === 'mouseup');
    const trace = await page.evaluate(() => window.trace);
    const starts = trace.filter((e) => e[0] === 'mousedown');
    const ends = trace.filter((e) => e[0] === 'mouseup');
    assert.equal(starts.length, 5);
    assert.equal(starts.length, ends.length);
    assert.ok(trace.every(([type, x]) => type !== 'wheel' && x > 0 && x < 1280));
    assert.equal(
      ends.reduce((sum, e, i) => sum + starts[i][1] - e[1], 0),
      60 * dx,
    );
  }
  // Keep the scene and the input identical. A different camera altitude
  // must not turn a continuous swipe into one unbounded planar drag.
  await page.setViewportSize({ width: 1806, height: 1010 });
  const reference = new Map();
  for (const altitude of ['3', '76', '0', '121.5']) {
    await page.goto('https://www.google.com.tw/maps/@25,121,' + altitude + 'a,75y,237.02h,90t/');
    const paths = await page.evaluate(async () => {
      const paths = [];
      const surface = document.querySelector('#overlay');
      const packets = [
        ...Array(80).fill(48),
        ...Array(64).fill(96),
        56,
        48,
        40,
        32,
        24,
        20,
        16,
        12,
        9,
        7,
        5,
        4,
        3,
        2,
        1,
        1,
      ];
      for (const direction of [1, -1]) {
        window.trace = [];
        for (const dx of packets)
          surface.dispatchEvent(
            new WheelEvent('wheel', {
              deltaX: dx * direction,
              clientX: 510,
              clientY: 350,
              bubbles: true,
              cancelable: true,
            }),
          );
        await new Promise((resolve) => setTimeout(resolve, 250));
        paths.push(window.trace);
      }
      return paths;
    });
    for (const [index, path] of paths.entries()) {
      assert.ok(
        path.every(([type, x]) => type !== 'wheel' && x > 0 && x < 1806),
        altitude + 'a escaped viewport',
      );
      assert.equal(path.filter(([type]) => type === 'mousedown').length, 18);
      assert.equal(path.at(-1)[0], 'mouseup');
      if (altitude === '3') reference.set(index, path);
      else assert.deepEqual(path, reference.get(index), altitude + 'a changed the drag path');
    }
  }
  await page.goto('https://www.google.com.tw/search?q=maps');
  await page.mouse.move(350, 350);
  await page.mouse.wheel(0, 90);
  await page.waitForFunction(() => window.trace.some((e) => e[0] === 'wheel'), null, {
    timeout: 3000,
  });
  assert.equal(await page.evaluate(() => window.trace.some((e) => e[0] === 'mousedown')), false);
} finally {
  await context.close();
}
