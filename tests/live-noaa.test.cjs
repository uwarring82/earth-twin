'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {fetchGrid,windows}=require('../src/live-noaa.js');
const {plan}=require('../src/live-terrain.js');

function box(x,y,cols,rows,z=10){
  const n=2**z;
  return {z,w:cols*256,h:rows*256,u:(x+cols/2)/n,v:(y+rows/2)/n,sx:n/cols,sy:n/rows};
}

function raster(w,h,value){
  const n=w*h,buffer=new ArrayBuffer(4*n+n/8);
  const bytes=new DataView(buffer);
  for(let i=0;i<n;i++)bytes.setFloat32(i*4,value,true);
  new Uint8Array(buffer,4*n).fill(255);
  return buffer;
}

const response=body=>new Response(body,{headers:{'content-type':'application/octet-stream'}});

test('NOAA requests preserve projected tile edges and north-up aspect within 768 pixels',()=>{
  const half=Math.PI*6378137;
  for(const [cols,rows,scale] of [[2,3,1],[4,2,2],[5,6,2],[8,3,4],[1,7,4]]){
    const {w,h,parts}=windows(box(512,512-rows,cols,rows));
    assert.deepEqual([w,h,parts.length],[256*cols/scale,256*rows/scale,1]);
    const q=new URL(parts[0].url).searchParams;
    assert.equal(q.get('size'),w+','+h);
    assert.equal(q.get('bboxSR'),'3857');
    assert.equal(q.get('imageSR'),'3857');
    assert.equal(q.get('pixelType'),'F32');
    assert.equal(q.get('format'),'bip');
    const actual=q.get('bbox').split(',').map(Number);
    [0,0,cols*half/512,rows*half/512].forEach((v,i)=>assert.ok(Math.abs(actual[i]-v)<.0001));
  }
  assert.throws(()=>windows(box(0,-1,1,1)));
  assert.throws(()=>windows(box(0,1023,1,2)));
});

test('both antimeridian directions join equal-pitch windows without reversing rows or columns',async()=>{
  for(const x of [1022,-2]){
    const b=box(x,20,5,3),{parts}=windows(b);
    assert.deepEqual(parts.map(({x,w,h})=>[x,w,h]),[[0,256,384],[256,384,384]]);
    const [west,east]=parts.map(p=>new URL(p.url).searchParams.get('bbox').split(',').map(Number));
    assert.equal(west[2],20037508.3428);
    assert.equal(east[0],-20037508.3428);
    assert.equal(west[1],east[1]);
    assert.equal(west[3],east[3]);
    const signal=new AbortController().signal;
    const {w,h,grid}=await fetchGrid(b,signal,async(url,options)=>{
      assert.deepEqual(options,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
      const p=parts.find(p=>p.url===url),buffer=raster(p.w,p.h,-1000.25);
      const data=new DataView(buffer);
      for(let j=0;j<p.h;j++){
        data.setFloat32(4*j*p.w,-3000+p.x+j,true);
        data.setFloat32(4*((j+1)*p.w-1),-3001+p.x+p.w+j,true);
      }
      return response(buffer);
    });
    assert.ok(grid instanceof Float32Array);
    for(const j of [0,1,h-1])assert.deepEqual([...grid.slice(j*w+255,j*w+258)],[-2745+j,-2744+j,-1000.25]);
  }
});

test('masked, out-of-range and non-finite NOAA heights remain gaps, valid zero survives',async()=>{
  const b=box(0,2,1,1),buffer=raster(256,256,-33.5);
  new Uint8Array(buffer,4*256*256)[0]=0b01111110;
  const data=new DataView(buffer);
  [0,-12001,10001,NaN,Infinity].forEach((z,i)=>data.setFloat32(4*i+4,z,true));
  const {grid}=await fetchGrid(b,null,async()=>response(buffer));
  assert.deepEqual([...grid.slice(0,9)],[NaN,0,NaN,NaN,NaN,NaN,-33.5,NaN,-33.5]);
});

test('NOAA rejects error pages, damaged rasters, empty coverage and a cancelled view',async()=>{
  const b=plan({lat:11.35,lon:142.2,zoom:128},337.5,1100,750);
  const {w,h}=windows(b);
  await assert.rejects(fetchGrid(b,null,async()=>new Response('missing',{status:404})),/unavailable/);
  await assert.rejects(fetchGrid(b,null,async()=>new Response('{}')),/unavailable/);
  await assert.rejects(fetchGrid(b,null,async()=>response(new ArrayBuffer(w*h*4))),/size/);
  await assert.rejects(fetchGrid(b,null,async()=>response(new ArrayBuffer(w*h*5))),/size/);
  await assert.rejects(fetchGrid(b,null,async()=>response(raster(w,h,NaN))),/Empty/);
  const controller=new AbortController();
  await assert.rejects(fetchGrid(b,controller.signal,async()=>{
    controller.abort();
    return response(raster(w,h,-10100));
  }),/Cancelled/);
});
