'use strict';
// This is a fixed scene import. A replacement needs new metadata and review.
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');

const commit = 'da386b70a7c44bfbc77c8e05bfd0be4cbffc443a';
const metadata = {
  id: 'neo-modis-cloud-2026-03',
  label: 'Terra MODIS · Mar 2026',
  period: '2026-03',
  quantity: 'Monthly mean cloud fraction',
  units: '1',
  provider: 'NASA Earth Observations, MODIS Atmosphere Science Team, Terra',
  product: 'MODAL2_M_CLD_FR',
  scene: '2046969',
  evidence_class: 'satellite retrieval, monthly composite via archived mirror',
  source: 'https://science.nasa.gov/earth/earth-observatory/global-maps/cloud-fraction/',
  product_reference: 'https://svs.gsfc.nasa.gov/30384/',
  retired_service: 'https://science.nasa.gov/earth/nasa-earth-observations-neo/',
  historical_request: 'https://neo.gsfc.nasa.gov/servlet/RenderData?si=2046969&cs=gs&format=CSV&width=360&height=180',
  licence: 'CC0-1.0',
  licence_basis: 'NASA science data default for unrestricted NASA-led mission data',
  licence_reference: 'https://science.data.nasa.gov/about/license',
  mirror: 'https://raw.githubusercontent.com/JDerekLomas/amoc/' + commit + '/earth-data/cloud_fraction.csv',
  mirror_readme: 'https://github.com/JDerekLomas/amoc/blob/' + commit + '/earth-data/README.md',
  mirror_reported_acquisition: '2026-04-24',
  retrieved_utc_date: '2026-12-18',
  mirror_git_blob: '6a8493eee8b493f0759609114a87d7eb9d460614',
  mirror_sha256: 'a1d3cdf424c710adefb33f674d9945d3c9834427f8a24c965d4f51f44c69a086',
  width: 360, height: 180, north_centre_deg: 89.5, west_centre_deg: -179.5, step_deg: 1,
  encoding: 'base64 uint8 indexing levels, row-major from northwest',
  missing: 255, missing_csv: '99999.0', valid_cells: 64079, missing_cells: 721,
  limitations: 'Fixed month independent of selected UTC. Missing cells are unknown. Period and scene supplied by the mirror. No direct byte comparison to the retired NASA service, sampling counts or per-cell uncertainty.',
};

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function extract(raw) {
  assert.equal(sha(raw), metadata.mirror_sha256, 'Cloud source digest changed');
  const rows = raw.toString('utf8').trimEnd().split('\n');
  assert.equal(rows.length, metadata.height);
  const values = rows.flatMap(row => {
    const cols = row.split(',');
    assert.equal(cols.length, metadata.width);
    return cols.map(x => {
      if (x === metadata.missing_csv) return null;
      assert.ok(x && +x >= 0 && +x <= 1);
      return +x;
    });
  });
  const levels = [...new Set(values.filter(x => x !== null))].sort((a,b) => a - b);
  assert.equal(levels.length, metadata.missing);
  const lookup = new Map(levels.map((v, i) => [v, i]));
  const bytes = Buffer.from(values.map(x => x === null ? metadata.missing : lookup.get(x)));
  assert.equal(values.filter(x => x === null).length, metadata.missing_cells);
  return { ...metadata, levels, values: bytes.toString('base64') };
}

// The entire original CSV can be rebuilt and hashed without network access.
function restore(dataset) {
  const values = Buffer.from(dataset.values, 'base64');
  const tokens = dataset.levels.map(x => Number.isInteger(x) ? x.toFixed(1) : String(x));
  tokens.push(dataset.missing_csv);
  const rows = [];
  for (let k = 0; k < values.length; k += dataset.width) {
    rows.push(Array.from(values.subarray(k, k + dataset.width), i => tokens[i]).join(','));
  }
  const bytes = Buffer.from(rows.join('\n') + '\n');
  assert.equal(sha(bytes), metadata.mirror_sha256, 'Reconstructed cloud CSV digest mismatch');
  return bytes;
}

if (require.main === module) {
  const [, , path] = process.argv;
  if (!path) throw Error('Provide the reviewed CSV path or use --restore');
  if (path === '--restore') {
    process.stdout.write(restore(require('../data/clouds.json')));
  } else {
    const result = extract(readFileSync(path));
    restore(result);
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  }
}
module.exports = { extract, restore };
