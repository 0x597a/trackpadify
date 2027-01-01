import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, domains, permitted } from '../src/core/rules.ts';
import manifest from '../extension/manifest.json' with { type: 'json' };
import { existsSync } from 'node:fs';

await test('other sites need optional Chrome access', () => {
  assert.deepEqual(manifest.optional_host_permissions.toSorted(), ['http://*/*', 'https://*/*']);
  assert.ok(existsSync('extension/embedded.js'));
  assert.equal(defaults.enabled, false);
});
await test('no list ignores both lists; active rules use hostname boundaries', () => {
  const both = { ...defaults, block: ['example.org'], allow: ['example.org'] };
  for (const host of ['example.org', 'MAPS.example.org.', 'notexample.org', 'example.org.test']) {
    const matches = host === 'example.org' || host === 'MAPS.example.org.';
    assert.ok(permitted(both, host));
    assert.equal(permitted({ ...both, mode: 'block' }, host), !matches);
    assert.equal(permitted({ ...both, mode: 'allow' }, host), matches);
  }
  assert.equal(permitted({ ...defaults, mode: 'allow' }, 'example.org'), false);
  assert.equal(permitted(defaults, ''), false);
});
await test('normalizes pasted URLs and rejects ambiguous entries', () => {
  assert.deepEqual(domains('EXAMPLE.org.\nhttps://example.org/maps,foo.test:8080'), [
    'example.org',
    'foo.test',
  ]);
  for (const value of ['*.example.org', 'https://foo@bar.test', 'file:///etc', 'a..test'])
    assert.throws(() => domains(value));
});
