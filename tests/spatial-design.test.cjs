'use strict';
// ET-CM-3. Synthetic fixtures only. Do not load either satellite partition.
const test=require('node:test');
const assert=require('node:assert/strict');
const {dates,localFit,shift,advect,predictDay,evaluate,aggregate,pair}=require('../scripts/spatial.cjs');
const {transport}=require('../scripts/motion.cjs');
const W=176,H=128,N=128*80;
const full='0'.repeat(W*H),core='0'.repeat(N);
const field=fn=>Array.from({length:W*H},(_,i)=>fn(i%W,Math.floor(i/W))).join('');
const nodes=(dx,dy)=>[32,64,96].flatMap(cy=>[40,72,104,136].map(cx=>({cx,cy,dx,dy})));
const offsets=ns=>ns.map(({cx,cy,dx,dy})=>({cx,cy,dx,dy}));
const near=(a,b,tol=1e-12)=>assert.ok(Math.abs(a-b)<tol,a+' differs from '+b);
const dot=(mask,i,v)=>mask.slice(0,i)+v+mask.slice(i+1);

test('ET-CM-3 local support includes exactly 1,520 valid pairs and falls back at 1,519',()=>{
  const global={dx:3,dy:-4};
  // First node observes [20,60) by [12,52). Its north two rows contain 80 gaps.
  const a=field((x,y)=>x>=20&&x<60&&y>=12&&y<14?9:0);
  const fitted=localFit(full,a,global);
  assert.deepEqual(offsets(fitted),nodes(3,-4));
  assert.equal(fitted[0].valid,1520);
  assert.equal(fitted[0].errors,0);
  assert.equal(fitted[0].eligible,625);
  assert.equal(fitted[0].fallback,false);
  const extra=dot(a,14*W+20,'9');
  const [missing,next]=localFit(full,extra,global);
  assert.equal(missing.fallback,true);
  assert.equal(missing.eligible,0);
  assert.equal(missing.errors,null);
  assert.equal(missing.valid,null);
  assert.deepEqual([missing.dx,missing.dy],[3,-4]);
  assert.equal(next.fallback,false);
  assert.equal(next.valid,1584);
});

test('ET-CM-3 resolves exact regularized ties by distance, norm, signed row, signed column',()=>{
  function first(a,b,dx=0,dy=0){
    const n=localFit(a,b,{dx,dy})[0];
    return [n.dx,n.dy,n.errors];
  }
  // With G=(-2,0), a single pixel at x=60 enters the patch at x=58.
  // Shift zero removes it, but its penalty 4/6400 equals 1/1600.
  assert.deepEqual(first(dot(full,31*W+60,'1'),full,-2,0),[-2,0,1]);
  // One gap increases the loss to 1/1599, so the exact decision now reverses.
  assert.deepEqual(first(dot(full,31*W+60,'1'),dot(full,20*W+24,'9'),-2,0),[0,0,0]);
  const stripes=field((x,y)=>y%2),inv=field((x,y)=>1-y%2);
  assert.deepEqual(first(stripes,inv,0,-2),[0,-1,0]);
  assert.deepEqual(first(field((x,y)=>(x+y)%2),field((x,y)=>(x+y+1)%2)),[0,-1,0]);
  assert.deepEqual(first(field(x=>x%2),field(x=>1-x%2)),[-1,0,0]);
});

test('ET-CM-3 clamps before interpolation and rounds half-cell ties away from zero',()=>{
  const n=nodes(0,0);
  Object.assign(n[0],{dx:1,dy:-1});
  Object.assign(n[5],{dx:-1,dy:1});
  Object.assign(n[11],{dx:12,dy:-12});
  // Cell centre (40.5,47.5) gives weights [2079,33,1953,31]/4096.
  assert.deepEqual(shift(n,40,47),{dx:1,dy:-1});
  const below=shift(n,41,47);
  assert(below.dx===0&&below.dy===0);
  assert.deepEqual(shift(n,5,5),{dx:1,dy:-1});
  assert.deepEqual(shift(n,170,121),{dx:12,dy:-12});
});

test('ET-CM-3 second step follows the upstream field, retaining voids and extreme edges',()=>{
  const n=nodes(0,0);
  for(const node of n)if(node.cx>=72)node.dx=12;
  // At x=60 the horizontal displacement is 8. At x=52 it is 5.
  const i=(56-24)*128+60-24;
  const source=dot(dot(full,56*W+47,'1'),56*W+52,'9');
  assert.equal(advect(source,n,1)[i],'9');
  assert.equal(advect(source,n,2)[i],'1');
  const corners=dot(dot(full,0,'1'),W*H-1,'9');
  for(const s of [-12,12])assert.equal(advect(corners,nodes(s,s),2),transport(corners,2*s,2*s));
});

test('ET-CM-3 recovers opposite motions in a synthetic shear field using only two inputs',()=>{
  let seed=2929;
  const base=field(()=>{seed=seed*48271%2147483647;return seed&1;});
  const velocity=y=>y<48?3:y>=80?-3:0;
  // Simulated shear is piecewise constant. No wraparound or target update.
  const moved=k=>field((x,y)=>{
    const u=x-k*velocity(y);
    return u<0||u>=W?9:base[y*W+u];
  });
  const d=predictDay({date:'synthetic',frames:[{mask:base},{mask:moved(1)}]});
  assert.deepEqual(offsets(d.nodes),nodes(0,0).map(n=>({...n,dx:velocity(n.cy)})));
  assert.equal(d.persistence,transport(moved(1),0,0));
  for(const [j,l] of d.leads.entries()){
    const k=j+1;
    assert.equal(l.minutes,30*k);
    assert.equal(l.mask,transport(moved(1),k*d.fit.dx,k*d.fit.dy));
    const r=evaluate(l.spatial,l.mask,d.persistence,transport(moved(k+1),0,0));
    assert.equal(r.valid,N);
    assert(r.spatialLoss<r.rigidLoss&&r.spatialLoss<r.persistenceLoss);
    // Independently computed using tests/spatial_reference.py on this texture.
    near(r.spatialLoss,[.2779275889302616,.2814193033760153][j]);
  }
});

test('ET-CM-3 all four masks contribute to the same 95% threshold',()=>{
  const args=[0,1,2].map(i=>dot(core,i,'9'));
  args.push(core.slice(0,3)+'9'.repeat(509)+core.slice(512));
  const r=evaluate(...args);
  assert.equal(r.valid,9728);assert.equal(r.missing,512);
  for(let i=0;i<4;i++){
    const bad=args.slice();bad[i]=dot(bad[i],512,'9');
    assert.throws(()=>evaluate(...bad));
  }
});

test('ET-CM-3 weighted corrections and harms are paired, with equal weight per retained day',()=>{
  const spatial=dot(core,0,'1'),rigid=dot(core,N-1,'1'),persistence=core,target=core;
  const r=evaluate(spatial,rigid,persistence,target);
  const weight=row=>Math.cos((39-(row+24.5)/32)*Math.PI/180);
  const total=128*Array.from({length:80},(_,i)=>weight(i)).reduce((a,b)=>a+b,0);
  near(r.spatialLoss,weight(0)/total);near(r.rigidLoss,weight(79)/total);
  near(r.persistenceLoss,0);near(r.cloudyFraction,0);
  near(r.vsRigid.corrected,r.rigidLoss);near(r.vsRigid.spoiled,r.spatialLoss);
  near(r.vsPersistence.corrected,0);near(r.vsPersistence.spoiled,r.spatialLoss);
  near(r.vsRigid.deltaPP,100*(r.spatialLoss-r.rigidLoss));
  near(r.vsPersistence.deltaPP,100*r.spatialLoss);
  const tie=evaluate(core,core,core,'9'.repeat(512)+core.slice(512));
  const s=aggregate([r,tie].map(rec=>({leads:[{minutes:60,...rec}]})),0);
  assert.equal(s.valid,N+9728);
  near(s.vsRigid.deltaPP,r.vsRigid.deltaPP/2);
  near(s.vsPersistence.deltaPP,r.vsPersistence.deltaPP/2);
  for(const [stats,w,l] of [[s.vsRigid,1,0],[s.vsPersistence,0,1]]){
    assert.deepEqual([stats.wins,stats.ties,stats.losses],[w,1,l]);
  }
});

test('ET-CM-3 retains identical dates at both leads and withholds fewer than twenty complete days',()=>{
  const calendar=Array.from({length:12},(_,i)=>'2023-'+String(i+1).padStart(2,'0'));
  assert.deepEqual(dates,calendar.flatMap(m=>[m+'-05',m+'-20']));
  const f=dates.map(date=>({date,originStart:date+'T16:01:00Z',fit:{dx:0,dy:0,boundary:false},
    nodes:nodes(0,0),persistence:core,leads:[30,60].map(minutes=>({minutes,mask:core,spatial:core}))}));
  const t=dates.map(date=>({date,frames:['16:31','17:01'].map(time=>({start:date+'T'+time+':00Z',mask:full}))}));
  const drop=(rows,...indices)=>({days:rows.filter((_,i)=>!indices.includes(i)),
    exclusions:indices.map(i=>({date:dates[i],reason:'synthetic gap'}))});
  const result=pair(drop(f,0,1,2),drop(t,2,3));
  assert.deepEqual(result.days.map(d=>d.date),dates.slice(4));
  assert.deepEqual(result.exclusions.map(e=>e.date),dates.slice(0,4));
  for(const s of result.summary){
    assert.equal(s.days,20);assert.equal(s.valid,20*N);
    assert.equal(s.vsPersistence.ties,20);assert.equal(s.vsRigid.ties,20);
  }
  assert.throws(()=>pair(drop(f,0,1,2),drop(t,3,4)));
  t[0].frames[0].mask='9'.repeat(W*H);
  assert.throws(()=>pair(drop(f),drop(t)));
});
