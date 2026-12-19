'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {dates,pair}=require('../scripts/holdout.cjs');
const raw='0'.repeat(22528),core='0'.repeat(10240);
const f={days:dates.map(date=>({date,originStart:date+'T16:01:00Z',fit:{dx:0,dy:0,boundary:false},
  persistence:core,leads:[{minutes:30,mask:core},{minutes:60,mask:core}]})),exclusions:[]};
const t={days:dates.map(date=>({date,frames:[{start:date+'T16:31:00Z',mask:raw},{start:date+'T17:01:00Z',mask:raw}]})),exclusions:[]};
function drop(a,...indices){
  return {days:a.days.filter((_,i)=>!indices.includes(i)),exclusions:indices.map(i=>({date:dates[i],reason:'synthetic gap'}))};
}
test('ET-CM-2 uses twelve dates disjoint from the example and first attempt',()=>{
  assert.equal(new Set(dates).size,12);assert(dates.every(d=>d.endsWith('-08')));
  assert.equal(pair(f,t).summary[1].ties,12);
});
test('ET-CM-2 uses complete pairs at both leads and refuses fewer than ten dates',()=>{
  const result=pair(drop(f,3),drop(t,4));
  for(const s of result.summary){assert.equal(s.days,10);assert.equal(s.valid,102400);}
  assert.deepEqual(result.exclusions.map(e=>e.date),[dates[3],dates[4]]);
  assert.throws(()=>pair(drop(f,0,1),drop(t,3)),/Fewer/);
});
test('ET-CM-2 never treats poor coverage as missing archive keys',()=>{
  const bad=structuredClone(t);bad.days[3].frames[0].mask='9'.repeat(22528);
  assert.throws(()=>pair(f,bad),/Insufficient/);
});
