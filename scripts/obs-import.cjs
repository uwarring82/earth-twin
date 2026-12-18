'use strict';
// Deterministic extractor for one specific NOAA file. Accept only the reviewed
// record. An upstream change requires separate scientific review and new ID.
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');

const metadata = {
  id: 'noaa-surfrad-slv-20160101',
  date: '2016-01-01',
  station: { name: 'Alamosa', code: 'SLV', lat: 37.70, lon: -105.92, elevationM: 2317 },
  location: 'NOAA mobile SURFRAD, Colorado, USA. Header coordinates, degrees north and east, elevation above mean sea level.',
  provider: 'NOAA Global Monitoring Laboratory, Surface Radiation Budget Network',
  evidence_class: 'observation',
  status: 'provisional archive snapshot',
  licence: 'CC0-1.0',
  licence_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
  retrieved_utc_date: '2026-12-18',
  source: 'https://gml.noaa.gov/aftp/data/radiation/surfrad/Alamosa_CO/2016/slv16001.dat',
  format: 'https://gml.noaa.gov/aftp/data/radiation/surfrad/bon/README_SURFRAD.txt',
  mirror: 'https://raw.githubusercontent.com/pvlib/pvlib-python/e975690b4817cf15063e7ee37cd5b192889f76cf/tests/data/surfrad-slv16001.dat',
  mirror_sha256: '8d681d07c9161812db4f82d0c43d24f002234cf5c9bbba147b39cb038c550f83',
  normalized_input_sha256: '02d19b01e77f12c67192058daaf34c458af44e2a0ae4afa76cfe0885875a6fdc',
  normalization: 'Trim each of 1442 lines and terminate it with LF, retaining all internal whitespace.',
  transformation: 'scripts/obs-import.cjs selects shortwave observations, flags and calculated zenith. Longitude converted from west to east positive.',
  columns: ['minuteUTC','ghi','dni','dhi','ghiFlag','dniFlag','dhiFlag','zenith'],
  units: ['min','W m-2','W m-2','W m-2','1','1','1','deg'],
  time: 'minuteUTC counts from 00:00 UTC on date and labels the END of a 60-second mean. Minute zero spans midnight.',
  measurement: 'ghi global horizontal, dni direct normal, dhi diffuse horizontal',
  quality: '0 passed source checks, >0 failed at least one check, -9999.9 indicates missing measurement.',
  zenith: 'Source-calculated solar zenith angle at interval midpoint. Diagnostic only.',
  limitations: 'One day at one site, instrument uncertainties unknown here. Small nighttime offsets retained.',
};

function extract(raw) {
  const lines = raw.trim().split('\n').map(line => line.trim());
  assert.equal(lines.length, 1442, 'Expected exactly two headers and 1440 records');
  const digest = createHash('sha256').update(lines.join('\n') + '\n').digest('hex');
  assert.equal(digest, metadata.normalized_input_sha256, 'Unexpected source. Check archive revision');
  assert.equal(lines[0], metadata.station.name);
  const [lat, west, elevation, unit, version, revision] = lines[1].split(/\s+/);
  const site = metadata.station;
  assert.deepEqual([+lat, -west, +elevation, unit, version, revision],
    [site.lat, site.lon, site.elevationM, 'm', 'version', '1']);
  const rows = lines.slice(2).map((line, minute) => {
    const v = line.split(/\s+/).map(Number);
    assert.equal(v.length, 48);
    assert.ok(v.every(Number.isFinite));
    assert.deepEqual(v.slice(0, 6), [2016, 1, 1, 1, Math.floor(minute / 60), minute % 60]);
    return [minute, v[8], v[12], v[14], v[9], v[13], v[15], v[7]];
  });
  return { ...metadata, rows };
}
function encode({ rows, ...header }) {
  // A line per record keeps diffs legible.
  return JSON.stringify(header, null, 2).slice(0, -2) +
    ',\n  "rows": [\n    ' + rows.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]\n}\n';
}
if (require.main === module) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/obs-import.cjs slv16001.dat');
  process.stdout.write(encode(extract(readFileSync(process.argv[2], 'utf8'))));
}
module.exports = { extract, encode, metadata };
