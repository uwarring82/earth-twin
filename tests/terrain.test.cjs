'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { create } = require('../src/terrain.js');
const dataset = require('../data/terrain.json');
const terrain = create(dataset);

test('ETOPO1 signed elevations reproduce all 259,200 registered cells', () => {
  const b = Buffer.from(dataset.values, 'base64');
  assert.equal(b.length, 2 * 720 * 360);
  assert.equal(dataset.grid_sha256, '3b786a51ce6b863eaa410059fe4eb1d93a8f4bd2dfd7f20ddbd0924949e7b45e');
  assert.equal(createHash('sha256').update(b).digest('hex'), dataset.grid_sha256);
  let negative = 0, zero = 0, positive = 0, lo = Infinity, hi = -Infinity;
  for (let j = 0; j < 360; j++) {
    for (let i = 0; i < 720; i++) {
      const lat = 89.75 - j / 2, lon = -179.75 + i / 2;
      const z = b.readInt16LE(2 * (j * 720 + i));
      assert.equal(terrain.sample(lat, lon), z);
      assert.equal(terrain.smooth(lat, lon), z);
      lo = Math.min(lo,z); hi = Math.max(hi,z);
      if (z < 0) negative++;
      else if (z > 0) positive++;
      else zero++;
    }
  }
  assert.deepEqual([lo,hi,negative,zero,positive], [-10471,6147,171158,98,87944]);
  assert.deepEqual([dataset.min_m,dataset.max_m], [lo,hi]);
});

test('source grid registration resolves extrema and separates cell and site heights', () => {
  assert.equal(terrain.sample(35.75,78.75),6147);
  assert.equal(terrain.sample(-23.25,-174.75),-10471);
  assert.equal(terrain.sample(89.75,179.75),-4180);
  assert.equal(terrain.sample(-89.75,-179.75),2776);
  assert.deepEqual(terrain.cell(37.70,-105.92), {lat:37.75,lon:-105.75,height:2298});
  assert.deepEqual(terrain.cell(48,7.85), {lat:47.75,lon:7.75,height:632});
  assert.ok(Math.abs(terrain.smooth(37.70,-105.92)-2330.204)<1e-8);
  assert.equal(terrain.smooth(37.5,-106), (2298+2362+2642+2312)/4);
});

test('longitude seam wraps, ties resolve east and south, polar fringe clamps', () => {
  assert.deepEqual(terrain.cell(0,-180),{lat:-0.25,lon:-179.75,height:-5621});
  assert.deepEqual(terrain.cell(0,180),terrain.cell(0,-180));
  assert.equal(terrain.sample(0,179.99999),-5396);
  assert.equal(terrain.smooth(0,-180),(-5621-5396-5058-5230)/4);
  assert.equal(terrain.smooth(0,180),terrain.smooth(0,-180));
  assert.equal(terrain.smooth(89.99,13),terrain.smooth(89.75,13));
  assert.equal(terrain.smooth(-89.99,13),terrain.smooth(-89.75,13));
});

test('unsupported coordinates, damaged grids and unrecognized encodings fail closed', () => {
  for (const [lat,lon] of [[90,0],[-90,0],[92,0],[0,181],[0,-181],[NaN,0],[0,Infinity],[0,null],['3',1]]) {
    for (const lookup of [terrain.cell,terrain.sample,terrain.smooth]) assert.equal(lookup(lat,lon),null);
  }
  for (const change of [{units:'km'},{width:721},{height:361},{step_deg:1},
    {encoding:'big-endian'},{values:dataset.values.slice(4)},{values:'/38A'+dataset.values.slice(4)}]) {
    assert.throws(()=>create({...dataset,...change}),RangeError);
  }
});
