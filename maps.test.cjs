const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const manifest = require('./extension/manifest.json');
const script = fs.readFileSync('extension/' + manifest.content_scripts[0].js, 'utf8');

function wheel(overrides) {
  let handler, timer;
  const events = [];
  const canvas = { dispatchEvent(e) { events.push([e.type,e.clientX,e.clientY,e.buttons]); } };
  vm.runInNewContext(script, {
    window: { addEventListener(type, fn, options) {
      if (type !== 'wheel') return;
      assert.equal(options.passive, false);
      handler = fn;
    }},
    setTimeout(fn) { timer = fn; return 1; },
    clearTimeout() { timer = undefined; },
    MouseEvent: class { constructor(type, args) { Object.assign(this, args, {type}); } }
  });
  for (const input of [overrides].flat()) handler({
    target: { closest: selector => selector.includes('canvas.mAWRAc') && canvas },
    cancelable:true, deltaMode:0, deltaX:24, deltaY:-8, clientX:100, clientY:100,
    preventDefault(){events.push('prevent')}, stopImmediatePropagation(){events.push('stop')},
    ...input
  });
  timer?.();
  return events;
}
test('diagonal pan', () => assert.deepEqual(wheel({}), [
  'prevent','stop',['mousedown',100,100,1],['mousemove',88,104,1],['mousemove',76,108,1],['mouseup',76,108,0]
]));
for (const [name, value] of Object.entries({
  pinch:{ctrlKey:true}, sidebar:{target:{}}, lines:{deltaMode:1}, drag:{buttons:1},
  handled:{defaultPrevented:true}, locked:{cancelable:false}, idle:{deltaX:0,deltaY:0}
})) test(name, () => assert.deepEqual(wheel(value), []));

test('small deltas produce one drag instead of repeated clicks', () => {
  const events = wheel(Array.from({length: 8}, (_, i) =>
    ({deltaX: 2, deltaY: 0, timeStamp: 10*i})));
  assert.deepEqual(events.filter(Array.isArray), [
    ['mousedown',100,100,1], ['mousemove',92,100,1],
    ['mousemove',84,100,1], ['mouseup',84,100,0]
  ]);
});
test('discard residual movement between gestures', () => {
  assert.equal(wheel([0, 400].map(timeStamp =>
    ({timeStamp, deltaX: 10, deltaY: 0}))).filter(Array.isArray).length, 0);
});

test('Manifest V3 loads only the tested Maps script at document start', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.content_scripts, [{
    matches: ['https://www.google.com/maps/*', 'https://maps.google.com/*'],
    js: ['maps.js'], run_at: 'document_start'
  }]);
  assert.equal(manifest.permissions, undefined);
  assert.equal(manifest.host_permissions, undefined);
});

test('a second drag releases the previous one first', () => {
  const events = wheel([{deltaX:40}, {deltaX:80}]).filter(Array.isArray);
  assert.equal(events.length, 8);
  assert.deepEqual(events[3], ['mouseup',60,108,0]);
  assert.deepEqual(events[4], ['mousedown',100,100,1]);
  assert.deepEqual(events[7], ['mouseup',20,108,0]);
});
