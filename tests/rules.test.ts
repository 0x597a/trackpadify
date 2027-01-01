import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applies, defaults, parseDomains } from '../src/core/rules.ts';
import manifest from '../extension/manifest.json' with { type: 'json' };
import { existsSync } from 'node:fs';

await test('other sites require opt-in and use optional access', () => {
  assert.deepEqual(manifest.optional_host_permissions.toSorted(), ['http://*/*', 'https://*/*']);
  assert.ok(existsSync('extension/embedded.js'));
  assert.equal(applies(defaults, 'maps.example.org'), false);
});
await test('allow and block lists match domain boundaries and never match an unknown parent', () => {
  const block = { ...defaults, enabled: true, block: ['example.org'] };
  const allow = { ...block, mode: 'allow' as const, allow: ['example.org'] };
  for (const host of ['example.org', 'MAPS.example.org.']) {
    assert.equal(applies(block, host), false);
    assert.equal(applies(allow, host), true);
  }
  for (const host of ['notexample.org', 'example.org.test']) {
    assert.equal(applies(block, host), true);
    assert.equal(applies(allow, host), false);
  }
  assert.equal(applies(block, ''), false);
  assert.equal(applies({ ...allow, allow: [] }, 'example.org'), false);
});
await test('pasted URLs normalize, deduplicate and reject ambiguous rules', () => {
  assert.deepEqual(parseDomains('EXAMPLE.org.\nhttps://example.org/maps,foo.test:8080'), [
    'example.org',
    'foo.test',
  ]);
  for (const rule of ['*.example.org', 'https://foo@bar.test', 'file:///etc', 'a..test'])
    assert.throws(() => parseDomains(rule));
});
