'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Bay=require('../src/bay.js');
const sky=require('../data/sky.json'), gauges=require('../data/gauges.json');
const bay=Bay.create({sky,gauges});
test('each point on the output grid projects to its own cloud sample',()=>{
  for(let row=0;row<128;row++)for(let col=0;col<176;col++){
    const c=bay.gridCell(row,col);
    assert.deepEqual(bay.locate(c),c);
    assert.equal(bay.inspect(18,c).code,+sky.frames[3].mask[row*176+col]);
  }
  for(const [lat,lon] of [[35,-77],[37,-73.5],[39.1,-74],[37,-80],[NaN,-74]])assert.equal(bay.locate({lat,lon}),null);
  assert.deepEqual(bay.locate({lat:39,lon:-79}),bay.gridCell(0,0));
});
test('offshore cloud changes and full-day gauge values keep distinct observation times',()=>{
  const cell=bay.locate({lat:36.234375,lon:-75.390625});
  assert.equal(sky.frames.map(f=>bay.inspect(f.hour,cell).code).join(''),'1000111');
  const r=bay.snapshot(17,1,cell);
  assert.equal(r.gauge.sample.level,.379);
  assert.equal(r.gauge.utc,'2024-01-01T17:00:00Z');
  assert.equal(r.cloud.scan.start,'2024-01-01T17:01:17.3Z');
  assert.equal(r.cloud.scan.end,'2024-01-01T17:03:54.6Z');
  for(const h of [0,14,22,23])assert.equal(bay.snapshot(h,1,cell).cloud.scan,null);
  assert.throws(()=>bay.snapshot(24,0,cell),RangeError);
  assert.throws(()=>Bay.create({sky,gauges:{...gauges,date:'2016-01-01'}}));
});
test('CSV preserves all 96 station records, 28 nearby scan cells and 68 explicit gaps',()=>{
  const rows=bay.csv().trimEnd().split('\r\n').slice(1);
  assert.equal(rows.length,96);
  let paired=0;
  for(const [i,row] of rows.entries()){
    const s=gauges.stations[Math.floor(i/24)],h=i%24,f=row.split(',');
    assert.equal(f.length,14);
    assert.equal(f[0],s.id);assert.equal(+f[4],s.samples[h].level);
    assert.equal(+f[5],s.samples[h].sigma);assert.equal(f[8],'true');
    assert.equal(+f[9],bay.locate(s).lat);assert.equal(+f[10],bay.locate(s).lon);
    if(h>=15&&h<=21){assert.equal(f[13],'1');paired++;}
    else assert.deepEqual(f.slice(11),['','','']);
  }
  assert.equal(paired,28);
});
test('an excluded hour or masked cell does not become an observed zero',()=>{
  const sg=structuredClone(gauges),ss=structuredClone(sky);
  sg.stations[0].samples[15].valid=false;
  ss.frames[0].mask='9'.repeat(176*128);
  const x=Bay.create({sky:ss,gauges:sg});
  assert.equal(x.inspect(15,x.gridCell(0,0)).code,null);
  const row=x.csv().split('\r\n')[16].split(',');
  assert.deepEqual(row.slice(4,6),['','']);
  assert.equal(row[8],'false');assert.equal(row[13],'');
});
test('coastline is a separate, fixed geographic guide',()=>{
  const coast=require('../data/coast.json');
  assert.equal(coast.lines.length,19);
  const raw=require('node:fs').readFileSync(require.resolve('../data/coast.json'));
  assert.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),'f2d8aaf970bf3646ea5d6517aa7e1dc249bf12401ee678ebba711af76b68fbb5');
});
