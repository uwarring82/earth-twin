'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Projection=require('../src/projection.js');
require('../src/live-terrain.js');
const {height,sample,trace,layout}=require('../src/live-contours.js');

// A planar height field, increasing east and south in Mercator pixels.
function slope(lat=0,lon=0){
  const w=32,h=32,grid=new Float32Array(w*h),bytes=new Uint8ClampedArray(4*w*h);
  for(let k=0;k<grid.length;k++){
    grid[k]=100+k%w+2*Math.floor(k/w);
    bytes[4*k]=255;
  }
  return {grid,bytes,w,h,u:.5+lon/360,v:.5-Math.atanh(Math.sin(lat*Math.PI/180))/(2*Math.PI),
    sx:128,sy:128,z:13,coast:true};
}

test('bilinear elevations require all four land samples inside the valid mosaic',()=>{
  const box=slope(),atCentre=()=>height(box,.5,0,[]);
  assert.equal(atCentre(),146.5);
  for(const k of [495,496,527,528]){
    box.bytes[4*k+1]=255;
    assert.ok(Number.isNaN(atCentre()));
    box.bytes[4*k+1]=0;
    box.bytes[4*k]=0;
    assert.ok(Number.isNaN(atCentre()));
    box.bytes[4*k]=255;
  }
  assert.ok(Number.isNaN(height(box,.5-.5/box.sx,0,[])));
  assert.ok(Number.isNaN(height(box,.1,0,[])));
  // A mapped depression is land. Without a coast mask, avoid guessing.
  box.grid.fill(-7);
  assert.equal(atCentre(),-7);
  box.coast=false;
  assert.ok(Number.isNaN(atCentre()));
});

test('contours follow the globe projection across the antimeridian and adapt to the slope',()=>{
  const view={lat:-60,lon:179.99},box=slope(view.lat,view.lon),R=10000;
  const camera=Projection.basis(view.lat,view.lon);
  const field=()=>sample(box,view,R,50,50);
  const {values,cols,rows,dx,step}=field();
  for(const j of [0,rows-1])for(const i of [0,cols-1]){
    const p=camera.invert((i*dx-25)/R,(25-j*dx)/R);
    const x=Projection.wrap(p.lon-view.lon)/360*box.sx*box.w;
    const y=(.5-Math.atanh(Math.sin(p.lat*Math.PI/180))/(2*Math.PI)-box.v)*box.sy*box.h;
    assert.ok(Math.abs(values[j*cols+i]-(146.5+x+2*y))<1e-4);
  }
  assert.equal(step,5);
  for(let k=0;k<box.grid.length;k++)box.grid[k]*=10;
  assert.ok(field().step>step);
  box.grid.fill(120);
  assert.equal(field().step,5);
  box.z=9;
  assert.equal(field().step,25);
  assert.deepEqual(trace(field()),[]);
});

function contours(rows){
  return trace({values:rows.flat(),cols:rows[0].length,rows:rows.length,dx:1,step:10});
}

test('stitched contours close around a summit and stop at gaps in the elevation grid',()=>{
  const loop=contours([[5,5,5],[5,15,5],[5,5,5]]);
  assert.equal(loop.length,1);
  const [{points,length,z}]=loop;
  assert.equal(z,10);
  assert.equal(points.length,5);
  assert.equal(points[0],points.at(-1));
  assert.ok(Math.abs(length-2*Math.SQRT2)<1e-10);
  const rows=Array.from({length:9},()=>[2,12]);
  const [whole]=contours(rows);
  assert.equal(whole.length,8);
  assert.ok(whole.points.every(p=>p.x===.8));
  rows[4][1]=NaN;
  assert.deepEqual(contours(rows).map(l=>l.length),[3,3]);
});

test('a saddle joins the correct edges for either sign of the bilinear determinant',()=>{
  function paths(a,b,c,d){
    const lines=contours([[a,a,b,b],[a,a,b,b],[d,d,c,c],[d,d,c,c]]);
    const side=p=>p.y===0?'N':p.y===3?'S':p.x===0?'W':'E';
    return lines.map(({points:p})=>[side(p[0]),side(p.at(-1))].sort().join('')).sort();
  }
  // In both cells the arithmetic mean would choose the other pairing.
  assert.deepEqual(paths(12,4,14,9),['EN','SW']);
  assert.deepEqual(paths(16,8,11,6),['ES','NW']);
});

test('phone labels favour index lines, stay upright and clear existing names',()=>{
  const rows=Array.from({length:339},(_,j)=>Array(157).fill(j*.5));
  const lines=trace({values:rows.flat(),cols:157,rows:339,dx:2.5,step:10});
  const avoid=[{left:0,top:385,right:390,bottom:415}];
  const labels=layout(lines,10,390,844,avoid);
  assert.equal(labels.length,4);
  assert.deepEqual(labels.slice(0,2).map(l=>l.z).sort((a,b)=>a-b),[50,100]);
  for(const l of labels){
    assert.ok(l.x>=40 && l.x<=350 && l.y>=85 && l.y<=708);
    assert.ok(Math.abs(l.angle)<1e-10);
    assert.ok(l.y<363 || l.y>437);
    for(const q of labels)if(l!==q)assert.ok(Math.hypot(l.x-q.x,l.y-q.y)>60);
  }
});

test('a slope with vertical contours can carry horizontal labels',()=>{
  const lines=trace({values:Array.from({length:157*339},(_,i)=>i%157),cols:157,rows:339,dx:2.5,step:25});
  const labels=layout(lines,25,390,844,[]);
  assert.ok(labels.length>=2);
  assert.ok(labels.every(l=>l.angle===0));
});
