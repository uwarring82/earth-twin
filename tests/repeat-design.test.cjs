'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const old=require('../scripts/replication.cjs');
const study=require('../scripts/repeat.cjs');
test('ET-CM-5 moves every date a year earlier and keeps exact UTC, aggregation and median functions',()=>{
  assert.deepEqual(study.dates,old.dates.map(d=>d.replace('2022','2021')));
  for(const key of ['hours','slots','daily','aggregate','median'])assert.equal(study[key],old[key]);
});
test('ET-CM-5 rejects every partial grid as evidence for empty-scene exclusion',()=>{
  const date='2021-04-10',times=study.slots(4,'targets');
  const item=mask=>({date,reason:'Empty GOES-16 CONUS Mode 6 scan for '+date+' 05:00:00+00:00',
    frame:{nominal:'05:00',mask,maskSHA256:createHash('sha256').update(mask).digest('hex'),
      missing:mask.split('9').length-1,cloudy:0,dqfCounts:{'-1':22528},sha256:'f'.repeat(64),
      start:date+'T05:01:00Z',end:date+'T05:04:00Z'}});
  const empty='9'.repeat(22528);
  study.checkExclusion(item(empty),times);
  assert.throws(()=>study.checkExclusion(item('0'+empty.slice(1)),times));
  assert.throws(()=>study.checkExclusion(item(empty),study.slots(4,'inputs')));
  assert.throws(()=>study.checkExclusion({date,reason:item(empty).reason},times));
});
