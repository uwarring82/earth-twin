'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {estimate,prefer,transport,evaluate,predictDay,aggregate,N,FIT}=require('../scripts/motion.cjs');
const W=176,H=128,blank='0'.repeat(W*H);
function texture(dx,dy){
  let seed=127;
  const next=()=>{seed=(seed*48271)%2147483647;return seed&1;};
  const s=Array.from({length:W*H},next);
  return s.map((_,i)=>{
    const x=i%W-dx,y=Math.floor(i/W)-dy;
    return x>=0&&x<W&&y>=0&&y<H?s[y*W+x]:9;
  }).join('');
}
test('ET-CM-1 synthetic displacement propagates signed motion without updating from a target',()=>{
  const a=texture(0,0),b=texture(4,-3);
  const d=predictDay({date:'synthetic',frames:[{mask:a},{mask:b}]});
  assert.deepEqual([d.fit.dx,d.fit.dy,d.fit.errors,d.fit.valid],[4,-3,0,FIT]);
  assert.equal(d.persistence,transport(b,0,0));
  assert.equal(d.leads[0].mask,transport(texture(8,-6),0,0));
  assert.equal(d.leads[1].mask,transport(texture(12,-9),0,0));
});
test('ties use exact fractions then minimum length, row and column',()=>{
  assert.deepEqual(estimate(blank,blank),{dx:0,dy:0,errors:0,valid:FIT,boundary:false,eligible:625});
  const a={dx:-1,dy:0,errors:2,valid:8};
  assert(prefer(a,{...a,dx:1,errors:1,valid:4}));
  assert(prefer({...a,dy:-1,dx:0},a));
  assert(!prefer({...a,dy:1,dx:0},a));
  assert(!prefer({...a,dx:0,errors:3},a));
  assert.throws(()=>estimate('9'.repeat(W*H),blank),/Insufficient/);
});
test('edge translations access the extreme source posts, never wrap',()=>{
  let bits='1'+blank.slice(1,-1)+'1';
  assert.equal(transport(bits,24,24)[0],'1');assert.equal(transport(bits,-24,-24).at(-1),'1');
  assert.equal(transport(bits,24,-24).includes('1'),false);
  assert.throws(()=>transport(bits,25,0));
});
test('all methods share one validity mask and 95 percent coverage is inclusive',()=>{
  const b='0'.repeat(N),m='9'.repeat(510)+b.slice(510);
  const r=evaluate(m,b.slice(0,-1)+'9',b.slice(0,-2)+'90');
  assert.equal(r.valid,9728);assert.equal(r.missing,512);
  assert.throws(()=>evaluate(m,b.slice(0,-1)+'9',b.slice(0,-3)+'990'),/Insufficient/);
});
test('fixed and spoiled cells use latitude weights and recover the signed difference',()=>{
  const b='0'.repeat(N),t='1'+b.slice(1),m='1'+b.slice(2)+'1';
  const r=evaluate(m,b,t);
  assert(r.deltaPP>0);assert.equal(r.corrected,r.persistenceLoss);
  assert.equal(r.spoiled,r.motionLoss);
  const ratio=Math.cos((39-24.5/32)*Math.PI/180)/Math.cos((39-103.5/32)*Math.PI/180);
  assert(Math.abs(r.corrected/r.spoiled-ratio)<1e-12);
  const s=aggregate([{leads:[{...r,minutes:60}]},{leads:[{...evaluate(b,b,b),minutes:60}]}],0);
  assert.equal(s.ties,1);assert.equal(s.losses,1);assert.equal(s.deltaPP,r.deltaPP/2);
});
