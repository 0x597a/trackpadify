import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import manifest from '../extension/manifest.json' with { type: 'json' };
import { sites } from '../src/sites/index.ts';

await test('each site has one independent content script with scoped matches', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(Object.hasOwn(manifest, 'host_permissions'), false);
  assert.equal(manifest.content_scripts.length, Object.keys(sites).length);
  for (const [id, site] of Object.entries(sites)) {
    const path = `content-scripts/${id}.js`;
    const entry = manifest.content_scripts.find((item) => item.js.includes(path));
    assert.ok(entry, path);
    assert.deepEqual(entry.js, [path]);
    assert.deepEqual([...entry.matches].sort(), [...site.matches].sort());
    assert.ok(
      entry.matches.every(
        (match) => match.startsWith('https://') && !match.startsWith('https://*/'),
      ),
    );
    assert.ok(existsSync('extension/' + path));
  }
});
await test('Google Maps is limited to Maps URLs and starts before page listeners', () => {
  assert.deepEqual(sites['google-maps'].matches, [
    'https://www.google.com/maps/*',
    'https://www.google.com.tw/maps/*',
    'https://maps.google.com/*',
  ]);
  assert.equal(
    manifest.content_scripts.find((item) => item.js.includes('content-scripts/google-maps.js'))
      ?.run_at,
    'document_start',
  );
});

await test('settings open in a separate tab with no toolbar popup', () => {
  assert.equal(Object.hasOwn(manifest, 'action'), false);
  assert.deepEqual(manifest.options_ui, { page: 'options.html', open_in_tab: true });
  assert.ok(existsSync('extension/options.html'));
  assert.equal(existsSync('extension/popup.html'), false);
});
