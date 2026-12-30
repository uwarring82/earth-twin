'use strict';
// Optional local regression after scripts/build.py. Requires Playwright and
// Chromium. All network requests are blocked, including the cloud catalogue.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=pathToFileURL(join(__dirname,'../dist/index.html')).href;
const trench={
  en:'Mariana Trench', de:'Marianengraben', es:'fosa de las Marianas',
  fr:'fosse des Mariannes', 'zh-Hans':'马里亚纳海沟'
};
const cases=[
  ['en-GB','en'],['de-CH','de'],['es-MX','es'],['fr-CA','fr'],['zh-CN','zh-Hans'],['it','en']
];

async function localized(page,lang,zoom){
  await page.waitForFunction(({lang,zoom,name})=>{
    const entrance=document.querySelector('#entrance');
    const spans=[...document.querySelectorAll('#reliefNames span')];
    const visible=spans.filter(el=>{
      const css=getComputedStyle(el);
      return css.visibility==='visible' && Number(css.opacity)>0 && el.getClientRects().length;
    });
    const matches=el=>el.textContent.trim().toLowerCase()===name.toLowerCase();
    return !entrance.hidden && entrance.lang===lang && document.documentElement.lang===lang &&
      Number(document.querySelector('#earthNow').dataset.zoom)===zoom && spans.some(matches) &&
      (zoom===1 ? visible.length===0 : visible.some(matches));
  },{lang,zoom,name:trench[lang]});
}

async function copy(page){
  const strings=await page.evaluate(()=>{
    const text=selector=>document.querySelector(selector).textContent.trim();
    const label=selector=>document.querySelector(selector).getAttribute('aria-label')?.trim();
    return {title:text('#liveTitle'),globe:label('#earthNow'),help:label('#liveInfo'),
      closer:label('#liveDetails .x'),clouds:label('#liveCloud'),reset:label('#liveReset'),
      zoomIn:label('#liveIn'),zoomOut:label('#liveOut'),explore:label('.liveBottom a[href="#solar"]')};
  });
  for(const [key,value] of Object.entries(strings))assert.ok(value,'Missing '+key);
  return strings;
}

async function layout(page,dialog=false){
  const problems=await page.evaluate(dialog=>{
    const selectors=dialog ? '#liveTitle,#liveDetails .x' :
      '.liveIdentity h1,#liveInfo,.liveClock,.liveBottom button,.liveBottom a,#reliefNames span';
    const boxes=[], issues=[];
    for(const el of document.querySelectorAll(selectors)){
      const style=getComputedStyle(el);
      let r=el.getBoundingClientRect();
      if(el.id==='liveTitle'){
        // A block heading fills the row. Only its text can hit the close button.
        const text=document.createRange();
        text.selectNodeContents(el);
        r=text.getBoundingClientRect();
      }
      if(style.visibility!=='visible'||!Number(style.opacity)||!r.width||!r.height)continue;
      const name=el.id||el.textContent.trim()||el.className;
      if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)
        issues.push(name+' outside viewport');
      if(el.matches('a,button') && (r.width<43.5||r.height<43.5))issues.push(name+' undersized');
      for(const b of boxes){
        if(Math.min(b.r.right,r.right)-Math.max(b.r.left,r.left)>.5 &&
           Math.min(b.r.bottom,r.bottom)-Math.max(b.r.top,r.top)>.5)
          issues.push(name+' overlaps '+b.name);
      }
      boxes.push({r,name});
    }
    const panel=document.querySelector('#liveDetails');
    if(dialog && panel.scrollWidth>panel.clientWidth+1)issues.push('Scrollable dialogue width');
    return issues;
  },dialog);
  assert.deepEqual(problems,[]);
}

async function check(page,lang,expected){
  const globe=page.locator('#earthNow'), bar=page.locator('.liveBottom');
  const controls=async()=>{
    // A previous reveal can expire between checking visibility and
    // measuring layout on slower devices. Start a fresh four-second window.
    await globe.press('Escape');
    await bar.waitFor({state:'hidden'});
    await globe.press('Enter');
    await bar.waitFor();
  };
  const zoomIn=async()=>{
    for(let i=0;i<3;i++)await globe.press('+');
    await page.waitForFunction(()=>Number(document.querySelector('#earthNow').dataset.zoom)===3.375);
  };
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(12000);
  await page.route(/^https?:\/\//,route=>route.abort('internetdisconnected'));
  await page.clock.setFixedTime(new Date('2027-01-01T00:00:00Z'));
  await page.goto(url);
  await localized(page,lang,1);
  const measurements=await page.locator('#reliefNames span').evaluateAll(elements=>elements.map(el=>({
    name:el.textContent,width:el.offsetWidth,overflow:el.scrollWidth-el.clientWidth,height:el.offsetHeight
  })));
  const expectedNames=require('../data/live-names.json').map(f=>f.names[lang]);
  assert.deepEqual(measurements.map(m=>m.name),expectedNames);
  for(const m of measurements){
    assert.ok(m.width>0 && m.width<=275 && m.height>0 && m.height<60 && m.overflow<=1,m.name);
  }
  const strings=await copy(page);
  if(expected[lang])assert.deepEqual(strings,expected[lang].orbit);
  else if(lang!=='en')for(const [key,value] of Object.entries(strings))
    assert.notEqual(value,expected.en.orbit[key],lang+' retained English '+key);

  await controls();
  await layout(page);
  await page.locator('#liveInfo').tap();
  await page.locator('#liveDetails').waitFor();
  await layout(page,true);
  await page.locator('#liveDetails .x').tap();
  await zoomIn();
  // At the fixed UTC the opening camera looks towards the Mariana Trench.
  await localized(page,lang,3.375);
  expected[lang]={orbit:strings,surface:await copy(page)};
  await controls();
  await layout(page);
  await page.setViewportSize({width:1024,height:768});
  // Wait for the resized canvas to be painted, including the projected
  // labels. A viewport resize can reach CSS before ResizeObserver fires.
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('#earthNow');
    return canvas.clientWidth===1024 && Math.abs(canvas.width/canvas.height-1024/768)<.01;
  });
  await localized(page,lang,3.375);
  await controls();
  await layout(page);

  if(lang==='zh-Hans'){
    // Local to this page. Skip an unsupported first choice and preserve preference order.
    const camera=()=>globe.evaluate(el=>[el.dataset.lat,el.dataset.lon,el.dataset.zoom]);
    const initial=await camera();
    await globe.press('ArrowRight');
    await page.waitForFunction(lon=>document.querySelector('#earthNow').dataset.lon!==lon,initial[1]);
    const moved=await camera();
    for(const [languages,next] of [[['it','fr-CA','de-CH'],'fr'],[['it'],'en'],[['zh-CN'],'zh-Hans']]){
      await page.evaluate(values=>{
        Object.defineProperty(navigator,'languages',{configurable:true,value:values});
        Object.defineProperty(navigator,'language',{configurable:true,value:values[0]});
        window.dispatchEvent(new Event('languagechange'));
      },languages);
      await localized(page,next,3.375);
      assert.deepEqual(await camera(),moved);
      assert.deepEqual(await copy(page),expected[next].surface);
    }
  }

  // Pan west for a multi-label scene, testing the translated label widths.
  await globe.press('Home');
  await localized(page,lang,1);
  for(let i=0;i<10;i++)await globe.press('ArrowLeft');
  await zoomIn();
  await page.waitForFunction(()=>[...document.querySelectorAll('#reliefNames span')].filter(el=>
    getComputedStyle(el).visibility==='visible' && Number(getComputedStyle(el).opacity)>0).length>=2);
  await controls();
  await layout(page);
  await globe.press('Home');
  await localized(page,lang,1);
  await controls();
  await page.locator('.liveBottom a[href="#solar"]').tap();
  await page.locator('#viewer').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.lang),'en');
  assert.equal(await page.locator('#viewer').evaluate(el=>el.closest('[lang]').lang),'en');
  await page.locator('header .brand').tap();
  await localized(page,lang,1);
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:process.env.SOFTWARE==='1'?['--disable-webgl']:['--enable-unsafe-swiftshader']});
  const expected={};
  try{
    for(const [locale,lang] of cases){
      const page=await browser.newPage({locale,viewport:{width:360,height:800},reducedMotion:'reduce',
        isMobile:true,hasTouch:true,timezoneId:'America/Denver'});
      try{await check(page,lang,expected);console.log(locale,'→',lang,'passed');}
      catch(error){console.error('Failed locale',locale);throw error;}
      finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
