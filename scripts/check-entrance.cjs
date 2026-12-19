'use strict';
// Optional offline check after scripts/build.py. Requires Playwright and
// Chromium. Set CHROMIUM_PATH for a local executable, SOFTWARE=1 for Canvas.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

async function check(browser){
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,
    isMobile:true,hasTouch:true,timezoneId:'America/Denver'});
  page.setDefaultTimeout(10000);
  const errors=[], maps=[];
  page.on('pageerror',error=>errors.push(error.message));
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
  const start='2026-12-31T23:59:59Z', midnight='2027-01-01T00:00:00Z';
  await page.clock.setFixedTime(new Date(start));
  await page.goto(pathToFileURL(join(__dirname,'../dist/index.html')).href);
  await waitUTC(start);
  assert.ok(await page.locator('#observatory').evaluate(el=>el.hidden));
  await zoom(1);
  await page.waitForFunction(()=>document.querySelector('#cloudStamp').textContent.includes('21:00'));
  assert.deepEqual(maps,[Date.parse(scan)]);
  await page.clock.setFixedTime(new Date(midnight));
  await waitUTC(midnight);
  const centre=()=>page.screenshot({clip:{x:155,y:382,width:80,height:80}});
  const cloudy=await centre();
  await page.locator('#liveCloud').tap();
  await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.cloudWeight==='0');
  assert.ok(!(await centre()).equals(cloudy),'The cloud control must change the globe pixels');
  await page.locator('#liveCloud').tap();
  await zoom(1);

  // Two real touch contacts. Let one finger go and pan with the other one.
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:points.map(([id,x])=>({id,x,y:440}))});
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

  await page.locator('.liveBottom a').tap();
  await page.locator('[data-layer="solar"][aria-pressed="true"]').waitFor();
  assert.ok(page.url().endsWith('#solar'));
  assert.ok(await page.locator('#entrance').isHidden());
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
  await page.locator('#liveInfo').tap();
  await page.waitForFunction(()=>document.querySelector('#liveDate').textContent.includes('2027-01-01'));
  assert.match(await page.locator('#liveHeight').textContent(),/ m$/);
  await page.locator('#liveDetails .x').tap();
  await page.locator('#liveDetails').waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log('Live entrance, UTC rollover, cloud age, touch, keyboard and archive routes passed.');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:process.env.SOFTWARE==='1'?['--disable-webgl']:['--enable-unsafe-swiftshader']});
  try{await check(browser);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
