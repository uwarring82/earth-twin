'use strict';
// Synthetic study only. No observation archives, time service or network.
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const panel=require('../src/replication-view.js');
const hours=[4,10,16,22];

function fixture(){
  const days=[],exclusions=[];
  function result(minutes,i,h){
    const shift=minutes===60?.01:-.02;
    const spatialLoss=.09+i/1000+h/1000;
    const contrast=v=>({deltaPP:v*100,corrected:Math.max(-v,0),spoiled:Math.max(v,0)});
    return {minutes,leadSeconds:minutes*60,valid:10240,missing:0,cloudyFraction:.413,
      spatialLoss,rigidLoss:spatialLoss-shift,persistenceLoss:spatialLoss-2*shift,
      vsRigid:contrast(shift),vsPersistence:contrast(2*shift)};
  }
  for(let m=1;m<=12;m++)for(const d of [3,10,17,24]){
    const date='2023-'+panel.pad(m)+'-'+panel.pad(d);
    if(date==='2023-03-10'){
      exclusions.push({date,gaps:[{hour:4,phase:'inputs',reason:'Missing scan on '+date+' 03:30:00+00:00'}]});
      continue;
    }
    const pair=h=>[30,60].map(minutes=>result(minutes,days.length,h));
    days.push({date,origins:hours.map(hour=>({hour,leads:pair(hour)})),leads:pair(13)});
  }
  function summary(h){
    return [30,60].map(minutes=>{
      const r=result(minutes,23,h);
      const stats=v=>({...v,medianPP:v.deltaPP,wins:minutes===60?0:47,losses:minutes===60?47:0,ties:0});
      return {...r,days:days.length,vsRigid:stats(r.vsRigid),vsPersistence:stats(r.vsPersistence)};
    });
  }
  return {days,exclusions,summary:summary(13),hourly:hours.map(hour=>({hour,summary:summary(hour)}))};
}

test('replication export includes each date, origin and lead once, preserving both comparison signs',()=>{
  const data=fixture();
  const lines=panel.csv(data).trimEnd().split('\r\n').map(l=>l.split(','));
  const keys=lines.shift();
  assert.equal(lines.length,47*4*2);
  const seen=new Set();
  for(const d of data.days)for(const o of d.origins)for(const l of o.leads){
    const line=lines.shift();
    assert.equal(line.length,keys.length);
    const record=Object.fromEntries(keys.map((k,i)=>[k,line[i]]));
    const time=String(o.hour).padStart(2,'0');
    assert.equal(record.date_utc,d.date);
    assert.equal(record.nominal_origin_utc,time+':00');
    assert.equal(record.nominal_target_utc,l.minutes===30?time+':30':String(o.hour+1).padStart(2,'0')+':00');
    assert.equal(+record.nominal_lead_minutes,l.minutes);
    assert.equal(+record.spatial_error_fraction,l.spatialLoss);
    assert.equal(+record.rigid_error_fraction,l.rigidLoss);
    assert.equal(+record.persistence_error_fraction,l.persistenceLoss);
    assert.equal(+record.spatial_minus_rigid_pp,l.vsRigid.deltaPP);
    assert.equal(+record.spatial_minus_persistence_pp,l.vsPersistence.deltaPP);
    seen.add([record.date_utc,record.nominal_origin_utc,record.nominal_target_utc].join('/'));
  }
  assert.equal(seen.size,47*4*2);
});

function start(data=fixture()){
  class El{
    constructor(){this.style={};this.attributes={};this.children=[];}
    setAttribute(k,v){this.attributes[k]=v;}
    append(el){this.children.push(el);}
    add(el){this.append(el);}
  }
  const src=ext=>readFileSync(join(__dirname,'../src/replication-view.'+ext),'utf8');
  const ui=Object.fromEntries(Array.from(src('html').matchAll(/\bid="([^"]+)"/g),m=>[m[1],new El()]));
  const ctx=vm.createContext({document:{getElementById:id=>ui[id],createElement:()=>new El()},Option:El});
  vm.runInContext(src('js'),ctx);
  const saves=[];
  const controller=ctx.replicationView({replication:data},{
    save:(...v)=>saves.push(v),
    signed:(v,n)=>(v>0?'+':'')+v.toFixed(n).replace('-','−')
  });
  controller.update();
  return {ui,saves,snapshot:controller.snapshot,cells:ui.rcMatrix.children.flatMap(m=>m.children.filter(el=>el.onclick))};
}

test('replication matrix stays aligned across forecast hours, calendar gaps and all four quarters',()=>{
  const {ui,snapshot,cells}=start();
  assert.equal(snapshot().nominalLeadMinutes,60);
  assert.equal(snapshot().comparison,'vsRigid');
  assert.equal(ui.rcMean.textContent,'+1.000 pp');
  assert.equal(ui.rcWins.textContent,'0 of 47');
  assert.equal(cells.length,48);
  assert.equal(cells.filter(c=>c.disabled).length,4);
  assert.ok(cells.filter(c=>c.disabled).every(c=>c.title.includes('10 Mar 2023')));
  assert.match(ui.rcGaps.children[1].textContent,/03:30 UTC input/);
  const allDates=new Set();
  for(const [q,button] of ui.rcPeriods.children.entries()){
    button.onclick();
    for(const c of cells){
      if(c.disabled)continue;
      c.onclick();
      const s=snapshot();
      assert.equal(panel.quarter(s.date),q);
      assert.equal(s.nominalOriginUTC,ui.rcHour.value.padStart(2,'0')+':00');
      assert.match(c.title,new RegExp(s.nominalOriginUTC+' UTC'));
      assert.equal(cells.filter(v=>v.attributes['aria-pressed']==='true').length,1);
      const key=s.date+' '+s.nominalOriginUTC;
      assert(!allDates.has(key));allDates.add(key);
    }
  }
  assert.equal(allDates.size,47*4);
});

test('replication lead and comparator controls update case, day, hourly and overall views, retaining full export',()=>{
  const data=fixture(),{ui,snapshot,cells,saves}=start(data);
  ui.rcDate.value='2023-12-24';ui.rcDate.onchange();
  ui.rcHour.value='22';ui.rcHour.onchange();
  assert.equal(snapshot().nominalTargetUTC,'23:00');
  ui.rcStay.onclick();ui.rc30.onclick();
  const s=snapshot();
  assert.equal(s.date,'2023-12-24');assert.equal(s.nominalTargetUTC,'22:30');
  assert.equal(s.comparison,'vsPersistence');
  assert.equal(s.case,data.days.at(-1).origins.at(-1).leads[0]);
  assert.equal(s.daily,data.days.at(-1).leads[0]);
  assert.equal(s.hourly,data.hourly.at(-1).summary[0]);
  assert.equal(s.overall,data.summary[0]);
  assert.equal(cells.at(-1).attributes['aria-pressed'],'true');
  assert.equal(ui.rcDifference.textContent,'−4.000 pp');
  assert.equal(ui.rcMean.textContent,'−4.000 pp');
  assert.equal(ui.rcMedian.textContent,'Daily median −4.000 pp');
  assert.equal(ui.rcWins.textContent,'47 of 47');
  assert.match(ui.rcHourly.innerHTML,/−4.000/);
  ui.rcCSV.onclick();assert.equal(saves.length,1);assert.equal(saves[0][0],'ET-CM-7-forecasts.csv');assert.equal(saves[0][1],panel.csv(data));
});

test('a quarter without eligible dates cannot leave a stale forecast in the selected months',()=>{
  const data=fixture();
  data.days=data.days.filter(d=>panel.quarter(d.date)!==0);
  const {ui,snapshot}=start(data);
  assert.equal(ui.rcPeriods.children[0].disabled,true);
  assert.equal(snapshot().date,'2023-04-03');
  ui.rcPeriods.children[0].onclick();
  assert.equal(snapshot().date,'2023-04-03');
  assert.equal(ui.rcPeriods.children[1].attributes['aria-pressed'],'true');
});

test('replication uses the ET-CM-7 identifier and singular tie and loss labels',()=>{
  const data=fixture();
  Object.assign(data.summary[1].vsRigid,{wins:45,ties:1,losses:1});
  data.exclusions[0].gaps.push({hour:22,phase:'targets',reason:'Incomplete GOES-16 CONUS Mode 6 scan for 2023-03-10 23:00:00+00:00'});
  const {ui,snapshot}=start(data);
  assert.match(ui.rcGaps.children[1].textContent,/03:30 UTC input absent, 23:00 UTC target with missing cells/);
  assert.equal(snapshot().experiment,'ET-CM-7');
  assert.equal(ui.rcOther.textContent,'1 tie · 1 loss');
  ui.rcStay.onclick();
  assert.equal(ui.rcOther.textContent,'0 ties · 47 losses');
});

test('the offline builder accepts only the 2023 repeat as the replication study',()=>{
  const {execFileSync}=require('node:child_process');
  const input={...fixture(),id:'et-cm7-scores',primaryMinutes:60,primaryComparator:'rigid'};
  const script=`
import sys, json, build
study=json.load(sys.stdin)
def load(name):
    assert name=='balanced/scores'
    return study
build.data=load
assert build.replication()==study
for key,bad in [('id','et-cm4-scores'),('id','et-cm5-scores'),('id','et-cm6-scores'),('days',study['days'][:35]),('hourly',study['hourly'][:3])]:
    prior=study[key]
    study[key]=bad
    try:
        build.replication()
    except AssertionError:
        pass
    else:
        raise RuntimeError('invalid dataset accepted: '+key)
    study[key]=prior
`;
  execFileSync(process.env.PYTHON || 'python3',['-c',script],{
    cwd:join(__dirname,'..','scripts'),input:JSON.stringify(input)
  });
});
