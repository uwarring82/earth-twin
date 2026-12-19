'use strict';
// ET-CM-1. Dependency-free, deterministic prediction and paired evaluation.
// Never read the verification partition in the predict or verify-seal paths.
const fs=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const root=join(__dirname,'..'),read=name=>fs.readFileSync(join(root,name));
const W=176,H=128,R=12,C=2*R,N=(W-2*C)*(H-2*C),FIT=(W-2*R)*(H-2*R);
const dates=Array.from({length:12},(_,i)=>'2024-'+String(i+1).padStart(2,'0')+'-15');
const frozen=['docs/cloud-protocol.md','scripts/motion.cjs','scripts/motion_acquire.py','scripts/acquire_clouds.py','data/sky.json'];
function checkGrid(mask,size){
  assert.equal(typeof mask,'string');assert.equal(mask.length,size);assert(!/[^019]/.test(mask));
}
function validate(obj,phase){
  const grid=JSON.parse(read('data/sky.json'));
  assert.equal(obj.id,'et-cm1-'+phase);
  assert.equal(obj.anchorSHA256,sha(read('data/sky.json')));
  for(const key of ['product','doi','west','east','south','north','width','height','sourceProjection','sourceFlags','codes'])
    assert.deepEqual(obj[key],grid[key]);
  assert.deepEqual(obj.days.map(d=>d.date),dates);
  const slots=phase==='inputs'?['15:30','16:00']:['16:30','17:00'];
  for(const {date,frames} of obj.days){
    assert.deepEqual(frames.map(f=>f.nominal),slots);
    for(const f of frames){
      const epoch=Date.parse(date+'T'+f.nominal+':00Z'),start=Date.parse(f.start),end=Date.parse(f.end);
      assert(start>=epoch&&start<epoch+300000&&end>start&&end<epoch+600000);
      checkGrid(f.mask,W*H);
      assert.equal(sha(f.mask),f.maskSHA256);
      assert.match(f.sha256,/^[a-f0-9]{64}$/);
      assert.equal(f.missing,f.mask.split('9').length-1);
      assert.equal(f.cloudy,f.mask.split('1').length-1);
      assert.equal(Object.values(f.dqfCounts).reduce((a,b)=>a+b,0),W*H);
    }
  }
  return obj;
}
function prefer(a,b){
  if(!b)return true;
  // Integer products avoid rounding ties, even when valid counts differ.
  const diff=a.errors*b.valid-b.errors*a.valid;
  return (diff||a.dx**2+a.dy**2-b.dx**2-b.dy**2||a.dy-b.dy||a.dx-b.dx)<0;
}
function estimate(previous,origin){
  checkGrid(previous,W*H);checkGrid(origin,W*H);
  const A=Buffer.from(previous),B=Buffer.from(origin);
  let best=null,eligible=0;
  for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){
    const offset=dy*W+dx;
    let valid=0,errors=0;
    for(let y=R;y<H-R;y++)for(let i=y*W+R;i<(y+1)*W-R;i++){
      const a=A[i-offset],b=B[i];
      if(a===57||b===57)continue;
      valid++;if(a!==b)errors++;
    }
    if(valid*100<95*FIT)continue;
    eligible++;
    const fit={dx,dy,errors,valid};
    if(prefer(fit,best))best=fit;
  }
  if(!best)throw Error('Insufficient previous/origin overlap');
  return {...best,eligible,boundary:Math.max(Math.abs(best.dx),Math.abs(best.dy))===R};
}
function transport(origin,dx,dy){
  checkGrid(origin,W*H);
  assert([dx,dy].every(a=>Number.isInteger(a)&&Math.abs(a)<=C));
  let out='';
  for(let y=C;y<H-C;y++)out+=origin.slice((y-dy)*W+C-dx,(y-dy)*W+W-C-dx);
  assert.equal(out.length,N);
  return out;
}
function predictDay({date,frames:[a,b]}){
  const fit=estimate(a.mask,b.mask);
  return {date,originStart:b.start,inputHashes:[a.maskSHA256,b.maskSHA256],fit,
    persistence:transport(b.mask,0,0),leads:[1,2].map(k=>({minutes:k*30,mask:transport(b.mask,k*fit.dx,k*fit.dy)}))};
}
function predict(){
  const raw=read('data/motion-inputs.json'),inputs=validate(JSON.parse(raw),'inputs');
  return {id:'et-cm1-predictions',inputSHA256:sha(raw),registration:Object.fromEntries(frozen.map(f=>[f,sha(read(f))])),
    core:{left:C,top:C,width:W-2*C,height:H-2*C},days:inputs.days.map(predictDay)};
}
function evaluate(m,p,t){
  for(const v of [m,p,t])checkGrid(v,N);
  let valid=0,weight=0,fix=0,harm=0,both=0,cloudy=0;
  for(let r=0;r<H-2*C;r++){
    const w=Math.cos((39-(r+C+.5)/32)*Math.PI/180);
    let count=0,fixed=0,spoiled=0,wrong=0,cloud=0;
    for(let i=r*(W-2*C);i<(r+1)*(W-2*C);i++){
      if(m[i]==='9'||p[i]==='9'||t[i]==='9')continue;
      count++;
      if(t[i]==='1')cloud++;
      if(p[i]!==t[i]){if(m[i]===t[i])fixed++;else wrong++;}
      else if(m[i]!==t[i])spoiled++;
    }
    valid+=count;weight+=w*count;fix+=w*fixed;harm+=w*spoiled;both+=w*wrong;cloudy+=w*cloud;
  }
  if(valid*100<95*N)throw Error('Insufficient joint verification support');
  return {valid,missing:N-valid,weight,cloudyFraction:cloudy/weight,motionLoss:(both+harm)/weight,
    persistenceLoss:(both+fix)/weight,corrected:fix/weight,spoiled:harm/weight,deltaPP:100*(harm-fix)/weight};
}
function aggregate(days,j){
  const a=days.map(d=>d.leads[j]);
  const avg=key=>a.reduce((s,d)=>s+d[key],0)/a.length;
  const n=key=>a.filter(d=>key(d.deltaPP)).length;
  return {minutes:a[0].minutes,days:a.length,valid:a.reduce((s,d)=>s+d.valid,0),possible:N*a.length,
    motionLoss:avg('motionLoss'),persistenceLoss:avg('persistenceLoss'),deltaPP:avg('deltaPP'),
    corrected:avg('corrected'),spoiled:avg('spoiled'),
    wins:n(v=>v< -1e-10),ties:n(v=>Math.abs(v)<=1e-10),losses:n(v=>v>1e-10)};
}
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
function verifySeal(){
  const projected=predict(),sealed=read('data/motion-predictions.json');
  assert(encode(projected).equals(sealed),'The forecast commitment differs');
  return {projected,sealSHA256:sha(sealed)};
}
function score(){
  const {projected,sealSHA256}=verifySeal();
  const raw=read('data/motion-targets.json'),targets=validate(JSON.parse(raw),'targets');
  const days=projected.days.map(({date,fit,originStart,persistence,leads},i)=>{
    const actual=targets.days[i];assert.equal(actual.date,date);
    return {date,dx:fit.dx,dy:fit.dy,boundary:fit.boundary,leads:leads.map(({minutes,mask},j)=>{
      const f=actual.frames[j],leadSeconds=(Date.parse(f.start)-Date.parse(originStart))/1000;
      assert(Math.abs(leadSeconds-60*minutes)<300);
      return {minutes,leadSeconds,...evaluate(mask,persistence,transport(f.mask,0,0))};
    })};
  });
  return {id:'et-cm1-scores',sealSHA256,targetSHA256:sha(raw),primaryMinutes:60,days,
    summary:[aggregate(days,0),aggregate(days,1)]};
}
module.exports={estimate,prefer,transport,predictDay,evaluate,aggregate,predict,verifySeal,score,N,FIT};
if(require.main===module){
  const arg=process.argv[2];assert.equal(process.argv.length,3);
  if(arg==='verify-seal')console.log('Reproduced seal',verifySeal().sealSHA256);
  else{
    assert(['predict','score','verify'].includes(arg));
    const filename=arg==='predict'?'motion-predictions.json':'motion-scores.json';
    const out=arg==='predict'?predict():score(),bytes=encode(out);
    if(arg==='verify')assert(bytes.equals(read('data/'+filename)),'Different score file');
    else fs.writeFileSync(join(root,'data',filename),bytes,{flag:'wx'});
    console.log(filename,sha(bytes));if(out.summary)console.log(JSON.stringify(out.summary));
  }
}
