'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Projection=require('../src/projection.js');
const {plan,locate}=require('../src/live-terrain.js');
const {software}=require('../src/live-earth.js');
const {frame,extent,limit,zoomAt,drag,maxZoom}=require('../src/live-scope.js');

const rad=Math.PI/180;
// A small deterministic generator keeps failures reproducible.
function random(seed){
  let a=seed>>>0;
  return ()=>{
    a=(a+0x6D2B79F5)>>>0;
    let t=Math.imul(a^(a>>>15),1|a);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
const near=(a,b,tolerance)=>assert.ok(Math.abs(a-b)<=tolerance,a+' vs '+b);

test('without roll or offset the window is the north-up camera',()=>{
  const view={lat:23,lon:-71,zoom:1}, f=frame(view), camera=Projection.basis(23,-71);
  assert.deepEqual([f.cr,f.sr,f.x,f.y,f.qx,f.qy,f.qz],[1,0,0,0,0,0,1]);
  near(f.centre.lat,23,1e-12);near(f.centre.lon,-71,1e-12);
  near(f.s,Math.sin(23*rad),1e-15);
  for(const [x,y] of [[0,0],[.3,-.2],[-.6,.7]]){
    assert.deepEqual(f.invert(x,y),camera.invert(x,y));
    const place=camera.invert(x,y);
    assert.deepEqual(f.project(place),camera.project(place));
  }
  assert.equal(f.invert(.8,.7),null);
});

test('a positive roll turns north anticlockwise and round trips',()=>{
  const next=random(7);
  for(const roll of [0,30,90,-135,180]){
    const f=frame({lat:10,lon:40,roll,zoom:1}), north=f.project({lat:10.001,lon:40});
    const length=Math.hypot(north.x,north.y);
    near(north.x/length,-Math.sin(roll*rad),1e-9);
    near(north.y/length,Math.cos(roll*rad),1e-9);
  }
  for(let i=0;i<500;i++){
    const f=frame({lat:180*next()-90,lon:360*next()-180,roll:360*next(),zoom:1});
    const r=.98*Math.sqrt(next()), a=2*Math.PI*next(), x=r*Math.cos(a), y=r*Math.sin(a);
    const back=f.project(f.invert(x,y));
    near(back.x,x,1e-9);near(back.y,y,1e-9);
    assert.ok(back.z>0);
  }
});

test('the window centre is the place under the offset, kept exact for the patch',()=>{
  const view={lat:-12,lon:100,roll:25,zoom:64,x:.31,y:-.44}, f=frame(view);
  const again=f.project(f.centre);
  near(again.x,.31,1e-12);near(again.y,-.44,1e-12);
  near(f.s,Math.sin(f.centre.lat*rad),1e-12);
  near(f.lon,f.centre.lon,0);
  near(f.qz,Math.sqrt(1-.31*.31-.44*.44),1e-15);
  assert.equal(frame({lat:0,lon:0,zoom:8,x:.9,y:.9}).centre,null);
});

test('the eyepiece stays on the disc and the whole Earth fills it at 1×',()=>{
  const next=random(11);
  assert.deepEqual(limit({zoom:1,x:.4,y:-.2},200,400,400),{zoom:1,x:0,y:0});
  assert.equal(limit({zoom:9999,x:0,y:0},200,400,400).zoom,maxZoom);
  assert.equal(limit({zoom:.2,x:0,y:0},200,400,400).zoom,1);
  for(let i=0;i<300;i++){
    const zoom=1+60*next(), view=limit({zoom,x:4*next()-2,y:4*next()-2,roll:12},180,360,300);
    const field=300/(2*180*zoom);
    assert.ok(Math.hypot(view.x,view.y)<=Math.max(0,1-field)+1e-12);
    assert.equal(view.roll,12);
  }
  const inside={zoom:8,x:.2,y:.1};
  assert.deepEqual(limit(inside,180,360,360),inside);
});

test('zooming keeps the pointed place and dragging carries it with the finger',()=>{
  const view={zoom:6,x:.2,y:-.1,roll:40}, point={x:57,y:-91}, R=200;
  const under=v=>[v.x+point.x/(R*v.zoom),v.y+point.y/(R*v.zoom)];
  const closer=zoomAt(view,point,24,R);
  assert.equal(closer.zoom,24);
  near(under(closer)[0],under(view)[0],1e-15);near(under(closer)[1],under(view)[1],1e-15);
  assert.equal(zoomAt(view,point,1e9,R).zoom,maxZoom);
  assert.equal(zoomAt(view,point,.1,R).zoom,1);
  const moved=drag(view,{x:10,y:10},{x:40,y:-20},R);
  near(moved.x,view.x-30/(R*6),1e-15);near(moved.y,view.y+30/(R*6),1e-15);
});

test('the tile plan covers every oblique, rolled window or declines it',()=>{
  const next=random(23), size={w:360,h:360,R:180};
  let planned=0, declined=0;
  for(let i=0;i<4000;i++){
    const zoom=2**(2+9.5*next());
    const view=limit({lat:150*next()-75,lon:360*next()-180,roll:360*next(),zoom,
      x:2*next()-1,y:2*next()-1},size.R,size.w,size.h);
    const f=frame(view);
    if(!f.centre || Math.abs(f.centre.lat)>=85)continue;
    const footprint=extent(f,size.w,size.h,size.R*zoom);
    const box=footprint && plan({lat:f.centre.lat,lon:f.centre.lon,zoom,extent:footprint},size.R,size.w,size.h,null);
    if(!box){declined++;continue;}
    planned++;
    const out=[];
    for(let a=-10;a<=10;a++)for(let b=-10;b<=10;b++){
      const place=f.invert(f.x+a/10*size.w/(2*size.R*zoom),f.y+b/10*size.h/(2*size.R*zoom));
      // Web Mercator ends at 85.05°. Beyond it the global map remains.
      if(!place || Math.abs(place.lat)>85)continue;
      assert.ok(locate(box,.5+place.lon/360,Math.sin(place.lat*rad),out),
        JSON.stringify({view,place,box:box.id,out}));
    }
  }
  assert.ok(planned>1500 && declined>20,JSON.stringify({planned,declined}));
});

test('straight down, the window asks for the same level as the globe or one coarser',()=>{
  for(const [lat,lon,zoom] of [[47.99,7.85,3072],[11.35,142.25,192],[-33.9,18.4,640],[64,-21,96],[0,0,8]]){
    const globe=plan({lat,lon,zoom},180,360,360,null);
    const f=frame({lat,lon,roll:0,zoom,x:0,y:0});
    const scope=plan({lat,lon,zoom,extent:extent(f,360,360,180*zoom)},180,360,360,null);
    assert.ok(scope && globe.z-scope.z>=0 && globe.z-scope.z<=1,JSON.stringify({lat,zoom,globe:globe.z,scope:scope?.z}));
  }
});

test('towards the limb the footprint grows until the global map takes over',()=>{
  const levels=[];
  for(const x of [0,.5,.8,.95,.995]){
    const f=frame({lat:0,lon:0,roll:0,zoom:256,x,y:0});
    const footprint=extent(f,360,360,180*256);
    const box=plan({lat:f.centre.lat,lon:f.centre.lon,zoom:256,extent:footprint},180,360,360,null);
    levels.push(box?box.z:0);
  }
  for(let i=1;i<levels.length;i++)assert.ok(levels[i]<=levels[i-1],levels.join());
  assert.ok(levels[0]>levels[3],levels.join());
});

test('a window holding a pole or leaving the disc has no local footprint',()=>{
  const polar=frame({lat:80,lon:0,roll:0,zoom:4,x:0,y:.17});
  assert.ok(Math.abs(polar.project({lat:90,lon:0}).y-.1736)<1e-3);
  assert.equal(extent(polar,360,360,720),null);
  assert.equal(extent(frame({lat:0,lon:0,zoom:8,x:.9,y:.9}),360,360,1440),null);
  assert.equal(extent(frame({lat:0,lon:0,zoom:8}),0,360,1440),null);
});

test('where the limb crosses the window, the footprint follows the limb',()=>{
  const out=[];
  for(const [zoom,x,y,roll] of [[4,.75,0,0],[6,-.62,.62,35],[16,.2,-.97,210],[48,.985,.1,90]]){
    const view={lat:-20,lon:-30,roll,zoom,x,y}, f=frame(view), R=180*zoom;
    const footprint=extent(f,480,480,R), hx=240/R;
    assert.ok(footprint, JSON.stringify(view));
    const box=plan({lat:f.centre.lat,lon:f.centre.lon,zoom,extent:footprint},180,480,480,null);
    if(!box)continue;
    let seen=0;
    for(let a=-40;a<=40;a++)for(let b=-40;b<=40;b++){
      const place=f.invert(x+a/40*hx,y+b/40*hx);
      if(!place || Math.abs(place.lat)>85)continue;
      seen++;
      assert.ok(locate(box,.5+place.lon/360,Math.sin(place.lat*rad),out),JSON.stringify({view,place,box:box.id}));
    }
    assert.ok(seen>100 && seen<81*81);
  }
});

// Software frames on a synthetic map. Red holds city light, alpha the gain.
function world(w,h,seed){
  const next=random(seed), bytes=new Uint8ClampedArray(4*w*h);
  for(let k=0;k<bytes.length;k+=4)bytes.set([255*next(),255*next(),255*next(),96+64*next()],k);
  return {w,h,bytes};
}
function shot(map,w,h,R,view,sun,scope){
  let pixels;
  const ctx={createImageData:(a,b)=>({data:new Uint8ClampedArray(4*a*b)}),putImageData:im=>{pixels=im.data;}};
  const camera=Projection.basis(view.lat,view.lon);
  software(ctx,map)(w,h,R,camera,camera.project(sun),null,0,null,0,1,scope);
  return pixels;
}

test('the software frame is unchanged by an empty window and exact under an offset',()=>{
  const map=world(64,32,3), view={lat:18,lon:-40}, sun={lat:-10,lon:-75};
  const plain=shot(map,96,96,48,view,sun);
  assert.deepEqual(shot(map,96,96,48,view,sun,frame({...view,zoom:1})),plain);
  // A 4× window, 40 px right and 24 px below the disc centre, is a crop
  // of the whole disc drawn at four times the radius.
  const whole=shot(map,256,256,128,view,sun);
  const part=shot(map,64,64,128,view,sun,frame({...view,zoom:4,x:40/128,y:-24/128}));
  for(let j=0;j<64;j++)for(let i=0;i<64;i++)for(let k=0;k<4;k++){
    assert.equal(part[4*(j*64+i)+k],whole[4*((j+120)*256+i+136)+k]);
  }
});

test('a quarter turn carries the night side with it',()=>{
  const map=world(64,32,5), view={lat:-30,lon:120}, sun={lat:30,lon:-60};
  const base=shot(map,80,80,40,view,sun), turned=shot(map,80,80,40,view,sun,frame({...view,roll:90,zoom:1}));
  let lit=0;
  for(let j=0;j<80;j++)for(let i=0;i<80;i++)for(let k=0;k<3;k++){
    const a=turned[4*(j*80+i)+k], b=base[4*(i*80+79-j)+k];
    assert.ok(Math.abs(a-b)<=1,JSON.stringify({i,j,k,a,b}));
    lit+=a;
  }
  assert.ok(lit>1000);
});
