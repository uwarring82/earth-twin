'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {eligible,fetchGrid,windowFor,parse}=require('../src/live-emodnet.js');

const view={west:1.2,south:38.875,east:1.2+2/960,north:38.875+2/960};
const box=windowFor(view);
const w=Math.round((box.east-box.west)*960),h=Math.round((box.north-box.south)*960);

// GeoServer sometimes indexes the first returned row as 1, even though
// the outer edge extent is already correct for the full band.
const raster=`Grid bounds: GeneralBounds[(${box.west}, ${box.south}), (${box.east}, ${box.north})]
Grid CRS: GEOGCS["WGS 84", AUTHORITY["EPSG","4326"]]
Grid range: GridEnvelope2D[0..${w-1}, 1..${h}]
Contents:
Band 0:
`+Array.from({length:h},(_,j)=>Array.from({length:w},(_,i)=>j===0?
  ['-112.4','-3.4028235E38','NaN','10001','0','24.5'][i]??'0':-j*w-i).join(' ')).join('\n')+'\n';

test('EMODnet uses bounded European windows and clips only the interpolation margin',()=>{
  assert.ok(eligible({west:1,south:38.6,east:1.55,north:39.15}));
  assert.ok(Math.abs((view.west-box.west)*960-2)<1e-8);
  assert.ok(Math.abs((box.north-view.north)*960-2)<1e-8);
  assert.equal(windowFor({...view,west:-36,east:-35.95}).west,-36);
  assert.equal(windowFor({...view,west:42.98,east:43}).east,43);
  for(const delta of [{south:NaN},{west:2},{east:1.8},{north:view.south},{west:-36.1,east:-36},
    {north:90.01,south:89.9},{south:14.99,north:15.01},{west:43,east:43.1}]){
    assert.equal(eligible({...view,...delta}),false);
    assert.throws(()=>windowFor({...view,...delta}));
  }
});

test('native north-first signed samples and missing cells retain their geographic bounds',()=>{
  const result=parse(raster.replaceAll('\n','\r\n'),box);
  const {grid,...bounds}=result;
  assert.ok(grid instanceof Float32Array);
  assert.deepEqual(bounds,{...box,w,h});
  assert.ok(Math.abs(grid[0]+112.4)<1e-4);
  assert.ok(grid.slice(1,4).every(Number.isNaN));
  assert.equal(grid[4],0);
  assert.equal(grid[5],24.5);
  assert.equal(grid[w],-w);
  assert.equal(grid.at(-1),1-w*h);
});

test('reject malformed, displaced and incomplete WCS responses',()=>{
  for(const broken of ['<Exception/>',raster.replace('4326','3857'),raster.replace('Band 0','Band 1'),
    raster.replace('-112.4','bad'),raster.replace('-112.4',''),raster+'0\n',raster.replace('1..'+h+']','1..550]')])
    assert.throws(()=>parse(broken,box));
  assert.throws(()=>parse(raster,{...box,west:box.west+2/960}));
});

test('request only the window and omit credentials and referrer',async t=>{
  const {signal}=new AbortController();
  const f=t.mock.method(globalThis,'fetch',async(url,options)=>{
    const u=new URL(url);
    assert.equal(u.origin,'https://ows.emodnet-bathymetry.eu');
    assert.equal(u.searchParams.get('COVERAGEID'),'emodnet__mean');
    assert.deepEqual(u.searchParams.getAll('SUBSET'),[
      'Lat('+box.south+','+box.north+')','Long('+box.west+','+box.east+')']);
    assert.equal(options.signal,signal);
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    return new Response(raster,{headers:{'Content-Type':'text/plain;charset=iso-8859-1'}});
  });
  assert.deepEqual(await fetchGrid(view,signal),parse(raster,box));
  await assert.rejects(fetchGrid({...view,north:45},signal));
  assert.equal(f.mock.callCount(),1);
});

test('reject HTTP failures, server exceptions and oversized decompressed payloads',async t=>{
  const responses=[new Response('',{status:500}),new Response(raster,{headers:{'Content-Type':'application/xml'}}),
    new Response(' '.repeat(6000001))];
  t.mock.method(globalThis,'fetch',async()=>responses.shift());
  for(const message of [/unavailable/,/unavailable/,/Oversize/])await assert.rejects(fetchGrid(view),message);
});
