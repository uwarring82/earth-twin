'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const sky = require('../data/sky.json');
const hash = data => createHash('sha256').update(data).digest('hex');

// NOAA fixed-grid equations, independently of PROJ and the Python implementation.
// Use unpacked axis precision, because source values very near bin edges can flip.
function nearest(axis, angle) {
  const convert = axis.dtype === 'float32' ? Math.fround : Number;
  const centre = i => convert(convert(i * axis.scale) + axis.offset);
  const approx = Math.floor((angle - axis.offset) / axis.scale);
  assert.ok(approx >= 0 && approx < axis.size - 1);
  const midpoint = (centre(approx) + centre(approx + 1)) / 2;
  return approx + ((angle - midpoint) * axis.scale >= 0 ? 1 : 0);
}

test('geodetic ray geometry reproduces all 22,528 GOES source pixel indices', () => {
  const p = sky.sourceProjection, {a, b, h} = p;
  assert.equal(p.sweep, 'x');
  assert.deepEqual([sky.width,sky.height,sky.west,sky.east,sky.north,sky.south],
                   [176,128,-79,-73.5,39,35]);
  const e2 = 1 - (b/a)**2, rad = Math.PI / 180;
  const pairs = Buffer.alloc(sky.width * sky.height * 8);
  let k = 0;
  for (let j = 0; j < sky.height; j++) {
    const lat = (sky.north - (j + .5)/32) * rad;
    const N = a / Math.sqrt(1 - e2 * Math.sin(lat)**2);
    const rho = N * Math.cos(lat), Z = N * (1 - e2) * Math.sin(lat);
    for (let i = 0; i < sky.width; i++) {
      const d = (sky.west + (i + .5)/32 - p.lon_0) * rad;
      const X = h + a - rho * Math.cos(d), Y = rho * Math.sin(d);
      pairs.writeUInt32LE(nearest(p.y, Math.atan2(Z, X)), k);
      pairs.writeUInt32LE(nearest(p.x, Math.atan2(Y, Math.hypot(X, Z))), k + 4);
      k += 8;
    }
  }
  assert.equal(hash(pairs), p.indexSHA256);
});

test('each GOES scene keeps the CONUS source, UTC acquisition interval and content fingerprints', () => {
  assert.equal(hash(readFileSync(require.resolve('../data/sky.json'))),
    'be52fbcf60edd9e9c8b7967718b92eeac2990333875daad6eeb053d766492462');
  assert.equal(sky.id, 'goes16-chesapeake-20240101');
  assert.equal(sky.date, '2024-01-01');
  assert.deepEqual(sky.frames.map(f=>f.hour), [15,16,17,18,19,20,21]);
  for (const f of sky.frames) {
    const prefix = 'https://noaa-goes16.s3.amazonaws.com/ABI-L2-ACMC/2024/001/' +
      f.hour + '/OR_ABI-L2-ACMC-M6_G16_s2024001' + f.hour;
    assert.ok(f.url.startsWith(prefix));
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    const utc = Date.UTC(2024, 0, 1, f.hour);
    assert.ok(Date.parse(f.start) >= utc && Date.parse(f.start) < utc + 3600000);
    assert.ok(Date.parse(f.start) < Date.parse(f.end));
    assert.equal(hash(f.mask), f.maskSHA256);
  }
});

test('GOES categorical masks retain clear, cloudy and excluded positions separately', () => {
  assert.deepEqual(sky.frames.map(f=>f.cloudy), [20357,20099,19460,19947,20589,21292,21706]);
  assert.equal(sky.sourceFlags.BCM, 'clear_or_probably_clear cloudy_or_probably_cloudy');
  assert.deepEqual(sky.codes, {'0':'clear','1':'cloudy','9':'unavailable'});
  for (const f of sky.frames) {
    const n = sky.width * sky.height;
    assert.equal(f.mask.length, n);
    assert.match(f.mask, /^[019]+$/);
    assert.equal(f.mask.split('9').length - 1, f.missing);
    assert.equal(f.mask.split('1').length - 1, f.cloudy);
    assert.equal(Object.values(f.dqfCounts).reduce((a,b)=>a+b,0), n);
    assert.ok(n - f.missing <= f.dqfCounts['0']);
  }
});

test('the two illustrated locations retain distinct scan sequences', () => {
  function sequence(lat, lon) {
    const row = Math.floor((sky.north - lat) * sky.height / (sky.north - sky.south));
    const col = Math.floor((lon - sky.west) * sky.width / (sky.east - sky.west));
    return sky.frames.map(f=>f.mask[col + row * sky.width]).join('');
  }
  assert.equal(sequence(36.943, -76.329), '1111111');
  assert.equal(sequence(36.234375, -75.390625), '1000111');
});
