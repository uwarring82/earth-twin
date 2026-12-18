'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const Clouds = require('../src/clouds.js');
const { extract, restore } = require('../scripts/clouds-import.cjs');
const data = require('../data/clouds.json');
const grid = Clouds.create(data);

test('March MODIS fraction round-trips the exact 381,170-byte NASA NEO mirror', () => {
  const csv = restore(data);
  assert.equal(csv.length, 381170);
  assert.equal(createHash('sha256').update(csv).digest('hex'),
    'a1d3cdf424c710adefb33f674d9945d3c9834427f8a24c965d4f51f44c69a086');
  assert.equal(createHash('sha1').update('blob ' + csv.length + '\0').update(csv).digest('hex'),
    data.mirror_git_blob);
  assert.deepEqual(extract(csv), data);
  csv[0] = 48;
  assert.throws(() => extract(csv), /digest changed/);
});

test('all cloud grid centres recover the CSV, including gaps and zero fractions', () => {
  const rows = restore(data).toString().trimEnd().split('\n');
  let missing = 0, zeros = 0, full = 0, sum = 0, area = 0;
  rows.forEach((s, j) => {
    const lat = 89.5 - j;
    const weight = Math.cos(lat*Math.PI/180);
    s.split(',').forEach((value,i) => {
      const expected = +value === 99999 ? null : +value;
      const lon = i - 179.5;
      assert.equal(grid.sample(lat,lon),expected);
      assert.equal(grid.smooth(lat,lon),expected);
      if (expected === null) { missing++; return; }
      if (expected === 0) zeros++;
      if (expected === 1) full++;
      sum += weight * expected;
      area += weight;
    });
  });
  assert.deepEqual([missing,zeros,full],[721,21,1395]);
  assert.ok(Math.abs(sum/area - 0.7135970337782654) < 1e-11);
});

test('cloud grid preserves mask, antimeridian and south/east ties', () => {
  assert.deepEqual(grid.cell(37.70,-105.92), {lat:37.5,lon:-105.5,fraction:0.421});
  assert.deepEqual(grid.cell(48,7.85), {lat:47.5,lon:7.5,fraction:0.559});
  assert.equal(grid.sample(48.0001,7.85),0.555);
  assert.equal(grid.sample(0,180),0.571);
  assert.equal(grid.sample(0,-180),0.571);
  assert.equal(grid.sample(0,179.99),0.724);
  assert.equal(grid.smooth(0,-180),grid.smooth(0,180));
  assert.equal(grid.sample(22.5,73.5),0);
  assert.equal(grid.sample(76.5,25.5),1);
  assert.equal(grid.sample(89.1,1),null);
  assert.equal(grid.smooth(89.1,1),null);
  assert.equal(grid.smooth(-88.2,179.02),null);
  assert.equal(grid.smooth(-88.2,178.97),0.02);
  assert.equal(grid.cell(-88.2,179.02).fraction,null);
  for (const [lat,lon] of [[90,0],[-90,0],[91,0],[0,181],[null,0],[NaN,1],[0,Infinity]]) {
    for (const f of [grid.sample,grid.cell,grid.smooth]) assert.equal(f(lat,lon),null);
  }
});

test('cloud data reject wrong months, broken coverage, scales or orientation', () => {
  for (const change of [{period:'2016-01'},{values:data.values.slice(1)},{missing_cells:722},
                        {north_centre_deg:-89.5},{west_centre_deg:0.5},{units:'%'},
                        {levels:data.levels.map((v,i)=>i===1?0:v)}]) {
    assert.throws(()=>Clouds.create({...data,...change}),RangeError);
  }
});
