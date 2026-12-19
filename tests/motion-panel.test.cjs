'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const panel=require('../src/motion-view.js');
const forecasts=require('../data/motion-predictions.json');
const scores=require('../data/motion-scores.json');
const byDate=part=>new Map(require('../data/motion-'+part+'.json').days.map(d=>[d.date,d]));
const input=byDate('inputs'),target=byDate('targets');
const days=scores.days.map(d=>({...d,previous:input.get(d.date).frames[0],origin:input.get(d.date).frames[1],
  leads:d.leads.map((l,i)=>({...l,target:target.get(d.date).frames[i]}))}));
test('motion display reconstructs every scored and excluded prediction from the committed maps',()=>{
  let cells=0;
  for(const d of days){
    const sealed=forecasts.days.find(p=>p.date===d.date);
    for(const lead of d.leads){
      const truth=lead.target.mask,m=sealed.leads.find(l=>l.minutes===lead.minutes).mask;
      let valid=0;
      for(let j=0;j<10240;j++){
        const x=24+j%128,y=24+(j>>7);
        const c=panel.classify(d,lead,x,y);
        assert.equal(c.observed,truth[y*176+x]);
        assert.equal(c.persistence,sealed.persistence[j]);assert.equal(c.motion,m[j]);
        const ok=![m[j],sealed.persistence[j],truth[y*176+x]].includes('9');
        assert.equal(c.valid,ok);valid+=Number(c.valid);cells++;
      }
      assert.equal(valid,lead.valid);
      assert.equal(panel.classify(d,lead,23,24),null);
      assert.equal(panel.classify(d,lead,151,104),null);
    }
  }
  assert.equal(cells,scores.days.length*20480);
});
test('daily export preserves the signed registered contrasts and scan windows',()=>{
  const rows=panel.csv({days}).trimEnd().split('\r\n').slice(1);
  assert.equal(rows.length,days.length*2);
  rows.forEach((s,i)=>{
    const fields=s.split(','),day=days[i>>1],lead=day.leads[i%2];
    assert.equal(fields[0],day.date);assert.equal(+fields[1],lead.minutes);
    assert.equal(fields[4],day.origin.start);assert.equal(fields[6],lead.target.start);
    assert.equal(+fields[14],lead.deltaPP);
  });
});
test('the offline archive matches the public forecast commitment and first score record',()=>{
  const {createHash}=require('node:crypto'),{readFileSync}=require('node:fs');
  // Forecast commit d9c5bc7 and verification archive e8095a2.
  for(const [part,digest] of Object.entries({
    inputs:'b5ba1ad0b1c27109431dd8eda33cae608cd5022fe603fd32013e8947c9a3352e',
    predictions:'fb2e5d82d634570a3c4fa2553adb166e6ae87f92e3620805be1f9984c0478c6f',
    targets:'d269a9fed891a2195589b1c3d8f8ae698802893c54a3dd42eb7ed9905670312a',
    scores:'34bd62061355bdc1ef9c9df1999e381823611f3e4bf82976807dddd6f960159f'
  })){
    const bytes=readFileSync(require.resolve('../data/motion-'+part+'.json'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,part);
  }
});
