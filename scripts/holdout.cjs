'use strict';
// ET-CM-2 reuses the unchanged ET-CM-1 estimator, forecast and scoring functions.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {predictDay,evaluate,transport,aggregate}=require('./motion.cjs');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const dates=Array.from({length:12},(_,i)=>'2024-'+String(i+1).padStart(2,'0')+'-08');
const file=path=>join(__dirname,'..',path);
const read=path=>fs.readFileSync(file(path));
const frozen=['docs/cloud-protocol.md','docs/cloud-protocol-2.md','scripts/motion.cjs','scripts/motion_acquire.py',
  'scripts/acquire_clouds.py','data/sky.json','scripts/holdout.cjs','scripts/holdout_acquire.py'];
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
function partition(phase){
  const grid=JSON.parse(read('data/sky.json')),raw=read('data/motion-'+phase+'.json'),obj=JSON.parse(raw);
  assert.equal(obj.id,'et-cm2-'+phase);
  assert.equal(obj.anchorSHA256,sha(read('data/sky.json')));
  for(const field of ['product','doi','west','east','south','north','width','height','sourceProjection','sourceFlags','codes'])
    assert.deepEqual(obj[field],grid[field]);
  assert.deepEqual([...obj.days,...obj.exclusions].map(d=>d.date).sort(),dates);
  for(const x of obj.exclusions)assert(x.reason.startsWith('Missing GOES-16 CONUS Mode 6 scan for '+x.date));
  for(const {date,frames} of obj.days){
    assert.deepEqual(frames.map(f=>f.nominal),phase==='inputs'?['15:30','16:00']:['16:30','17:00']);
    for(const f of frames){
      const epoch=Date.parse(date+'T'+f.nominal+':00Z'),start=Date.parse(f.start),end=Date.parse(f.end);
      assert(start>=epoch&&start<epoch+300000&&end>start&&end<epoch+600000);
      assert.equal(f.mask.length,22528);assert(!/[^019]/.test(f.mask));
      assert.equal(sha(f.mask),f.maskSHA256);assert.match(f.sha256,/^[a-f0-9]{64}$/);
      assert.equal(f.missing,f.mask.split('9').length-1);assert.equal(f.cloudy,f.mask.split('1').length-1);
      assert.equal(Object.values(f.dqfCounts).reduce((a,b)=>a+b,0),22528);
    }
  }
  return {...obj,sha256:sha(raw)};
}
function predict(){
  const inputs=partition('inputs');
  return {id:'et-cm2-predictions',inputSHA256:inputs.sha256,
    registration:Object.fromEntries(frozen.map(f=>[f,sha(read(f))])),
    core:{left:24,top:24,width:128,height:80},days:inputs.days.map(predictDay),exclusions:inputs.exclusions};
}
function verifySeal(){
  const p=predict(),raw=read('data/motion-predictions.json');
  assert(encode(p).equals(raw),'Forecast seal mismatch');
  assert(p.days.length>=10,'Fewer than 10 input pairs');
  return {...p,sha256:sha(raw)};
}
function pair(forecast,targets){
  const days=[],exclusions=[];
  for(const date of dates){
    const a=forecast.days.find(d=>d.date===date),b=targets.days.find(d=>d.date===date);
    if(!a||!b){
      const reason=[...forecast.exclusions,...targets.exclusions].filter(d=>d.date===date).map(d=>d.reason).join(' / ');
      assert(reason);exclusions.push({date,reason});continue;
    }
    const {fit,originStart,persistence}=a;
    const leads=a.leads.map(({minutes,mask},j)=>{
      const f=b.frames[j],leadSeconds=(Date.parse(f.start)-Date.parse(originStart))/1000;
      assert(Math.abs(leadSeconds-60*minutes)<300);
      return {minutes,leadSeconds,...evaluate(mask,persistence,transport(f.mask,0,0))};
    });
    days.push({date,dx:fit.dx,dy:fit.dy,boundary:fit.boundary,leads});
  }
  assert(days.length>=10,'Fewer than 10 complete dates. Withhold scores.');
  return {id:'et-cm2-scores',sealSHA256:forecast.sha256,targetSHA256:targets.sha256,primaryMinutes:60,
    days,exclusions,summary:[aggregate(days,0),aggregate(days,1)]};
}
function score(){return pair(verifySeal(),partition('targets'));}
module.exports={dates,predict,verifySeal,pair,score};
if(require.main===module){
  const arg=process.argv[2];assert.equal(process.argv.length,3);
  if(arg==='verify-seal')console.log('Reproduced seal',verifySeal().sha256);
  else{
    assert(['predict','score','verify'].includes(arg));
    const filename=arg==='predict'?'motion-predictions.json':'motion-scores.json';
    const out=arg==='predict'?predict():score(),bytes=encode(out);
    if(arg==='verify')assert(bytes.equals(read('data/'+filename)),'Different score file');
    else fs.writeFileSync(file('data/'+filename),bytes,{flag:'wx'});
    console.log(filename,sha(bytes),out.days.length,'dates');if(out.summary)console.log(JSON.stringify(out.summary));
  }
}
