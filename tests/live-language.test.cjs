'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {choose,coordinates}=require('../src/live-language.js');
const strings=require('../data/live-strings.json');
const features=require('../data/live-names.json');
const terrain=require('../src/terrain.js').create(require('../data/terrain.json'));
const languages=['de','en','es','fr','zh-Hans'];

test('browser order wins, with regional forms, a single Chinese script and English fallback',()=>{
  for(const [tags,result] of [
    [[], 'en'],[['ja-JP','pt','it'],'en'],[['es-MX','en'],'es'],[['de-CH','de','fr'],'de'],
    [['it','fr-CA','es'],'fr'],[['en-US','de-DE'],'en'],[['zh-SG','en-GB'],'zh-Hans'],
    [['zh-Hant-TW','de'],'zh-Hans'],[['zh-Hans-CN'],'zh-Hans'],[[null,'','de_AT'],'de']
  ])assert.equal(choose(tags),result);
});

test('each translation covers the interface and keeps all attribution links and time slots',()=>{
  assert.deepEqual(Object.keys(strings).sort(),languages);
  const markup=fs.readFileSync(join(__dirname,'../src/entrance.html'),'utf8');
  const links=[...markup.matchAll(/data-link="(\w+)"/g)].map(m=>m[1]).sort();
  const slots=s=>s.match(/\{[a-z]+\}/g)?.sort()??[];
  const required=[...markup.matchAll(/data-(?:label|copy)="(\w+)"/g)].map(m=>m[1]);
  for(const lang of languages){
    const copy=strings[lang];
    assert.deepEqual(Object.keys(copy).sort(),Object.keys(strings.en).sort());
    for(const k of required)assert.ok(copy[k],lang+' '+k);
    for(const [k,v] of Object.entries(copy)){
      assert.ok(v.trim()&&!v.includes('�'));
      assert.deepEqual(slots(v),slots(strings.en[k]));
    }
    const refs=required.flatMap(k=>slots(copy[k])).map(s=>s.slice(1,-1)).sort();
    assert.deepEqual(refs,links);
  }
});

test('geographic coordinates use local decimal and compass notation without hemisphere reversal',()=>{
  const point={lat:-12.25,lon:-1.5};
  assert.equal(coordinates('en')(point),'12.25°S · 1.50°W');
  assert.equal(coordinates('fr')(point),'12,25°S · 1,50°O');
  assert.equal(coordinates('es')(point),'12,25°S · 1,50°O');
  assert.equal(coordinates('de')({lat:30,lon:52}),'30,00°N · 52,00°O');
  assert.equal(coordinates('zh-Hans')(point),'南纬12.25° · 西经1.50°');
});

test('every feature has five names, a source and an anchor consistent with land or ocean relief',()=>{
  const seen=new Set();
  for(const f of features){
    assert.deepEqual(Object.keys(f.names).sort(),languages);
    for(const name of Object.values(f.names))assert.ok(name.trim()&&!name.includes('�'));
    assert.match(f.names['zh-Hans'],/\p{Script=Han}/u);
    assert.ok(!seen.has(f.names.en));
    seen.add(f.names.en);
    assert.equal(new URL(f.source).protocol,'https:');
    assert.ok(Number.isFinite(f.angle)&&Math.abs(f.angle)<=30);
    const height=terrain.sample(f.lat,f.lon);
    assert.ok(Number.isFinite(height));
    assert.equal(height<0,f.sea,f.names.en);
  }
  assert.ok(features.filter(f=>f.sea).length>=42);
  assert.ok(features.filter(f=>!f.sea).length>=51);
});
