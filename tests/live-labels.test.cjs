'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Projection=require('../src/projection.js');
const {layout}=require('../src/live-labels.js');
const features=require('../data/live-names.json');

const labels=features.map(f=>({...f,halfWidth:f.names.en.length*4,halfHeight:19}));
const zagros=labels.find(f=>f.names.en==='Zagros Mountains');

test('geological names only fade in at regional scale and follow the surface',()=>{
  function at(zoom){
    return layout({lat:30,lon:52,zoom},180,390,844,[zagros]);
  }
  for(const z of [1,1.3,2,2.1])assert.deepEqual(at(z),[]);
  assert.ok(Math.abs(at(2.625)[0].opacity-.5)<1e-10);
  const [p]=at(3.2);
  assert.equal(p.opacity,1);
  assert.ok(Math.hypot(p.dx,p.dy)<1e-8);
  const [turned]=layout({lat:29,lon:50,zoom:4},180,390,844,[zagros]);
  assert.ok(turned.dx>0 && turned.dy<0);
  const point=Projection.basis(29,50).invert(turned.dx/720,-turned.dy/720);
  assert.ok(Math.abs(point.lat-30)<1e-9 && Math.abs(point.lon-52)<1e-9);
});

test('reject the far side, edge collisions, and crowded or overlapping text',()=>{
  const view={lat:0,lon:0,zoom:4};
  const mark=(lat,lon)=>({...zagros,lat,lon,halfWidth:40});
  const project=(...marks)=>layout(view,185,390,844,marks);
  assert.deepEqual(project(mark(0,180),mark(0,12),mark(27,0)),[]);
  assert.equal(project(mark(0,0),mark(1,1)).length,1);
  const spread=project(mark(-18,0),mark(0,0),mark(11,0),mark(-1,0));
  assert.equal(spread.length,2);
  assert.deepEqual(spread.map(p=>p.label.lat),[0,11]);
});

test('each feature is reachable, including polar terrain, and respects phone and tablet margins',()=>{
  for(const [w,h] of [[390,844],[844,390],[1024,768],[1363,936]]){
    const R=Math.min(.473*w,.45*h);
    for(const f of labels){
      const [first]=layout({...f,zoom:6},R,w,h,labels);
      assert.equal(first.label,f);
    }
    for(let lon=-180;lon<=180;lon+=10)for(let lat=-90;lat<=90;lat+=10){
      for(const zoom of [2.4,3.15,4,6]){
        const visible=layout({lat,lon,zoom},R,w,h,labels);
        assert.ok(visible.length<=2);
        for(const {dx,dy,opacity,label} of visible){
          assert.ok(Math.abs(dx)+label.halfWidth<w/2-14);
          assert.ok(Math.abs(dy)+label.halfHeight<h/2-70);
          assert.ok(opacity>0&&opacity<=1);
        }
      }
    }
  }
});
