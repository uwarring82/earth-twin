'use strict';
// Offline check of the published telescope module after
// scripts/build.py --hosted. Requires Playwright and Chromium. Set
// CHROMIUM_PATH for a local executable, SOFTWARE=1 to run without WebGL.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const catalogue=require('../data/catalogue.json');

const site='https://example.invalid/', folder=join(__dirname,'../dist/scope');
const types={mjs:'text/javascript',json:'application/json',webp:'image/webp'};
const host=`<!doctype html><meta charset="utf-8"><title>Telescope host</title>
<style>body{margin:0;background:#222223;height:1600px}
.eye{position:relative;float:left;width:360px;height:360px;margin:20px;border-radius:50%;overflow:hidden;background:#0b1525}</style>
<div class="eye" id="gpu"></div><div class="eye" id="cpu"></div>`;

async function serve(page,damage){
  await page.route('https://**/*',route=>route.abort());
  await page.route(site+'**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/earth-phases/live.html')return route.fulfill({contentType:'text/html',body:host});
    const name=path.replace('/earth-twin/scope/','');
    if(!fs.existsSync(join(folder,name)))return route.fulfill({status:404,body:''});
    let body=fs.readFileSync(join(folder,name));
    if(name===damage)body=Buffer.concat([body,Buffer.from(' ')]);
    return route.fulfill({contentType:types[name.split('.').pop()],body});
  });
  await page.goto(site+'earth-phases/live.html');
}

// Mean absolute difference of two PNG screenshots, and the share of
// pixels with a large one.
function compare(page,a,b){
  return page.evaluate(async shots=>{
    const data=[];
    for(const shot of shots){
      const img=new Image();
      img.src='data:image/png;base64,'+shot;
      await img.decode();
      const c=document.createElement('canvas');
      c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d');
      ctx.drawImage(img,0,0);
      data.push(ctx.getImageData(0,0,c.width,c.height).data);
    }
    let sum=0,large=0,light=0;
    for(let k=0;k<data[0].length;k+=4){
      let worst=0;
      for(let j=0;j<3;j++){
        const d=Math.abs(data[0][k+j]-data[1][k+j]);
        sum+=d;worst=Math.max(worst,d);light+=data[0][k+j];
      }
      if(worst>40)large++;
    }
    const n=data[0].length/4;
    return {mean:sum/(3*n),large:large/n,light:light/(3*n)};
  },[a.toString('base64'),b.toString('base64')]);
}

async function check(browser){
  const page=await browser.newPage({viewport:{width:820,height:600},hasTouch:true});
  page.setDefaultTimeout(15000);
  const errors=[],tiles=[],tileRoot='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
  page.on('pageerror',error=>errors.push(error.message));
  await serve(page);
  // The same periodic ridge field as the entrance check. A shifted or
  // mis-scaled patch moves its stripes by whole pixels.
  const tile=Buffer.from(await page.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=c.height=256;
    const ctx=c.getContext('2d'), image=ctx.createImageData(256,256);
    for(let y=0;y<256;y++)for(let x=0;x<256;x++){
      const code=32768+1200+Math.round(900*Math.sin((x+y)*Math.PI/16));
      image.data.set([code>>8,code&255,0,255],4*(256*y+x));
    }
    ctx.putImageData(image,0,0);
    return c.toDataURL().split(',')[1];
  }),'base64');
  await page.route(tileRoot+'**',route=>{
    tiles.push(route.request().url().slice(tileRoot.length).replace('.png',''));
    return route.fulfill({contentType:'image/png',body:tile});
  });

  const webgl=await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
  assert.equal(webgl,process.env.SOFTWARE!=='1','run with SOFTWARE=1 only without WebGL');
  const facts=await page.evaluate(async url=>{
    const scope=window.scope=await import(url);
    window.changes=[];
    window.eyes={};
    for(const id of ['gpu','cpu']){
      window.eyes[id]=await scope.create(document.getElementById(id),{software:id==='cpu',label:'Earth',
        onchange:state=>{if(id==='gpu')window.changes.push(state);}});
    }
    window.both=fn=>Object.values(window.eyes).forEach(fn);
    window.both(eye=>eye.set({observer:{lat:46.5,lon:9,roll:40},sun:{lat:-20,lon:-25}}));
    return {version:scope.version,api:scope.api,maxZoom:scope.maxZoom,credits:Object.keys(scope.credits),
      eye:window.eyes.gpu.interface,leaked:Object.keys(window).filter(k=>/^(Live|Projection$|Terrain$)/.test(k))};
  },site+'earth-twin/scope/earth-twin-scope.mjs');
  assert.deepEqual(facts,{version:catalogue.version,api:1,maxZoom:3072,
    credits:['etopo','mapterhorn','mapzen','land','noaa','emodnet'],eye:1,leaked:[]});

  const state=id=>page.evaluate(id=>window.eyes[id].state(),id);
  const settled=()=>page.waitForFunction(()=>Object.values(window.eyes).every(eye=>{
    const s=eye.state();
    return s && !s.loading;
  }));
  const shots=async()=>{
    // Two animation frames let both canvases present the settled view.
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    return [await page.locator('#gpu').screenshot(),await page.locator('#cpu').screenshot()];
  };
  const canvas=page.locator('#gpu canvas').first();

  // The whole disc, rolled. Both renderers agree, apart from the limb's edge.
  await settled();
  let s=await state('gpu');
  assert.deepEqual([s.zoom,s.x,s.y,s.sources,s.relief,s.contours],[1,0,0,['etopo'],null,null]);
  assert.ok(Math.abs(s.centre.lat-46.5)<1e-9 && Math.abs(s.centre.lon-9)<1e-9 && s.obliquity===1);
  assert.equal(await canvas.getAttribute('aria-label'),'Earth');
  assert.equal(await canvas.evaluate(el=>el.style.touchAction),'pan-y');
  let d=await compare(page,...await shots());
  assert.ok(d.light>12 && d.mean<.5 && d.large<.005,'whole disc '+JSON.stringify(d));
  assert.equal(tiles.length,0,'no tile request below 4×');

  // An unmodified wheel over the whole disc scrolls the page. With the
  // modifier it magnifies about the pointer.
  const wheel=options=>canvas.evaluate((el,options)=>{
    const event=new WheelEvent('wheel',{deltaY:-240,cancelable:true,bubbles:true,clientX:260,clientY:150,...options});
    el.dispatchEvent(event);
    return event.defaultPrevented;
  },options);
  assert.equal(await wheel({}),false);
  assert.equal((await page.evaluate(()=>window.eyes.gpu.view())).zoom,1);
  assert.equal(await wheel({ctrlKey:true}),true);
  await page.waitForFunction(()=>window.eyes.gpu.view().zoom>1.5);
  assert.equal(await canvas.evaluate(el=>el.style.touchAction),'none');
  assert.equal(await wheel({}),true,'a magnified window owns the wheel');

  // Keys: plus, arrows, then Home for the whole disc.
  await canvas.focus();
  await page.keyboard.press('Home');
  assert.deepEqual(await page.evaluate(()=>window.eyes.gpu.view()),{zoom:1,x:0,y:0});
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  await page.keyboard.press('ArrowRight');
  let view=await page.evaluate(()=>window.eyes.gpu.view());
  assert.ok(Math.abs(view.zoom-2.25)<1e-9 && Math.abs(view.x-.25/2.25)<1e-9 && view.y===0,JSON.stringify(view));

  // Dragging carries the surface with the pointer. A double click doubles.
  const box=await page.locator('#gpu').boundingBox(), cx=box.x+180, cy=box.y+180;
  await page.mouse.move(cx,cy);
  await page.mouse.down();
  await page.mouse.move(cx-45,cy+18,{steps:4});
  await page.mouse.up();
  let moved=await page.evaluate(()=>window.eyes.gpu.view());
  assert.ok(Math.abs(moved.x-view.x-45/(180*2.25))<1e-6 && Math.abs(moved.y-18/(180*2.25))<1e-6,JSON.stringify(moved));
  await page.mouse.dblclick(cx,cy);
  await page.waitForFunction(()=>Math.abs(window.eyes.gpu.view().zoom-4.5)<1e-9);

  // Two fingers magnify about their midpoint.
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,spread)=>cdp.send('Input.dispatchTouchEvent',{type,
    touchPoints:type==='touchEnd'?[]:[{x:cx-spread,y:cy,id:1},{x:cx+spread,y:cy,id:2}]});
  await page.evaluate(()=>window.eyes.gpu.reset());
  await touch('touchStart',30);
  for(const spread of [40,60,90,120])await touch('touchMove',spread);
  await touch('touchEnd');
  await page.waitForFunction(()=>Math.abs(window.eyes.gpu.view().zoom-4)<.05);
  view=await page.evaluate(()=>window.eyes.gpu.view());
  assert.ok(Math.hypot(view.x,view.y)<1e-6,JSON.stringify(view));

  // The eyepiece never leaves the disc.
  view=await page.evaluate(()=>{window.eyes.gpu.look({zoom:8,x:5,y:5});return window.eyes.gpu.view();});
  assert.ok(Math.abs(Math.hypot(view.x,view.y)-(1-1/8))<1e-9 && view.x===view.y,JSON.stringify(view));

  // Straight down at 512×, then an oblique, rolled window. The tiles cover
  // the place under the centre, and both renderers place the ridges alike.
  const levels={};
  for(const [name,look,cosine] of [['centre',{zoom:512,x:0,y:0},1],['oblique',{zoom:512,x:.36,y:.22},.9066]]){
    tiles.length=0;
    await page.evaluate(look=>window.both(eye=>eye.look(look)),look);
    await page.waitForFunction(look=>Object.values(window.eyes).every(eye=>{
      const s=eye.state();
      return s.x===look.x && s.zoom===look.zoom && s.relief && !s.loading;
    }),look);
    s=await state('gpu');
    assert.equal(s.relief.source,'mapzen');
    assert.ok(Math.abs(s.obliquity-cosine)<1e-3,name+' '+s.obliquity);
    assert.ok(s.sources.includes('mapzen') && s.relief.spacing>0 && s.relief.level>=8,JSON.stringify(s));
    assert.ok(s.contours && s.contours.step>0,'contours at 512×');
    const z=levels[name]=s.relief.level,n=2**z;
    const tx=Math.floor((.5+s.centre.lon/360)*n);
    const ty=Math.floor((.5-Math.atanh(Math.sin(s.centre.lat*Math.PI/180))/(2*Math.PI))*n);
    assert.ok(tiles.includes(z+'/'+tx+'/'+ty),name+' centre tile '+z+'/'+tx+'/'+ty+' of '+tiles.length);
    assert.deepEqual(await state('cpu'),s,'both renderers report the same window');
    assert.equal(await page.locator('#gpu canvas').nth(1).isVisible(),true);
    d=await compare(page,...await shots());
    assert.ok(d.light>12 && d.mean<.5 && d.large<.005,name+' '+JSON.stringify(d));
  }
  // Towards the limb the footprint grows and the tiles get coarser.
  await page.evaluate(()=>window.both(eye=>eye.look({zoom:512,x:.9,y:.43})));
  await page.waitForFunction(()=>Object.values(window.eyes).every(eye=>eye.state().x===.9 && !eye.state().loading));
  s=await state('gpu');
  assert.ok(s.obliquity<.08 && s.relief.level<levels.oblique && levels.oblique<=levels.centre,
    JSON.stringify([levels,s]));

  const changes=await page.evaluate(()=>window.changes.length);
  assert.ok(changes>6,'the host hears about changes');
  await page.evaluate(()=>window.both(eye=>eye.destroy()));
  assert.equal(await page.locator('.eye canvas').count(),0);
  assert.deepEqual(errors,[]);
  await page.close();
}

// A changed file must stop the module before anything is drawn.
async function checkPins(browser){
  const page=await browser.newPage();
  await serve(page,'terrain-coverage.json');
  const failure=await page.evaluate(async url=>{
    const scope=await import(url);
    try{await scope.create(document.getElementById('gpu'));return null;}
    catch(error){return error.name;}
  },site+'earth-twin/scope/earth-twin-scope.mjs');
  assert.equal(failure,'TypeError');
  assert.equal(await page.locator('.eye canvas').count(),0);
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:process.env.SOFTWARE==='1'?['--disable-webgl']:['--enable-unsafe-swiftshader']});
  try{
    await check(browser);
    await checkPins(browser);
    console.log('Telescope module, pinned files, roll, offset, tiles, contours and gestures passed.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
