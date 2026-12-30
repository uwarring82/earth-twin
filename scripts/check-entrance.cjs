'use strict';
// Optional offline check after scripts/build.py. Requires Playwright and
// Chromium. Set CHROMIUM_PATH for a local executable, SOFTWARE=1 for Canvas.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {maxZoom}=require('../src/live-gestures.js');

async function checkSunLinks(browser){
  const page=await browser.newPage({viewport:{width:320,height:640}});
  try{
    await page.route('https://**/*',route=>route.abort());
    const base=pathToFileURL(join(__dirname,'../dist/index.html')).href;
    await page.goto(base+'#sun/2026-12-22T11:00Z');
    await page.locator('#viewer').waitFor();
    assert.equal(await page.locator('#time').inputValue(),'11:00');
    assert.match(await page.locator('#stamp').textContent(),/22 Dec 2026/);
    await page.locator('#dateBtn').click();
    assert.equal(await page.locator('#date').inputValue(),'2026-12-22');
    await page.goto(base+'#sun/2026-02-30T11:00Z');
    await page.locator('#entrance').waitFor();
    const notice=page.locator('#sunError');
    await notice.waitFor();
    assert.equal(await notice.getAttribute('role'),'status');
    assert.equal(await notice.textContent(),'The requested time could not be shown.');
    await page.evaluate(()=>{location.hash='#live';});
    await notice.waitFor({state:'hidden'});
    await page.evaluate(()=>{location.hash='#place/point-nemo';});
    await page.locator('#nemoView').waitFor();
    await page.evaluate(()=>{location.hash='#sun/2027-03-20T20:25Z';});
    await page.locator('#nemoView').waitFor({state:'hidden'});
    assert.equal(await page.locator('#time').inputValue(),'20:25');
    await page.locator('#scrub').evaluate(el=>{el.value='1226';el.dispatchEvent(new Event('input'));});
    assert.ok(page.url().endsWith('#solar'));
  }finally{await page.close();}
}

async function checkDayPlayback(browser){
  const page=await browser.newPage({reducedMotion:'no-preference'});
  try{
    await page.route('https://**/*',route=>route.abort());
    await page.goto(pathToFileURL(join(__dirname,'../dist/index.html')).href+'#solar');
    const play=page.locator('#play');
    await play.waitFor({state:'visible'});
    assert.ok(await play.isEnabled());
    // Control frame timestamps exactly; count every update via its scrub write.
    await page.evaluate(()=>{
      let now=0,id=0,updates=0;
      const frames=new Map(),scrub=document.querySelector('#scrub'),set=scrub.setAttribute;
      performance.now=()=>now;
      window.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};
      window.cancelAnimationFrame=id=>frames.delete(id);
      scrub.setAttribute=function(name,value){if(name==='aria-valuetext')updates++;return set.call(this,name,value);};
      window.dayFrame=ms=>{
        now+=ms;
        const pending=[...frames.values()];frames.clear();
        for(const fn of pending)fn(now);
        return {minute:Number(scrub.value),updates};
      };
    });
    // Change the preference after load: Play must read it afresh.
    await page.emulateMedia({reducedMotion:'reduce'});
    const frame=ms=>page.evaluate(ms=>window.dayFrame(ms),ms);
    const click=()=>play.evaluate(el=>el.click());
    const initial=await frame(0),at=initial.minute;
    assert.deepEqual(await frame(2000),initial,'no automatic day playback');
    await click();
    assert.equal(await play.getAttribute('aria-label'),'Pause');
    assert.deepEqual(await frame(999),initial,'first step waits a full second');
    assert.deepEqual(await frame(1),{minute:(at+60)%1440,updates:1});
    assert.deepEqual(await frame(500),{minute:(at+60)%1440,updates:1});
    assert.deepEqual(await frame(500),{minute:(at+120)%1440,updates:2});
    await frame(250);await click();
    assert.equal(await play.getAttribute('aria-label'),'Play day');
    assert.deepEqual(await frame(2000),{minute:(at+120)%1440,updates:2},'Pause retains the minute');
    await click();
    assert.deepEqual(await frame(999),{minute:(at+120)%1440,updates:2});
    assert.deepEqual(await frame(1),{minute:(at+180)%1440,updates:3});
    await click();
    await page.locator('#time').evaluate(el=>{el.value='23:35';el.onchange({target:el});});
    await click();
    assert.deepEqual(await frame(1000),{minute:35,updates:5},'hour steps wrap at midnight');
    await click();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await click();
    assert.deepEqual(await frame(500),{minute:65,updates:6},'ordinary playback retains its speed');
    await click();
  }finally{await page.close();}
}

async function check(browser){
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,
    isMobile:true,hasTouch:true,timezoneId:'America/Denver'});
  page.setDefaultTimeout(10000);
  const errors=[], maps=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://**/*',route=>route.abort());
  // Hold a periodic ridge field until the same camera has painted the
  // bundled globe. Terrarium stores metres + 32768 across the RGB bytes.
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
  const tiles=[], tileRoot='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
  let releaseTiles, offline=false;
  const pending=new Promise(resolve=>{releaseTiles=resolve;});
  await page.route(tileRoot+'**',async route=>{
    tiles.push(route.request().url().slice(tileRoot.length));
    if(offline)return route.abort('internetdisconnected');
    await pending;
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},contentType:'image/png',body:tile});
  });
  // Uniform bright infrared fixture, with an independent composite clock.
  const scan='2026-12-31T21:00:00Z';
  const png=Buffer.from(await page.evaluate(()=>{
    const c=document.createElement('canvas');
    c.width=2048;c.height=1024;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#eee';ctx.fillRect(0,0,c.width,c.height);
    return c.toDataURL().split(',')[1];
  }),'base64');
  const xml='<Layer><Name>worldcloudmap_ir108</Name><Dimension name="time" default="'+scan+'"/></Layer>';
  await page.route('https://view.eumetsat.int/**',route=>{
    const params=new URL(route.request().url()).searchParams;
    const map=params.get('request')==='GetMap';
    if(map)maps.push(Date.parse(params.get('time')));
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
      contentType:map?'image/png':'application/xml',body:map?png:xml});
  });

  const globe=page.locator('#earthNow'), clock=page.locator('#liveTime');
  const waitUTC=async utc=>{
    await page.waitForFunction(s=>Date.parse(document.querySelector('#liveTime').dateTime)===Date.parse(s),utc);
    assert.equal(await clock.textContent(),utc.slice(11,19));
  };
  const zoom=z=>page.waitForFunction(expected=>{
    const {zoom,cloudWeight}=document.querySelector('#earthNow').dataset;
    const weight=Number(cloudWeight);
    return Math.abs(Number(zoom)-expected)<.01 &&
      (expected>=3 ? weight===0 : expected===1 ? weight===1 : weight>0&&weight<1);
  },z);
  // Batch repeated key events in a single frame on the software renderer.
  const zoomToLimit=async()=>{
    await globe.evaluate((el,max)=>{
      for(let z=1;z<max;z*=1.5)el.dispatchEvent(new KeyboardEvent('keydown',{key:'+'}));
    },maxZoom);
    await zoom(maxZoom);
    assert.ok(await page.locator('#liveIn').isDisabled());
  };
  const start='2026-12-31T23:59:59Z', midnight='2027-01-01T00:00:00Z';
  await page.clock.setFixedTime(new Date(start));
  const file=join(__dirname,'../dist/index.html');
  // Exercise fragment history and project-relative downloads at a Pages-like
  // path without external requests. Also keep a direct file: run for the ZIP.
  const hosted=process.env.SOFTWARE!=='1', root='https://example.invalid/earth-twin/';
  if(hosted)await page.route(root,route=>route.fulfill({path:file,contentType:'text/html; charset=utf-8'}));
  await page.goto(hosted?root:pathToFileURL(file).href);
  await waitUTC(start);
  assert.ok(await page.locator('#observatory').evaluate(el=>el.hidden));
  await zoom(1);
  const hint=page.locator('#firstHint');
  assert.ok(await hint.isVisible());
  assert.equal(await hint.getAttribute('aria-hidden'),'true');
  assert.equal(await hint.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  assert.ok(await hint.evaluate(el=>el.getBoundingClientRect().top>document.querySelector('#liveTime').getBoundingClientRect().bottom));
  await page.waitForFunction(()=>document.querySelector('#cloudStamp').textContent.includes('21:00'));
  assert.deepEqual(maps,[Date.parse(scan)]);
  await page.clock.setFixedTime(new Date(midnight));
  await waitUTC(midnight);
  // Track actual transitions so a fleeting control reveal during a pinch
  // cannot pass merely because the controls have disappeared by gesture end.
  const toolbar=page.locator('.liveBottom');
  const controls=async shown=>{
    await toolbar.waitFor({state:shown?'visible':'hidden'});
    assert.equal(await page.locator('#liveInfo').isVisible(),shown);
    assert.ok(await clock.isVisible());
  };
  const reveal=async(x=195,y=422)=>{
    await page.touchscreen.tap(x,y);
    await controls(true);
  };
  await controls(false);
  await page.evaluate(()=>{
    const door=document.querySelector('#entrance');
    window.controlChanges=[];
    let active=false;
    new MutationObserver(()=>{
      const now=door.classList.contains('controls-visible');
      if(now!==active)window.controlChanges.push(performance.now());
      active=now;
    }).observe(door,{attributes:true,attributeFilter:['class']});
  });
  const changes=()=>page.evaluate(()=>window.controlChanges);
  const firstTap=await page.evaluate(()=>performance.now());
  await reveal();
  assert.ok(await hint.isHidden());
  await controls(false);
  assert.deepEqual(tiles,[],'the opening globe must not fetch terrain tiles');
  assert.ok(await hint.isHidden(),'hint must not return when controls hide');
  const [shown,hidden]=await changes();
  assert.ok(shown-firstTap>=300,'Opening controls must wait for a potential double tap');
  assert.ok(hidden-shown>=3950 && hidden-shown<5500,'Idle controls should last four seconds');
  await reveal();
  const centre=()=>page.screenshot({clip:{x:155,y:382,width:80,height:80}});
  const cloudy=await centre();
  await page.locator('#liveCloud').tap();
  await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.cloudWeight==='0');
  assert.ok(!(await centre()).equals(cloudy),'The cloud control must change the globe pixels');
  await page.locator('#liveCloud').tap();
  await zoom(1);

  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(([id,x])=>({id,x,y:440}))});
  // Drag dismisses controls. The following pinch, drag and double tap must
  // leave no delayed reveal behind.
  await touch('touchStart',[0,195]);
  await touch('touchMove',[0,215]);
  await touch('touchEnd');
  await controls(false);
  const before=await changes();
  // Two real touch contacts. Let one finger go and pan with the other one.
  const startPinch=async half=>{
    await touch('touchStart',[0,210-half]);
    await touch('touchStart',[0,210-half],[1,210+half]);
  };
  const spread=half=>touch('touchMove',[0,210-half],[1,210+half]);
  await startPinch(35);
  await spread(70);
  await zoom(2);
  await spread(140);
  await zoom(4);
  assert.equal(await page.locator('#cloudStamp').textContent(),'Surface');
  const lon=await globe.getAttribute('data-lon');
  await touch('touchEnd',[0,70]);
  await touch('touchMove',[1,310]);
  await page.waitForFunction(x=>document.querySelector('#earthNow').dataset.lon!==x,lon);
  await touch('touchEnd');
  await zoom(4);
  await startPinch(140);
  await spread(35);
  await touch('touchEnd');
  await zoom(1);
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);
  await page.touchscreen.tap(195,422);
  await page.touchscreen.tap(195,422);
  await zoom(2);
  await globe.press('+');
  await zoom(3);
  assert.deepEqual(await changes(),before);
  await globe.press('Home');
  await zoom(1);
  // At the fixed midnight view the trench is visible before a deeper zoom.
  for(let i=0;i<4;i++)await globe.press('+');
  await zoom(1.5**4);
  await page.waitForFunction(()=>[...document.querySelectorAll('#reliefNames span')]
    .some(el=>el.textContent==='Mariana Trench' && Number(getComputedStyle(el).opacity)>.1));
  assert.ok(await page.locator('#liveIn').isEnabled());
  await zoomToLimit();
  assert.equal(await globe.getAttribute('data-relief'),'base');
  const coarse=await centre();
  releaseTiles();
  await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.relief==='mapzen');
  assert.ok(tiles.length && tiles.every(t=>/^\d+\/\d+\/\d+\.png$/.test(t)));
  assert.ok(!(await centre()).equals(coarse),'terrain must change the rendered pixels at fixed zoom and UTC');
  assert.deepEqual(await changes(),before);
  await globe.press('Enter');
  await controls(true);
  await page.locator('#liveCloud').tap();
  await zoom(1);
  assert.equal(await globe.getAttribute('data-relief'),'base');
  await page.waitForFunction(()=>[...document.querySelectorAll('#reliefNames span')]
    .every(el=>Number(getComputedStyle(el).opacity)===0));
  await page.keyboard.press('Escape');
  await controls(false);
  await globe.press('Tab');
  await controls(true);
  assert.ok(await page.locator('#liveInfo').evaluate(el=>el===document.activeElement));
  // An idle timeout must not strand keyboard focus on an invisible button.
  await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,4100)));
  assert.equal(await page.locator('#entrance.controls-visible #liveInfo:focus-visible').count(),1);
  await page.keyboard.press('Escape');
  await controls(false);
  assert.ok(await globe.evaluate(el=>el===document.activeElement));
  await globe.press('Space');
  await controls(true);
  await globe.press('Home');
  await zoom(1);

  // Simulate return after the six-hour limit. The stale image cannot reappear.
  const visibility=hidden=>page.evaluate(value=>{
    Object.defineProperty(document,'hidden',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await visibility(true);
  const expired='2027-01-01T03:00:01Z';
  await page.clock.setFixedTime(new Date(expired));
  await visibility(false);
  await waitUTC(expired);
  await page.waitForFunction(()=>document.querySelector('#cloudStamp').textContent==='Unavailable');
  assert.equal(await globe.getAttribute('data-cloud-weight'),'0');
  assert.deepEqual(maps,[Date.parse(scan)]);

  await controls(false);
  await reveal();
  await page.locator('.liveBottom a[href="#solar"]').tap();
  await page.locator('[data-layer="solar"][aria-pressed="true"]').waitFor();
  assert.ok(page.url().endsWith('#solar'));
  assert.ok(await page.locator('#entrance').isHidden());
  if(hosted){
    const version=require('../data/catalogue.json').version;
    assert.equal(await page.locator('#package').evaluate(el=>el.href),root+'Earth-Twin-'+version+'.zip');
    await page.locator('[data-layer="relief"]').tap();
    assert.equal(page.url(),root+'#relief');
    await page.goBack();
    await globe.waitFor();
    assert.equal(page.url(),root);
    await page.goForward();
    await page.locator('[data-layer="relief"][aria-pressed="true"]').waitFor();
    assert.equal(page.url(),root+'#relief');
  }
  for(const key of ['water','clouds','relief','chesapeake','valley','motion','spatial','replication','forecast']){
    await page.evaluate(hash=>{location.hash=hash;},key);
    await page.locator('[data-layer="'+key+'"][aria-pressed="true"],#field-'+key).waitFor();
  }
  await page.evaluate(()=>{location.hash='station/16:35';});
  await page.locator('#lab').waitFor();
  assert.equal(await page.locator('#time').inputValue(),'16:35');
  await page.locator('header .brand').tap();
  await globe.waitFor();
  await waitUTC(expired);
  await page.setViewportSize({width:1024,height:768});
  await controls(false);
  await reveal(512,384);
  await page.locator('#liveInfo').tap();
  await page.waitForFunction(()=>document.querySelector('#liveDate').textContent.includes('2027-01-01'));
  assert.match(await page.locator('#liveHeight').textContent(),/ m$/);
  await page.locator('#liveDetails .x').tap();
  await page.locator('#liveDetails').waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  // Clearing #live on file: can be a same-document navigation. A fresh
  // document is required to exercise the one-shot hint and decoder init.
  async function freshVisit(){
    await page.goto('about:blank');
    await page.goto(hosted?root:pathToFileURL(file).href);
  }
  await freshVisit();
  await hint.waitFor({state:'visible'});
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await hint.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  await hint.waitFor({state:'hidden',timeout:10000});
  await freshVisit();
  await hint.waitFor({state:'visible'});
  await page.keyboard.press('Shift');
  assert.ok(await hint.isHidden(),'a key without a control action dismisses the hint');
  // A fresh document has no cached relief. Even with failed terrain
  // requests, the globe stays navigable and the retry screen stays hidden.
  offline=true;
  const failedTile=page.waitForEvent('requestfailed',req=>req.url().startsWith(tileRoot));
  await zoomToLimit();
  await failedTile;
  assert.equal(await globe.getAttribute('data-relief'),'base');
  assert.ok(await globe.isVisible() && await page.locator('#liveMessage').isHidden());
  await globe.press('Home');
  // The held IR scan has already expired. Home must leave cloud weight at zero.
  await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.zoom==='1');
  assert.equal(await globe.getAttribute('data-cloud-weight'),'0');
  // Fail the real decoder once, then hold the explicit retry in flight.
  // This exercises both the entrance gate and the shared decodedEarth cache.
  await page.addInitScript(()=>{
    const decode=HTMLImageElement.prototype.decode;
    window.mapAttempts=0;
    HTMLImageElement.prototype.decode=function(){
      if(this.src===ASSETS.day){
        window.mapAttempts++;
        if(window.mapAttempts===1)return Promise.reject(Error('Intentional map failure'));
        if(window.mapAttempts===2)return new Promise((resolve,reject)=>{
          window.finishMapRetry=()=>decode.call(this).then(resolve,reject);
        });
      }
      return decode.call(this);
    };
  });
  await freshVisit();
  await page.evaluate(()=>{location.hash='#sun/bad';});
  const retry=page.locator('#liveRetry'),message=page.locator('#liveMessage');
  await retry.waitFor({state:'visible'});
  assert.ok(await message.isVisible());
  assert.ok(await hint.isHidden());
  assert.equal(await retry.textContent(),'Try again');
  assert.ok(await page.locator('#sunError').isVisible(),'invalid time and map failure coexist');
  const box=await retry.boundingBox();
  assert.ok(box.width>=44&&box.height>=44);
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.equal(await page.evaluate(()=>window.mapAttempts),1,'no automatic retry on resume');
  await page.keyboard.press('Escape');
  await controls(false);
  assert.ok(await retry.isVisible(),'recovery is independent of controls');
  await retry.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>window.mapAttempts===2);
  assert.ok(await message.isHidden());
  assert.ok(await retry.isHidden());
  assert.ok(await globe.isVisible());
  await controls(false);
  await page.evaluate(()=>window.finishMapRetry());
  await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.zoom==='1');
  assert.equal(await page.evaluate(()=>window.mapAttempts),2);
  assert.ok(await page.locator('#sunError').isVisible(),'map recovery retains invalid-time notice');
  assert.ok(await message.isHidden());
  assert.deepEqual(errors,[]);
  console.log('Live entrance, controls, UTC rollover, clouds, terrain, touch, keyboard, labels and archive routes passed.');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:process.env.SOFTWARE==='1'?['--disable-webgl']:['--enable-unsafe-swiftshader']});
  try{await checkSunLinks(browser);await checkDayPlayback(browser);await check(browser);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
