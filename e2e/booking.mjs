import assert from 'node:assert/strict';
import { withExtension } from './browser.ts';

await withExtension(async (page) => {
  await page.route('**/*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html>
      <style>
        body {margin:0} aside {float:left; width:200px; height:500px; overflow:auto}
        #map {height:500px} button {position:absolute;top:20px;left:300px}
      </style>
      <div role="dialog" data-testid="map-overlay-container">
        <aside><div style="height:2000px">Results</div></aside>
        <div id="wrapper"><div class="gm-style"><div id="map"></div><button>Zoom</button></div></div>
      </div>
      <script>
        window.trace=[];
        class MVCObject {
          get(key) { return this[key] }
          set(key,value) { this[key]=value }
        }
        class TestMap extends MVCObject {
          isFractionalZoomEnabled=false;
          getDiv() { return document.querySelector('#wrapper') }
        }
        window.google={maps:{Map:TestMap}};
        window.mapInstance=new TestMap();
        window.addEventListener('wheel',e=>{
          if(e.ctrlKey) window.fractional=window.mapInstance.get('isFractionalZoomEnabled');
        });
        for (const type of ['wheel','mousedown','mouseup'])
          window.addEventListener(type,e=>window.trace.push([type,e.clientX,e.clientY]),true);
      </script>`,
    }),
  );
  async function scroll(x, y) {
    await page.mouse.move(x, y);
    await page.evaluate(() => {
      window.trace = [];
    });
    await page.mouse.wheel(48, 24);
    await page.waitForFunction(
      () => window.trace.some(([type]) => type === 'mouseup' || type === 'wheel'),
      null,
      { timeout: 3500 },
    );
    return page.evaluate(() => window.trace);
  }
  for (const [path, wrapper] of [
    ['searchresults.html?ss=Taipei', 'map-wrapper-cs'],
    ['searchresults.zh-tw.html?ss=Taipei', 'map-wrapper-cs'],
    ['hotel/tw/example.zh-tw.html', 'map-wrapper'],
    ['mysettings.html', null],
  ]) {
    await page.goto('https://www.booking.com/' + path);
    assert.deepEqual(await scroll(510, 350), [['wheel', 510, 350]], 'unrelated maps stay native');
    // Booking mounts the interactive map only after the dialog opens.
    await page.locator('#wrapper').evaluate((el, id) => {
      el.dataset.testid = id;
    }, wrapper ?? 'map-wrapper');
    if (!wrapper) {
      assert.deepEqual(await scroll(510, 350), [['wheel', 510, 350]]);
      continue;
    }
    const drag = [
      ['mousedown', 510, 350],
      ['mouseup', 462, 326],
    ];
    assert.deepEqual(await scroll(510, 350), drag, path);
    await page.keyboard.down('Control');
    assert.deepEqual(await scroll(510, 350), [['wheel', 510, 350]]);
    await page.keyboard.up('Control');
    assert.equal(await page.evaluate(() => window.fractional), true);
    assert.equal(
      await page.evaluate(() => Object.hasOwn(window.google.maps.Map.prototype, 'get')),
      false,
    );
    await page.evaluate(() => window.dispatchEvent(new Event('trackpadify:reset')));
    assert.equal(await page.evaluate(() => window.mapInstance.isFractionalZoomEnabled), false);
    assert.deepEqual(await scroll(310, 28), [['wheel', 310, 28]]);
    assert.deepEqual(await scroll(90, 120), [['wheel', 90, 120]]);
    await page.waitForFunction(() => document.querySelector('aside').scrollTop > 0);
    await page.locator('#wrapper').evaluate((el) => el.replaceWith(el.cloneNode(true)));
    assert.deepEqual(await scroll(510, 350), drag, 'reopened map');
  }
});
