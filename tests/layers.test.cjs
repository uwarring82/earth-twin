'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../src/terrain.js');
require('../src/clouds.js');
require('../src/water.js');
const Env=require('../src/environment.js');
const evidence=Object.fromEntries(['terrain','clouds','water','observations'].map(id=>[id,require('../data/'+id+'.json')]));
const env=Env.create(evidence);
const station=evidence.observations.station;

test('station metadata, surface and cloud observations use independent supports',()=>{
  const x=env.inspect(station,'2016-01-01',1140);
  assert.equal(station.elevationM,2317);
  assert.deepEqual(x.relief.cell,{lat:37.75,lon:-105.75,height:2298});
  assert.equal(x.relief.epoch,null);
  assert.equal(x.clouds.period,'2026-03');
  assert.equal(x.clouds.cell.fraction,.421);
  assert.equal(x.water,null);
  assert.deepEqual(x,env.inspect(station,'2026-03-16',33));
});
test('NAVD88 heights stay at the gauge on the observation day and show sample age',()=>{
  const p=env.gauge,latest=env.inspect(p,'2016-01-01',1199);
  assert.equal(latest.water.datum,'NAVD88');
  assert.equal(latest.water.sample.level,.354);
  assert.equal(latest.water.sample.ageMinutes,59);
  assert.equal(latest.water.sample.minute,1140);
  assert.equal(env.inspect(p,'2026-03-01',1140).water,null);
  assert.equal(env.levelAt({...p,lat:p.lat+.001},'2016-01-01',1140),null);
  assert.equal(env.levelAt(p,'2016-01-02',0),null);
});
test('all displayed grid profiles export cell-centre values and explicit gaps',()=>{
  let cells=0,blanks=0;
  for(const [key,grid,n] of [['relief',env.terrain,720],['clouds',env.clouds,360]]){
    const step=360/n;
    for(let i=0;i<n/2;i++){
      const lat=90-(i+.5)*step;
      const lines=env.exportProfile(key,lat).trimEnd().split('\r\n').slice(1);
      assert.equal(lines.length,n);
      lines.forEach((s,j)=>{
        const [phi,lam,value,id,month]=s.split(',');
        const lon=-180+(j+.5)*step;
        assert.equal(+phi,lat);assert.equal(+lam,lon);
        assert.equal(value===''?null:+value,grid.sample(lat,lon));
        assert.equal(id,evidence[key==='relief'?'terrain':'clouds'].id);
        assert.equal(month,key==='relief'?'':'2026-03');
        cells++;if(value==='')blanks++;
      });
    }
  }
  assert.equal(cells,324000);assert.equal(blanks,721);
  assert.deepEqual(env.transect('relief',90),[]);
});
test('cloud colours do not depend on basemap and masked pixels differ from clear',()=>{
  const a=new Uint8Array([0,24,222,255]),b=new Uint8Array([32,100,0,255]);
  Env.paint('clouds',env,37.5,-105.5,a,0,0,0);
  Env.paint('clouds',env,37.5,-105.5,b,0,0,0);
  assert.deepEqual(a,b);
  assert.deepEqual([...a.slice(0,3)],Env.color(Env.cloudRamp,.421));
  Env.paint('clouds',env,89.5,0,a,0,0,0);
  assert.notDeepEqual([...a.slice(0,3)],Env.color(Env.cloudRamp,0));
});
test('unshaded relief is consistent with the physical colour key',()=>{
  for(const [lat,lon] of [[37.75,-105.75],[-13.25,141.25],[0.25,-154.25]]){
    const v=new Uint8Array(4);
    Env.paint('relief',env,lat,lon,v,0,0,0,false);
    assert.deepEqual([...v.slice(0,3)],Env.color(Env.reliefRamp,env.terrain.sample(lat,lon)));
  }
});
