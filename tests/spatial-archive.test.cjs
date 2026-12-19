'use strict';
// Regression checks for ET-CM-3. These run only after the archive is public.
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
const panel=require('../src/spatial-view.js');
const read=part=>readFileSync(require.resolve('../data/spatial-'+part+'.json'));

test('ET-CM-3 retains the original input, prediction, verification and score bytes',()=>{
  // Forecast commit c3c4da0, first results archive 189724d.
  for(const [part,digest] of Object.entries({
    inputs:'b3aee77859fb3c7302b801eb00fcc3c5a926fb782cb0500031dd1995ff9bde7f',
    predictions:'a562ae629e9178d22ad177a29ae33b684a9eb7b6e574ea69daf9e6cdccf21ec6',
    targets:'19395fb101d964f107691e539fe5987b820b9b94c7b245764dc754ddef37e42c',
    scores:'8d229b1c18b1d823b39171c0048e2f6a6479d4e4abb14350c81b3745422c9fda'
  }))assert.equal(createHash('sha256').update(read(part)).digest('hex'),digest,part);
});

test('ET-CM-3 bundled maps, probes and CSV agree with every retained case',()=>{
  const bundle=JSON.parse(execFileSync(process.env.PYTHON || 'python3',
    ['-c','import json, build; print(json.dumps(build.spatial()))'],
    {cwd:require('node:path').join(__dirname,'..','scripts'),maxBuffer:8*1024*1024}));
  const scores=JSON.parse(read('scores'));
  const all=part=>new Map(JSON.parse(read(part)).days.map(d=>[d.date,d]));
  const origin=all('inputs'),pred=all('predictions'),obs=all('targets');
  assert.deepEqual(bundle.summary,scores.summary);
  assert.deepEqual(bundle.exclusions,scores.exclusions);
  assert.deepEqual(bundle.days.map(d=>d.date),scores.days.map(d=>d.date));
  const rows=panel.csv(bundle).trimEnd().split('\r\n').map(l=>l.split(','));
  const keys=rows.shift();
  assert.equal(rows.length,46);
  let sample=0;
  for(const [i,d] of bundle.days.entries()){
    const frozen=pred.get(d.date);
    assert.deepEqual(d.nodes,frozen.nodes);assert.deepEqual(d.fit,frozen.fit);
    assert.deepEqual([d.previous,d.origin],origin.get(d.date).frames);
    for(const [j,l] of d.leads.entries()){
      const measured=obs.get(d.date).frames[j],expected=scores.days[i].leads[j];
      const row=Object.fromEntries(keys.map((k,c)=>[k,rows[i*2+j][c]]));
      assert.equal(row.date_utc,d.date);assert.equal(+row.nominal_lead_minutes,expected.minutes);
      assert.equal(row.target_start_utc,measured.start);assert.equal(row.origin_start_utc,d.origin.start);
      assert.equal(+row.spatial_minus_rigid_pp,expected.vsRigid.deltaPP);
      assert.equal(+row.spatial_minus_persistence_pp,expected.vsPersistence.deltaPP);
      for(const k of ['spatial','rigid','persistence'])assert.equal(+row[k+'_error_fraction'],expected[k+'Loss']);
      let valid=0;
      for(let y=24;y<104;y++)for(let x=24;x<152;x++){
        const cell=panel.cell(d,l,x,y),k=(y-24)*128+x-24;
        assert.equal(cell.observed,measured.mask[y*176+x]);
        assert.equal(cell.rigid,frozen.leads[j].mask[k]);
        assert.equal(cell.spatial,frozen.leads[j].spatial[k]);
        assert.equal(cell.persistence,frozen.persistence[k]);
        valid+=Number(cell.valid);sample++;
      }
      assert.equal(valid,expected.valid);
    }
  }
  assert.equal(sample,471040);
});
