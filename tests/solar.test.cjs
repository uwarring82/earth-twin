'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Solar = require('../src/solar.js');
const fixture = require('../data/solar-benchmarks.json');
const radians = Math.PI / 180;
const wrap = x => Math.atan2(Math.sin(x * radians), Math.cos(x * radians)) / radians;

function near(actual, expected, tolerance, key = '') {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${key} expected ${expected} ± ${tolerance}, got ${actual}`);
}

test('pvlib SPA point comparisons reproduce 72 signed residuals', () => {
  assert.equal(fixture.points.length, 18);
  for (const { utc, lat, lon, reference, residual } of fixture.points) {
    const s = Solar.at(Date.parse(utc));
    const a = Solar.local(s, lat, lon);
    const model = { dec: s.lat, lon: s.lon, alt: a.alt, az: a.az };
    for (const [k, value] of Object.entries(model)) {
      assert.ok(Number.isFinite(value));
      const d = value - reference[k];
      const error = k === 'az' || k === 'lon' ? wrap(d) : d;
      near(error, residual[k], 1.1e-8, utc + ' ' + k);
      near(error, 0, 0.02, utc + ' ' + k);
    }
  }
});

test('direct check against USNO Celestial Navigation example, Sun almanac data', () => {
  const s = Solar.at(Date.parse('2021-08-30T16:11:00Z'));
  const a = Solar.local(s, 36.8508, -75.2859);
  near(s.lat, 8.754095, 0.02);
  near(s.lon, -62.626561, 0.02);
  near(a.alt, 59.646941, 0.02);
  near(a.az, 154.619034, 0.02);
});

test('direct check against NREL/TP-560-34302 Table A5.1 geocentric angles', () => {
  const s = Solar.at(Date.parse('2003-10-17T19:30:30Z'));
  near(s.lat, -9.31434, 0.02);
  near(wrap(-105.1786 - s.lon), 11.105900, 0.02);
});

test('subsolar and antipodal altitudes reach ±90° with undefined azimuth', () => {
  for (const { utc } of fixture.points) {
    const s = Solar.at(Date.parse(utc));
    const noon = Solar.local(s, s.lat, s.lon);
    const midnight = Solar.local(s, -s.lat, wrap(s.lon + 180));
    near(noon.alt, 90, 1e-10);
    near(midnight.alt, -90, 1e-10);
    assert.equal(noon.az, null);
    assert.equal(midnight.az, null);
  }
});

test('cardinal bearings, polar singularities and antimeridian continuity', () => {
  const sun = { lat: 0, lon: 0 };
  for (const [lat, lon, bearing] of [[0, -90, 90], [0, 90, 270], [45, 0, 180], [-45, 0, 0]]) {
    const local = Solar.local(sun, lat, lon);
    near(local.az, bearing, 1e-10);
    near(local.alt, Math.abs(lat), 1e-10);
  }
  const dec = { lat: -20, lon: 45 };
  for (const pole of [-90, 90]) {
    const local = Solar.local(dec, pole, 12);
    near(local.alt, Math.sign(pole) * dec.lat, 1e-10);
    assert.equal(local.az, null);
  }
  const east = Solar.local(dec, 32, 180);
  const west = Solar.local(dec, 32, -180);
  near(east.alt, west.alt, 1e-10);
  near(east.az, west.az, 1e-10);
});

test('westward solar motion is continuous across UTC midnight and longitude wrap', () => {
  let prev = Solar.at(Date.UTC(2024, 1, 29, 23, 30));
  let seamCount = 0;
  for (let m = -29; m <= 30; m++) {
    const s = Solar.at(Date.UTC(2024, 2, 1, 0, m));
    assert.ok(s.lon >= -180 && s.lon < 180);
    if (s.lon > prev.lon) seamCount++;
    near(wrap(s.lon - prev.lon), -0.25, 0.001);
    prev = s;
  }
  assert.equal(seamCount, 1);
});

test('reject out-of-domain timestamps, missing solar directions and invalid sites', () => {
  for (const t of [Date.UTC(2000, 0, 1) - 1, Date.UTC(2031, 0, 1), NaN, Infinity, '2026', null]) {
    assert.throws(() => Solar.at(t), RangeError);
  }
  const s = Solar.at(Date.UTC(2031, 0, 1) - 1);
  assert.throws(() => Solar.local(null, 0, 0), RangeError);
  for (const [lat, lon] of [[0, 181], [-91, 0], [NaN, 0], [0, '6'], [0, -Infinity]]) {
    assert.throws(() => Solar.local(s, lat, lon), RangeError);
    assert.throws(() => Solar.local({ lat, lon }, 0, 0), RangeError);
  }
});
