'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Projection=require('../src/projection.js');
const {parseView}=require('../src/live-gestures.js');
const {decode,spacing,plan,locate,shade,atCentre,create}=require('../src/live-terrain.js');

test('close-up links accept signed degrees and bounded zoom only',()=>{
  assert.deepEqual(parseView('#live/-10.25/180/128'),{lat:-10.25,lon:-180,zoom:128});
  for(const s of ['#live','#live/0/0/Infinity','#live/90.1/1/1','#live/0/-181/1',
    '#live/1/1/3073','#live/1/2/0.8','#live/1/2/3/4','#solar'])assert.equal(parseView(s),null);
});

test('Terrarium uses all three channels and rejects invalid tiles',()=>{
  const rgba=new Uint8ClampedArray(256*256*4);
  for(let i=0;i<rgba.length;i+=4)rgba.set([128,0,0,255],i);
  rgba.set([127,255,128,255,131,232,64,255]);
  assert.deepEqual([...decode(rgba).slice(0,3)],[-.5,1000.25,0]);
  assert.throws(()=>decode(rgba.subarray(4)));
  rgba[3]=0;
  assert.throws(()=>decode(rgba));
  rgba[3]=255;
  rgba[0]=255;
  assert.throws(()=>decode(rgba));
  assert.equal(Math.round(spacing(9,47.99)),205);
  assert.equal(Math.round(spacing(10,0)),153);
});

test('a bounded local mosaic covers both hemispheres and wraps the date line',()=>{
  for(const [w,h] of [[390,844],[1280,720]]){
    const R=Math.min(.473*w,.45*h);
    for(const lat of [-75,-46.5,0,46.5,75])for(const zoom of [32,128]){
      const view={lat,lon:179.98,zoom};
      const camera=Projection.basis(lat,view.lon), box=plan(view,R,w,h);
      assert.ok(box.tiles.length<=30 && box.w<=2048 && box.h<=2048);
      const keys=new Set(box.tiles.map(t=>t.key));
      for(const x of [-.5,0,.5])for(const y of [-.5,0,.5]){
        const p=camera.invert(x*w/(R*zoom),y*h/(R*zoom));
        const u=.5+p.lon/360, s=Math.sin(p.lat*Math.PI/180), local=[];
        assert.ok(locate(box,u,s,local));
        const n=2**box.z;
        const key=[box.z,Math.floor(u*n),Math.floor((.5-Math.atanh(s)/(2*Math.PI))*n)].join('/');
        assert.ok(keys.has(key));
        assert.ok(local.every(v=>v>0 && v<1));
      }
    }
  }
  for(const [lat,zoom] of [[0,1],[0,3.99],[90,128],[-86,128],[84,6]]){
    assert.equal(plan({lat,lon:0,zoom},200,390,844),null);
  }
});

test('hillshade follows the gradient across tile edges and masks missing neighbours',()=>{
  const box={w:512,h:256,z:9,u:.5,v:.5,sx:256,sy:512,
    tiles:[{key:'a',x:0,y:0},{key:'b',x:256,y:0}]};
  const tiles=new Map(box.tiles.map(({key,x})=>[key,Float32Array.from({length:65536},(_,k)=>100+x+k%256)]));
  const m=shade(box,tiles), k=4*(512*128+255);
  assert.equal(m.partial,false);
  assert.equal(m.bytes[k],255);
  assert.ok(Math.abs(m.bytes[k+3]-m.bytes[k+7])<=1);
  assert.ok(atCentre(m,{lat:0,lon:0}));
  tiles.delete('b');
  const g=shade(box,tiles);
  assert.equal(g.partial,true);
  assert.equal(g.bytes[k],0);
  assert.equal(g.bytes[k+4],0);
  assert.ok(!atCentre(g,{lat:0,lon:0}));
  assert.equal(shade(box,new Map()),null);
});

test('requests wait for rest, cancelled results never appear and a repeated view reuses tiles',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let calls=0, redraws=0, release;
  const gate=new Promise(resolve=>{release=resolve;});
  const tile=new Float32Array(65536).fill(100);
  const relief=create(()=>redraws++,async()=>{calls++;await gate;return tile;});
  const view={lat:47.99,lon:7.85,zoom:128};
  const draw=(zoom=128,moving=false)=>relief.update({...view,zoom},185,390,844,moving);
  draw(128,true);
  t.mock.timers.tick(1000);
  assert.equal(calls,0);
  draw();
  t.mock.timers.tick(179);
  assert.equal(calls,0);
  t.mock.timers.tick(1);
  assert.equal(calls,5);
  draw(1);
  release();
  const flush=()=>new Promise(r=>setImmediate(r));
  await flush();
  assert.equal(redraws,0);
  draw();
  t.mock.timers.tick(180);
  await flush();
  assert.equal(redraws,1);
  const m=draw(), total=calls;
  assert.ok(atCentre(m,view));
  assert.equal(total,5+m.tiles.length);
  assert.equal(draw(1),null);
  draw();
  t.mock.timers.tick(180);
  await flush();
  assert.equal(calls,total);
  assert.ok(atCentre(draw(),view));
});

test('land paths unwrap Fiji-like seam vertices and close polar rings off the map',()=>{
  const {traceLand}=require('../src/live-terrain.js');
  const arcs=[
    [[180,-17],[-360,0],[1,0],[0,1],[-1,0],[360,0],[-1,0],[0,-1],[1,0]],
    [[-180,-70],[120,-2],[120,2],[120,0],[-360,0]]
  ];
  const atlas={transform:{scale:[1,1],translate:[0,0]},arcs,
    objects:{land:{geometries:[{arcs:[[[0]],[[1]]]}]}}};
  const rings=[];
  const path={moveTo(x,y){rings.push([[x,y]]);},lineTo(x,y){rings.at(-1).push([x,y]);},closePath(){}};
  const {west,east}=traceLand(atlas,path);
  const x=rings[0].map(p=>p[0]);
  assert.ok(Math.max(...x)-Math.min(...x)<.006);
  assert.ok(west<0 || east>1);
  assert.ok(rings[1].slice(-2).every(p=>p[1]>1));
  assert.equal(Math.abs(rings[1].at(-2)[0]-rings[1].at(-1)[0]),1);
});
