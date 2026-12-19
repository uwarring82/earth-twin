'use strict';
// ET-CM-6 closed during prediction. Audit the input-side archive without
// retrieving observations, constructing a forecast seal or running a score.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {dates,hours,slots}=require('../scripts/multihour.cjs');
const {predictDay}=require('../scripts/spatial.cjs');
const folder=join(__dirname,'..','data','multihour');
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const read=name=>readFileSync(join(folder,name));
const load=name=>JSON.parse(read(name));

// Original eight input and seven partial forecast files from run 50475772940.
const digests={
  'inputs-04-1.json':'13fdba662435df8a04de4f073d9a7d9800022960c178bbdd411e8bf997149ae7',
  'inputs-04-2.json':'289ebc30e31e3e5d8b81391ec11051194b700773f548d2f027cd7ae038d4283f',
  'inputs-10-1.json':'865ae867c5875fd7835e7c0ca2355d23abdf23fc45ae51e149b2c2cad7eeb043',
  'inputs-10-2.json':'5b0124f879e565164cf2a2903c1789aafc367a1241facb5845cf163861acb660',
  'inputs-16-1.json':'2873c741addf3022d0206727acbb06a92901c43936cddbec3bd96fb8d0d229bb',
  'inputs-16-2.json':'f682f429d8efea3a167b700e1e5526ab2fc12ef734ad0eae952b2fdb643c6846',
  'inputs-22-1.json':'d6e93a129c4290a364a68fe771d5594e1ddb1ddad4b6b446cec0cce756993588',
  'inputs-22-2.json':'29c0056df457966e896dfaa0a1cf714ed12488acffd18a118e09eec2c5b3947d',
  'predictions-04-1.json':'35d5cbd63307d3230be00751378fac813ed830fda3cbd47bf9c1295d0b54b94f',
  'predictions-04-2.json':'9a9f6cd69feb119d409ce98d43bd6d1ef9ea29518e7fb0a9d87b77077947ece3',
  'predictions-10-1.json':'935d45d831dfdc0de35811dfecdf9ddfa69b82afe5c8b4dc3b00562cec2fa10a',
  'predictions-10-2.json':'820e371a9e1552b617326f101d4b5fb60e8a616ad939e5c5bfc7162a1b79e3be',
  'predictions-16-1.json':'83cb400e9cfb8f3306657c85bc2d323013a8f1ca2cd7a0e29b03593ef3d8374a',
  'predictions-16-2.json':'0a733b3587387fe951c27a2c2092e3c06dcc062332df50d3c549fa9d358bbfa8',
  'predictions-22-1.json':'711f9ccf0cd8a3e0ef7835dfac958b475b40d32651efd456529f6320ed71cf91',
};

test('ET-CM-6 retains the original fifteen files with no target, forecast manifest or score',()=>{
  const names=readdirSync(folder).filter(n=>n.endsWith('.json')).sort();
  assert.deepEqual(names,Object.keys(digests).sort());
  assert.equal(names.length,15);
  assert(!names.some(n=>/^(targets-|manifest\.|scores\.)/.test(n)));
  for(const name of names)assert.equal(sha(read(name)),digests[name],name);
});

test('ET-CM-6 has one absent input slot, one partial frame and seven saved prediction partitions',()=>{
  let pairs=0,saved=0;
  const gaps=[],partial=[];
  for(const hour of hours)for(const half of [1,2]){
    const suffix=String(hour).padStart(2,'0')+'-'+half+'.json';
    const name='inputs-'+suffix,source=load(name);
    assert.deepEqual([source.id,source.hour,source.half],['et-cm6-inputs',hour,half]);
    const coverage=[...source.days,...source.exclusions].map(r=>r.date).sort();
    assert.deepEqual(coverage,dates.slice(24*(half-1),24*half));
    pairs+=source.days.length;
    for(const g of source.exclusions)gaps.push([g.date,hour,g.reason]);
    for(const day of source.days){
      assert.deepEqual(day.frames.map(f=>f.nominal),slots(hour,'inputs'));
      for(const f of day.frames){
        assert.equal(sha(f.mask),f.maskSHA256);
        assert.equal(f.mask.length,22528);assert(!/[^019]/.test(f.mask));
        assert.equal(f.mask.split('9').length-1,f.missing);
        if(f.missing)partial.push([day.date,hour,f.nominal,f.missing]);
      }
    }
    if(hour===22&&half===2)continue;
    const predictions=load('predictions-'+suffix);
    assert.equal(predictions.inputSHA256,sha(read(name)));
    assert.deepEqual(predictions.exclusions,source.exclusions);
    assert.deepEqual(predictions.days.map(d=>d.date),source.days.map(d=>d.date));
    for(const [i,p] of predictions.days.entries()){
      assert.deepEqual(p.inputHashes,source.days[i].frames.map(f=>f.maskSHA256));
      assert.deepEqual(p.leads.map(l=>l.minutes),[30,60]);
      for(const mask of [p.persistence,...p.leads.flatMap(l=>[l.mask,l.spatial])]){
        assert.equal(mask.length,10240);assert(!/[^019]/.test(mask));saved++;
      }
    }
  }
  assert.equal(pairs,191);assert.equal(saved,835);
  assert.deepEqual(gaps,[['2024-12-03',10,'Missing GOES-16 CONUS Mode 6 scan for 2024-12-03 09:30:00+00:00']]);
  assert.deepEqual(partial,[['2024-10-03',22,'21:30',19986]]);
});

test('ET-CM-6 reproduces the 3 October rigid-fit failure and independently counts overlap',()=>{
  const day=load('inputs-22-2.json').days.find(d=>d.date==='2024-10-03');
  const [a,b]=day.frames;
  assert.equal(a.start,'2024-10-03T21:31:17.1Z');
  assert.equal(b.start,'2024-10-03T22:01:17.1Z');
  assert.deepEqual(a.dqfCounts,{'-1':19986,'0':2542});
  assert.equal(b.missing,0);
  assert.throws(()=>predictDay(day),/Insufficient previous\/origin overlap/);

  // Count valid pairs only, without using the model's objective or a target.
  const possible=(176-24)*(128-24),required=Math.ceil(possible*95/100);
  const counts=[];
  for(let dx=-12;dx<=12;dx++)for(let dy=-12;dy<=12;dy++){
    let valid=0;
    for(let x=12;x<164;x++)for(let y=12;y<116;y++){
      if(a.mask[(y-dy)*176+x-dx]!=='9'&&b.mask[y*176+x]!=='9')valid++;
    }
    counts.push(valid);
  }
  assert.equal(counts.length,625);
  assert.equal(possible,15808);assert.equal(required,15018);
  assert.equal(Math.max(...counts),2130);
  assert.equal(counts.filter(n=>n>=required).length,0);
});
