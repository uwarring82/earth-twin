'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const old=require('../scripts/replication.cjs');
const study=require('../scripts/balanced.cjs');
test('ET-CM-7 uses disjoint dates and keeps exact UTC, aggregation and median functions',()=>{
  assert.deepEqual(study.dates,old.dates.map(d=>d.replace('2022','2023')));
  for(const key of ['hours','slots','daily','aggregate','median'])assert.equal(study[key],old[key]);
});
test('ET-CM-7 requires zero missing cells on the full extracted grid',()=>{
  const date='2023-04-10',times=study.slots(4,'targets');
  const item=mask=>({date,reason:'Incomplete GOES-16 CONUS Mode 6 scan for '+date+' 05:00:00+00:00',
    frame:{nominal:'05:00',mask,maskSHA256:createHash('sha256').update(mask).digest('hex'),
      missing:mask.split('9').length-1,cloudy:0,dqfCounts:{'-1':22528},sha256:'f'.repeat(64),
      start:date+'T05:01:00Z',end:date+'T05:04:00Z'}});
  const empty='9'.repeat(22528);
  study.checkExclusion(item(empty),times);
  study.checkExclusion(item('0'+empty.slice(1)),times);
  study.checkExclusion(item('0'.repeat(22527)+'9'),times);
  assert.throws(()=>study.checkExclusion(item('0'.repeat(22528)),times));
  assert.throws(()=>study.checkExclusion(item(empty),study.slots(4,'inputs')));
  assert.throws(()=>study.checkExclusion({date,reason:item(empty).reason},times));
});

test('ET-CM-7 retains the ET-CM-6 forecast and scoring functions and never uses an ET-CM-3 date',()=>{
  const prior=require('../scripts/multihour.cjs');
  for(const name of ['predict','pair','score','aggregate','daily','median'])
    assert.equal(String(study[name]),String(prior[name]).replaceAll('cm6','cm7'));
  const earlier=require('../scripts/spatial.cjs').dates;
  assert.equal(earlier.length,24);
  assert.equal(new Set(study.dates).size,48);
  for(const date of study.dates)assert(!earlier.includes(date));
});
