'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const Solar = require('../src/solar.js');
require('../src/closure.js');
const Model = require('../src/model.js');
const { basis, wrap } = require('../src/projection.js');
const contrast = require('../scripts/contrast.cjs');
const { extract, encode } = require('../scripts/obs-import.cjs');
const obs = require('../data/observations.json');
const { date, station } = obs;
const day = obs.rows.map((_, i) => Model.record(obs, i));
const rad = Math.PI / 180;
const near = (x, y, tol = 1e-10) =>
  assert.ok(Number.isFinite(x) && Math.abs(x - y) <= tol, x + ' differs from ' + y);

test('pinned raw bytes reproduce the offline observation table', () => {
  const raw = readFileSync(join(__dirname, '../data/raw/slv16001.dat'));
  assert.equal(createHash('sha256').update(raw).digest('hex'), obs.mirror_sha256);
  const rebuilt = extract(raw.toString('utf8'));
  assert.deepEqual(rebuilt, obs);
  assert.equal(encode(rebuilt), readFileSync(require.resolve('../data/observations.json'), 'utf8').replace(/\r\n/g, '\n'));
});

test('UTC minute selection respects leap days and the supported date boundaries', () => {
  for (const d of ['2000-01-01', '2000-02-29', '2024-02-29', '2030-12-31']) {
    assert.ok(Model.dateOK(d));
    assert.equal(new Date(Model.geometry(d, 1439, station).t).toISOString(), d + 'T23:59:00.000Z');
  }
  for (const d of ['1999-12-31', '2031-01-01', '2023-02-29', '2016-04-31', '2016-1-1', date + 'T00:00Z', null]) {
    assert.equal(Model.dateOK(d), false);
    assert.throws(() => Model.geometry(d, 0, station), RangeError);
  }
  for (const m of [-1, 0.1, 1440, '60', NaN]) assert.throws(() => Model.geometry(date, m, station), RangeError);
});

test('the archive applies only at the recorded coordinates and date', () => {
  assert.ok(Model.matches(obs, date, { lat: 37.7, lon: -105.92 }));
  assert.equal(Model.matches(obs, '2016-01-02', station), false);
  assert.equal(Model.matches(obs, date, { ...station, lon: 105.92 }), false);
  assert.equal(Model.matches(obs, date, { ...station, lat: 37.701 }), false);
  assert.throws(() => Model.record(obs, 1440), RangeError);
  assert.throws(() => Model.record({ ...obs, rows: [obs.rows[1]] }, 0), RangeError);
});

test('polar day and night persist for every model minute, with no arbitrary azimuth', () => {
  for (const lat of [-90, 90]) {
    for (const [d, sign] of [['2024-06-21', 1], ['2024-12-21', -1]]) {
      const p = { lat, lon: 60 };
      const values = Model.series(d, p);
      assert.equal(values.length, 1440);
      assert.ok(values.every(a => a * Math.sign(lat) * sign > 23));
      assert.equal(Model.geometry(d, 720, p).az, null);
    }
  }
});

test('orthographic picks respect compass directions, the limb and the antimeridian', () => {
  const camera = basis(0, 0);
  near(camera.invert(1, 0).lon, 90);
  near(camera.invert(-1, 0).lon, -90);
  near(camera.invert(0, 1).lat, 90);
  assert.equal(camera.invert(0.9, 0.9), null);
  near(camera.project({ lat: 0, lon: 180 }).z, -1);
  assert.equal(wrap(180), -180);
  for (const view of [basis(16, -74), basis(0, 179), basis(90, 10), basis(-70, -179)]) {
    for (const [x, y] of [[0.5, 0.3], [-0.1, -0.8], [0.99, -0.01]]) {
      const p = view.invert(x, y);
      assert.ok(p.lon >= -180 && p.lon < 180 && Math.abs(p.lat) <= 90);
      const v = view.project(p);
      near(v.x, x);
      near(v.y, y);
      near(v.z, Math.sqrt(1 - x*x - y*y));
    }
  }
});

test('the globe illumination dot product matches local elevation in any camera frame', () => {
  for (const view of [basis(16, -74), basis(89, 180), basis(-45, 80)]) {
    for (const p of [station, { lat: 0, lon: 180 }, { lat: -90, lon: 0 }, view.invert(-0.2, 0.7)]) {
      const n = view.project(p);
      for (const minute of [0, 465, 995, 1140, 1300, 1439]) {
        const { alt, sun } = Model.geometry(date, minute, p);
        const ray = view.project(sun);
        near(n.x*ray.x + n.y*ray.y + n.z*ray.z, Math.sin(alt*rad));
      }
    }
  }
});

test('instantaneous globe and one-minute mean use distinct solar epochs', () => {
  const geom = Model.geometry(date, 1140, station);
  const row = day[1140];
  assert.equal(geom.t, Date.UTC(2016, 0, 1, 19));
  assert.equal(row.mid, geom.t - 30000);
  near(geom.alt, 29.27835, 0.00001);
  near(row.alt, 29.27496, 0.00001);
  near(row.sum, 584.82526, 0.00001);
  near(row.residual, -5.72526, 0.00001);
  near(row.archivedResidual, 579.1 - 59.1 - 1075.1 * Math.cos(60.69*rad));
  assert.equal(new Date(day[0].mid).toISOString(), '2015-12-31T23:59:30.000Z');
});

test('quality failures mask both residuals, but missing archive geometry only masks the alternative', () => {
  function change(field, value) {
    const rows = obs.rows.slice();
    rows[1140] = rows[1140].slice();
    rows[1140][field] = value;
    return Model.record({ ...obs, rows }, 1140);
  }
  for (const s of [day[0], change(1, -9999.9), change(4, 1), change(5, 1), change(6, 1)]) {
    assert.equal(s.eligible, false);
    assert.deepEqual([s.sum, s.residual, s.archivedResidual], [null, null, null]);
    assert.ok(s.reason);
  }
  for (const z of [-9999.9, 180.1, null]) {
    const s = change(7, z);
    assert.equal(s.residual, day[1140].residual);
    assert.equal(s.archivedResidual, null);
  }
});

test('record statistics exclude masked minutes from both denominators', () => {
  const r = Model.stats(day);
  assert.equal(r.n, 444);
  near(r.mean, -5.261988, 1e-6);
  near(r.rms, 8.068280, 1e-6);
  assert.deepEqual(Model.stats(day.slice(0, 926)), { n: 0, mean: null, rms: null });
  assert.deepEqual(day.filter(s => s.eligible).map(s => s.i), Array.from({ length: 444 }, (_, i) => i + 926));
});

test('the exploratory pair, solar transit split and equal elevation band reproduce', () => {
  const c = contrast();
  assert.equal(c.source, obs.id);
  assert.match(c.selection, /post hoc/i);
  assert.deepEqual([c.morning.i, c.afternoon.i], [995, 1300]);
  near(c.morning.residual, -16.44204, 1e-5);
  near(c.afternoon.residual, -0.17153, 1e-5);
  // Independent split using the sign of the local hour angle at sample midpoint.
  const kept = day.filter(s => s.eligible);
  const before = kept.filter(s => wrap(station.lon - Solar.at(s.mid).lon) < 0);
  const after = kept.filter(s => wrap(station.lon - Solar.at(s.mid).lon) >= 0);
  assert.deepEqual([before.length, after.length], [222, 222]);
  assert.deepEqual(c.before, Model.stats(before));
  assert.deepEqual(c.after, Model.stats(after));
  assert.equal(c.morning.residual, Math.min(...before.map(s => s.residual)));
  const distance = s => Math.abs(s.alt - c.morning.alt);
  near(distance(c.afternoon), Math.min(...after.map(distance)));
  const band = c.band15to20exclusive;
  assert.deepEqual([band.before.n, band.after.n], [39, 39]);
  near(band.before.mean, -15.57884, 1e-5);
  near(band.after.mean, 0.30784, 1e-5);
  near(c.maxAbsChangeUsingArchiveZenith, Math.max(...kept.map(s => Math.abs(s.archivedResidual - s.residual))));
  near(c.maxAbsChangeUsingArchiveZenith, 1.30429, 1e-5);
});

test('CSV preserves UTC, measured values and flags, with blank excluded diagnostics', () => {
  const [header, ...rows] = Model.csv(day).trimEnd().split('\r\n');
  assert.equal(rows.length, 1440);
  const columns = header.split(',');
  assert.equal(columns.length, 16);
  assert.deepEqual(columns.slice(0, 4), ['station_code', 'end_utc', 'minute_of_day_utc', 'midpoint_utc']);
  rows.forEach((line, i) => {
    const fields = line.split(',');
    assert.equal(fields.length, columns.length);
    assert.equal(fields[0], 'SLV');
    assert.equal(Date.parse(fields[1]), Date.UTC(2016, 0, 1, 0, i));
    assert.equal(+fields[2], i);
    assert.equal(Date.parse(fields[3]), day[i].mid);
    assert.deepEqual(fields.slice(4, 10).map(Number), obs.rows[i].slice(1, 7));
    near(+fields[10], day[i].alt, 5.1e-8);
    assert.equal(+fields[13], day[i].zenith);
    assert.equal(fields[15], day[i].eligible ? '1' : '0');
    for (const [k, key] of [[11, 'sum'], [12, 'residual'], [14, 'archivedResidual']]) {
      if (day[i].eligible) near(+fields[k], day[i][key], 5.1e-6);
      else assert.equal(fields[k], '');
    }
  });
});

test('a station link selects a minute but cannot move the record to another date', () => {
  for (const [hash,minute] of [['#station/00:00',0],['#station/16:35',995],['#station/21:40',1300],['#station/23:59',1439]]) {
    assert.equal(Model.stationMinute(hash),minute);
  }
  for (const bad of ['', '#station/25:00','#station/07:82','#station/2016-01-01','#station/16:35x'])
    assert.equal(Model.stationMinute(bad),null);
});
