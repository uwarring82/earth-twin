'use strict';
// Run after python3 scripts/build.py --hosted. Test data come from the
// local HTTP server and a synthetic intercepted NOAA response.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createServer}=require('node:http');
const {join,resolve}=require('node:path');
const {chromium}=require('playwright');
const dist=resolve(process.argv[2]||join(__dirname,'../dist'));
const index=readFileSync(join(dist,'index.html'));
const requests=[],island=[];
let corrupt=false,holdStudy=false;
const server=createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/earth-twin/'){
    res.setHeader('Content-Type','text/html; charset=utf-8');
    return res.end(index);
  }
  const local=req.url.match(/^\/earth-twin\/ibiza\/(index\.html|comparison\.json|live-ibiza\.js|r[0-3]c[0-3]\.bin)?$/);
  if(local){
    const path=local[1]||'index.html';
    const types={html:'text/html; charset=utf-8',js:'text/javascript',json:'application/json',bin:'application/octet-stream'};
    res.setHeader('Content-Type',types[path.split('.').pop()]);
    island.push(path);
    return res.end(readFileSync(join(dist,'ibiza',path)));
  }
  const file=req.url.match(/^\/earth-twin\/records\/([a-zA-Z]+)-[a-f0-9]{16}\.json$/);
  if(!file)return res.writeHead(404).end();
  requests.push(file[1]);
  if(holdStudy&&file[1]==='motion')return; // Browser must abort this pending request.
  res.setHeader('Content-Type','application/json');
  res.end(corrupt?'{}':readFileSync(join(dist,'records',req.url.split('/').pop())));
});

async function checkIsobaths(page,base){
  const endpoint='https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage';
  const formats=[];
  await page.route(endpoint+'**',async route=>{
    const params=new URL(route.request().url()).searchParams;
    formats.push([params.get('format'),params.get('pixelType')]);
    const [w,h]=params.get('size').split(',').map(Number);
    // Synthetic sloping seabed, with all pixels valid in the trailing bitmap.
    const body=Buffer.alloc(w*h*4+w*h/8,255);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      body.writeFloatLE(-3000-900*i/w-4000*j/h,4*(j*w+i));
    }
    await route.fulfill({contentType:'application/octet-stream',
      headers:{'Access-Control-Allow-Origin':'*'},body});
  });
  // Capture the text actually drawn, including the sign and units.
  await page.addInitScript(()=>{
    window.contourText=[];
    const draw=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(...args){
      if(this.canvas.id==='liveLines')window.contourText.push(args[0]);
      return draw.apply(this,args);
    };
  });
  const trench=base+'#live/11.35/142.25/';
  await page.goto(trench+'63');
  await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.relief==='noaa');
  const lines=page.locator('#liveLines');
  assert.ok(await lines.isHidden());
  assert.deepEqual(await page.evaluate(()=>window.contourText),[]);
  await page.goto(trench+'64');
  await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.zoom==='64' &&
    Number(document.querySelector('#liveLines').dataset.seaLabels)>0);
  assert.ok(await lines.isVisible());
  assert.ok(Number(await lines.getAttribute('data-sea-lines'))>0);
  assert.ok(Number(await lines.getAttribute('data-sea-interval'))>0);
  const labels=await page.evaluate(()=>window.contourText);
  assert.ok(labels.length>0 && labels.every(text=>/^−[\d,]+ m$/.test(text)));
  assert.ok(formats.length>0 && formats.every(([format,type])=>format==='bip' && type==='F32'));
  await page.locator('#earthNow').press('Enter');
  await page.locator('#liveInfo').click();
  await page.waitForFunction(()=>document.querySelector('#liveRelief').textContent.includes('NOAA'));
  assert.match(await page.locator('#liveHeight').textContent(),/[-−][\d,]+ m$/);
  const toggle=page.locator('#contourToggle');
  await toggle.uncheck();
  await lines.waitFor({state:'hidden'});
  await toggle.check();
  await lines.waitFor({state:'visible'});
  assert.ok(Number(await lines.getAttribute('data-sea-labels'))>0);
  console.log('Synthetic NOAA depths, signed isobaths at 64× and contour visibility passed.');
}

async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-webgl']});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port+'/earth-twin/';
    const page=await browser.newPage({reducedMotion:'reduce'});
    page.setDefaultTimeout(15000);
    await page.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    const el=s=>page.locator(s);
    await page.goto(base);
    await el('#entrance').waitFor();
    assert.deepEqual(requests,[],'no study data on entry');
    const manifest=await page.evaluate(()=>recordFiles);
    await page.goto('about:blank');
    await page.goto(base+'#place/point-nemo/profile');
    await el('.nmCastPlot').waitFor();
    assert.deepEqual(requests,['nemoRecords']);
    await el('[data-view="archive"]').click();
    await el('.nmPlate img').evaluate(img=>img.decode());
    await el('#nmExit').click();
    await page.goto(base+'#motion');
    await el('#cmMeanMotion').waitFor();
    assert.deepEqual(requests.slice(1).sort(),['fields','motion']);
    await el('[data-field="valley"]').click();
    await el('#vHeight').waitFor();
    await el('[data-field="spatial"]').click();
    await el('#spVsRigid').waitFor();
    await el('[data-field="motion"]').click();
    await el('#cmMeanMotion').waitFor();
    assert.deepEqual(requests.slice(3),['spatial'],'no repeat request when returning to a study');
    await el('#methods').click();
    const [download]=await Promise.all([page.waitForEvent('download'),el('#dataFile').click()]);
    assert.deepEqual(requests.slice(4),['replication'],'complete evidence export loads any remaining groups');
    const all=JSON.parse(readFileSync(await download.path(),'utf8'));
    for(const {url} of Object.values(manifest)){
      const expected=JSON.parse(readFileSync(join(dist,url),'utf8'));
      for(const [key,value] of Object.entries(expected))assert.deepEqual(all[key],value,key);
    }
    await page.keyboard.press('Escape');
    await el('[data-field="replication"]').click();
    await el('#rcMean').waitFor();
    assert.equal(requests.length,5);

    // Check both cancellation and recovery from stale or damaged data.
    corrupt=true;
    await page.reload();
    await el('#recordRetry').waitFor();
    await el('#recordCancel').click();
    await page.waitForURL(base+'#solar');
    await page.goto(base+'#place/point-nemo/horizon');
    await el('#recordRetry').waitFor();
    assert.equal(await el('#nemoDive').isVisible(),false);
    corrupt=false;
    await el('#recordRetry').click();
    await el('#nemoDive').waitFor();
    assert.equal(await el('#nmNote h2').innerText(),'Beyond the horizon');
    // A slow study must not reopen after the visitor changes the route.
    holdStudy=true;
    const pending=page.waitForRequest('**/records/motion-*.json');
    const aborted=page.waitForEvent('requestfailed',req=>req.url().includes('/records/motion-'));
    await page.goto(base+'#motion');
    await pending;
    await page.goto(base+'#solar');
    await aborted;
    await el('#recordDialog').waitFor({state:'hidden'});
    await el('#solarInfo').waitFor();
    assert.deepEqual(island,[],'no Ibiza downloads in other views');
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'#live/38.911/1.27366/3072');
    await page.waitForFunction(()=>document.querySelector('#earthNow').dataset.relief==='ign');
    assert.ok(island.length>0 && island.length<16 && island.every(f=>f.endsWith('.bin')));
    await el('#earthNow').press('Enter');
    await el('#liveInfo').click();
    await page.waitForFunction(()=>document.querySelector('#liveRelief').textContent.includes('10 m'));
    assert.match(await el('#liveHeight').textContent(),/47[0-6] m/);
    const lines=el('#liveLines');
    await lines.waitFor({state:'visible'});
    assert.ok(Number(await lines.getAttribute('data-labels'))>0);
    assert.ok(Number(await lines.getAttribute('data-interval'))>=5);
    assert.match(await el('#contourStep').textContent(),/\d+ m$/);
    await el('#contourToggle').uncheck();
    await lines.waitFor({state:'hidden'});
    await el('#contourToggle').check();
    await lines.waitFor({state:'visible'});
    await el('a[data-link="ibiza"]').click();
    await el('#map[data-ready="true"]').waitFor();
    assert.equal(await el('#mean').textContent(),'441.2 m');
    assert.equal(await el('#dsm').textContent(),'446.4 m');
    await el('#split').press('End');
    assert.equal(await el('#split').getAttribute('aria-valuenow'),'100');
    await el('#previous').click();
    assert.equal(await el('#previous').getAttribute('aria-pressed'),'true');
    await el('#vedra').click();
    assert.equal(await el('#built').textContent(),'2 plates · 320 m');
    await el('[data-step="32"]').click();
    assert.equal(await el('#built').textContent(),'12 plates · 384 m');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    console.log('On-demand Ibiza, summit readout, coastline comparison and plate variants passed.');
    await checkIsobaths(page,base);
    assert.deepEqual(errors,[]);
    console.log('Hosted field studies, Point Nemo, evidence export, integrity rejection and retry passed.');
  }finally{await browser.close();server.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
