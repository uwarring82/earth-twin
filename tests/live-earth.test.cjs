'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Solar=require('../src/solar.js');
const Projection=require('../src/projection.js');
require('../src/live-terrain.js');
const {opening,cloudWeight,cityWeight,material,software,renderer}=require('../src/live-earth.js');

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

test('city intensity falls smoothly over four zoom doublings, even without terrain',()=>{
  assert.deepEqual([1,4,8,16,32,64,128].map(cityWeight),[1,1,.84375,.5,.15625,0,0]);
  for(let i=1;i<=700;i++){
    const change=cityWeight(2**((i-1)/100))-cityWeight(2**(i/100));
    assert.ok(change>=0 && change<=.00375);
  }
});

// One pixel on the dark side. Run the same frame-level controls as the globe.
function nightPixel(light,redraw=()=>{}){
  let pixel;
  const ctx={createImageData:()=>({data:new Uint8ClampedArray(4)}),
    putImageData:im=>{pixel=im.data.slice(0,3);}};
  const canvas={clientWidth:1,clientHeight:1,getContext:()=>ctx,addEventListener(){}};
  const paint=renderer(canvas,map([light,0,128,128]),redraw,true);
  return (zoom,terrain)=>{
    paint({lat:0,lon:0,zoom},10,{lat:0,lon:180},null,false,terrain);
    return pixel;
  };
}
const patch=coverage=>({...map([coverage,0,128,128]),coast:true,u:.5,v:.5,sx:1,sy:1});

test('warm city contribution is independent of delayed, partial and failed relief, in both zoom directions',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const dark=nightPixel(0), lit=nightPixel(64);
  for(const zoom of [4,8,16,32,64,128,32,16,8,4]){
    const intensity=((64-12)/185)**.76*cityWeight(zoom);
    for(const terrain of [null,patch(255),patch(128),patch(255),patch(0),null]){
      const base=dark(zoom,terrain), city=lit(zoom,terrain);
      for(const [k,colour] of [340,246,122].entries()){
        assert.ok(Math.abs(city[k]-base[k]-colour*intensity)<=1,'zoom '+zoom+' channel '+k);
      }
      now+=400;
    }
  }
});

test('night relief eases in once and returns smoothly to the bundled surface near 4×',t=>{
  let now=0, frames=0;
  t.mock.method(performance,'now',()=>now);
  const dark=nightPixel(0,()=>frames++);
  assert.equal(dark(16,null)[2],34);
  // Successive replacements of the patch must never restart the fade.
  const blues=[0,90,180,270,360,600].map(ms=>{now=ms;return dark(16,patch(255))[2];});
  assert.deepEqual(blues,[34,39,48,58,63,63]);
  assert.equal(frames,4);
  assert.deepEqual([8,6,4.01,4].map(zoom=>dark(zoom,patch(255))[2]),[63,48,34,34]);
  assert.equal(frames,4);
});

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
});

test('software terrain blends adjacent heights, wraps longitude and clamps polar rows',()=>{
  let green;
  const ctx={createImageData:()=>({data:new Uint8ClampedArray(4)}),putImageData:im=>{green=im.data[1];}};
  const pattern={w:2,h:2,bytes:Uint8Array.from([80,160,40,120].flatMap(gain=>[0,0,128,gain]))};
  const draw=software(ctx,pattern);
  function centre(lat,lon){
    draw(1,1,100,Projection.basis(lat,lon),{x:0,y:0,z:1},null,0);
    return green;
  }
  const west=centre(45,-90),east=centre(45,90);
  assert.ok(east>1.8*west);
  assert.ok(Math.abs(centre(45,0)-(west+east)/2)<=1);
  assert.equal(centre(45,-180),centre(45,0));
  assert.equal(centre(45,180),centre(45,-180));
  assert.equal(centre(90,-90),west);
  assert.equal(centre(-90,-90),centre(-45,-90));
  assert.ok(Math.abs(centre(0,0)-centre(45,-45))<=1);
});
