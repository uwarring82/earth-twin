'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {valleyGrid}=require('../src/valley.js');
const dem=require('../data/dem.json');
const grid=valleyGrid(dem);

test('Valley profile export contains all 105,205 native heights and WGS 84 positions',()=>{
  const bytes=Buffer.from(dem.values,'base64');
  for(let r=0;r<265;r++){
    const [head,...rows]=grid.csv(r).trimEnd().split('\r\n');
    assert.equal(head,'source,row,column,latitude_deg_north,longitude_deg_east,height_m_egm96');
    assert.equal(rows.length,397);
    rows.forEach((s,c)=>{
      const [source,y,x,lat,lon,height]=s.split(',');
      assert.equal(source,dem.id);
      assert.equal(+y,r);
      assert.equal(+x,c);
      assert.ok(Math.abs(+lat-(38-(360+6*r)/3600))<1e-12);
      assert.ok(Math.abs(+lon-(-106+(72+6*c)/3600))<1e-12);
      assert.equal(+height,bytes.readInt16LE(2*(397*r+c)));
    });
  }
});
test('Valley shortcuts select the displayed station coordinates, common node and highest post',()=>{
  assert.deepEqual(grid.point(120,36),{row:120,column:36,lat:37.70,lon:-105.92,height_m:2308});
  assert.deepEqual(grid.point(90,138),{row:90,column:138,lat:37.75,lon:-105.75,height_m:2303});
  assert.deepEqual(grid.high,grid.point(193,296));
  assert.equal(grid.high.height_m,4269);
});
test('Valley viewing rejects new gaps and invalid coordinates or grid references',()=>{
  for(const p of [[1,-1],[-1,0],[0,397],[265,0],[1,.5],[1,null],[NaN,0]])assert.equal(grid.point(...p),null);
  for(const patch of [{width:398},{west:-106},{stepArcsec:1},{vertical:'NAVD88'},
    {values:dem.values.slice(4)},{values:'AIA'+dem.values.slice(3)},{missing:3}])
    assert.throws(()=>valleyGrid({...dem,...patch}),RangeError);
});
