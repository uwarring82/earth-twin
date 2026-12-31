'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {bounds,probe,resample,paint,create}=require('../src/live-ocean.js');
const {inspect}=require('../src/live-terrain.js');
const {sample,height,trace}=require('../src/live-contours.js');

const box={id:'sea',u:.5,v:.5,w:32,h:32,sx:128,sy:128,z:13};
const view={lat:0,lon:0};
const grid=(w,h,fn)=>({w,h,grid:Float32Array.from({length:w*h},(_,k)=>fn(k%w,Math.floor(k/w)))});
const plane=(depth=-500)=>grid(4,4,()=>depth);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,a+' vs '+b);

test('the scheduling hint wraps the date line and never bypasses an island survey',()=>{
  const edge={...box,u:1};
  const seen=[];
  assert.equal(probe(edge,{sample:(_,lon)=>{seen.push(lon);return -3000;}}),'deep');
  assert.ok(seen.every(lon=>lon>=-180&&lon<180) && Math.min(...seen)<-170 && Math.max(...seen)>170);
  assert.equal(probe(edge,{sample:()=>-20}),'mixed');
  assert.equal(probe(edge,{sample:()=>800}),'land');
  assert.equal(probe({...edge,local:{}},{sample:assert.fail}),'mixed');
});

test('north-up Mercator export uses pixel centres and rejects shore and void neighbours',()=>{
  const area={...box,w:8,h:4},data=grid(4,2,(x,y)=>-100-x*8-y*40);
  const at=resample(area,{...data,source:'noaa'});
  // Pixel (3,1) lies at fractional source indices (1.25,0.25).
  near(at(1)(3),-120);
  near(at(2)(4),-144);
  for(const k of [1,2,5,6]){
    const value=data.grid[k];
    for(const invalid of [NaN,10]){
      data.grid[k]=invalid;
      assert.ok(Number.isNaN(at(1)(3)));
    }
    data.grid[k]=value;
  }
});

test('geographic WCS bounds and polar row spacing are projected independently',()=>{
  const area={...box,u:.55,v:.25,sx:18,sy:10,w:20,h:10};
  const extent=bounds(area);
  near(extent.west,8);near(extent.east,28);
  near(extent.north,72.732786);near(extent.south,58.226282);
  // A padded grid with known depth in terms of degrees, rather than row number.
  const data={west:6,east:30,north:75,south:55,source:'emodnet',
    ...grid(24,20,(x,y)=>-500-(6.5+x)+2*(74.5-y))};
  const at=resample(area,data);
  for(const j of [0,5,9])for(const i of [1,15]){
    const y=.2+(j+.5)/100;
    const lat=360/Math.PI*Math.atan(Math.exp((.5-y)*2*Math.PI))-90;
    near(at(j)(i),-500-(8.5+i)+2*lat);
  }
});

test('marine shading preserves the survey mask, dry depressions and the original land patch',()=>{
  const k=16*32+16,n=32*32;
  const patch={...box,coast:true,outline:true,bytes:new Uint8ClampedArray(4*n).fill(255),
    grid:new Float32Array(n),survey:new Uint8Array(n),levels:new Map()};
  patch.survey[k-2]=1;                 // surveyed island, even below zero
  patch.grid[k-2]=-3;
  patch.grid[k-1]=-11;                 // dry polder
  patch.bytes[4*(k-1)+1]=0;
  patch.survey[k]=2;                   // surveyed sea overrides coarse land tint
  patch.bytes[4*k+1]=0;
  patch.grid[k+1]=17;                  // positive land in a generalized sea polygon
  const p=paint(box,patch,{source:'noaa',...plane()});
  assert.deepEqual([...p.grid.slice(k-2,k+3)],[-3,-11,-500,17,-500]);
  assert.deepEqual([...p.wet.slice(k-2,k+3)],[0,0,1,0,1]);
  assert.equal(p.bytes[4*k+1],255);
  assert.equal(patch.grid[k],0);assert.equal(patch.bytes[4*k+1],0);
  assert.equal(paint(box,patch,{source:'noaa',...plane(NaN)}),patch);
  const deep=inspect(p,view);
  assert.equal(deep.source,'noaa');assert.equal(deep.height,-500);
  near(deep.step,40075016.686/(128*4));
  const local=paint(box,null,{...bounds(box),source:'emodnet',...plane(-163)});
  const shelf=inspect(local,view);
  assert.equal(shelf.source,'emodnet');assert.equal(shelf.height,-163);
  near(shelf.step,111320/960);
});

test('isobaths use a separate adaptive interval and stop at unknown or dry pixels',()=>{
  const slope=m=>paint(box,null,{...grid(32,32,(_,y)=>-100-m*y),source:'noaa'});
  const read=p=>sample(p,view,12500,300,300,true);
  const p=slope(4),gentle=read(p),steep=read(slope(40));
  assert.ok(steep.step>gentle.step && gentle.step>=5);
  const lines=trace(gentle);
  assert.ok(lines.length>0 && lines.every(l=>l.z<0 && l.z%gentle.step===0));
  assert.deepEqual(trace(sample(p,view,12500,300,300)),[]);
  assert.deepEqual(trace(read(slope(0))),[]);
  near(height(p,.5,0,[],true),-162);
  assert.ok(Number.isNaN(height(p,.5,0,[])));
  assert.ok(Number.isNaN(height({...p,wet:undefined},.5,0,[],true)));
  for(const k of [495,496,527,528]){
    p.wet[k]=0;
    assert.ok(Number.isNaN(height(p,.5,0,[],true)));
    p.wet[k]=1;
    p.bytes[4*k]=0;
    assert.ok(Number.isNaN(height(p,.5,0,[],true)));
    p.bytes[4*k]=255;
  }
  for(let y=0;y<32;y++)p.wet[y*32+16]=0;
  const split=trace(read(p));
  assert.ok(split.length>0 && split.every(l=>l.points.every(q=>q.x<150)||l.points.every(q=>q.x>150)));
});

test('a valid regional grid wins, missing or rejected coverage falls back to NOAA',async()=>{
  for(const [regional,source] of [[()=>plane(-7),'emodnet'],[()=>plane(NaN),'noaa'],
    [()=>plane(350),'noaa'],[()=>{throw Error('offline');},'noaa']]){
    const calls=[];
    const ocean=create(null,{fetchGrid:b=>{calls.push(b);return plane();}},
      {eligible:()=>true,fetchGrid:b=>{calls.push(b);return regional();}});
    const field=await ocean.read(box,new AbortController().signal);
    assert.deepEqual(calls,source==='noaa'?[bounds(box),box]:[bounds(box)]);
    assert.equal(field.source,source);
    assert.equal(field.deep,source==='noaa');
  }
});

test('an aborted regional read cannot trigger global fallback or poison a later retry',async()=>{
  const request=new AbortController();
  let called=0,globalCalls=0;
  const ocean=create(null,{fetchGrid:()=>{globalCalls++;return plane();}},
    {eligible:()=>true,fetchGrid:async(_,signal)=>{
      if(++called===1){
        await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
      }
      return plane(-87);
    }});
  const read=ocean.read(box,request.signal);
  request.abort();
  await assert.rejects(read);
  assert.equal(globalCalls,0);
  assert.equal((await ocean.read(box,new AbortController().signal)).source,'emodnet');
  assert.equal(called,2);
});

test('the four-view cache refreshes hits, evicts the oldest view and permits failed reads to retry',async()=>{
  const calls=[];
  const ocean=create(null,{fetchGrid:({id})=>{
    calls.push(id);
    return calls.length===1?plane(NaN):plane();
  }},{eligible:()=>false});
  const read=id=>ocean.read({...box,id},new AbortController().signal);
  await assert.rejects(read('a'));
  const a=await read('a');
  for(const key of ['b','c','d'])await read(key);
  assert.equal(await read('a'),a);
  await read('e');await read('b');
  assert.deepEqual(calls,['a','a','b','c','d','e','b']);
});

test('a clipped regional grid never extends into gaps, only its ink fades',()=>{
  const area=bounds(box);
  const clipped={...area,west:0,north:0,source:'emodnet',...plane(-20)};
  const patch=paint(box,null,clipped);
  assert.ok(Number.isNaN(patch.grid[10*32+24]));
  assert.ok(Number.isNaN(patch.grid[24*32+10]));
  for(let i=16;i<31;i++){
    assert.equal(patch.grid[30*32+i],-20);
    assert.ok(patch.fade[30*32+i]<=patch.fade[30*32+i+1]);
  }
  assert.ok(patch.fade[30*32+16]<5 && patch.fade[30*32+30]===255);
});

test('a cancelled request cannot return an already cached ocean view',async()=>{
  const ocean=create(null,{fetchGrid:()=>plane()},{eligible:()=>false});
  await ocean.read(box,new AbortController().signal);
  await assert.rejects(ocean.read(box,AbortSignal.abort()),/Cancelled/);
});

test('stopping a gesture on the same coastal patch resumes an interrupted ocean request',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const tile=new Float32Array(65536).fill(-400),calls=[];
  const ocean={probe:()=>'mixed',read:async(_,signal)=>{
    calls.push(signal);
    if(calls.length===1)await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
    return {...plane(-630),source:'noaa'};
  }};
  const layer=LiveTerrain.create(()=>{},async()=>tile,assert.fail,null,ocean);
  const draw=moving=>layer.update({...view,zoom:128},185,390,844,moving);
  const wait=async()=>{
    draw(false);t.mock.timers.tick(180);
    await new Promise(resolve=>setImmediate(resolve));
  };
  await wait();
  assert.equal(look().source,'mapzen');
  assert.equal(layer.loading(),true);
  draw(true);
  assert.equal(calls[0].aborted,true);
  await wait();
  assert.equal(calls.length,2);
  assert.equal(look().source,'noaa');
  assert.equal(look().height,-630);
  assert.equal(layer.loading(),false);
  function look(){return inspect(draw(false),view);}
});

test('a land timeout does not abort a slower coastal depth export',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let signal,finish,aborted=0;
  const ocean={probe:()=>'mixed',read:(_,s)=>{
    signal=s;
    return new Promise(resolve=>{finish=resolve;});
  }};
  const delayed=(_,s)=>new Promise((resolve,reject)=>{
    s.addEventListener('abort',()=>{aborted++;reject(Error('Land timeout'));},{once:true});
  });
  const layer=LiveTerrain.create(()=>{},delayed,assert.fail,null,ocean);
  const draw=()=>layer.update({...view,zoom:128},185,390,844,false);
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  draw();
  t.mock.timers.tick(180);
  t.mock.timers.tick(20000);
  await flush();
  assert.equal(aborted,5);
  assert.equal(signal.aborted,false);
  assert.equal(layer.loading(),true);
  finish({...plane(-63),source:'noaa',deep:false});
  await flush();
  assert.equal(inspect(draw(),view).height,-63);
  assert.equal(layer.loading(),false);
  assert.equal(draw().partial,true);
});
