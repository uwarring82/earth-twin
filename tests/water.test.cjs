'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { daySlice, extract, encode, parseDay } = require('../scripts/water-import.cjs');
const Water = require('../src/water.js');
const archive = require('../data/water.json');
const { date, stations: [station], excerpt_csv: raw } = archive;

test('water archive round-trips the pinned 24-hour NOAA CO-OPS excerpt exactly', () => {
  assert.deepEqual(extract(raw), archive);
  assert.equal(encode(archive), readFileSync(require.resolve('../data/water.json'), 'utf8').replace(/\r\n/g, '\n'));
  assert.equal(date, '2016-01-01');
  assert.equal(station.code, '8638610');
  assert.equal(station.datum, 'NAVD88');
  assert.equal(station.lat, 36.943);
  assert.equal(station.lon, -76.329);
  assert.equal(station.units, 'm');
  assert.equal(station.rows.length, 24);
  for (const [i,[minute,level,flags,sigma]] of station.rows.entries()) {
    assert.equal(minute, 60*i);
    assert.deepEqual(flags,[0,0]);
    assert.ok(Number.isFinite(level) && sigma >= 0);
  }
  assert.throws(() => extract(raw.replace('0.470', '0.471')), /day changed/);
  assert.throws(() => daySlice(raw), /Annual mirror bytes/);
  assert.throws(() => parseDay(raw.replace('01:00', '00:00')));
  assert.throws(() => parseDay(raw.replace('-0.119', '')));
});

test('sampled water-level extrema are signed heights relative to NAVD88', () => {
  assert.deepEqual(Water.range(station), {min: -0.119, max: 0.470});
  assert.equal(Water.at(station, date, 60).level, -0.119);
  assert.equal(Water.at(station, date, 420).level, 0.470);
  assert.equal(Water.at(station, date, 1140).level, 0.354);
  assert.equal(Water.at(station, date, 1439).level, -0.093);
});

test('between observations report the earlier hourly sample and age, never a future or interpolated height', () => {
  assert.deepEqual(Water.at(station, date, 1199), {
    minute: 1140, level: 0.354, flags: [0,0], ageMinutes: 59, sigma: 0.002
  });
  assert.equal(Water.at(station, date, 1200).level, 0.290);
  for (let minute = 0; minute < 1440; minute++) {
    const s = Water.at(station, date, minute);
    assert.equal(s.ageMinutes, minute % 60);
    assert.equal(s.minute + s.ageMinutes, minute);
    assert.equal(s.level, station.rows[Math.floor(minute / 60)][1]);
  }
});

test('water replay masks gaps, rejected flags and all dates outside the record', () => {
  for (const bad of [null, 1440, -1, 1.5, '0', NaN])
    assert.equal(Water.at(station, date, bad), null);
  for (const d of ['2015-12-31','2016-01-02','2016-01-01T00:00:00Z'])
    assert.equal(Water.at(station, d, 0), null);
  assert.equal(Water.at({...station,rows:station.rows.slice(1)}, date, 59), null);
  for (const bad of [[60,1,[1,0],0],[60,1,[0,1],0],[60,1,[],0],[60,null,[0,0],0],[60,NaN,[0,0],0],[60,1,[0,0],-1]]) {
    const s = {...station, rows:[station.rows[0],bad]};
    assert.equal(Water.at(s, date, 62), null);
    assert.deepEqual(Water.range(s), {min: -0.102, max: -0.102});
    assert.equal(Water.range({...s,rows:[bad]}), null);
  }
});
