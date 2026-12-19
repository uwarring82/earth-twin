'use strict';
// ET-CM-3. The prediction path never opens the target partition.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const old=require('./motion.cjs');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const dates=Array.from({length:12},(_,i)=>['05','20'].map(d=>'2023-'+String(i+1).padStart(2,'0')+'-'+d)).flat();
const file=path=>join(__dirname,'..',path);
const read=path=>fs.readFileSync(file(path));
const frozen=['docs/spatial-protocol.md','docs/cloud-protocol.md','scripts/motion.cjs',
  'scripts/motion_acquire.py','scripts/acquire_clouds.py','data/sky.json','scripts/spatial.cjs',
  'scripts/spatial_acquire.py','tests/spatial_reference.py','tests/spatial-design.test.cjs','tests/spatial_slots.py'];
const encode=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const W=176,H=128,N=128*80,R=12,MIN_DAYS=20;
function checkMask(s,n){
  assert.equal(typeof s,'string');assert.equal(s.length,n);assert(!/[^019]/.test(s));
}
function partition(phase){
  assert(['inputs','targets'].includes(phase));
  const grid=JSON.parse(read('data/sky.json')),raw=read('data/spatial-'+phase+'.json'),obj=JSON.parse(raw);
  assert.equal(obj.id,'et-cm3-'+phase);
  assert.equal(obj.anchorSHA256,sha(read('data/sky.json')));
  for(const field of ['product','doi','west','east','south','north','width','height','sourceProjection','sourceFlags','codes'])
    assert.deepEqual(obj[field],grid[field]);
  assert.deepEqual([...obj.days,...obj.exclusions].map(d=>d.date).sort(),dates);
  const slots=phase==='inputs'?['15:30','16:00']:['16:30','17:00'];
  for(const x of obj.exclusions)assert(slots.some(s=>x.reason==='Missing GOES-16 CONUS Mode 6 scan for '+x.date+' '+s+':00+00:00'));
  for(const {date,frames} of obj.days){
    assert.deepEqual(frames.map(f=>f.nominal),slots);
    for(const f of frames){
      const epoch=Date.parse(date+'T'+f.nominal+':00Z'),start=Date.parse(f.start),end=Date.parse(f.end);
      assert(start>=epoch&&start<epoch+300000&&end>start&&end<epoch+600000);
      checkMask(f.mask,W*H);
      assert.equal(sha(f.mask),f.maskSHA256);assert.match(f.sha256,/^[a-f0-9]{64}$/);
      assert.equal(f.missing,f.mask.split('9').length-1);assert.equal(f.cloudy,f.mask.split('1').length-1);
      assert.equal(Object.values(f.dqfCounts).reduce((a,b)=>a+b,0),W*H);
    }
  }
  return {...obj,sha256:sha(raw)};
}

// Compare (6400 * errors + distance² * valid) / valid by integer products.
// The largest product is below 2e10. Zero distance favours the rigid solution.
function preferLocal(a,b){
  if(!b)return true;
  const diff=6400*(a.errors*b.valid-b.errors*a.valid)+(a.dist-b.dist)*a.valid*b.valid;
  return (diff||a.dist-b.dist||a.dx**2+a.dy**2-b.dx**2-b.dy**2||a.dy-b.dy||a.dx-b.dx)<0;
}
function localFit(previous,origin,fit){
  checkMask(previous,W*H);checkMask(origin,W*H);
  const A=Buffer.from(previous),B=Buffer.from(origin),nodes=[];
  for(const cy of [32,64,96])for(const cx of [40,72,104,136]){
    let best=null,eligible=0;
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){
      let valid=0,errors=0;
      const offset=dy*W+dx;
      for(let y=cy-20;y<cy+20;y++)for(let i=y*W+cx-20;i<y*W+cx+20;i++){
        const a=A[i-offset],b=B[i];
        if(a===57||b===57)continue;
        valid++;if(a!==b)errors++;
      }
      if(valid<1520)continue;
      eligible++;
      const trial={dx,dy,errors,valid,dist:(dx-fit.dx)**2+(dy-fit.dy)**2};
      if(preferLocal(trial,best))best=trial;
    }
    const {dx,dy}=best??fit;
    nodes.push({cx,cy,dx,dy,errors:best?.errors??null,valid:best?.valid??null,eligible,
      boundary:Math.max(Math.abs(dx),Math.abs(dy))===R,fallback:!best});
  }
  return nodes;
}
function shift(nodes,x,y){
  // Cell centre offsets in half cells, clamped to the node rectangle.
  const u=Math.max(0,Math.min(192,2*x+1-80)),v=Math.max(0,Math.min(128,2*y+1-64));
  const i=Math.min(2,Math.floor(u/64)),j=Math.min(1,Math.floor(v/64));
  const a=u-64*i,b=v-64*j,n=i+4*j;
  function component(key){
    const t=(64-b)*((64-a)*nodes[n][key]+a*nodes[n+1][key])
              +b*((64-a)*nodes[n+4][key]+a*nodes[n+5][key]);
    const q=Math.floor((Math.abs(t)+2048)/4096);
    return t<0&&q ? -q : q;
  }
  return {dx:component('dx'),dy:component('dy')};
}
function advect(origin,nodes,k){
  checkMask(origin,W*H);
  assert.equal(nodes.length,12);assert(k===1||k===2);
  assert(nodes.every(n=>[n.dx,n.dy].every(v=>Number.isInteger(v)&&Math.abs(v)<=R)));
  const out=Buffer.alloc(N);
  for(let y=24;y<104;y++)for(let x=24;x<152;x++){
    let sx=x,sy=y;
    for(let step=0;step<k;step++){
      const {dx,dy}=shift(nodes,sx,sy);
      sx-=dx;sy-=dy;
    }
    out[(y-24)*128+x-24]=origin.charCodeAt(sy*W+sx);
  }
  return out.toString('ascii');
}
function predictDay(day){
  const rigid=old.predictDay(day);
  const [a,b]=day.frames,nodes=localFit(a.mask,b.mask,rigid.fit);
  return {...rigid,nodes,leads:rigid.leads.map(l=>({...l,spatial:advect(b.mask,nodes,l.minutes/30)}))};
}
function predict(){
  const inputs=partition('inputs');
  return {id:'et-cm3-predictions',inputSHA256:inputs.sha256,
    registration:Object.fromEntries(frozen.map(f=>[f,sha(read(f))])),
    core:{left:24,top:24,width:128,height:80},days:inputs.days.map(predictDay),exclusions:inputs.exclusions};
}
function verifySeal(){
  const p=predict(),raw=read('data/spatial-predictions.json');
  assert(encode(p).equals(raw),'Forecast seal mismatch');
  assert(p.days.length>=MIN_DAYS,'Fewer than 20 input pairs. Withhold targets.');
  return {...p,sha256:sha(raw)};
}
function evaluate(spatial,rigid,persistence,target){
  for(const m of [spatial,rigid,persistence,target])checkMask(m,N);
  // Mark the common exclusions on the target copy before applying either
  // paired scorer. The comparator cannot change which cells contribute.
  const joint=Buffer.from(target);
  for(let i=0;i<N;i++)if(spatial[i]==='9'||rigid[i]==='9'||persistence[i]==='9')joint[i]=57;
  const truth=joint.toString('ascii');
  const r=old.evaluate(spatial,rigid,truth),p=old.evaluate(spatial,persistence,truth);
  assert.equal(r.valid,p.valid);assert.equal(r.weight,p.weight);
  assert(Math.abs(r.motionLoss-p.motionLoss)<1e-12);
  const contrast=({deltaPP,corrected,spoiled})=>({deltaPP,corrected,spoiled});
  return {valid:r.valid,missing:r.missing,weight:r.weight,cloudyFraction:r.cloudyFraction,
    spatialLoss:r.motionLoss,rigidLoss:r.persistenceLoss,persistenceLoss:p.persistenceLoss,
    vsRigid:contrast(r),vsPersistence:contrast(p)};
}
function aggregate(days,j){
  const ls=days.map(d=>d.leads[j]);
  const avg=xs=>xs.reduce((s,v)=>s+v,0)/xs.length;
  const mean=k=>avg(ls.map(l=>l[k]));
  function summary(k){
    const stats=ls.map(l=>l[k]),m=field=>avg(stats.map(s=>s[field]));
    return {deltaPP:m('deltaPP'),corrected:m('corrected'),spoiled:m('spoiled'),
      wins:stats.filter(l=>l.deltaPP< -1e-10).length,ties:stats.filter(l=>Math.abs(l.deltaPP)<=1e-10).length,
      losses:stats.filter(l=>l.deltaPP>1e-10).length};
  }
  return {minutes:ls[0].minutes,days:ls.length,valid:ls.reduce((s,l)=>s+l.valid,0),possible:N*ls.length,
    spatialLoss:mean('spatialLoss'),rigidLoss:mean('rigidLoss'),persistenceLoss:mean('persistenceLoss'),
    vsRigid:summary('vsRigid'),vsPersistence:summary('vsPersistence')};
}
function pair(forecast,targets){
  const days=[],exclusions=[];
  for(const date of dates){
    const a=forecast.days.find(d=>d.date===date),b=targets.days.find(d=>d.date===date);
    if(!a||!b){
      const reason=[...forecast.exclusions,...targets.exclusions].filter(d=>d.date===date).map(d=>d.reason).join(' / ');
      assert(reason);exclusions.push({date,reason});continue;
    }
    const leads=a.leads.map(({minutes,spatial,mask},j)=>{
      const f=b.frames[j],leadSeconds=(Date.parse(f.start)-Date.parse(a.originStart))/1000;
      assert(Math.abs(leadSeconds-60*minutes)<300);
      return {minutes,leadSeconds,...evaluate(spatial,mask,a.persistence,old.transport(f.mask,0,0))};
    });
    days.push({date,leads});
  }
  assert(days.length>=MIN_DAYS,'Fewer than 20 complete dates. Withhold scores.');
  return {id:'et-cm3-scores',sealSHA256:forecast.sha256,targetSHA256:targets.sha256,primaryMinutes:60,
    primaryComparator:'rigid',days,exclusions,summary:[aggregate(days,0),aggregate(days,1)]};
}
function score(){return pair(verifySeal(),partition('targets'));}
module.exports={dates,localFit,shift,advect,predictDay,evaluate,aggregate,pair,predict,verifySeal,score,frozen};
if(require.main===module){
  const arg=process.argv[2];assert.equal(process.argv.length,3);
  if(arg==='verify-seal')console.log('Reproduced seal',verifySeal().sha256);
  else{
    assert(['predict','score','verify'].includes(arg));
    const filename=arg==='predict'?'spatial-predictions.json':'spatial-scores.json';
    const out=arg==='predict'?predict():score(),bytes=encode(out);
    if(arg==='verify')assert(bytes.equals(read('data/'+filename)),'Different score file');
    else fs.writeFileSync(file('data/'+filename),bytes,{flag:'wx'});
    console.log(filename,sha(bytes),out.days.length,'dates');if(out.summary)console.log(JSON.stringify(out.summary));
  }
}
