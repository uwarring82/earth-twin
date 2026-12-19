'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const old=require('../scripts/replication.cjs');
const study=require('../scripts/multihour.cjs');
test('ET-CM-6 uses separate dates in the anchor year and keeps exact UTC, aggregation and median functions',()=>{
  assert.deepEqual(study.dates,old.dates.map(d=>d.replace('2022','2024')));
  for(const key of ['hours','slots','daily','aggregate','median'])assert.equal(study[key],old[key]);
});
test('ET-CM-6 rejects every partial grid as evidence for empty-scene exclusion',()=>{
  const date='2024-04-10',times=study.slots(4,'targets');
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

test('ET-CM-6 preserves ET-CM-5 logic and avoids all previous 2024 calendars',()=>{
  const read=p=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',p),'utf8');
  for(const file of ['scripts/repeat.cjs','scripts/repeat_acquire.py','tests/repeat_reference.py','tests/repeat_slots.py']){
    const expected=read(file).replaceAll('2021','2024').replaceAll('cm5','cm6')
      .replaceAll('ET-CM-5','ET-CM-6').replaceAll('repeat','multihour')
      .replace('...previous.frozen',"...require('./repeat.cjs').frozen");
    assert.equal(read(file.replace('repeat','multihour')),expected);
  }
  assert.equal(new Set(study.dates).size,48);
  for(const d of study.dates)assert(!/-(01|08|15)$/.test(d));
});
