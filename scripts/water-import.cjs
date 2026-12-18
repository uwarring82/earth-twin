'use strict';
// Re-extract the original data and fail closed on changes in the source.
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');

const date = '2016-01-01';
const sha256 = value => createHash('sha256').update(value).digest('hex');
const digest = '91d4190cbe8dc91ad22a770778d323b366386232d29c60ada9a1c4e86d5c64db';
const excerptDigest = '316328250b4ca9f04e7cdecb8dd892da2d16e38d7fbc70f89dff80e60358c7f3';
const dir = 'dossgollin-lab/climate-risk-management-reference';
const rev = '470925321b546237c0f45ca17cf619fe458afdc1';
const subdir = 'notebooks/data/8638610';
const file = 'tidesandcurrents-8638610-2016-NAVD-GMT-metric.csv';
const base = 'https://api.tidesandcurrents.noaa.gov/api/prod/';

function daySlice(raw) {
  assert.equal(sha256(raw), digest, 'Annual mirror bytes changed. Review before updating.');
  return raw.split('\n').slice(0, 25).join('\n') + '\n';
}
function parseDay(raw) {
  const lines = raw.trimEnd().split(/\r?\n/);
  assert.equal(lines.length, 25, 'Expected one CSV header and 24 hours');
  const split = line => line.split(',').map(x => x.trim());
  assert.deepEqual(split(lines[0]), ['Date Time', 'Water Level', 'Sigma', 'I', 'L']);
  return lines.slice(1).map((line, hour) => {
    const cells = split(line);
    assert.equal(cells.length, 5);
    assert.equal(cells[0], date + ' ' + String(hour).padStart(2, '0') + ':00');
    for (const cell of cells.slice(1)) assert.match(cell, /^-?\d+(?:\.\d+)?$/);
    const [height, sigma, I, L] = cells.slice(1).map(Number);
    assert.ok(Number.isFinite(height) && Number.isFinite(sigma) && sigma >= 0);
    assert.ok([0, 1].includes(I) && [0, 1].includes(L));
    return [hour * 60, height, [I, L], sigma];
  });
}
function extract(excerpt) {
  assert.equal(sha256(excerpt), excerptDigest, 'Source day changed');
  return {
    id: 'noaa-coops-8638610-20160101',
    date,
    evidence_class: 'observation',
    provider: 'NOAA NOS Center for Operational Oceanographic Products and Services (CO-OPS)',
    product: 'hourly_height',
    collection: 'https://doi.org/10.25921/dt9g-2p60',
    retrieved_utc_date: '2026-12-18',
    status: 'Archived copy of NOAA verified hourly product. Both mirrors matched. Direct NOAA API comparison pending.',
    rights: 'US federal data, public domain in the United States. Credit NOAA CO-OPS. No warranty or endorsement.',
    rights_url: 'https://library.noaa.gov/blogs/news-research-highlights/question-of-the-quarter-noaacopyright',
    api_request: base + 'datagetter?product=hourly_height&application=EarthTwin&begin_date=20160101&end_date=20160101&datum=NAVD&station=8638610&time_zone=gmt&units=metric&format=csv',
    flags_url: base + 'responseHelp.html',
    mirror: 'https://raw.githubusercontent.com/' + dir + '/' + rev + '/' + subdir + '/' + file,
    mirror_readme: 'https://github.com/' + dir + '/blob/' + rev + '/' + subdir + '/README.md',
    matching_copy: 'https://github.com/CEVE-421-521/lab-02/blob/19a3668c9f6d8ff7d2f437712a0ccd94da07dedb/data/' + file,
    mirror_git_blob: '484a58f25149b128cf505417e55428e551da2496',
    mirror_sha256: digest,
    excerpt_sha256: excerptDigest,
    excerpt_csv: excerpt,
    transformation: 'scripts/water-import.cjs, mirror lines 1–25, GMT labels represented as UTC minutes, original metric values.',
    columns: ['minuteUTC', 'levelM', ['inferredFlag', 'limitFlag'], 'sigmaM'],
    flag_meaning: 'I=1 inferred, L=1 height limit exceeded. Require I=L=0.',
    sigma: 'Standard deviation of the one-second samples used for this height. Absolute uncertainty is unknown.',
    timing: 'Observed on the hour. Between labels show the preceding sample with its own time and age. No interpolation.',
    limitations: 'Local water surface heights only. No flood extent, forecast, global datum conversion or daily tidal extrema.',
    stations: [{
      code: '8638610', name: 'Sewells Point', region: 'Virginia, USA', date,
      lat: 36.943, lon: -76.329, datum: 'NAVD88', units: 'm', intervalMinutes: 60,
      station_url: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=8638610',
      position_url: 'https://www.ndbc.noaa.gov/station_page.php?station=swpv2',
      datum_url: 'https://tidesandcurrents.noaa.gov/datums.html?epoch=0&id=8638610&name=Sewells+&units=1',
      rows: parseDay(excerpt)
    }]
  };
}
function encode(data) {
  const head = JSON.stringify({...data, stations: undefined}, null, 2).slice(0,-2);
  const { rows, ...station } = data.stations[0];
  const body = JSON.stringify(station, null, 2).slice(0,-2).replaceAll('\n', '\n    ');
  return head + ',\n  "stations": [\n    ' + body + ',\n      "rows": [\n        ' +
    rows.map(row => JSON.stringify(row)).join(',\n        ') + '\n      ]\n    }\n  ]\n}\n';
}
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === '--compare-day' && args.length === 2) {
    const archived = require('../data/water.json');
    assert.deepEqual(parseDay(readFileSync(args[1], 'utf8')), archived.stations[0].rows);
    console.log('All 24 labels, heights, sigma values and flag pairs agree.');
  } else {
    assert.equal(args.length, 1, 'Supply annual mirror CSV, or --compare-day NOAA-day.csv');
    process.stdout.write(encode(extract(daySlice(readFileSync(args[0], 'utf8')))));
  }
}
module.exports = {daySlice, parseDay, extract, encode};
