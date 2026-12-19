'use strict';
// ET-CM-4 design checks. All scenes are generated in memory.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {dates,hours,slots,median,pair}=require('../scripts/replication.cjs');
const {predictDay,evaluate}=require('../scripts/spatial.cjs');
const {transport}=require('../scripts/motion.cjs');
const N=128*80,clear='0'.repeat(N),cloud='1'.repeat(N),full='0'.repeat(176*128);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' differs from '+y);
const pad=n=>String(n).padStart(2,'0');
const calendar=Array.from({length:12},(_,i)=>['03','10','17','24'].map(d=>'2022-'+pad(i+1)+'-'+d)).flat();

test('ET-CM-4 runs the unchanged ET-CM-3 predictors and paired scoring kernel',()=>{
  // Original published source tree 7fa8c6f, independent of any observation.
  for(const [name,sha] of Object.entries({
    'motion.cjs':'df73965e2da0e71df19626cac0da19ccd45d6c3af30496af135d896e32d68754',
    'spatial.cjs':'f7db82dca2e36fb251d2b247a215d59addd5f92b16d59bf40b7c3c766ad04a42'
  })){
    const bytes=readFileSync(require.resolve('../scripts/'+name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
  }
  const input={date:calendar[0],frames:[{mask:full},{mask:full}]};
  const once=predictDay(input);
  assert.deepEqual(predictDay(input),once);
  for(const l of once.leads){
    assert.equal(l.spatial,clear);assert.equal(l.mask,clear);
    assert.equal(evaluate(l.spatial,l.mask,once.persistence,transport(full,0,0)).spatialLoss,0);
  }
});

test('ET-CM-4 calendar has 48 dates and disjoint nominal scan prefixes for four UTC origins',()=>{
  assert.deepEqual(dates,calendar);
  assert.deepEqual(hours,[4,10,16,22]);
  const prefixes=new Set();
  for(const h of hours){
    assert.deepEqual(slots(h,'inputs'),[pad(h-1)+':30',pad(h)+':00']);
    assert.deepEqual(slots(h,'targets'),[pad(h)+':30',pad(h+1)+':00']);
    for(const phase of ['inputs','targets'])for(const slot of slots(h,phase)){
      const prefix=slot.slice(0,4);
      assert(!prefixes.has(prefix));prefixes.add(prefix);
    }
  }
  assert.equal(prefixes.size,16);
});

test('ET-CM-4 medians use numeric order and average the middle pair for even counts',()=>{
  assert.equal(median([-12,2,-1,16,10]),2);
  assert.equal(median([100,-12,1,7,10,-3]),4);
  assert.equal(median([-5,-2,2,7]),0);
});

function fixture(){
  const predictions=[],targets=[];
  for(const hour of [4,10,16,22])for(const half of [1,2]){
    const p={hour,half,days:[],exclusions:[]},t={hour,half,days:[],exclusions:[]};
    for(let i=24*(half-1);i<24*half;i++){
      const date=calendar[i],time=s=>date+'T'+s+':17.2Z';
      const absent=(obj,s)=>obj.exclusions.push({date,reason:'Missing GOES-16 CONUS Mode 6 scan for '+date+' '+s+':00+00:00'});
      // 12 distinct incomplete dates, with both partitions absent on the first.
      if(i<6&&hour===4)absent(p,'03:30');
      else p.days.push({
        date,originStart:time(pad(hour)+':00'),persistence:clear,
        fit:{dx:0,dy:0,boundary:false},nodes:[],
        leads:[
          {minutes:30,spatial:clear,mask:clear},
          // 04 UTC always loses despite having 5% less support. Rigid loses at
          // 10 and 16 UTC on the first twelve admitted dates only.
          {minutes:60,spatial:hour===4?'9'.repeat(512)+cloud.slice(512):clear,
            mask:i<24&&(hour===10||hour===16)?cloud:clear}
        ]
      });
      if((i===0||i>=6&&i<12)&&hour===22)absent(t,'23:00');
      else t.days.push({date,frames:[pad(hour)+':30',pad(hour+1)+':00'].map(nominal=>({
        nominal,start:time(nominal),mask:full
      }))});
    }
    predictions.push(p);targets.push(t);
  }
  return {predictions,targets};
}

test('ET-CM-4 balances hours and dates, counts day-level signs and preserves both gaps',()=>{
  const {predictions,targets}=fixture();
  const r=pair(predictions,targets);
  assert.deepEqual(r.days.map(d=>d.date),calendar.slice(12));
  assert.deepEqual(r.exclusions.map(d=>d.date),calendar.slice(0,12));
  assert.deepEqual(r.exclusions[0].gaps.map(g=>g.hour).sort((a,b)=>a-b),[4,22]);
  for(const d of r.days){
    assert.deepEqual(d.origins.map(o=>o.hour),hours);
    for(const o of d.origins)assert.deepEqual(o.leads.map(l=>l.leadSeconds),[1800,3600]);
    assert.deepEqual(d.leads.map(l=>l.minutes),[30,60]);
    assert.equal(d.leads[1].possible,4*N);
    assert.equal(d.leads[1].valid,4*N-512);
    near(d.leads[1].spatialLoss,.25);
    near(d.leads[1].vsPersistence.deltaPP,25);
  }
  const [short,long]=r.summary;
  assert.equal(short.vsRigid.ties,36);assert.equal(short.vsPersistence.ties,36);
  assert.equal(short.valid,36*4*N);
  assert.equal(long.days,36);assert.equal(long.valid,36*(4*N-512));assert.equal(long.possible,36*4*N);
  near(long.spatialLoss,.25);near(long.rigidLoss,1/6);near(long.persistenceLoss,0);
  const c=long.vsRigid;
  near(c.deltaPP,25/3);near(c.medianPP,25);near(c.corrected,1/6);near(c.spoiled,.25);
  assert.deepEqual([c.wins,c.ties,c.losses],[12,0,24]);
  assert.equal(long.vsPersistence.losses,36);
  assert.deepEqual(r.hourly.map(h=>h.hour),hours);
  for(const [i,h] of r.hourly.entries()){
    const s=h.summary[1];
    assert.equal(s.days,36);assert.equal(s.possible,36*N);
    assert.equal(s.valid,36*(i===0?N-512:N));
    near(s.vsRigid.deltaPP,[100,-100/3,-100/3,0][i]);
    near(s.vsRigid.medianPP,i===0?100:0);
  }
});

test('ET-CM-4 withholds scores below 36 dates, on insufficient common support or wrong lead',()=>{
  const {predictions,targets}=fixture();
  const p=predictions.find(b=>b.hour===4&&b.half===1);
  const row=p.days.find(d=>d.date===calendar[12]);
  // One extra missing cell in any forecast must not be handled by dropping the date.
  row.leads[1].mask=clear.slice(0,-1)+'9';
  assert.throws(()=>pair(predictions,targets));
  row.leads[1].mask=clear;
  const start=row.originStart;
  row.originStart=calendar[12]+'T03:01:00Z';
  assert.throws(()=>pair(predictions,targets));
  row.originStart=start;
  p.days.splice(p.days.indexOf(row),1);
  p.exclusions.push({date:row.date,reason:'Missing GOES-16 CONUS Mode 6 scan for '+row.date+' 03:30:00+00:00'});
  assert.throws(()=>pair(predictions,targets));
});

test('ET-CM-4 reproduces ET-CM-3 joint scores at both leads on a moving synthetic scene',()=>{
  const {predictions,targets}=fixture();
  const p=predictions.find(b=>b.hour===22&&b.half===2);
  const t=targets.find(b=>b.hour===22&&b.half===2);
  const date=calendar.at(-1),start=stamp=>date+'T'+stamp+':21.4Z';
  // A deterministic texture drifts east in the northern half and west in the south.
  const scene=k=>Array.from({length:176*128},(_,i)=>{
    const y=Math.floor(i/176),x=i%176-k*(y<64?4:-2);
    return Math.sin(x*.67+y*.18)+Math.cos(y*.25-x*.4)>.12?'1':'0';
  }).join('');
  const pred=predictDay({date,frames:[{mask:scene(0),start:start('21:30')},{mask:scene(1),start:start('22:00')}]});
  const truth={date,frames:[{mask:scene(2),start:start('22:30')},{mask:scene(3),start:start('23:00')}]};
  p.days[p.days.length-1]=pred;t.days[t.days.length-1]=truth;
  const scored=pair(predictions,targets).days.at(-1).origins.at(-1);
  assert.equal(scored.hour,22);
  for(const [j,l] of pred.leads.entries()){
    const expected=evaluate(l.spatial,l.mask,pred.persistence,transport(truth.frames[j].mask,0,0));
    const actual=scored.leads[j];
    assert.equal(actual.minutes,l.minutes);
    assert.equal(actual.leadSeconds,l.minutes*60);
    for(const k of Object.keys(expected))assert.deepEqual(actual[k],expected[k]);
  }
});
