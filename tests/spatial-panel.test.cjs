'use strict';
// Synthetic fixtures only. No acquisition, archive reads or forecast fitting.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const panel=require('../src/spatial-view.js');

const clear='0'.repeat(128*80),cloudy='1'.repeat(128*80);
function fixture(date){
  const window=(h,m)=>({start:date+'T'+h+':'+m+':17.3Z',end:date+'T'+h+':'+m+':58.1Z'});
  const origin=window('16','01'),previous=window('15','31');
  const fit={dx:3,dy:-4,boundary:false};
  const nodes=Array.from({length:12},(_,i)=>({cx:40+32*(i%4),cy:32+32*Math.floor(i/4),dx:1,dy:2,fallback:false,boundary:false}));
  const leads=[30,60].map(minutes=>({
    minutes,leadSeconds:minutes*60,valid:10240,missing:0,cloudyFraction:0,
    target:{...(minutes===30?window('16','31'):window('17','01')),mask:'0'.repeat(176*128)},
    spatial:minutes===60?clear:cloudy,mask:minutes===60?cloudy:clear,
    spatialLoss:minutes===60?0:1,rigidLoss:minutes===60?1:0,persistenceLoss:1,
    vsRigid:minutes===60?{deltaPP:-100,corrected:1,spoiled:0}:{deltaPP:100,corrected:0,spoiled:1},
    vsPersistence:minutes===60?{deltaPP:-100,corrected:1,spoiled:0}:{deltaPP:0,corrected:0,spoiled:0}
  }));
  return {date,fit,nodes,origin,previous,persistence:cloudy,leads};
}

test('spatial panel aligns the 128 × 80 core with full-grid targets, including both corners',()=>{
  const d=fixture('2023-01-05'),l=d.leads[1];
  const target=Array.from(l.target.mask);
  for(let y=24;y<104;y++)for(let x=24;x<152;x++)target[176*y+x]=(x+3*y)%7===0?'1':'0';
  l.target.mask=target.join('');
  for(let y=24;y<104;y++)for(let x=24;x<152;x++){
    const c=panel.cell(d,l,x,y);
    assert.equal(c.observed,(x+3*y)%7===0?'1':'0');
    assert.equal(c.spatial,'0');assert.equal(c.rigid,'1');assert.equal(c.persistence,'1');assert.ok(c.valid);
  }
  for(const [x,y] of [[23,24],[24,23],[152,103],[151,104],[50.5,50]])assert.equal(panel.cell(d,l,x,y),null);
});

test('excluded cells and the two error directions are consistent on all four maps',()=>{
  const d=fixture('2023-01-05'),l=d.leads[0];
  const c=panel.cell(d,l,24,24);
  assert.equal(panel.tint(c,'spatial',true),'extra');
  assert.equal(panel.tint(c,'spatial',false),'1');
  assert.equal(panel.tint(c,'rigid',true),'0');
  assert.equal(panel.tint({...c,observed:'1'},'rigid',true),'miss');
  for(const [obj,key,pos] of [[d,'persistence',10239],[l,'spatial',10239],[l,'mask',10239],[l.target,'mask',176*103+151]]){
    const original=obj[key];
    obj[key]=original.slice(0,pos)+'9'+original.slice(pos+1);
    const missing=panel.cell(d,l,151,103);
    assert.equal(missing.valid,false);
    for(const k of ['observed','rigid','spatial','persistence'])assert.equal(panel.tint(missing,k,false),'excluded');
    assert.equal(panel.cell(d,l,150,103).valid,true);
    obj[key]=original;
  }
});

test('each displacement is centred on its grid-edge node and represents one step',()=>{
  const d=fixture('2023-01-05');
  for(const n of d.nodes)for(const shift of [n,d.fit,{dx:0,dy:0},{dx:-12,dy:12}]){
    const arrow=panel.vector(n,shift);
    assert.equal(arrow.x2-arrow.x1,shift.dx);assert.equal(arrow.y2-arrow.y1,shift.dy);
    assert.equal((arrow.x1+arrow.x2)/2,n.cx-24);assert.equal((arrow.y1+arrow.y2)/2,n.cy-24);
    assert.equal(arrow.zero,shift.dx===0&&shift.dy===0);
  }
});

test('CSV preserves the exact scan windows, lead and signed differences for each scored date',()=>{
  const days=['2023-01-05','2023-01-20'].map(fixture);
  const rows=panel.csv({days}).trimEnd().split('\r\n').map(l=>l.split(','));
  const keys=rows.shift();
  assert.equal(rows.length,4);
  rows.forEach((row,i)=>{
    const d=days[i>>1],l=d.leads[i%2];
    const record=Object.fromEntries(keys.map((k,j)=>[k,row[j]]));
    assert.equal(row.length,keys.length);assert.equal(record.date_utc,d.date);
    assert.equal(record.target_start_utc,l.target.start);assert.equal(record.origin_end_utc,d.origin.end);
    assert.equal(+record.lead_seconds,l.leadSeconds);
    assert.equal(+record.spatial_minus_rigid_pp,l.vsRigid.deltaPP);
    assert.equal(+record.spatial_minus_persistence_pp,l.vsPersistence.deltaPP);
  });
});

// Minimal offline DOM verifies state changes without a browser dependency.
test('spatial study starts on the primary lead and handles missing dates, switches, probes and export',()=>{
  class El{
    constructor(){
      this.firstChild={firstChild:{style:{}},lastChild:{}};
      this.children=[];this.style={};this.checked=true;this.attributes={};
    }
    append(...items){this.children.push(...items);}
    prepend(...items){this.children.unshift(...items);}
    add(item){this.append(item);}
    setAttribute(k,v){this.attributes[k]=v;}
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),putImageData:im=>{this.pixels=im.data;}};}
  }
  const src=ext=>readFileSync(join(__dirname,'../src/spatial-view.'+ext),'utf8');
  const ui=Object.fromEntries(Array.from(src('html').matchAll(/\bid="([^"]+)"/g),m=>[m[1],new El()]));
  const ctx=vm.createContext({document:{getElementById:id=>ui[id],createElement:()=>new El()},Option:El});
  vm.runInContext(src('js'),ctx);
  const days=['2023-01-20','2023-02-05'].map(fixture);
  const tally=pair=>({...pair,wins:pair.deltaPP<0?2:0,ties:pair.deltaPP===0?2:0,losses:pair.deltaPP>0?2:0});
  const summary=days[0].leads.map(l=>({...l,days:2,vsRigid:tally(l.vsRigid),vsPersistence:tally(l.vsPersistence)}));
  const spatial={days,summary,exclusions:[{date:'2023-01-05',reason:'Synthetic gap'}]};
  const saves=[],controller=ctx.spatialView({coast:{lines:[]},spatial},{
    save:(...v)=>saves.push(v),signed:(n,d)=>n.toFixed(d),coord:()=>''});
  controller.update();
  assert.equal(controller.snapshot().date,days[0].date);
  assert.equal(controller.snapshot().nominalLeadMinutes,60);
  assert.equal(ui.spCalendar.children[0].children[1].disabled,true);
  assert.match(ui.spExcluded.textContent,/Synthetic gap/);
  assert.equal(ui.spMaps.children.length,4);
  const map=ui.spMaps.children[1].children[1].children[0];
  assert.deepEqual([...map.pixels.slice(0,4)],[23,103,142,255]);
  ui.sp30.onclick();
  assert.equal(controller.snapshot().leadSeconds,1800);
  assert.deepEqual([...map.pixels.slice(0,4)],[207,84,127,255]);
  ui.spErrors.checked=false;ui.spErrors.onchange();
  assert.deepEqual([...map.pixels.slice(0,4)],[192,214,223,255]);
  ui.spStay.onclick();ui.spCalendar.children[1].children[1].onclick();
  assert.equal(controller.snapshot().comparison,'vsPersistence');
  assert.equal(controller.snapshot().date,days[1].date);
  map.onkeydown({key:'ArrowRight',preventDefault(){}});
  assert.equal(controller.snapshot().probe.x,89);
  assert.match(ui.spRead.textContent,/Rigid clear/);
  map.onkeydown({key:'Escape'});assert.equal(controller.snapshot().probe,null);
  ui.spExport.onclick();assert.equal(saves.length,1);assert.equal(saves[0][1],panel.csv(spatial));
});
