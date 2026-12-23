'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const source=require('../data/twin-layers.source.json');
const data=require('../data/twin-layers.json');
const read=file=>readFileSync(join(__dirname,'..',file));
const nemo=vm.runInNewContext(read('src/nemo-data.js')+'\nNemoData');

test('a pinned copy of the comparison list, renderer and scale travels with the explorer',()=>{
  assert.equal(source.repository,'https://github.com/uwarring82/moon-twin');
  assert.match(source.commit,/^[a-f0-9]{40}$/);
  assert.deepEqual(source.files.map(row=>row.local).sort(),['data/twin-layers.json','src/display-scale.mjs','src/twin-layers.mjs']);
  for(const row of source.files){
    const bytes=read(row.local);
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),row.blob);
  }
  assert.equal(data.version,1);
  assert.deepEqual([...new Set(data.pairs.map(row=>row.layer))].sort(),['cultural','human-vision','technical']);
  for(const {earth,moon,sources} of data.pairs){
    assert.equal(nemo.route(nemo.link(earth.record)).id,earth.record);
    assert.match(moon.site,/^[a-z0-9-]+$/);
    assert.match(moon.artifact,/^[a-z-]+$/);
    assert.ok(sources.length && sources.every(s=>new URL(s.url).protocol==='https:'));
  }
});

test('both sides resolve each comparison at the pinned revision',{skip:!process.env.MOON_TWIN_DIR},()=>{
  const upstream=path=>execFileSync('git',['-C',process.env.MOON_TWIN_DIR,'show',source.commit+':'+path]);
  for(const file of source.files)assert.deepEqual(upstream(file.path),read(file.local));
  for(const {moon} of data.pairs){
    const catalog=JSON.parse(upstream('data/originals/'+moon.site+'-artifacts.json'));
    assert.equal(catalog.site,moon.site);
    assert.ok(catalog.artifacts.some(item=>item.id===moon.artifact));
  }
});
