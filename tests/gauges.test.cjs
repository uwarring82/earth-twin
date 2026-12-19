'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const gauges = require('../data/gauges.json');
const archive = require('../data/water.json');

const sha = value => createHash('sha256').update(value, 'utf8').digest('hex');
const stationIds = ['8638610', '8632200', '8637689', '8636580', '8638863'];
const pinned = [
  'feeac6df62c9dd452a1ebb1aa1832874bb90761f75cbf026ab15da0c335ad9c4', // 8638610 2024-01-01
  '3a7b99bd0cdbbd9aa6e6ce472dd40226338014e0004330b9c17151fa31dc00f6', // 8632200 2024-01-01
  'da0a17eea080062ddadf4fae320cc94143ef297e8dbaa815f78bb18dca0dc46a', // 8637689 2024-01-01
  '415de5e27145d658981f117c14023e178faad4c64970b20c7402f27efc0ad174', // 8636580 2024-01-01
  'd93e3df070d03c6b509d11f476cb2019b7e2d6cca789ccc4fca11a96219a6a75', // 8638863 2024-01-01
  'e40487604650c74e95663dbe1e376c001915b72e264bb02a8414b318f0a9fbdb', // 8638610 2016-01-01
];
function checkResponse(record, date) {
  assert.equal(sha(record.raw), record.sha256);
  const url = new URL(record.url);
  assert.equal(url.origin + url.pathname, 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter');
  const label = date.replaceAll('-', '');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    product: 'hourly_height', station: record.id, application: 'EarthTwin', format: 'json',
    datum: 'NAVD', units: 'metric', time_zone: 'gmt', begin_date: label, end_date: label
  });
  assert.match(record.retrieved, /[+]00:00$/);
  assert.ok(Date.parse(record.retrieved) > Date.parse(date + 'T23:00:00Z'));
  if (record.httpStatus === 400) return null;
  assert.equal(record.httpStatus, 200);
  return JSON.parse(record.raw);
}

test('Chesapeake network preserves the response and datum for every attempted station', () => {
  assert.deepEqual([...gauges.stations, ...gauges.excluded, gauges.comparison].map(r => r.sha256), pinned);
  assert.equal(gauges.date, '2024-01-01');
  assert.equal(gauges.id, 'noaa-chesapeake-20240101');
  assert.equal(gauges.product, 'hourly_height');
  assert.equal(gauges.units, 'm');
  assert.equal(gauges.datum, 'NAVD88');
  assert.equal(gauges.timeZone, 'UTC');
  assert.equal(gauges.intervalMinutes, 60);
  assert.deepEqual([...gauges.stations, ...gauges.excluded].map(x => x.id).sort(), [...stationIds].sort());
  assert.equal(gauges.stations[0].id, stationIds[0]);
  assert.deepEqual(gauges.stations.map(st => st.id), stationIds.slice(0, 4));
  assert.equal(gauges.stations.flatMap(st => st.samples.filter(t => t.valid)).length, 96);
  for (const record of gauges.excluded) {
    const body = checkResponse(record, gauges.date);
    if (record.httpStatus === 400) {
      assert.equal(record.id, '8638863');
      assert.match(record.reason, /HTTP 400/);
      const message = JSON.parse(record.raw).error.message;
      assert.match(message, /supported Datum values/);
      assert.doesNotMatch(message, /NAVD/);
    } else {
      assert.ok(body.error && !body.data);
      assert.deepEqual(record.reason, body.error);
    }
    assert.equal(record.samples, undefined);
  }
  for (const record of gauges.stations) {
    const { metadata } = checkResponse(record, gauges.date);
    assert.equal(metadata.id, record.id);
    assert.equal(metadata.name, record.name);
    assert.equal(Number(metadata.lat), record.lat);
    assert.equal(Number(metadata.lon), record.lon);
  }
});

test('the published comparison uses extrema of hourly observations and the 19:00 sample', () => {
  const values = gauges.stations.map(st => {
    const heights = st.samples.map(r => r.level);
    const high = Math.max(...heights);
    return [Math.min(...heights), high, heights[19], heights.indexOf(high)];
  });
  assert.deepEqual(values, [
    [-0.274, 0.425, 0.358, 18],
    [-0.321, 0.379, 0.248, 17],
    [-0.272, 0.414, 0.377, 18],
    [-0.197, 0.268, 0.266, 20]
  ]);
});

test('each 2024 label, signed level, sigma and flag pair reproduces the NOAA response', () => {
  for (const station of gauges.stations) {
    const {data} = JSON.parse(station.raw);
    assert.equal(station.samples.length, 24);
    const byTime = new Map(data.map(row => [row.t, row]));
    assert.equal(byTime.size, data.length);
    for (const [hour, sample] of station.samples.entries()) {
      const t = gauges.date + ' ' + String(hour).padStart(2, '0') + ':00';
      const row = byTime.get(t);
      const numeric = x => x == null || x === '' ? null : Number(x);
      const level = numeric(row?.v), sigma = numeric(row?.s);
      const flags = row?.f ? row.f.split(',').map(Number) : null;
      assert.ok(level === null || Number.isFinite(level));
      assert.ok(sigma === null || (Number.isFinite(sigma) && sigma >= 0));
      if (flags !== null) assert.match(row.f, /^[01],[01]$/);
      const valid = row?.f === '0,0' && level !== null && sigma !== null;
      assert.deepEqual(sample, {hour, level, sigma, flags, valid});
      byTime.delete(t);
    }
    assert.equal(byTime.size, 0);
  }
});

test('independent 2016 check compares original CSV with the NOAA JSON response by UTC hour', () => {
  const record = gauges.comparison;
  assert.equal(record.date, archive.date);
  assert.equal(record.id, archive.stations[0].code);
  assert.equal(sha(archive.excerpt_csv), record.referenceSHA256);
  const {metadata, data} = checkResponse(record, record.date);
  assert.equal(metadata.id, record.id);
  for (const key of ['lat', 'lon'])
    assert.ok(Math.abs(Number(metadata[key]) - archive.stations[0][key]) <= 0.001);
  const rows = new Map(data.map(row => [row.t, row]));
  const csv = archive.excerpt_csv.trim().split('\n').slice(1);
  assert.equal(csv.length, 24);
  assert.equal(rows.size, data.length);
  const changed = [];
  for (const [hour, line] of csv.entries()) {
    const [label, height, sigma, I, L] = line.split(',');
    const row = rows.get(label);
    if (!row || row.v === '' || row.s === '' || Number(row.v) !== Number(height)
        || Number(row.s) !== Number(sigma) || row.f !== [I,L].join(',')) changed.push(hour);
    rows.delete(label);
  }
  assert.equal(rows.size, 0);
  assert.deepEqual(changed, record.changedHours);
  assert.equal(record.status, 'match');
  assert.deepEqual(changed, []);
});

test('offline replay regenerates the entire station file including raw response bytes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gauge-'));
  const output = join(dir, 'roundtrip.json');
  const original = require.resolve('../data/gauges.json');
  try {
    execFileSync('python3', [require.resolve('../scripts/acquire_gauges.py'),
      '--replay', original, '--output', output]);
    assert.deepEqual(readFileSync(output), readFileSync(original));
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
});

test('the gauge parser rejects malformed inputs and masks gaps, missing sigma and flags', () => {
  // Synthetic mutations exercise the error paths. No change to saved observations.
  const path = require.resolve('../scripts/acquire_gauges.py');
  execFileSync('python3', ['-B', '-c', `
import copy, json, runpy, sys
extract = runpy.run_path(sys.argv[1])['extract']
doc = json.load(open(sys.argv[2]))
st = doc['stations'][0]
body = json.loads(st['raw'])
def sample(payload):
    return extract(st['id'], doc['date'], {'raw': json.dumps(payload)})['samples']
for field, value in [('f','1,0'), ('f','0,1'), ('f',''), ('s',''), ('v','')]:
    modified = copy.deepcopy(body)
    modified['data'][0][field] = value
    assert sample(modified)[0]['valid'] is False
modified = copy.deepcopy(body)
del modified['data'][0]
assert sample(modified)[0]['level'] is None
assert sample(modified)[1] == st['samples'][1]
for field, value in [('t', '2024-01-01 01:00'), ('t', '2024-01-01 00:01'),
                     ('f','0,0,0'), ('s','-0.1'), ('v','NaN'), ('v','999.0')]:
    modified = copy.deepcopy(body)
    modified['data'][0][field] = value
    try:
        sample(modified)
    except ValueError:
        continue
    raise AssertionError((field, value))
`, path, require.resolve('../data/gauges.json')]);
});
