'use strict';
// Exploratory contrast. Both the day and the example pair were already visible
// before this diagnostic was chosen. Avoid treating it as a prospective test.
const Solar=require('../src/solar.js');
require('../src/closure.js');
const Model=require('../src/model.js');
const obs=require('../data/observations.json');

function contrast(){
  const retained=obs.rows.map((_,i)=>Model.record(obs,i)).filter(x=>x.eligible);
  const pts=retained.map(s=>{
    const altArchive=90-obs.rows[s.i][7];
    const az=Solar.local(Solar.at(s.mid),obs.station.lat,obs.station.lon).az;
    const sourceResidual=s.ghi-s.dhi-s.dni*Math.sin(altArchive*Math.PI/180);
    return {...s,az,altArchive,sourceResidual};
  });
  const a=pts.filter(s=>s.az<180),b=pts.filter(s=>s.az>=180);
  const band=p=>p.alt>=15&&p.alt<20;
  const morning=a.reduce((p,q)=>p.residual<q.residual?p:q);
  const delta=p=>Math.abs(p.alt-morning.alt);
  const afternoon=b.reduce((p,q)=>delta(p)<delta(q)?p:q);
  return {id:'slv-exploratory-contrast-1',source:obs.id,
    selection:'Most negative pre-transit residual, then closest post-transit elevation. Post hoc.',
    units:'W m-2, degrees and Unix milliseconds. i is the end label in UTC minutes after midnight.',
    morning,afternoon,before:Model.stats(a),after:Model.stats(b),
    band15to20exclusive:{before:Model.stats(a.filter(band)),after:Model.stats(b.filter(band))},
    maxAbsChangeUsingArchiveZenith:Math.max(...pts.map(s=>Math.abs(s.residual-s.sourceResidual)))};
}
if(require.main===module)console.log(JSON.stringify(contrast(),null,2));
module.exports=contrast;
