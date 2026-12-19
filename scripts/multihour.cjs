'use strict';
// ET-CM-6. Fresh calendar with a specific rule for an entirely empty frame.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const spatial=require('./spatial.cjs');
const {transport}=require('./motion.cjs');
const previous=require('./replication.cjs');
const {hours,slots,median,daily,aggregate}=previous;
const frozen=[...require('./repeat.cjs').frozen,'docs/multihour-protocol.md','scripts/multihour.cjs',
  'scripts/multihour_acquire.py','tests/multihour-design.test.cjs',
  'tests/multihour_reference.py','tests/multihour_slots.py'];
const pad=n=>String(n).padStart(2,'0');
const dates=Array.from({length:12},(_,i)=>[3,10,17,24].map(d=>'2024-'+pad(i+1)+'-'+pad(d))).flat();
const halves=[1,2],minDays=36;
const parts=hours.flatMap(hour=>halves.map(half=>({hour,half})));
const file=path=>join(__dirname,'..',path);
const read=path=>fs.readFileSync(file(path));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const encode=data=>Buffer.from(JSON.stringify(data,null,2)+'\n');
const folder='data/multihour/';
const name=(phase,h,half)=>folder+phase+'-'+pad(h)+'-'+half+'.json';
function write(path,data){
  const bytes=encode(data);
  fs.writeFileSync(file(path),bytes,{flag:'wx'});
  console.log(sha(bytes),path);
}
function calendar(obj,hour,half){
  assert.equal(obj.hour,hour);assert.equal(obj.half,half);
  const all=[...obj.days,...obj.exclusions].map(d=>d.date).sort();
  assert.deepEqual(all,dates.slice(24*(half-1),24*half));
  assert.deepEqual(obj.days.map(d=>d.date),obj.days.map(d=>d.date).sort());
}
function partition(phase,hour,half){
  const grid=JSON.parse(read('data/sky.json')),raw=read(name(phase,hour,half)),obj=JSON.parse(raw);
  assert.equal(obj.id,'et-cm6-'+phase);
  assert.equal(obj.anchorSHA256,sha(read('data/sky.json')));
  calendar(obj,hour,half);
  for(const field of ['product','doi','west','east','south','north','width','height','sourceProjection','sourceFlags','codes'])
    assert.deepEqual(obj[field],grid[field]);
  const times=slots(hour,phase);
  for(const x of obj.exclusions)checkExclusion(x,times);
  for(const {date,frames} of obj.days){
    assert.deepEqual(frames.map(f=>f.nominal),times);
    for(const f of frames)checkFrame(f,date,false);
  }
  return {...obj,sha256:sha(raw)};
}
function checkFrame(f,date,empty){
  const epoch=Date.parse(date+'T'+f.nominal+':00Z'),start=Date.parse(f.start),end=Date.parse(f.end);
  assert(start>=epoch&&start<epoch+300000&&end>start&&end<epoch+600000);
  assert.equal(f.mask.length,22528);assert(!/[^019]/.test(f.mask));
  assert.equal(sha(f.mask),f.maskSHA256);assert.match(f.sha256,/^[a-f0-9]{64}$/);
  assert.equal(f.missing,f.mask.split('9').length-1);assert.equal(f.cloudy,f.mask.split('1').length-1);
  assert.equal(Object.values(f.dqfCounts).reduce((a,b)=>a+b,0),22528);
  assert.equal(f.missing===22528,empty,'Entire-grid absence is the only empty-scan exception');
}
function checkExclusion(x,times){
  if(x.frame){
    assert(times.includes(x.frame.nominal));
    assert.equal(x.reason,'Empty GOES-16 CONUS Mode 6 scan for '+x.date+' '+x.frame.nominal+':00+00:00');
    checkFrame(x.frame,x.date,true);
  }else{
    assert(times.some(s=>x.reason==='Missing GOES-16 CONUS Mode 6 scan for '+x.date+' '+s+':00+00:00'));
  }
}
function predict(hour,half){
  const data=partition('inputs',hour,half);
  return {id:'et-cm6-predictions',hour,half,inputSHA256:data.sha256,core:{left:24,top:24,width:128,height:80},
    days:data.days.map(spatial.predictDay),exclusions:data.exclusions};
}
function digests(paths){return Object.fromEntries(paths.map(path=>[path,sha(read(path))]));}
function manifest(){
  const files=parts.flatMap(({hour,half})=>['inputs','predictions'].map(k=>name(k,hour,half)));
  return {id:'et-cm6-manifest',registration:digests(frozen),files:digests(files)};
}
// The following function never loads the target files, even in a full checkout.
function verifySeal(){
  const raw=read(folder+'manifest.json');
  assert(encode(manifest()).equals(raw),'Registration, input or prediction digest changed');
  const predictions=parts.map(({hour,half})=>{
    const derived=predict(hour,half);
    assert(encode(derived).equals(read(name('predictions',hour,half))),'Forecast does not reproduce');
    return derived;
  });
  const gaps=new Set(predictions.flatMap(p=>p.exclusions.map(e=>e.date)));
  const count=dates.length-gaps.size,n=predictions.reduce((s,p)=>s+p.days.length,0);
  assert(count>=minDays,'Fewer than 36 complete input days. Withhold targets.');
  console.log('Reproduced ET-CM-6 manifest',sha(raw),n,'origins',n*5,'maps',count,'complete input dates');
  return {predictions,manifestSHA256:sha(raw)};
}
function index(shards){
  assert.equal(shards.length,parts.length);
  const records=new Map();
  for(const {hour,half} of parts){
    const block=shards.find(b=>b.hour===hour&&b.half===half);
    assert(block,'Missing partition');calendar(block,hour,half);
    for(const d of block.days)records.set(d.date+'-'+hour,{day:d});
    for(const gap of block.exclusions){
      assert(gap.reason);records.set(gap.date+'-'+hour,{reason:gap.reason});
    }
  }
  return records;
}
function pair(predictions,targets){
  const forecast=index(predictions),truth=index(targets),days=[],exclusions=[];
  for(const date of dates){
    const gaps=[];
    for(const hour of hours)for(const [phase,rows] of [['inputs',forecast],['targets',truth]]){
      const {reason}=rows.get(date+'-'+hour);
      if(reason)gaps.push({hour,phase,reason});
    }
    if(gaps.length){exclusions.push({date,gaps});continue;}
    const origins=hours.map(hour=>{
      const key=date+'-'+hour,p=forecast.get(key).day,t=truth.get(key).day;
      assert.deepEqual(p.leads.map(l=>l.minutes),[30,60]);
      const leads=p.leads.map((l,j)=>{
        const frame=t.frames[j],leadSeconds=(Date.parse(frame.start)-Date.parse(p.originStart))/1000;
        assert(Math.abs(leadSeconds-60*l.minutes)<300);
        const metrics=spatial.evaluate(l.spatial,l.mask,p.persistence,transport(frame.mask,0,0));
        return {minutes:l.minutes,leadSeconds,...metrics};
      });
      return {hour,leads};
    });
    days.push({date,origins,leads:[daily(origins,0),daily(origins,1)]});
  }
  assert(days.length>=minDays,'Fewer than 36 complete dates. Withhold scores.');
  const summary=rows=>[aggregate(rows,0),aggregate(rows,1)];
  return {id:'et-cm6-scores',primaryMinutes:60,primaryComparator:'rigid',days,exclusions,
    summary:summary(days),hourly:hours.map((hour,i)=>({hour,summary:summary(days.map(d=>d.origins[i]))}))};
}
function score(){
  const {predictions,manifestSHA256}=verifySeal();
  const targets=parts.map(({hour,half})=>partition('targets',hour,half));
  const targetSHA256=Object.fromEntries(targets.map(t=>[name('targets',t.hour,t.half),t.sha256]));
  return {...pair(predictions,targets),manifestSHA256,targetSHA256};
}
module.exports={checkExclusion,dates,hours,slots,median,daily,aggregate,pair,predict,verifySeal,score,frozen};
if(require.main===module){
  const [cmd,arg]=process.argv.slice(2);
  assert.equal(process.argv.length,cmd==='predict'?4:3);
  if(cmd==='predict'){
    assert(hours.map(pad).includes(arg));
    for(const half of halves)write(name('predictions',+arg,half),predict(+arg,half));
  }else if(cmd==='seal')write(folder+'manifest.json',manifest());
  else if(cmd==='verify-seal')verifySeal();
  else{
    assert(['score','verify'].includes(cmd));
    const out=score(),dest=folder+'scores.json';
    if(cmd==='score')write(dest,out);
    else assert(encode(out).equals(read(dest)),'Registered results differ');
    console.log('ET-CM-6',out.days.length,'dates, scores SHA-256',sha(encode(out)));
    console.log(JSON.stringify(out.summary));
  }
}
