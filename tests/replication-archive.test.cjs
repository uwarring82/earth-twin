'use strict';
// Regression checks added after the forecast commitment and first verification.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const {join}=require('node:path');
const panel=require('../src/replication-view.js');
const read=path=>readFileSync(join(__dirname,'..',path));
const digest=path=>createHash('sha256').update(read(path)).digest('hex');
const scores=JSON.parse(read('data/balanced/scores.json'));

test('ET-CM-7 registration, inputs, forecasts and first verification match their public records',()=>{
  const manifest='data/balanced/manifest.json';
  assert.equal(digest(manifest),'728789d91eace276c9a45d5fe71047f22728356533b0a723c00f6ee163cc675a');
  assert.equal(digest(manifest),scores.manifestSHA256);
  assert.equal(digest('data/balanced/scores.json'),'6e78653eb50d1974cb301313a69337282c0894e2bbb1f0c07c789dee13f55963');
  const {registration,files}=JSON.parse(read(manifest));
  assert.equal(Object.keys(files).length,16);
  assert.equal(Object.keys(scores.targetSHA256).length,8);
  for(const [path,hash] of Object.entries({...registration,...files,...scores.targetSHA256}))
    assert.equal(digest(path),hash,path);
});

test('ET-CM-7 export includes every retained origin and both leads with the registered scores',()=>{
  const rows=panel.csv(scores).trimEnd().split('\r\n').map(l=>l.split(','));
  const keys=rows.shift();
  assert.equal(rows.length,8*scores.days.length);
  assert.equal(scores.days.length+scores.exclusions.length,48);
  for(const day of scores.days)for(const origin of day.origins)for(const l of origin.leads){
    const row=rows.shift();
    assert.equal(row.length,keys.length);
    const r=Object.fromEntries(keys.map((k,i)=>[k,row[i]]));
    assert.equal(r.date_utc,day.date);
    const utc=h=>String(h).padStart(2,'0');
    assert.equal(r.nominal_origin_utc,utc(origin.hour)+':00');
    assert.equal(r.nominal_target_utc,l.minutes===60?utc(origin.hour+1)+':00':utc(origin.hour)+':30');
    for(const [k,v] of Object.entries({nominal_lead_minutes:l.minutes,lead_seconds:l.leadSeconds,
      valid_cells:l.valid,missing_cells:l.missing,cloudy_fraction:l.cloudyFraction,
      spatial_error_fraction:l.spatialLoss,rigid_error_fraction:l.rigidLoss,persistence_error_fraction:l.persistenceLoss,
      spatial_minus_rigid_pp:l.vsRigid.deltaPP,corrected_vs_rigid_fraction:l.vsRigid.corrected,
      spoiled_vs_rigid_fraction:l.vsRigid.spoiled,spatial_minus_persistence_pp:l.vsPersistence.deltaPP,
      corrected_vs_persistence_fraction:l.vsPersistence.corrected,spoiled_vs_persistence_fraction:l.vsPersistence.spoiled}))
      assert.equal(Number(r[k]),v,k);
  }
  assert.equal(rows.length,0);
});

test('ET-CM-4 archives coverage alone, including the zero-support case',()=>{
  const path='data/replication/support.json';
  assert.equal(digest(path),'d1ccf797d743713f51f9119ca1c76dca74c1dfee0ff988298195428ef318e186');
  const audit=JSON.parse(read(path));
  assert.equal(audit.status,'withheld');
  assert.equal(audit.cases.length,48*4*2);
  assert.equal(audit.completeDates,45);
  assert.deepEqual(audit.failures,[{date:'2022-04-10',hour:4,minutes:60,completeDate:true,valid:0,possible:10240}]);
  assert.throws(()=>read('data/replication/scores.json'),{code:'ENOENT'});
  assert.equal(digest('data/replication/manifest.json'),audit.manifestSHA256);
  for(const [path,hash] of Object.entries(audit.targetSHA256)) assert.equal(digest(path),hash,path);
});

test('ET-CM-7 reuses the ET-CM-4 code and the original ET-CM-3 model bytes',()=>{
  const seven=JSON.parse(read('data/balanced/manifest.json'));
  const four=JSON.parse(read('data/replication/manifest.json'));
  for(const [file,hash] of Object.entries(four.registration)) assert.equal(seven.registration[file],hash,file);
  assert.equal(seven.registration['scripts/spatial.cjs'],'f7db82dca2e36fb251d2b247a215d59addd5f92b16d59bf40b7c3c766ad04a42');
  assert.equal(seven.registration['scripts/motion.cjs'],'df73965e2da0e71df19626cac0da19ccd45d6c3af30496af135d896e32d68754');
  for(const x of [...scores.days,...scores.exclusions]) assert.match(x.date,/^2023-/);
});

test('ET-CM-7 transfer retry retained all 66 objects already read at 04 UTC',()=>{
  const path='data/balanced/transfer.json';
  assert.equal(digest(path),'9db37225f85fbcd93be158e8918bd56ff437ab7a291d6db3f00478354fd46900');
  const log=JSON.parse(read(path));
  assert.equal(log.firstAttempt.length,66);
  const seen=[];
  for(const half of [1,2]){
    const data=JSON.parse(read('data/balanced/targets-04-'+half+'.json'));
    for(const d of [...data.days,...data.exclusions]){
      for(const f of d.frames??(d.frame?[d.frame]:[])){
        seen.push([d.date+'T'+f.nominal+':00+00:00',new URL(f.url).pathname.slice(1),f.sha256]);
      }
    }
  }
  seen.sort((a,b)=>a[0].localeCompare(b[0]));
  assert.deepEqual(log.retryPrefix,log.firstAttempt);
  // A pair ending in an incomplete frame keeps only that frame.
  const stored=new Map(seen.map(r=>[r[0],r]));
  const omitted=[];
  for(const entry of log.firstAttempt){
    if(stored.has(entry[0]))assert.deepEqual(stored.get(entry[0]),entry);
    else omitted.push(entry[0]);
  }
  assert.deepEqual(omitted,['2023-04-10T04:30:00+00:00','2023-09-03T04:30:00+00:00']);
});
