'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const Links=require('../src/links.js'),Solar=require('../src/solar.js');
const bytes=readFileSync(join(__dirname,'../data/links.json'));
const contract=JSON.parse(bytes),source=require('../data/links.source.json');
test('the supported topic exists and every contract example agrees',()=>{
  assert.ok(Object.hasOwn(contract.topics,'day-night'));
  for(const topic of Object.values(contract.topics)){
    for(const example of topic.examples['earth-twin']){
      assert.equal(example.url,topic.templates['earth-twin'].replace('{instant}',example.instant));
      const ms=Links.parse(new URL(example.url).hash);
      assert.equal(ms,Date.parse(example.instant));
      const sun=Solar.at(ms);
      for(const axis of ['lat','lon'])assert.ok(Math.abs(sun[axis]-example.subsolar[axis])<.01,example.instant+' '+axis);
    }
    for(const example of topic.examples['moon-twin']){
      assert.equal(Links.moon(Date.parse(example.instant)),example.url);
      assert.equal(example.url,topic.templates['moon-twin'].replace('{instant}',example.instant));
      if(example.place)assert.ok(topic.places.includes(example.place));
    }
  }
});
test('strict sun requests, minute precision and exclusive range',()=>{
  for(const value of ['', '#solar','#sun','#sun/','#sun/2026-02-30T12:00Z',
    '#sun/2026-01-01T24:00Z','#sun/2026-01-01T12:60Z','#sun/2026-01-01T12:00',
    '#sun/2026-01-01T12:00:00Z','#sun/2026-01-01T12%3A00Z',
    '#sun/1999-12-31T23:59Z','#sun/2031-01-01T00:00Z',null])assert.equal(Links.parse(value),null,String(value));
  for(const value of ['#sun','#sun/','#sun/bad'])assert.equal(Links.isSun(value),true);
  for(const value of ['','#sunshine','#solar',null])assert.equal(Links.isSun(value),false);
  for(const ms of [NaN,Infinity,null,'2026-01-01',Date.UTC(2000,0,1)-1,Date.UTC(2031,0,1)])assert.equal(Links.moon(ms),null);
  assert.equal(Links.moon(Date.parse('2026-12-22T11:00:59.999Z')),contract.topics['day-night'].examples['moon-twin'][0].url);
  assert.equal(Links.parse('#sun/2030-12-31T23:59Z'),Date.parse('2030-12-31T23:59Z'));
  assert.equal(Links.parse('#sun/2028-02-29T00:00Z'),Date.parse('2028-02-29T00:00Z'));
});
test('contract bytes have the recorded git blob id',()=>{
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),source.blob);
});
test('contract bytes match the pinned Moon commit',{skip:!process.env.MOON_TWIN_DIR},()=>{
  assert.deepEqual(execFileSync('git',['-C',process.env.MOON_TWIN_DIR,'show',source.commit+':'+source.path]),bytes);
});
