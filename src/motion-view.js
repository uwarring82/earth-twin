'use strict';
// Display the fixed forecast and its verification on the same geographic core.
// Indices here refer to the full 176 × 128 GOES output grid, from the NW.
const MotionMaps=(()=>{
  function classify(day,lead,x,y){
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<24||x>151||y<24||y>103)return null;
    const k=lead.minutes/30;
    const observed=lead.target.mask[176*y+x],persistence=day.origin.mask[176*y+x];
    const motion=day.origin.mask[176*(y-day.dy*k)+x-day.dx*k];
    const valid=[observed,motion,persistence].every(v=>v==='0'||v==='1');
    return {observed,motion,persistence,valid};
  }
  function csv(study){
    const rows=['date_utc,nominal_lead_minutes,previous_start_utc,previous_end_utc,origin_start_utc,origin_end_utc,target_start_utc,target_end_utc,dx_east_cells_per_30min,dy_south_cells_per_30min,valid_cells,core_cells,motion_error_fraction,persistence_error_fraction,motion_minus_persistence_pp'];
    for(const d of study.days){
      for(const l of d.leads)rows.push([d.date,l.minutes,d.previous.start,d.previous.end,d.origin.start,d.origin.end,l.target.start,l.target.end,d.dx,d.dy,l.valid,10240,l.motionLoss,l.persistenceLoss,l.deltaPP].join(','));
    }
    return rows.join('\r\n')+'\r\n';
  }
  return {classify,csv};
})();
if(typeof module!=='undefined')module.exports=MotionMaps;

function motionView(data,{save,signed,coord}){
  const $=id=>document.getElementById(id);
  const put=(id,t)=>{$(id).textContent=t;};
  const {days,summary}=data.motion;
  let index=0,minutes=60,probe=null;
  const pct=(v,n=2)=>(v*100).toFixed(n)+'%';
  const difference=l=>l.deltaPP;
  const delta=(v,n=2)=>signed(+v.toFixed(n),n);
  const lead=d=>d.leads.find(l=>l.minutes===minutes);
  const date=d=>new Date(d.date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const utc=t=>t.slice(11).replace(/Z$/,'');
  const times=f=>utc(f.start)+'–'+utc(f.end);
  const colors={'0':[23,103,142,255],'1':[192,214,223,255],excluded:[65,70,86,255],miss:[255,195,87,255],extra:[207,84,127,255]};
  const coast=data.coast.lines.map(path=>path.map(([lon,lat],i)=>
    (i===0?'M':'L')+((lon+79)*32-24).toFixed(3)+' '+((39-lat)*32-24).toFixed(3)).join('')).join('');
  const labels={observed:'Observed',motion:'Motion',persistence:'Persistence'};
  const maps=Object.keys(labels).map(key=>{
    const figure=document.createElement('figure'),pane=document.createElement('div');
    const caption=document.createElement('figcaption'),read=document.createElement('span');
    const canvas=document.createElement('canvas'),pin=document.createElement('i');
    canvas.width=128;canvas.height=80;canvas.tabIndex=0;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',labels[key]+' cloud mask. Arrow keys move the shared probe, Escape clears it.');
    canvas.setAttribute('aria-describedby','cmInspect');
    pin.className='cmPin';pin.hidden=true;pane.className='cmPane';
    caption.append(labels[key],read);
    pane.innerHTML='<svg aria-hidden="true" viewBox="0 0 128 80" preserveAspectRatio="none"><path fill="none" stroke="#f1fafb" stroke-width=".68" d="'+coast+'"/><path fill="none" stroke="#183848" stroke-width=".34" d="'+coast+'"/></svg>';
    const outline=pane.firstChild;
    pane.prepend(canvas);pane.append(pin);figure.append(caption,pane);$('cmMaps').append(figure);
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect();
      probe={x:24+Math.min(127,Math.floor(128*(e.clientX-r.left)/r.width)),y:24+Math.min(79,Math.floor(80*(e.clientY-r.top)/r.height))};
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
    return {key,canvas,pin,read,outline};
  });
  function readCell(){
    for(const {pin} of maps){
      pin.hidden=!probe;
      if(!probe)continue;
      pin.style.left=(probe.x-24+.5)/128*100+'%';
      pin.style.top=(probe.y-24+.5)/80*100+'%';
    }
    if(!probe){put('cmInspect','Select any map to compare the same cell in all three views. North is up.');return;}
    const {x,y}=probe,day=days[index],cell=MotionMaps.classify(day,lead(day),x,y);
    const info=cell.valid?maps.map(m=>labels[m.key]+' '+(cell[m.key]==='1'?'cloudy':'clear')).join(' · '):'Excluded from both scores';
    put('cmInspect',coord(39-(y+.5)/32,-79+(x+.5)/32,5)+' · '+info);
  }
  function draw(day,l){
    const highlight=$('cmErrors').checked;
    $('cmMissKey').hidden=$('cmFalseKey').hidden=!highlight;
    $('cmOutKey').hidden=l.valid===10240;
    const grids=maps.map(({canvas})=>{
      const ctx=canvas.getContext('2d');
      return {ctx,image:ctx?.createImageData(128,80)};
    });
    for(let i=0;i<10240;i++){
      const c=MotionMaps.classify(day,l,24+(i%128),24+Math.floor(i/128));
      for(let j=0;j<maps.length;j++){
        const v=c[maps[j].key];
        const tint=!c.valid?'excluded':highlight&&v!==c.observed?(v==='0'?'miss':'extra'):v;
        grids[j].image?.data.set(colors[tint],4*i);
      }
    }
    maps.forEach(({key,read,outline},j)=>{
      const {ctx,image}=grids[j];
      ctx?.putImageData(image,0,0);
      outline.style.display=$('cmCoast').checked?'':'none';
      read.textContent=key==='observed'?utc(l.target.start)+' UTC':pct(l[key+'Loss'])+' error';
    });
    readCell();
  }
  const bars=days.map((d,i)=>{
    const dayLabel=date(d);
    $('cmDate').add(new Option(dayLabel,String(i)));
    const button=document.createElement('button'),value=document.createElement('span'),bar=document.createElement('b'),axis=document.createElement('i');
    axis.append(bar);button.append(dayLabel.split(' ')[1],axis,value);
    button.onclick=()=>{index=i;update();};
    $('cmDates').append(button);
    return {button,value,bar};
  });
  function chart(){
    const scale=Math.max(.001,...days.map(d=>Math.abs(difference(lead(d)))));
    bars.forEach(({button,value,bar},i)=>{
      const d=days[i],l=lead(d),diff=difference(l),height=Math.abs(diff)/scale*49;
      button.setAttribute('aria-pressed',String(i===index));
      button.title=date(d)+' · Motion '+pct(l.motionLoss)+' · Persistence '+pct(l.persistenceLoss)+' · Difference '+delta(diff)+' percentage points';
      button.setAttribute('aria-label',button.title);
      bar.style.height=height+'%';bar.style.top=(diff<0?50:50-height)+'%';
      bar.classList.toggle('low',diff<0);
      value.textContent=delta(diff,1);
    });
  }
  function update(){
    const d=days[index],l=lead(d),mean=summary.find(s=>s.minutes===minutes),diff=difference(mean);
    $('cmDate').value=String(index);
    for(const m of [30,60])$('cm'+m).setAttribute('aria-pressed',String(m===minutes));
    put('cmScope',minutes+' min · '+(minutes===60?'Primary':'Secondary'));
    put('cmScopeHint','Mean over '+days.length+' dates');
    put('cmMeanMotion',pct(mean.motionLoss,3));
    put('cmMeanStay',pct(mean.persistenceLoss,3));
    put('cmMeanDiff',delta(diff,3)+' pp');
    $('cmMeanDiff').classList.toggle('low',diff<0);
    put('cmDay',date(d)+' · '+(minutes===60?'17:00':'16:30')+' UTC nominal');
    put('cmWins','Motion was better on '+mean.wins+' dates, tied on '+mean.ties+' and worse on '+mean.losses+'.');
    put('cmWhy',date(d)+' · '+(Math.abs(l.deltaPP)<=1e-10?'Tie':(l.deltaPP<0?'Motion':'Persistence')+' had '+Math.abs(l.deltaPP).toFixed(2)+' pp less error.'));
    put('cmBalance','On this date, motion corrected '+pct(l.corrected)+' of the weighted grid and introduced errors on '+pct(l.spoiled)+'.');
    put('cmCoverage',l.valid.toLocaleString('en-US')+' / 10,240 cells scored');
    const shift=[d.dx?Math.abs(d.dx)+' '+(d.dx>0?'east':'west'):'',d.dy?Math.abs(d.dy)+' '+(d.dy>0?'south':'north'):''].filter(Boolean).join(' and ');
    put('cmShift',shift?'The estimated shift is '+shift+' in grid cells per 30 minutes. The forecast applies this shift '+(minutes===60?'twice.':'once.'):'The two earlier scans give zero shift. Motion and persistence coincide.');
    if(d.boundary)$('cmShift').textContent+=' The best fit reached the search limit. A larger shift was outside this test.';
    put('cmWindows','Scan windows · UTC\nEarlier  '+times(d.previous)+'\nOrigin   '+times(d.origin)+'\nTarget   '+times(l.target));
    draw(d,l);chart();
  }
  $('cmDate').onchange=e=>{index=+e.target.value;update();};
  for(const n of [30,60])$('cm'+n).onclick=()=>{minutes=n;update();};
  $('cmErrors').onchange=$('cmCoast').onchange=update;
  $('cmCSV').onclick=()=>save('ET-CM-2-daily-errors.csv',MotionMaps.csv(data.motion),'text/csv;charset=utf-8');
  function snapshot(){
    const d=days[index],l=lead(d);
    return {view:'motion',experiment:'ET-CM-2',date:d.date,nominalLeadMinutes:minutes,
      previousUTC:[d.previous.start,d.previous.end],originUTC:[d.origin.start,d.origin.end],targetUTC:[l.target.start,l.target.end],
      dxEastPer30Min:d.dx,dySouthPer30Min:d.dy,units:'grid cells',valid:l.valid,
      motionLoss:l.motionLoss,persistenceLoss:l.persistenceLoss,lossUnit:'fraction',
      probe:probe?{...probe,...MotionMaps.classify(d,l,probe.x,probe.y)}:null,coast:$('cmCoast').checked,errors:$('cmErrors').checked};
  }
  return {update,snapshot};
}
