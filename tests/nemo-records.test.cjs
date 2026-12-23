'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const Solar=require('../src/solar.js');
const place=require('../data/places/point-nemo.json');
const grid=require('../data/places/point-nemo-relief.json');
const argo=require('../data/places/point-nemo-argo.json');
const photos=require('../data/places/point-nemo-media.json');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const nemo=vm.runInNewContext(read('src/nemo-data.js')+'\nNemoData',{Solar});

test('each archive route has its own local original, source, credit and reuse terms',()=>{
  const NASA='https://www.nasa.gov/nasa-brand-center/images-and-media/';
  const ESA='https://www.esa.int/terms-and-conditions/terms-and-conditions-for-images-and-videos';
  const CC='https://creativecommons.org/licenses/by/4.0/';
  const expected={
    deck:['PIRATA FR22','apex-deck.jpg',/Jacques Grelet.*Ifremer/,[CC]],
    approach:['ISS016-E-034177','iss-atv.jpg',/NASA.*Expedition 16/,[NASA]],
    orbit:['ISS016-E-034191','atv-earth.jpg',/Expedition 16.*NASA.*ESA/,[NASA,ESA]],
    flight:['ODQNv13i1 Fig. 3','fig-002.png',/ESA.*NASA Orbital Debris/,[NASA,ESA]],
    breakup:['280802main_ATV_full','atv-reentry.jpg',/NASA.*ESA.*Bill Moede.*Jesse Carpenter/,[NASA,ESA]],
    reflections:['ODQNv13i1 Fig. 5','fig-004.png',/Barker.*Mulrooney.*Maley.*NASA/,[NASA]]
  };
  assert.deepEqual(photos.map(m=>m.key),Array.from(nemo.photos));
  assert.deepEqual(photos.map(m=>m.key),Object.keys(expected));
  for(const m of photos){
    const [id,file,credit,terms]=expected[m.key];
    assert.equal(m.id,id);assert.equal(m.path,file);
    const bytes=read('data/places/'+file);
    assert.equal(bytes.length,m.bytes,file);
    assert.equal(sha(bytes),m.sha256,file);
    assert.match(m.credit,credit);assert.deepEqual(m.terms,terms);
    for(const field of ['name','alt','caption','rights','processing'])assert.ok(m[field].trim(),m.key+' '+field);
    for(const field of ['source','download','original','article','context','footage']){
      if(field==='source'||field==='download'||m[field])assert.equal(new URL(m[field]).protocol,'https:');
    }
    if(file.endsWith('.png')){
      assert.equal(m.source_sha256,'30c8ab69edb4e7e79491f08864b92f3d2b8da09ff0c1539f2803e1acaabda45c');
      assert.equal(m.source,m.download+'#page='+(m.key==='flight'?3:4));
    }
  }
});

test('all pages and media round-trip for both coastlines, without intercepting other globe routes',()=>{
  const ids=[...nemo.pages,...nemo.photos];
  assert.equal(new Set(ids).size,ids.length);
  for(const {id:position} of place.positions)for(const id of ids){
    const hash=nemo.link(id,position);
    assert.equal(hash,'#place/point-nemo/'+id+(position==='dcw-2002'?'/2002':''));
    assert.deepEqual({...nemo.route(hash)},{id,position});
  }
  for(const hash of ['#live','#place/point-nemo','#place/point-nemo/unknown','#place/other/float',
    '#place/point-nemo/float/2022','#place/point-nemo/profile/2002/extra','#place/point-nemo/atv/']){
    assert.equal(nemo.route(hash),null,hash);
  }
});

test('the position card and all 11 exhibits have individual human review records',()=>{
  const keys=['position',...nemo.pages.filter(id=>id!=='archive'),...nemo.photos];
  assert.deepEqual(Object.keys(place.review_status).sort(),keys.sort());
  for(const entry of Object.values(place.review_status)){
    if(entry.state==='human-reviewed'){
      assert.ok(entry.reviewer.trim());
      assert.equal(new Date(entry.date).toISOString().slice(0,10),entry.date);
    }else{
      assert.ok(['human-review-pending','not-recorded'].includes(entry.state));
      assert.equal(entry.reviewer,null);
      assert.equal(entry.date,null);
    }
  }
});

test('both depth renderers and the legend scale to the supplied grid',()=>{
  for(const depth of [grid.depth,[[23,33,43],[3,7,9]],[[5,5],[5,5]]]){
    const all=depth.flat(),scale=nemo.depthScale({depth});
    assert.equal(scale.min,Math.min(...all));assert.equal(scale.max,Math.max(...all));
    assert.equal(scale.fraction((scale.min+scale.max)/2),.5);
    if(scale.min!==scale.max){
      assert.equal(scale.fraction(scale.min),1);
      assert.equal(scale.fraction(scale.max),0);
    }
  }
});

test('ETOPO window retains the NOAA tile, datum, pixel centres, orientation and all depths',()=>{
  assert.equal(grid.doi,place.sources['etopo-2022'].url);
  assert.equal(grid.tile_sha256,'cc672b5db32a57dadf89a10936117dc2e4dcac94394292902135d492b3ac99fb');
  assert.equal(grid.byte_range,'279183708-279288210');
  assert.match(grid.units,/^m below EGM2008/);
  assert.deepEqual([grid.first_col,grid.first_row,grid.step_arcsec,grid.width,grid.height],[3336,8300,60,121,81]);
  assert.equal(grid.depth.length,grid.height);
  assert.ok(grid.depth.every(row=>row.length===grid.width&&row.every(Number.isInteger)));
  const depths=grid.depth.flat();
  assert.deepEqual([Math.min(...depths),Math.max(...depths)],[3228,3919]);
  assert.equal(sha(JSON.stringify(grid.depth)),'9b90ee0f6fea5e85c3d0f8e8021dc2a0b939b9a1a71b8ddbf8f282ec63434039');
  for(const [i,d] of depths.entries()){
    const p=nemo.cell(grid,i);
    assert.equal(p.depth,d);assert.equal(nemo.nearest(grid,p),i);
    assert.ok(Math.abs(p.lat-(-48-(20.5+Math.floor(i/121))/60))<1e-10);
    assert.ok(Math.abs(p.lon-(-124+(i%121-23.5)/60))<1e-10);
  }
  for(const i of [-1,0.5,depths.length])assert.throws(()=>nemo.cell(grid,i),/Invalid grid cell/);
  for(const [lat,lon] of [[-48,-123],[-50,-123],[-49,-125],[-49,-122]]){
    assert.throws(()=>nemo.nearest(grid,{lat,lon}),/Outside the relief grid/);
  }
});

test('the 2002 and 2022 positions select distinct seafloor pixels, with independent coastline bearings',()=>{
  for(const p of place.positions){
    const newer=p.id==='osm-2022',i=nemo.nearest(grid,p);
    assert.equal(i,(newer?40:32)*121+60);
    assert.equal(nemo.cell(grid,i).depth,place.depth.depth_m[p.id]);
    assert.deepEqual(place.coasts.points.map(q=>+nemo.bearing(p,q).toFixed(2)),
      newer?[356.92,31.35,182.57]:[356.91,31.50,182.56]);
  }
});

test('the before-sunset preset selects a descending Sun near 4° on the chosen UTC day',()=>{
  for(const p of place.positions)for(const month of [2,5,8,11]){
    const day=Date.UTC(2026,month,21),ms=nemo.evening(day+12*3600000,p);
    assert.ok(day<=ms&&ms<day+86400000);
    const sun=t=>Solar.local(Solar.at(t),p.lat,p.lon);
    assert.ok(sun(ms).az>180&&Math.abs(sun(ms).alt-4)<.1);
    assert.ok(sun(ms-60000).alt>4&&sun(ms+60000).alt<4);
  }
});

test('the evening clock handles UTC dates with two descending crossings or none',()=>{
  const p=place.positions.find(x=>x.id==='osm-2022');
  const sun=t=>Solar.local(Solar.at(t),p.lat,p.lon);
  for(const [date,count] of [[Date.UTC(2026,4,21),2],[Date.UTC(2026,6,14),0]]){
    const crossings=Array.from({length:1441},(_,i)=>sun(date+60000*i).alt)
      .filter((alt,i,series)=>i>0&&alt<=4&&series[i-1]>4);
    assert.equal(crossings.length,count);
    const chosen=nemo.evening(date,p);
    assert.ok(date<=chosen&&chosen<date+86400000);
    assert.ok(sun(chosen).az>180&&Math.abs(sun(chosen).alt-4)<.1);
  }
});

const raw=read('data/raw/D5903961_125.nc');
// CDF-1 variable begin offsets from this specific pinned file's header. Read
// the first profile directly so the JS checks do not need scipy or a download.
const text=(offset,n)=>raw.toString('ascii',offset,offset+n).trim();
test('the archived cast is the primary delayed-mode ascent, with a separate Argos fix',()=>{
  assert.equal(argo.source.sha256,'1125324a265d744541208e112ccfe1dddfcff8371d6991dfdf384795ce61823e');
  assert.equal(sha(raw),argo.source.sha256);
  assert.equal(argo.source.url,'https://data-argo.ifremer.fr/dac/aoml/5903961/profiles/D5903961_125.nc');
  assert.equal(text(0,4),'CDF\x01');assert.match(text(14844,256),/^Primary sampling:/);
  assert.deepEqual([argo.wmo,argo.cycle,argo.platform,argo.positioning],
    [+text(14096,8),raw.readInt32BE(14464),text(14556,32),text(14828,8)]);
  assert.deepEqual([argo.lat,argo.lon],[raw.readDoubleBE(14792),raw.readDoubleBE(14808)]);
  assert.equal(text(14048,14),'19500101000000');
  const timestamp=offset=>Date.UTC(1950,0,1)+1000*Math.round(raw.readDoubleBE(offset)*86400);
  assert.equal(Date.parse(argo.date_utc),timestamp(14756));
  assert.equal(Date.parse(argo.position_utc),timestamp(14776));
  assert.equal(timestamp(14776)-timestamp(14756),478000);
  assert.deepEqual(argo.flags,{DATA_MODE:'D',DIRECTION:'A',JULD_QC:'1',POSITION_QC:'1',
    PRES_ADJUSTED_QC:'1',TEMP_ADJUSTED_QC:'1',PSAL_ADJUSTED_QC:'1'});
  for(const [name,offset] of Object.entries({DATA_MODE:14552,DIRECTION:14472,JULD_QC:14772,POSITION_QC:14824})){
    assert.equal(argo.flags[name],text(offset,1));
  }
});

test('all 71 pressure, temperature and salinity readings match the adjusted CDF-1 arrays, errors and QC',()=>{
  assert.deepEqual(argo.columns,['pressure_dbar','in_situ_temperature_ITS90_degC','practical_salinity','estimated_depth_m']);
  const rows=argo.samples;
  assert.equal(rows.length,71);
  for(const [col,name,values,qc,errors,decimals] of [
    [0,'PRES',16088,16656,16800,1],[1,'TEMP',18080,18648,18792,3],[2,'PSAL',20072,20640,20784,3]
  ]){
    assert.equal(text(qc,71),argo.flags[name+'_ADJUSTED_QC'].repeat(71));
    for(const [i,row] of rows.entries()){
      assert.equal(row[col],+raw.readFloatBE(values+4*i).toFixed(decimals),name+' level '+i);
      assert.equal(argo.adjusted_error[name+'_ADJUSTED_ERROR'],+raw.readFloatBE(errors+4*i).toFixed(5));
    }
  }
  const x=Math.sin(argo.lat*Math.PI/180)**2;
  for(const [i,row] of rows.entries()){
    const [p,,,z]=row;
    assert.equal(row.length,4);assert.ok(i===0||rows[i-1][0]<p);
    // UNESCO 1983 DEPTH polynomial in dbar, independent of the extraction script.
    const gravity=9.780318*(1+.0052788*x+.0000236*x*x)+1.092e-6*p;
    const metres=(9.72659*p-2.2512e-5*p**2+2.279e-10*p**3-1.82e-15*p**4)/gravity;
    assert.equal(z,+metres.toFixed(1));
  }
  assert.deepEqual(rows[0],[5.4,10.608,34.293,5.4]);
  assert.deepEqual(rows.at(-1),[1997.4,2.403,34.626,1971]);
});

test('the measured 109.8–140.2 dbar temperature inversion survives alongside increasing salinity',()=>{
  const band=argo.samples.filter(([p])=>109.8<=p&&p<=140.2);
  assert.deepEqual(band,[[109.8,8.125,34.397,108.8],[120.2,8.239,34.447,119.1],
    [130.4,8.286,34.46,129.3],[140.2,8.29,34.463,139]]);
  assert.ok(Math.abs(band.at(-1)[1]-band[0][1]-.165)<1e-10);
});

test('geodesic computations use the supplied coordinates before rounding for display',()=>{
  // Independent short-path check with WGS 84 radii of curvature at mean
  // latitude. Compare arithmetic at 10 m resolution for these short paths.
  // The actual Argos position uncertainty is unknown.
  const rad=Math.PI/180,a=6378.137,f=1/298.257223563,e2=2*f-f*f;
  assert.deepEqual(argo.distance_km,{'osm-2022':4.01,'dcw-2002':13.03});
  for(const p of place.positions){
    const lat=(p.lat+argo.lat)/2*rad,q=1-e2*Math.sin(lat)**2;
    const north=(p.lat-argo.lat)*rad*a*(1-e2)/q**1.5;
    const east=(p.lon-argo.lon)*rad*a*Math.cos(lat)/Math.sqrt(q);
    assert.equal(+Math.hypot(north,east).toFixed(2),argo.distance_km[p.id]);
  }
});
