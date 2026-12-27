import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import manifest from '../extension/manifest.json' with { type: 'json' };
import { sites } from '../src/sites/index.ts';

await test('each site has one independent content script with scoped matches', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.ok(existsSync('extension/popup.html'));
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
    'https://maps.google.com/*',
  ]);
  assert.equal(
    manifest.content_scripts.find((item) => item.js.includes('content-scripts/google-maps.js'))
      ?.run_at,
    'document_start',
  );
});
