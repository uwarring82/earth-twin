'use strict';
// ET-CM-3. Draw committed masks only. The probe never estimates a new trajectory.
const SpatialPanel=(()=>{
  // x and y are absolute grid indices. Only the satellite mask includes the halo.
  function cell(day,lead,x,y){
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<24||y<24||x>151||y>103)return null;
    const i=128*(y-24)+x-24;
    const observed=lead.target.mask[176*y+x],spatial=lead.spatial[i],rigid=lead.mask[i],persistence=day.persistence[i];
    const valid=[observed,spatial,rigid,persistence].every(v=>v==='0'||v==='1');
    return {observed,spatial,rigid,persistence,valid};
  }
  function tint(record,key,highlight){
    if(!record.valid)return 'excluded';
    const value=record[key];
    return highlight&&value!==record.observed?(value==='1'?'extra':'miss'):value;
  }
  // Draw each one-step displacement centred on its fitted node. The same
  // geometry is used on the rigid panel, where every vector is identical.
  function vector(node,shift){
    const x=node.cx-24,y=node.cy-24,dx=shift.dx,dy=shift.dy;
    return {x1:x-dx/2,y1:y-dy/2,x2:x+dx/2,y2:y+dy/2,zero:dx===0&&dy===0};
  }
  function csv(study){
    const rows=['date_utc,nominal_lead_minutes,lead_seconds,previous_start_utc,previous_end_utc,origin_start_utc,origin_end_utc,target_start_utc,target_end_utc,valid_cells,missing_cells,cloudy_fraction,spatial_error_fraction,rigid_error_fraction,persistence_error_fraction,spatial_minus_rigid_pp,corrected_vs_rigid_fraction,spoiled_vs_rigid_fraction,spatial_minus_persistence_pp,corrected_vs_persistence_fraction,spoiled_vs_persistence_fraction,rigid_dx_east,rigid_dy_south,rigid_boundary,local_boundary_count,fallback_count'];
    for(const d of study.days){
      for(const l of d.leads){
        const {vsRigid:r,vsPersistence:p}=l;
        rows.push([d.date,l.minutes,l.leadSeconds,d.previous.start,d.previous.end,d.origin.start,d.origin.end,l.target.start,l.target.end,
          l.valid,l.missing,l.cloudyFraction,l.spatialLoss,l.rigidLoss,l.persistenceLoss,r.deltaPP,r.corrected,r.spoiled,p.deltaPP,p.corrected,p.spoiled,
          d.fit.dx,d.fit.dy,d.fit.boundary,d.nodes.filter(n=>n.boundary&&!n.fallback).length,d.nodes.filter(n=>n.fallback).length].join(','));
      }
    }
    return rows.join('\r\n')+'\r\n';
  }
  return {cell,tint,vector,csv};
})();
if(typeof module!=='undefined')module.exports=SpatialPanel;

function spatialView(data,{save,signed,coord}){
  const $=id=>document.getElementById(id);
  const put=(id,t)=>{$(id).textContent=t;};
  const pressed=(el,b)=>el.setAttribute('aria-pressed',String(b));
  const {days,summary,exclusions}=data.spatial;
  const methods={spatial:'Spatial',rigid:'Rigid',persistence:'Persistence'};
  const titles={observed:'Observed',...methods};
  const alternatives={vsRigid:'Rigid',vsPersistence:'Persistence'};
  const formatDate=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const utc=t=>t.slice(11).replace(/Z$/,'');
  const times=f=>utc(f.start)+'–'+utc(f.end);
  const pct=(x,digits=2)=>(100*x).toFixed(digits)+'%';
  const difference=(x,digits=3)=>signed(+x.toFixed(digits),digits);
  const color=x=>Math.abs(x)<=1e-10?'':x<0?'spLow':'spHigh';
  const labels={observed:'Satellite',...methods};
  const palette={'0':[23,103,142,255],'1':[192,214,223,255],excluded:[65,70,86,255],miss:[255,195,87,255],extra:[207,84,127,255]};
  const coast=data.coast.lines.map(path=>path.map(([lon,lat],i)=>
    (i===0?'M':'L')+((lon+79)*32-24).toFixed(3)+' '+((39-lat)*32-24).toFixed(3)).join('')).join('');
  let index=0,minutes=60,probe=null,comparison='vsRigid';
  const lead=d=>d.leads.find(l=>l.minutes===minutes);
  const panels=Object.keys(titles).map(key=>{
    const figure=document.createElement('figure'),pane=document.createElement('div');
    const caption=document.createElement('figcaption'),read=document.createElement('span');
    const canvas=document.createElement('canvas'),pin=document.createElement('i');
    canvas.width=128;canvas.height=80;canvas.tabIndex=0;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',titles[key]+' cloud mask. Arrow keys move the shared probe, Escape clears it.');
    canvas.setAttribute('aria-describedby','spRead');
    pin.className='spPin';pin.hidden=true;pane.className='spMask';
    caption.append(titles[key],read);
    pane.innerHTML='<svg aria-hidden="true" viewBox="0 0 128 80" preserveAspectRatio="none"><g><path fill="none" stroke="#f1fafb" stroke-width=".76" d="'+coast+'"/><path fill="none" stroke="#183848" stroke-width=".36" d="'+coast+'"/></g><g></g></svg>';
    const outline=pane.firstChild.firstChild,arrows=pane.firstChild.lastChild;
    pane.prepend(canvas);pane.append(pin);figure.append(caption,pane);$('spMaps').append(figure);
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect();
      probe={x:24+Math.max(0,Math.min(127,Math.floor(128*(e.clientX-r.left)/r.width))),
        y:24+Math.max(0,Math.min(79,Math.floor(80*(e.clientY-r.top)/r.height)))};
      readCell();
    };
    canvas.onkeydown=e=>{
      if(e.key==='Escape'){probe=null;readCell();return;}
      const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!step)return;
      e.preventDefault();
      const p=probe??{x:88,y:64};
      probe={x:Math.max(24,Math.min(151,p.x+step[0])),y:Math.max(24,Math.min(103,p.y+step[1]))};
      readCell();
    };
    return {key,canvas,pin,read,outline,arrows};
  });
  function readCell(){
    for(const {pin} of panels){
      pin.hidden=!probe;
      if(!probe)continue;
      pin.style.left=(probe.x-24+.5)/128*100+'%';
      pin.style.top=(probe.y-24+.5)/80*100+'%';
    }
    if(!probe){put('spRead','Tap any map or use the arrow keys to inspect the same cell in all four views. North is up.');return;}
    const {x,y}=probe,day=days[index],cell=SpatialPanel.cell(day,lead(day),x,y);
    const info=cell.valid?panels.map(m=>labels[m.key]+' '+(cell[m.key]==='1'?'cloudy':'clear')).join(' · '):'Excluded from every score';
    put('spRead',coord(39-(y+.5)/32,-79+(x+.5)/32,5)+' · '+info);
  }
  function arrow(node,shift){
    const {x1,y1,x2,y2,zero}=SpatialPanel.vector(node,shift);
    if(zero)return '<circle cx="'+x1+'" cy="'+y1+'" r="1" stroke="#071323" stroke-width=".7" fill="white"/>';
    const length=Math.hypot(x2-x1,y2-y1);
    const angle=Math.atan2(y2-y1,x2-x1)*180/Math.PI;
    const head=Math.min(length,2.4);
    const path='M0 0 H'+length+' l-'+head+' -1.35 M'+length+' 0 l-'+head+' 1.35';
    return '<g transform="translate('+x1+' '+y1+') rotate('+angle+')" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="#071323" stroke-width="1.85" d="'+path+'"/><path stroke="white" stroke-width=".8" d="'+path+'"/></g>';
  }
  function draw(){
    const d=days[index],l=lead(d),highlight=$('spErrors').checked;
    $('spMiss').hidden=$('spExtra').hidden=!highlight;
    $('spGap').hidden=l.valid===10240;
    const grids=panels.map(({canvas})=>{
      const ctx=canvas.getContext('2d');
      return {ctx,image:ctx?.createImageData(128,80)};
    });
    for(let i=0;i<10240;i++){
      const c=SpatialPanel.cell(d,l,24+(i%128),24+Math.floor(i/128));
      panels.forEach(({key},j)=>grids[j].image?.data.set(palette[SpatialPanel.tint(c,key,highlight)],4*i));
    }
    const show=$('spArrows').checked;
    panels.forEach(({key,read,outline,arrows},j)=>{
      const {ctx,image}=grids[j];
      ctx?.putImageData(image,0,0);
      outline.style.display=$('spCoast').checked?'':'none';
      arrows.innerHTML=show&&(key==='spatial'||key==='rigid')?d.nodes.map(n=>arrow(n,key==='spatial'?n:d.fit)).join(''):'';
      read.textContent=key==='observed'?utc(l.target.start)+' UTC':pct(l[key+'Loss'])+' error';
    });
    $('spVectorInfo').hidden=!show;
    put('spVectorInfo','Each arrow shows one 30-minute shift centred at a fit location. The rigid map repeats one shift. Dots mark zero shifts.');
    put('spValid',l.valid.toLocaleString('en-US')+' / 10,240 cells scored · '+pct(l.cloudyFraction,1)+' cloudy');
    readCell();
  }
  const slots=[];
  days.forEach((d,i)=>$('spDate').add(new Option(formatDate(d.date),String(i))));
  for(let m=1;m<=12;m++){
    const month=document.createElement('div'),label=document.createElement('small');
    const prefix='2023-'+String(m).padStart(2,'0')+'-';
    label.textContent=formatDate(prefix+'05').split(' ')[1];month.append(label);
    for(const day of ['05','20']){
      const date=prefix+day,i=days.findIndex(d=>d.date===date);
      const button=document.createElement('button'),number=document.createElement('span'),value=document.createElement('b');
      number.textContent=day;
      button.append(number,value);month.append(button);
      if(i<0){
        button.disabled=true;value.textContent='—';button.title=formatDate(date)+' · Excluded';
        button.setAttribute('aria-label',button.title);
      }else{
        button.onclick=()=>{index=i;update();};
        slots.push({button,value,i});
      }
    }
    $('spCalendar').append(month);
  }
  function calendar(){
    pressed($('spRigid'),comparison==='vsRigid');
    pressed($('spStay'),comparison==='vsPersistence');
    for(const {button,value,i} of slots){
      const diff=lead(days[i])[comparison].deltaPP;
      button.title=formatDate(days[i].date)+' · Spatial minus '+alternatives[comparison].toLowerCase()+' '+difference(diff)+' percentage points';
      button.setAttribute('aria-label',button.title);
      pressed(button,i===index);
      button.className=color(diff);
      value.textContent=difference(diff,Math.abs(diff)>1e-10&&Math.abs(diff)<0.05?2:1);
    }
    $('spExcluded').hidden=!exclusions.length;
    put('spExcluded',exclusions.map(e=>{
      const times=Array.from(e.reason.matchAll(/ (\d\d:\d\d):00\+00:00/g),m=>m[1]);
      return formatDate(e.date)+' · '+(times.length?'Excluded because no scans matched '+times.join(' and ')+' UTC.':e.reason);
    }).join(' / '));
  }
  function rates(mean){
    put('spMeanScope',minutes+' min · Mean error over '+mean.days+' dates');
    const scale=Math.max(.00001,...Object.keys(methods).map(k=>mean[k+'Loss']));
    $('spRates').innerHTML=Object.entries(methods).map(([k,name])=>{
      const v=mean[k+'Loss'];
      return '<div>'+name+'<i aria-hidden="true"><em style="width:'+100*v/scale+'%"></em></i><b>'+pct(v,3)+'</b></div>';
    }).join('');
    for(const [suffix,ref] of [['Rigid',mean.vsRigid],['Stay',mean.vsPersistence]]){
      const field=$('spVs'+suffix);
      field.className=color(ref.deltaPP);field.textContent=difference(ref.deltaPP)+' pp';
      put('spCounts'+suffix,ref.wins+' wins · '+ref.ties+' ties · '+ref.losses+' losses');
    }
    put('spCaption',(minutes===60?'The primary test compares spatial and rigid motion at 60 minutes.':'Both 30-minute comparisons are secondary.')+' Negative differences favour spatial motion. Each date has equal weight.');
  }
  function update(){
    const d=days[index],l=lead(d),mean=summary.find(s=>s.minutes===minutes);
    $('spDate').value=String(index);
    for(const m of [30,60])pressed($('sp'+m),m===minutes);
    put('spWhen',(minutes===60?'17:00':'16:30')+' UTC nominal');
    put('spStep',minutes===60?'At 60 minutes the spatial model traces two steps upstream, sampling the same fitted field again after the first step.':'At 30 minutes the spatial model traces one step upstream through the fitted field.');
    put('spWindows','Scan windows · UTC\nEarlier  '+times(d.previous)+'\nOrigin   '+times(d.origin)+'\nTarget   '+times(l.target)+'\nStart-to-start lead '+l.leadSeconds+' s');
    put('spFit','The rigid shift is ('+d.fit.dx+', '+d.fit.dy+') in grid cells per 30 minutes, positive east and south. '+(d.fit.boundary?'It reached the search limit. ':'')+
      'Local fits at the search limit · '+d.nodes.filter(n=>n.boundary&&!n.fallback).length+' of 12. Nodes using the rigid fallback · '+d.nodes.filter(n=>n.fallback).length+'.');
    $('spDayScore').innerHTML='<table><caption>'+formatDate(d.date)+' · '+minutes+' minutes</caption><thead><tr><th>Against</th><th>Δ (pp)</th><th>Corrected</th><th>New errors</th></tr></thead><tbody>'+
      Object.entries(alternatives).map(([key,name])=>{
        const pair=l[key];
        return '<tr><th>'+name+'</th><td class="'+color(pair.deltaPP)+'">'+difference(pair.deltaPP)+'</td><td>'+pct(pair.corrected)+'</td><td>'+pct(pair.spoiled)+'</td></tr>';
      }).join('')+'</tbody></table><p class="note">Corrected and new errors are shares of the full weighted area scored that day.</p>';
    rates(mean);draw();calendar();
  }
  $('spDate').onchange=e=>{index=+e.target.value;update();};
  for(const n of [30,60])$('sp'+n).onclick=()=>{minutes=n;update();};
  $('spErrors').onchange=$('spCoast').onchange=$('spArrows').onchange=draw;
  $('spRigid').onclick=()=>{comparison='vsRigid';calendar();};
  $('spStay').onclick=()=>{comparison='vsPersistence';calendar();};
  $('spExport').onclick=()=>save('ET-CM-3-daily-comparisons.csv',SpatialPanel.csv(data.spatial),'text/csv;charset=utf-8');
  function snapshot(){
    const d=days[index],l=lead(d);
    return {view:'spatial',experiment:'ET-CM-3',date:d.date,nominalLeadMinutes:minutes,leadSeconds:l.leadSeconds,
      previousUTC:[d.previous.start,d.previous.end],originUTC:[d.origin.start,d.origin.end],targetUTC:[l.target.start,l.target.end],
      fit:d.fit,nodes:d.nodes,shiftUnits:'grid cells per 30 minutes, positive east and south',
      valid:l.valid,spatialLoss:l.spatialLoss,rigidLoss:l.rigidLoss,persistenceLoss:l.persistenceLoss,lossUnit:'fraction',
      vsRigid:l.vsRigid,vsPersistence:l.vsPersistence,comparison,probe:probe?{...probe,...SpatialPanel.cell(d,l,probe.x,probe.y)}:null,
      coast:$('spCoast').checked,errors:$('spErrors').checked,arrows:$('spArrows').checked};
  }
  return {update,snapshot};
}
