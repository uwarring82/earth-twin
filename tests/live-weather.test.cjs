'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {create, mapURL, nominalTime, opacities, usable} = require('../src/live-weather.js');

const hour = 3600000, interval = hour / 4;
const stamp = '2026-12-19T09:00:00Z', time = Date.parse(stamp);

test('the IR request uses the named product’s explicit nominal UTC and north-up global extent', () => {
  function dimension(name, value) {
    return {parentNode:{querySelector:() => ({textContent:name})}, getAttribute:() => value};
  }
  const parse = (...dims) => nominalTime({querySelector:() => null, querySelectorAll:() => dims});
  const other = dimension('wrong_layer', '2026-12-19T12:00:00Z');
  assert.equal(parse(other, dimension('worldcloudmap_ir108', stamp)), time);
  assert.equal(parse(dimension('mumi:worldcloudmap_ir108', new Date(time).toISOString())), time);
  for (const bad of [null, 'current', '2026-12-19T09:00:00', '2026-02-31T12:00:00Z'])
    assert.ok(Number.isNaN(parse(other, dimension('worldcloudmap_ir108', bad))));
  const url = new URL(mapURL(time));
  assert.equal(url.origin, 'https://view.eumetsat.int');
  const q = url.searchParams;
  assert.equal(q.get('layers'), 'mumi:worldcloudmap_ir108');
  assert.equal(Date.parse(q.get('time')), time);
  assert.equal(q.get('crs'), 'EPSG:4326');
  assert.equal(q.get('bbox'), '-90,-180,90,180');
  assert.equal(q.get('width'), '2048');
  assert.equal(q.get('height'), '1024');
});

test('IR opacity suppresses cold backgrounds, respects gaps and rejects an empty image', () => {
  const rgba = (...pixels) => pixels.flatMap(([grey, alpha=255]) => [grey, grey, grey, alpha]);
  assert.deepEqual([...opacities(rgba([0], [100], [225], [255,64], [255,0]), 5, 1)],
    [0, 15, 255, 64, 0]);
  assert.deepEqual([...opacities(rgba([100], [100], [100]), 1, 3)], [0, 15, 0]);
  assert.throws(() => opacities(rgba([255,0]), 1, 1), /Empty/);
});

test('a failed refresh may retain the prior image only through age six hours', async () => {
  let now = time + 5.6*hour, calls = 0;
  const changes = [];
  const field = {time};
  const feed = create(() => changes.push(feed.status()), async () => {
    if (++calls === 1) return field;
    throw Error('offline');
  }, () => now);
  assert.equal(feed.status(), 'idle');
  assert.equal(feed.get(), null);
  await feed.tick(now);
  assert.equal(feed.get(), field);
  await feed.tick(now += interval - 1);
  assert.equal(calls, 1);
  await feed.tick(++now);
  assert.equal(feed.get(), field);
  assert.equal(feed.status(), 'retained');
  await feed.tick(now = time + 6*hour);
  assert.equal(feed.get(), field);
  now++;
  assert.equal(feed.get(), null); // a frame requested between the second ticks
  await feed.tick(now);
  assert.equal(feed.get(), null);
  assert.equal(calls, 2);
  assert.deepEqual(changes, ['checking','ready','checking','retained','unavailable']);
});

test('a suspended or superseded refresh cannot restore old pixels', async () => {
  let now = time;
  const requests = [];
  const feed = create(() => {}, (_, signal) =>
    new Promise(resolve => requests.push({signal, resolve})), () => now);
  const old = feed.tick(now);
  feed.tick(now += interval);
  assert.equal(requests.length, 1);
  feed.pause();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(feed.status(), 'idle');
  const current = feed.tick(now += 3*hour);
  requests[1].resolve({time:time + 3*hour});
  await current;
  requests[0].resolve({time});
  await old;
  assert.equal(feed.get().time, time + 3*hour);
  assert.equal(feed.status(), 'ready');
  // Simulate correcting a fast device clock.
  const corrected = feed.tick(now = time);
  assert.equal(feed.get(), null);
  requests[2].resolve({time:time + 3*hour});
  await corrected;
  assert.equal(feed.get(), null);
  assert.equal(feed.status(), 'unavailable');
});

test('a slow image is checked at completion as well as catalogue time', async () => {
  assert.ok(usable(time, time));
  assert.ok(!usable(time + 1, time));
  assert.ok(!usable(NaN, time));
  let now = time + 6*hour;
  const feed = create(() => {}, async () => ({time}), () => now);
  const done = feed.tick(now);
  now++;
  await done;
  assert.equal(feed.get(), null);
  assert.equal(feed.status(), 'unavailable');
});

test('the refresh deadline covers non-abortable decoding and ignores its late result', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let complete, signal;
  const feed = create(() => {}, (_, controllerSignal) => {
    signal = controllerSignal;
    return new Promise(resolve => { complete = resolve; });
  }, () => time);
  const done = feed.tick(time);
  t.mock.timers.tick(40000);
  assert.equal(signal.aborted, true);
  assert.equal(feed.status(), 'unavailable');
  complete({time});
  await done;
  assert.equal(feed.get(), null);
});
