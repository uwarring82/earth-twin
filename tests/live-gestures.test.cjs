'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Projection=require('../src/projection.js');
const {attach,maxZoom}=require('../src/live-gestures.js');

function camera(start={lat:22,lon:178,zoom:1},onTap){
  let view=start, moving=false, time=0;
  const handlers={}, captured=new Set();
  const canvas={
    addEventListener(name,fn){handlers[name]=fn;},
    getBoundingClientRect:()=>({left:25,top:15,width:500,height:600}),
    setPointerCapture:id=>captured.add(id),
    hasPointerCapture:id=>captured.has(id),
    releasePointerCapture:id=>captured.delete(id)
  };
  const controls=attach(canvas,{
    onTap,getView:()=>view,
    setView:(v,active)=>{view=v;moving=active;},
    radius:()=>200,
    reset:()=>{view=start;}
  });
  function send(type,id,x=0,y=0,extra={}){
    let prevented=false;
    handlers[type]({type,pointerId:id,button:0,clientX:275+x,clientY:315-y,
      timeStamp:time+=30,preventDefault:()=>{prevented=true;},...extra});
    if(['pointerup','pointercancel','lostpointercapture'].includes(type))captured.delete(id);
    return prevented;
  }
  function under(x,y){
    return Projection.basis(view.lat,view.lon).invert(x/(200*view.zoom),y/(200*view.zoom));
  }
  return {send,under,captured,...controls,get view(){return view;},get moving(){return moving;}};
}
function samePoint(a,b){
  assert.ok(Math.abs(a.lat-b.lat)<1e-8,JSON.stringify([a,b]));
  assert.ok(Math.abs(Projection.wrap(a.lon-b.lon))<1e-8,JSON.stringify([a,b]));
}

test('drag through the date line, pinch and pan, then lift one finger and continue',()=>{
  const c=camera(), {send,under}=c;
  const original=under(55,-12);
  send('pointerdown',1,55,-12);
  send('pointermove',1,10,5);
  samePoint(original,under(10,5));
  assert.ok(c.view.lon<0);
  const mid=under(45,5), before=c.view;
  send('pointerdown',2,80,5);
  assert.deepEqual(c.view,before);
  send('pointermove',1,-10,25);
  send('pointermove',2,130,25);
  assert.equal(c.view.zoom,2);
  samePoint(mid,under(60,25));
  assert.equal(c.moving,true);
  const remaining=under(130,25), pinch=c.view;
  send('pointerup',1,-10,25);
  send('lostpointercapture',1);
  assert.deepEqual(c.view,pinch);
  send('pointermove',2,110,15);
  samePoint(remaining,under(110,15));
  send('pointerup',2,110,15);
  assert.equal(c.moving,false);
});

test('a close pinch reaches the 3072× limit without losing the point under its midpoint',()=>{
  assert.equal(maxZoom,3072);
  const c=camera(), {send,under}=c;
  c.zoom(384);
  const anchor=under(30,18);
  send('pointerdown',1,20,18);
  send('pointerdown',2,40,18);
  send('pointermove',1,-90,18);
  send('pointermove',2,150,18);
  assert.equal(c.view.zoom,maxZoom);
  samePoint(anchor,under(30,18));
  send('pointerup',1,-90,18);
  send('pointerup',2,150,18);
  assert.equal(c.moving,false);
});

test('wheel zoom and one-finger panning preserve an anchor across the date line at full zoom',()=>{
  const c=camera({lat:39,lon:179.999,zoom:2048}), {send,under}=c;
  const anchor=under(60,-40);
  send('wheel',0,60,-40,{deltaMode:0,deltaY:-400});
  assert.equal(c.view.zoom,maxZoom);
  samePoint(anchor,under(60,-40));
  send('pointerdown',1,60,-40);
  send('pointermove',1,-100,80);
  assert.ok(c.view.lon<0);
  samePoint(anchor,under(-100,80));
  send('pointerup',1,-100,80);
});

test('pinching out, extra contacts, pointer cancellation and external reset are stable',()=>{
  const c=camera(), {send}=c;
  send('pointerdown',5,-10);
  send('pointerdown',6,10);
  send('pointermove',5,-150);
  send('pointermove',6,150);
  assert.equal(c.view.zoom,15);
  send('pointerdown',7,120);
  send('pointermove',7,70);
  assert.equal(c.view.zoom,15);
  send('pointercancel',7);
  send('pointermove',6,-150);
  assert.equal(c.view.zoom,1);
  send('lostpointercapture',5);
  const p=c.under(-150,0);
  send('pointermove',6,-130);
  samePoint(p,c.under(-130,0));
  c.cancel();
  assert.equal(c.moving,false);
  assert.equal(c.captured.size,0);
  const end=c.view;
  send('pointermove',6,-110);
  assert.deepEqual(c.view,end);
});

test('double tap and wheel both zoom at the selected point, ignoring tap jitter',()=>{
  const c=camera(), {send,under}=c;
  const p=under(-80,25);
  for(let i=0;i<2;i++){
    send('pointerdown',1,-80,25);
    send('pointermove',1,-79,24);
    send('pointerup',1,-80,25);
  }
  assert.equal(c.view.zoom,2);
  samePoint(p,under(-80,25));
  assert.equal(send('wheel',0,-80,25,{deltaMode:0,deltaY:-40,ctrlKey:true}),true);
  assert.ok(c.view.zoom>2);
  samePoint(p,under(-80,25));
  c.cancel();
});

test('over-pole longitude branch and limb or pole singularities remain navigable',()=>{
  const c=camera({lat:60,lon:-178,zoom:1});
  const p=c.under(0,170);
  assert.ok(Math.abs(Projection.wrap(p.lon-c.view.lon))>90);
  c.send('pointerdown',1,0,170);
  c.send('pointermove',1,12,168);
  samePoint(p,c.under(12,168));
  c.cancel();
  for(const lat of [-90,0,90]){
    const globe=camera({lat,lon:-180,zoom:1});
    globe.send('pointerdown',1);
    for(const [x,y] of [[5,5],[200,0],[240,0],[-140,-143],[0,200],[0,0]]){
      globe.send('pointermove',1,x,y);
      assert.ok(Math.abs(globe.view.lat)<=90);
      assert.ok(globe.view.lon>=-180&&globe.view.lon<180);
    }
    globe.send('pointercancel',1);
    assert.equal(globe.view.zoom,1);
  }
});

test('keyboard and button zoom share bounds, preserve browser shortcuts and reset',()=>{
  const c=camera(), initial=c.view;
  const key=(key,ctrlKey=false)=>c.send('keydown',0,0,0,{key,ctrlKey});
  assert.equal(key('+',true),false);
  assert.equal(key('Enter'),false);
  assert.deepEqual(c.view,initial);
  c.zoom(maxZoom*2);
  assert.equal(c.view.zoom,maxZoom);
  assert.equal(key('+'),true);
  assert.equal(c.view.zoom,maxZoom);
  assert.equal(key('-'),true);
  assert.equal(c.view.zoom,maxZoom/1.5);
  key('Home');
  c.zoom(6);
  assert.equal(key('-'),true);
  assert.equal(c.view.zoom,4);
  key('ArrowRight');
  key('ArrowDown');
  assert.equal(c.view.lon,-179.5);
  assert.equal(c.view.lat,19.5);
  key('Home');
  assert.deepEqual(c.view,initial);
  c.zoom(.5);
  assert.equal(c.view.zoom,1);
});

test('one tap waits for the double-tap window, then reveals controls exactly once',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let taps=0;
  const c=camera(undefined,()=>taps++);
  c.send('pointerdown',1);
  c.send('pointermove',1,2,1);
  c.send('pointerup',1,2,1);
  c.send('lostpointercapture',1);
  t.mock.timers.tick(319);
  assert.equal(taps,0);
  t.mock.timers.tick(1);
  assert.equal(taps,1);
  t.mock.timers.tick(4000);
  assert.equal(taps,1);
  assert.equal(c.view.zoom,1);
});

test('double tap, drag, pinch, cancellation and wheel leave no pending reveal',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const action of ['double','drag','pinch','wheel','cancel','lost','key']){
    let taps=0;
    const c=camera(undefined,()=>taps++), {send}=c;
    send('pointerdown',1);
    send('pointerup',1);
    t.mock.timers.tick(120);
    if(action==='wheel')send('wheel',0,0,0,{deltaY:-40,deltaMode:0});
    else if(action==='cancel')c.cancel();
    else if(action==='key')send('keydown',0,0,0,{key:'Home'});
    else{
      send('pointerdown',2);
      if(action==='drag')send('pointermove',2,45);
      if(action==='pinch'){
        send('pointerdown',3,20);
        send('pointermove',3,170);
        send('pointerup',3,170);
        assert.equal(c.view.zoom,8.5);
      }
      send(action==='lost'?'lostpointercapture':'pointerup',2);
    }
    t.mock.timers.tick(1000);
    assert.equal(taps,0,action);
    if(action==='double')assert.equal(c.view.zoom,2);
  }
});
