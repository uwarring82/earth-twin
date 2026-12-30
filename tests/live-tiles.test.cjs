'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {inflateSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const data=require('../data/terrain-coverage.json');
const {coverage,loader,parent}=require('../src/live-tiles.js');
const {decode,plan,shade,inspect,spacing}=require('../src/live-terrain.js');

test('the pinned coverage hints decode in XYZ order and steer the close-up budget',async()=>{
  const packed=inflateSync(Buffer.from(data.cells,'base64'));
  assert.equal(packed.length,4096**2/4);
  assert.equal(createHash('sha256').update(packed).digest('hex'),data.packedSHA256);
  assert.match(data.regions,/^[01]{4096}$/);
  assert.equal(data.regions.split('1').length-1,data.regionCount);
  const index=coverage(data);
  await index.prepare();
  // Freiburg, interior Brazil (unindexed land), Nairobi and Oslo. In
  // Oslo the planet grid already samples at under 10 m ground spacing.
  for(const [lat,lon,category,fine,z] of [[47.99,7.85,2,true,14],[-18.2,-52.3,0,false,13],
    [-1.28,36.8,1,false,13],[59.92,10.72,2,true,13]]){
    const u=.5+lon/360,v=.5-Math.atanh(Math.sin(lat*Math.PI/180))/(2*Math.PI);
    assert.equal(index.at(u,v),category);
    assert.equal(index.at(u-1,v),category);
    assert.equal(index.fine(u,v),fine);
    const box=plan({lat,lon,zoom:3072},337.5,1100,750,index);
    assert.equal(box.z,z);
    assert.ok(box.tiles.length<=30 && box.w<=2048 && box.h<=2048);
    if(fine)assert.ok(spacing(z,lat)<=10);
  }
});

const fineIndex={region:()=>true,lookup:()=>2};
const slope=Float32Array.from({length:512**2},(_,i)=>(i%512)+2*(i>>9));

test('one 512 px Terrarium download fills four logical windows without overlap',async()=>{
  const bytes=new Uint8ClampedArray(512**2*4);
  for(let i=0;i<slope.length;i++){
    bytes[4*i]=128+(slope[i]>>8);
    bytes[4*i+1]=slope[i]&255;
    bytes[4*i+2]=128;
    bytes[4*i+3]=255;
  }
  const {signal}=new AbortController(),calls=[];
  const get=loader(fineIndex,async(key,s,webp)=>{
    calls.push([key,s,webp]);
    return decode(bytes,512);
  },assert.fail,signal);
  const blocks=await Promise.all(['14/4/8','14/5/8','14/4/9','14/5/9'].map(get));
  assert.deepEqual(calls,[['13/2/4',signal,true]]);
  assert.deepEqual(blocks.map(b=>b[0]),[.5,256.5,512.5,768.5]);
  assert.equal(blocks[3].at(-1),1533.5);
  assert.ok(blocks.every(b=>b.length===256**2 && b.mapterhorn===13));
});

test('missing regional windows interpolate the shared planet tile at pixel centres',async()=>{
  const calls=[];
  const get=loader(fineIndex,async key=>{
    calls.push(key);
    if(key.startsWith('13/'))throw Error('missing');
    return slope;
  },assert.fail,new AbortController().signal);
  const a=await get('14/5/10'),b=await get('14/6/10');
  assert.deepEqual(calls,['13/2/5','12/1/2','13/3/5']);
  assert.equal(a.mapterhorn,12);
  assert.equal(a[0],127.75+2*255.75);
  assert.equal(b[0]-a[255],.5);
  assert.equal(parent(slope,0,0)[0],0);
  assert.equal(parent(slope,3,3).at(-1),1533);
});

test('no fine archive skips z13, then a planet outage falls back to the original XYZ key',async()=>{
  const calls=[],{signal}=new AbortController(),tile=new Float32Array(256**2);
  const get=loader({...fineIndex,region:()=>false},async key=>{
    calls.push(key);throw Error('offline');
  },async(key,s)=>{calls.push([key,s]);return tile;},signal);
  assert.equal(await get('14/5/10'),tile);
  assert.deepEqual(calls,['12/1/2',['14/5/10',signal]]);
});

test('cancelling an in-flight regional request suppresses both fallbacks',async()=>{
  const request=new AbortController(),calls=[];
  const get=loader(fineIndex,async key=>{
    calls.push(key);
    request.abort();
    throw Error('aborted');
  },assert.fail,request.signal);
  await assert.rejects(get('14/5/10'),/cancel/i);
  assert.deepEqual(calls,['13/2/5']);
});

test('centre readout follows the source window rather than the resampled mosaic spacing',()=>{
  const box={w:512,h:256,z:14,u:.5,v:.5,sx:8192,sy:16384,
    tiles:[{key:'a',x:0,y:0},{key:'b',x:256,y:0}]};
  const block=(m,z)=>Object.assign(new Float32Array(256**2).fill(m),{mapterhorn:z});
  const tiles=new Map([['a',block(112,12)],['b',block(113,13)]]);
  const view=side=>({lat:0,lon:side*180/16384}),index={at:()=>2};
  let patch=shade(box,tiles);
  for(const [side,level] of [[-1,12],[1,13]]){
    assert.deepEqual(inspect(patch,view(side),index),{source:'mapterhorn',height:100+level,
      level,step:spacing(level+1,0),category:2});
  }
  tiles.delete('a');
  tiles.set('b',block(217));
  patch=shade(box,tiles);
  assert.equal(inspect(patch,view(-1),index),null);
  assert.deepEqual(inspect(patch,view(1),index),{source:'mapzen',height:217,step:spacing(14,0),level:14});
});

test('a flat zero land product falls back to bathymetry, with no false sea heights',async()=>{
  const sea=new Float32Array(256**2).fill(-4550);
  const get=loader(fineIndex,async()=>new Float32Array(512**2),async()=>sea,new AbortController().signal);
  assert.equal(await get('13/1000/4000'),sea);
  const box={w:256,h:256,z:13,u:.5,v:.5,sx:8192,sy:8192,tiles:[{key:'a',x:0,y:0}]};
  const coast=Object.assign(new Float32Array(256**2),{mapterhorn:12});
  coast[0]=18;
  const patch=shade(box,new Map([['a',coast]]));
  assert.equal(inspect(patch,{lat:0,lon:0}).height,null);
});
