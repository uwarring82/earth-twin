'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {inflateSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const ibiza=require('../src/live-ibiza.js');
const {plan,shade,centre,spacing}=require('../src/live-terrain.js');
const manifest=require('../data/ibiza/manifest.json');
const read=name=>readFileSync(join(__dirname,'../data/ibiza',name));
const hash=data=>createHash('sha256').update(data).digest('hex');
const parts=[];

test('all Ibiza tiles reconstruct the ground mask and fit the matched Skyline means',()=>{
  const {tiles,comparisonSHA256,ground}=manifest;
  assert.equal(hash(read('sources.json')),ground.sourcesSHA256);
  const bytes=read('comparison.json');
  assert.equal(hash(bytes),comparisonSHA256);
  const model=JSON.parse(bytes);
  let count=0,land=0,max=-Infinity,min=Infinity,bias=0,mae=0,ss=0;
  for(let id=0;id<16;id++){
    const name='r'+(id>>2)+'c'+(id%4)+'.bin', data=read(name);
    assert.equal(hash(data),tiles[name]);
    const codes=parts[id]=ibiza.decode(inflateSync(data));
    for(let i=0;i<22;i++)for(let j=0;j<28;j++){
      const row=(id>>2)*22+i,col=id%4*28+j;
      let sum=0,n=0;
      for(let y=i*40;y<(i+1)*40;y++)for(let x=j*40;x<(j+1)*40;x++){
        const code=codes[y*1120+x];
        if(!code)continue;
        const h=(code-200)/2;
        min=Math.min(min,h);max=Math.max(max,h);
        sum+=h;n++;
      }
      land+=n;
      const mean=model.ground[row][col],sky=model.skyline[row][col];
      if(n)assert.ok(Math.abs(sum/n-mean)<=.301);
      else assert.equal(mean,null);
      if(!model.land[row][col]){assert.equal(sky,null);continue;}
      assert.ok(n>0 && Number.isFinite(sky));
      const d=sky-mean;
      count++;bias+=d;mae+=Math.abs(d);ss+=d*d;
    }
  }
  assert.deepEqual([min,max,land,count],[-2,476,5710544,3564]);
  const s=model.stats;
  assert.equal(s.count,count);
  assert.ok(Math.abs(bias/count-s.mean)<.000051 && Math.abs(mae/count-s.mae)<.000051);
  assert.ok(Math.abs(Math.sqrt(ss/count)-s.rmse)<.000051);
  assert.ok(s.iou10>.998 && s.iou10>s.iou30 && s.iou30>s.iou400 && s.iou400>s.iouPrevious);
  assert.deepEqual(s.peaks.map(p=>[p.x,p.y,p.model]),[[24,60,475],[8,72,382]]);
  assert.throws(()=>ibiza.decode(new Uint8Array(4)));
});

test('Web Mercator rows project to UTM 31N at independent control points within a centimetre',()=>{
  for(const [lon,lat,E,N] of [[1.273,38.91,350261.9404,4308206.9274],
    [1.2,38.86649,343836.8333,4303500.5672],[1.48,39.12,368599.9696,4331193.1051]]){
    const p=[];
    ibiza.row(.5-Math.atanh(Math.sin(lat*Math.PI/180))/(2*Math.PI))(.5+lon/360,p);
    assert.ok(Math.hypot(340450+p[0]*10-E,4332500-p[1]*10-N)<.01);
  }
});

test('full zoom uses the local terrain without Mapzen and distinguishes coast from elevation',()=>{
  const view={lat:38.911,lon:1.27366,zoom:3072},box=plan(view,184,390,844);
  assert.ok(box.local.full && box.local.ids.length<16 && spacing(box.z,view.lat)<10);
  const subset=parts.map((tile,id)=>box.local.ids.includes(id)?tile:undefined);
  const result=shade(box,new Map(),subset);
  assert.equal(centre(result,view),'ign');
  assert.ok(result.coast && !result.partial && !result.survey.includes(0));
  const offshore={lat:38.866,lon:1.18,zoom:3072};
  assert.equal(centre(shade(plan(offshore,360,1280,800),new Map(),parts),offshore),'osm');
  assert.equal(centre(null,view),false);
  for(const v of [{...view,zoom:64},{...view,lon:-1.27},{...view,lat:-38.91}]){
    const global=plan(v,184,390,844);
    assert.ok(!global.local && global.z<=14);
  }
});

test('zero-valued offshore tiles stay blue across the survey boundary while outlines load',()=>{
  const view={lat:38.97,lon:1.417,zoom:320},box=plan(view,360,1280,800);
  const ocean=new Float32Array(65536);
  const result=shade(box,new Map(box.tiles.map(t=>[t.key,ocean])),parts);
  assert.ok(result.needLand && !box.local.full);
  const rgba=lon=>{
    const xy=[];
    require('../src/live-terrain.js').locate(box,.5+lon/360,Math.sin(view.lat*Math.PI/180),xy);
    const k=4*(Math.floor(xy[0]*box.w)+Math.floor(xy[1]*box.h)*box.w);
    return [...result.bytes.slice(k,k+4)];
  };
  assert.deepEqual(rgba(1.13),rgba(1.18));
  assert.equal(rgba(1.13)[1],255);
  assert.equal(rgba(view.lon)[1],0);
});
