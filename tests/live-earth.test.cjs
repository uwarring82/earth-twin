'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Solar=require('../src/solar.js');
const Projection=require('../src/projection.js');
const {opening,cloudWeight,material,software}=require('../src/live-earth.js');

test('the opening disc shows day and night throughout the year, including both UTC midnight labels',()=>{
  for(let m=0;m<12;m++)for(let h=0;h<=24;h++){
    const sun=Solar.at(Date.UTC(2026,m,21,h));
    const {lat,lon,zoom}=opening(sun);
    const lit=(1+Projection.basis(lat,lon).project(sun).z)/2;
    assert.ok(lit>.65 && lit<.85,JSON.stringify({m,h,lit}));
    assert.equal(zoom,1);
    assert.ok(lon>=-180&&lon<180);
  }
});

test('the transition below clouds is continuous, reversible and reaches zero at 3×',()=>{
  assert.equal(cloudWeight(1.3),1);
  assert.ok(Math.abs(cloudWeight(2.15)-.5)<1e-12);
  for(let i=100;i<1200;i++){
    const d=cloudWeight(i/100)-cloudWeight((i+1)/100);
    assert.ok(d>=0&&d<.01);
  }
  assert.equal(cloudWeight(3),0);
  assert.equal(cloudWeight(12),0);
});

function map(data){return {w:data.length/4,h:1,bytes:Uint8ClampedArray.from(data)};}
test('packed surface preserves original map RGB and research night-light values',()=>{
  const day=map([11,45,91,255,140,110,30,255]);
  const night=map([9,0,0,255,123,0,0,255]);
  const relief=map([88,88,88,255,164,164,164,255]);
  const pixels=material([day,night],relief);
  assert.deepEqual([...pixels.bytes],[9,255,49,88,123,0,93,164]);
  assert.deepEqual([...day.bytes],[11,45,91,255,140,110,30,255]);
  assert.throws(()=>material([day,night],map([1,1,1,1])));
});

test('reference renderer reproduces the scheme III pigments, geometric terminator and relief contrast',()=>{
  let frame;
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>{frame=im.data;}};
  const paint=software(ctx,map([0,0,128,128]));
  const pixel=(x,y)=>[...frame.slice((y*11+x)*4,(y*11+x+1)*4)];
  const camera=Projection.basis(0,0);
  paint(11,11,5,camera,{x:0,y:0,z:1},null,0);
  assert.equal(pixel(0,0)[3],0);
  assert.ok(pixel(2,5)[2]>pixel(2,5)[0]);
  assert.ok(pixel(8,5)[0]>pixel(8,5)[2]);
  assert.deepEqual(pixel(5,5),[181,159,128,255]);
  paint(11,11,5,camera,{x:1,y:0,z:0},null,0);
  assert.deepEqual(pixel(4,5),[3,17,34,255]);
  assert.ok(pixel(5,5)[0]>3 && pixel(5,5)[0]<pixel(6,5)[0]);
  const pattern=map([0,0,128,80,0,0,128,170]);
  software(ctx,pattern)(11,11,5,camera,{x:0,y:0,z:1},null,0);
  assert.ok(pixel(6,5)[1]>1.8*pixel(4,5)[1]);
});
