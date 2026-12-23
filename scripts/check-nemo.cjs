'use strict';
// Browser regression for the built page, with network access blocked.
// Requires Playwright. CHROMIUM_PATH optionally selects a browser executable.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const media=require('../data/places/point-nemo-media.json');
const {pairs}=require('../data/twin-layers.json');
const {review_status}=require('../data/places/point-nemo.json');
const file=pathToFileURL(join(__dirname,'../dist/index.html')).href;
const base=file+'#place/point-nemo';

async function run(software){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:[software?'--disable-webgl':'--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1150,height:755},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(m.text().includes('Shader Error'))errors.push(m.text());});
    await page.route(/^https?:/,r=>r.abort());
    page.setDefaultTimeout(15000);
    const el=s=>page.locator(s);
    const followed=new Set();
    async function record(id){
      const notice=el('#nmNote .nmReview');
      assert.ok(await notice.isVisible(),id+' needs a visible review status');
      assert.equal(await notice.innerText(),await page.evaluate(s=>twinReview(s),review_status[id]));
      if(review_status[id].state==='human-review-pending'){
        assert.match(await notice.innerText(),/Language models.*Independent human review is pending/);
      }
      const pair=pairs.find(pair=>pair.earth.record===id);
      if(!pair)return;
      const {selector,text}=pair.earth.find;
      const found=el(selector).filter({hasText:text});
      assert.ok(await found.first().isVisible(),pair.id+' visible locator '+text);
      const panel=el('#nmNote .twin-layers');
      assert.equal(await panel.locator('select').inputValue(),pair.id);
      assert.equal(await panel.locator('.twin-review').textContent(),await page.evaluate(s=>twinReview(s),pair.review_status));
      followed.add(pair.id);
    }
    async function tab(id){
      await el('#nmRail button[data-view="'+id+'"]').tap();
      assert.equal(await el('#nemoDive').getAttribute('data-mode'),id);
      assert.ok(await el('#nmNote h2').isVisible());
      await record(id==='archive'?'breakup':id);
      assert.ok(await page.evaluate(()=>['#nemoDive','#nmStage','#nmBody','#nmNote','#nmRail'].every(s=>{
        const node=document.querySelector(s);return node.scrollWidth<=node.clientWidth+1;
      })));
    }
    await page.goto(base+'/horizon');
    await el('#nemoDive[open]').waitFor();
    const twins=el('#nmNote .twin-layers');
    await twins.locator('summary').click();
    assert.equal(await twins.locator('select').inputValue(),'light');
    assert.equal(await twins.locator('optgroup').count(),3);
    const colours=()=>twins.locator('.twin-scale span').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).borderTopColor));
    assert.deepEqual(await colours(),['rgb(63, 63, 63)','rgb(167, 167, 167)']);
    assert.deepEqual(await twins.locator('.twin-scale span').allTextContents(),['Linear 0.050','Logarithmic 0.388']);
    await twins.locator('input').fill('50');
    assert.deepEqual(await colours(),['rgb(188, 188, 188)','rgb(238, 238, 238)']);
    assert.deepEqual(await twins.locator('.twin-scale span').allTextContents(),['Linear 0.500','Logarithmic 0.852']);
    await twins.locator('select').selectOption('names');
    assert.equal(await twins.locator('.twin-cross').getAttribute('href'),
      'https://uwarring82.github.io/moon-twin/surface.html?site=change-4&artifact=rover');
    await twins.locator('button').click();
    assert.ok(page.url().endsWith('/atv'));
    await twins.locator('summary').click();
    assert.equal(await twins.locator('select').inputValue(),'names');
    await twins.locator('select').selectOption('light');
    await twins.locator('button').click();
    assert.equal(await el('.nmGuides button').count(),3);
    await el('.nmGuides button').nth(1).tap();
    assert.match(await el('.nmLook').innerText(),/031°/);
    if(!software){
      await el('.nmCanvas').press('ArrowRight');
      assert.doesNotMatch(await el('.nmLook').innerText(),/031°/);
      assert.match(await el('.nmMotion').innerText(),/Play/);
      await el('.nmMotion').click();await el('.nmMotion').click();
    }else await el('.nmCompass').waitFor();
    await tab('float');
    assert.match(await el('#nmNote').innerText(),/about 4\.0 km from the 2022 point/);
    await el('#nmExit').tap();
    await el('#nemoTitle').waitFor();
    assert.equal(page.url(),base);
    assert.ok((await el('#nemoCard').innerText()).includes(await page.evaluate(s=>twinReview(s),review_status.position)));
    await el('input[value="dcw-2002"]').check();
    await el('#time').fill('12:34');await el('#time').press('Enter');
    await el('#visitNemo').click();
    await el('#nemoDive[open]').waitFor();
    await el('#nmNote .nmRow button').last().click();
    assert.match(await el('.nmLegend').innerText(),/12:34 UTC/);
    for(const viewport of [{width:1150,height:755},{width:375,height:812},{width:320,height:625}]){
      await page.setViewportSize(viewport);
      await tab('horizon');await tab('float');
      assert.match(await el('#nmNote').innerText(),/about 13\.0 km from the 2002 point/);
      assert.match(await el('.nmTiming').innerText(),/2016-04-01 21:34:18 UTC.*ARGOS fix 2016-04-01 21:42:16 UTC/);
      assert.match(await el('#nmNote').innerText(),/one time and one position for all 71 levels/);
      if(software)await el('.nmPlate img').evaluate(img=>img.decode());
      else{
        await el('.nmSpot').tap();
        assert.equal(await el('#nemoDive').getAttribute('data-mode'),'profile');
      }
      await tab('profile');
      assert.match(await el('.nmTiming').innerText(),/21:34:18 UTC.*21:42:16 UTC/);
      await el('.nmCastFind').tap();
      const plot=el('.nmCastPlot');
      assert.match(await plot.getAttribute('aria-valuetext'),/109.8 dbar/);
      for(let i=0;i<3;i++)await plot.press('ArrowDown');
      assert.match(await plot.getAttribute('aria-valuetext'),/140.2 dbar.*8.290.*34.463/);
      await tab('relief');assert.match(await el('.nmBig').innerText(),/3,524/);
      await el('.nmRow button').first().click();assert.match(await el('.nmBig').innerText(),/3,528/);
      await el('.nmRow button').nth(2).click();assert.match(await el('.nmBig').innerText(),/3,526/);
      if(!software){
        await el('.nmRow button').last().click();
        assert.match(await el('.nmModelLabel').innerText(),/×1 /);
      }
      const map=el(software?'.nmFlat':'.nmCanvas');
      const box=await map.boundingBox();
      await page.mouse.click(box.x+box.width*.57,box.y+box.height*.52);
      assert.equal(await el('.nmRow button[aria-pressed=true]').count(),0);
      await tab('atv');
      if(!software){
        await el('.nmCanvas').press('ArrowLeft');await el('.nmTools button').last().tap();
        await el('.nmSpot').tap();
        assert.ok(page.url().endsWith('/approach/2002'));
      }
      await tab('archive');
      for(const [i,m] of media.entries()){
        await el('.nmFilm button').nth(i).tap();
        await el('.nmPlate img').evaluate(img=>img.decode());
        assert.ok(page.url().endsWith('/'+m.key+'/2002'));
        assert.equal(await el('.nmCredit').textContent(),m.credit);
        await record(m.key);
      }
    }
    await tab('profile');
    const [download]=await Promise.all([page.waitForEvent('download'),el('.nmDownload').click()]);
    assert.equal(readFileSync(await download.path(),'utf8').trim().split('\n').length,72);
    if(!software){
      await tab('relief');
      await el('.nmCanvas').evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      await el('.nmFlat').waitFor();
      await tab('float');await el('.nmPlate img').evaluate(img=>img.decode());
    }
    await page.keyboard.press('Escape');
    await el('#nemoDive').waitFor({state:'hidden'});
    assert.equal(page.url(),base);
    assert.ok(await el('input[value="dcw-2002"]').isChecked());
    assert.equal(await el('#time').inputValue(),'12:34');
    await page.goto(base+'/reflections');
    await el('.nmPlate img').evaluate(img=>img.decode());
    assert.match(await el('#nmNote').innerText(),/aircraft window/);
    assert.deepEqual([...followed].sort(),pairs.map(pair=>pair.id).sort());
    for(const bad of ['/missing','/atv/1992']){
      await page.goto(base+bad);
      await el('#nemoMissing').waitFor();
      assert.equal(page.url(),base);
      assert.match(await el('#nemoMissing').innerText(),/record not found/);
      assert.equal(await el('#nemoDive').isVisible(),false);
      await el('#visitNemo').click();
      await el('#nemoDive[open]').waitFor();
      assert.equal(await el('#nemoMissing').count(),0);
    }
    await page.goto(file+'#live');await el('#entrance').waitFor();
    await el('#earthNow').press('Enter');
    await el('.liveBottom a[href$="/horizon"]').tap();await el('#nemoDive[open]').waitFor();
    await page.goBack();await el('#entrance').waitFor();
    assert.equal(await el('#nemoDive').isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log(software?'2D fallback':'3D with context loss','passed on desktop and two phone layouts.');
  }finally{await browser.close();}
}
(async()=>{await run(false);await run(true);})().catch(err=>{console.error(err);process.exitCode=1;});
