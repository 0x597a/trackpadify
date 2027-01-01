import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import manifest from '../extension/manifest.json' with { type: 'json' };
import domains from '../src/sites/google-domains.json' with { type: 'json' };
import { matches as patterns } from '../src/sites/matches.ts';
import { sites, type SiteId } from '../src/sites/index.ts';

await test('each site has an isolated content script with scoped matches', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions.toSorted(), ['scripting', 'storage']);
  assert.equal(Object.hasOwn(manifest, 'host_permissions'), false);
  assert.equal(manifest.content_scripts.length, Object.keys(sites).length + 1);
  for (const id of Object.keys(sites) as SiteId[]) {
    const path = `content-scripts/${id}.js`;
    const entry = manifest.content_scripts.find((item) => item.js.includes(path));
    assert.ok(entry, path);
    assert.deepEqual(entry.js, [path]);
    assert.deepEqual(entry.matches.toSorted(), patterns[id].toSorted());
    assert.ok(
      entry.matches.every(
        (match) => match.startsWith('https://') && !match.startsWith('https://*/'),
      ),
    );
    assert.ok(existsSync('extension/' + path));
  }
});
await test('Google Maps is limited to Maps URLs and starts before page listeners', () => {
  const matches = new Set(patterns['google-maps']);
  assert.ok(domains.length >= 187);
  for (const name of [
    'google.com',
    'google.com.tw',
    'google.co.uk',
    'google.co.jp',
    'google.de',
    'google.com.au',
  ])
    assert.ok(domains.includes(name));
  assert.equal(matches.size, domains.length * 7);
  for (const domain of domains) {
    assert.match(domain, /^google\.(?:(?:com|co)\.)?[a-z]{2,3}$/);
    assert.ok(matches.has(`https://maps.${domain}/*`));
    for (const host of [domain, 'www.' + domain]) {
      for (const path of ['/maps', '/maps/*', '/maps?*'])
        assert.ok(matches.has(`https://${host}${path}`));
    }
  }
  assert.equal(
    manifest.content_scripts.find((item) => item.js.includes('content-scripts/google-maps.js'))
      ?.run_at,
    'document_start',
  );
});

await test('toolbar opens quick controls and full settings remain a separate tab', () => {
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.deepEqual(manifest.options_ui, { page: 'options.html', open_in_tab: true });
  assert.ok(existsSync('extension/options.html'));
  assert.equal(existsSync('extension/popup.html'), true);
});

await test('Booking.com is limited to search and property pages', () => {
  const entry = manifest.content_scripts.find((item) =>
    item.js.includes('content-scripts/booking.js'),
  );
  assert.equal(entry?.run_at, 'document_start');
  const zoom = manifest.content_scripts.find((item) =>
    item.js.includes('content-scripts/map-zoom.js'),
  );
  assert.equal(zoom?.world, 'MAIN');
  assert.equal(zoom.run_at, 'document_start');
  assert.deepEqual(zoom.matches, entry.matches);
  assert.deepEqual(entry.matches.toSorted(), [
    'https://www.booking.com/hotel/*',
    'https://www.booking.com/searchresults.*.html*',
    'https://www.booking.com/searchresults.html*',
  ]);
});
