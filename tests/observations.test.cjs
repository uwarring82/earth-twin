'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const Closure = require('../src/closure.js');
const { extract, encode, metadata } = require('../scripts/obs-import.cjs');
const { benchmark } = require('../scripts/obs-benchmark.cjs');
const file = require.resolve('../data/observations.json');
const { rows, ...header } = require(file);

test('the frozen Alamosa record is complete and matches the reviewed extraction', () => {
  assert.deepEqual(header, metadata);
  assert.equal(header.date, '2016-01-01');
  assert.equal(header.station.lat, 37.7);
  assert.equal(header.station.lon, -105.92);
  assert.equal(header.station.elevationM, 2317);
  assert.equal(header.licence, 'CC0-1.0');
  assert.equal(rows.length, 1440);
  assert.deepEqual(rows[1140], [1140, 579.1, 1075.1, 59.1, 0, 0, 0, 60.69]);
  assert.equal(rows[0][1], -1.8);
  assert.deepEqual(rows.at(-1), [1439, -0.9, 2, 3.2, 0, 0, 0, 91.34]);
  rows.forEach((row, i) => {
    assert.equal(row[0], i);
    assert.equal(row.length, 8);
    assert.ok(row.every(Number.isFinite));
    assert.ok(!row.includes(-9999.9));
    assert.deepEqual(row.slice(4, 7), [0, 0, 0]);
  });
  const sha = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  assert.equal(sha, 'ec4b76eb05376d242fd0afdecc6ba0c4cda222e1c4aee932064f700d88aff43e');
  assert.equal(encode(require(file)), readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
});

test('wrong length or changed source fails before reprocessing', () => {
  assert.throws(() => extract(''), /1440 records/);
  assert.throws(() => extract('0\n'.repeat(1442)), /Unexpected source/);
});

test('the midnight mean uses the previous day’s midpoint', () => {
  const ms = Closure.midpoint(Date.parse('2016-01-01T00:00:00Z'));
  assert.equal(new Date(ms).toISOString(), '2015-12-31T23:59:30.000Z');
  assert.throws(() => Closure.midpoint(null), TypeError);
});

test('closure uses geometric altitude, preserves residual sign and includes 10°', () => {
  const row = [1140, 520, 800, 100, 0, 0, 0, 90];
  const sample = Closure.sample(row, 30);
  assert.ok(sample.eligible);
  assert.ok(Math.abs(sample.sum - 500) < 1e-10);
  assert.ok(Math.abs(sample.residual - 20) < 1e-10);
  assert.ok(Closure.sample(row, 10).eligible);
  assert.equal(Closure.sample(row, 90).residual, -380);
});

test('flagged, missing and out-of-domain samples yield no closure', () => {
  function check(row, altitude = 30) {
    const { eligible, residual, sum, reason } = Closure.sample(row, altitude);
    assert.equal(eligible, false);
    assert.equal(residual, null);
    assert.equal(sum, null);
    assert.ok(reason);
  }
  check(null);
  check([]);
  for (const alt of [-10, 0, 9.9999, 91, NaN, null]) check(rows[1140], alt);
  for (const k of [1, 2, 3]) {
    for (const value of [-9999.9, Infinity, NaN, null]) {
      const row = rows[1140].slice();
      row[k] = value;
      check(row);
    }
    for (const flag of [1, 2, null]) {
      const row = rows[1140].slice();
      row[k + 3] = flag;
      check(row);
    }
  }
});

test('frozen closure statistics reproduce at published rounding', () => {
  const result = benchmark();
  assert.equal(result.eligible, 444);
  assert.deepEqual(result.rejected, { 'Sun below 10°': 996 });
  assert.equal(result.firstEndUTC, '2016-01-01T15:26:00.000Z');
  assert.equal(result.lastEndUTC, '2016-01-01T22:49:00.000Z');
  const round = x => Math.round(x * 1000) / 1000;
  const stats = result.residualWm2;
  assert.deepEqual([stats.mean, stats.mae, stats.rms].map(round), [-5.262, 5.943, 8.068]);
  const s = result.sensitivityWm2;
  assert.deepEqual([s.geometryAtStart.rms, s.geometryAtEnd.rms, s.usingSourceZenith.rms].map(round),
    [7.548, 8.624, 8.583]);
  assert.equal(round(result.modelMinusSourceZenithDeg.rms), 0.051);
});
