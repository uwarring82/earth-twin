'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const dem = require('../data/dem.json');
const { station } = require('../data/observations.json');
const globalGrid = require('../src/terrain.js').create(require('../data/terrain.json'));
const bytes = Buffer.from(dem.values, 'base64');
const post = (r,c) => bytes.readInt16LE(2 * (r * dem.width + c));

test('SRTM archive, tile and all cropped samples have pinned identities', () => {
  assert.equal(dem.mirror_sha256, '6e3ad281e369a3abd1a37fab1bda1d35a6f8a8dd72ddc4e6aa354749e8a7f34c');
  assert.equal(dem.tile_sha256, 'ccdcf6fd098588a7d6fb6713d22a796aa4a93368ddbc287fd95edcdac3c26459');
  assert.equal(dem.grid_sha256, 'fe25ffb1493f352bb60d2a68792d7c2923d08db4431c88898108599ed44d4f0d');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), dem.grid_sha256);
  assert.deepEqual([dem.width,dem.height,bytes.length], [397,265,210410]);
  assert.deepEqual([dem.horizontal,dem.vertical,dem.units,dem.nodata], ['WGS 84','EGM96','m',-32768]);
  let missing = 0, low = Infinity, high = -Infinity;
  for (let r = 0; r < dem.height; ++r) {
    for (let c = 0; c < dem.width; ++c) {
      const z = post(r,c);
      if (z === dem.nodata) missing++;
      else { low = Math.min(low,z); high = Math.max(high,z); }
    }
  }
  assert.deepEqual([low,high,missing], [2276,4269,0]);
  assert.deepEqual([dem.min,dem.max,dem.missing], [low,high,missing]);
});

test('SRTM shared post, NOAA header and coordinate sensitivity remain distinct', () => {
  assert.deepEqual([dem.north,dem.west,dem.stepArcsec], [37.9,-105.98,6]);
  const position = (r,c) => [
    (dem.north * 3600 - r * dem.stepArcsec) / 3600,
    (dem.west * 3600 + c * dem.stepArcsec) / 3600
  ];
  assert.deepEqual(position(264,396), [37.46,-105.32]);
  assert.deepEqual(position(120,36), [station.lat,station.lon]);
  const coarse = globalGrid.cell(station.lat,station.lon);
  assert.deepEqual(position(90,138), [coarse.lat,coarse.lon]);
  assert.deepEqual([coarse.height,post(90,138),post(120,36),station.elevationM], [2298,2303,2308,2317]);
  const square = [];
  for (let r = 117; r <= 123; ++r) for (let c = 33; c <= 39; ++c) square.push(post(r,c));
  assert.deepEqual([square.length, Math.min(...square), Math.max(...square)], [49,2307,2317]);
});

test('synthetic HGT fixture detects a flipped axis, half-cell shift, void loss or byte swap', () => {
  execFileSync('python3', ['-c', `
from scripts import acquire_dem as dem
from base64 import b64decode
from io import BytesIO
from struct import pack_into, unpack_from
from zipfile import ZipFile, ZIP_DEFLATED

tile = bytearray(bytes.fromhex('0898') * 3601**2)
for lat, lon, level in [(37.90,-105.98,2100), (37.46,-105.32,4100),
                        (37.70,-105.92,2317), (37.75,-105.75,-32768)]:
    j, i = round((38-lat)*3600), round((106+lon)*3600)
    pack_into('>h', tile, (3601*j+i)*2, level)
buf = BytesIO()
with ZipFile(buf, 'w', compression=ZIP_DEFLATED) as z:
    z.writestr('N37W106.hgt', tile)
raw = buf.getvalue()
dem.ZIP_SIZE = len(raw)
out = dem.extract(raw)
grid = b64decode(out['values'])
def check(condition):
    if not condition:
        raise ValueError('synthetic HGT mismatch')
check((out['min'], out['max'], out['missing']) == (2100, 4100, 1))
for r,c,value in [(0,0,2100),(264,396,4100),(120,36,2317),(90,138,-32768),(90,139,2200)]:
    check(unpack_from('<h', grid, (r*397+c)*2)[0] == value)
try:
    dem.extract(raw[:-1])
except ValueError:
    pass
else:
    raise ValueError('truncated archive accepted')
`], { cwd: path.join(__dirname, '..') });
});
