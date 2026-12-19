'use strict';
// ET-CM-7 displays the recorded scores. No satellite requests or fitting here.
const ReplicationPanel=(()=>{
  const names={vsRigid:'Rigid',vsPersistence:'Persistence'};
  const methods={spatialLoss:'Spatial',rigidLoss:'Rigid',persistenceLoss:'Persistence'};
  const pad=n=>String(n).padStart(2,'0');
  const clock=m=>pad(Math.floor(m/60))+':'+pad(m%60);
  const quarter=date=>Math.floor((Number(date.slice(5,7))-1)/3);
  const row=(items,minutes)=>items.find(l=>l.minutes===minutes);
  function csv(study){
    const rows=['date_utc,nominal_origin_utc,nominal_target_utc,nominal_lead_minutes,lead_seconds,valid_cells,missing_cells,cloudy_fraction,spatial_error_fraction,rigid_error_fraction,persistence_error_fraction,spatial_minus_rigid_pp,corrected_vs_rigid_fraction,spoiled_vs_rigid_fraction,spatial_minus_persistence_pp,corrected_vs_persistence_fraction,spoiled_vs_persistence_fraction'];
    for(const d of study.days)for(const o of d.origins)for(const l of o.leads){
      const r=l.vsRigid,p=l.vsPersistence;
      rows.push([d.date,clock(o.hour*60),clock(o.hour*60+l.minutes),l.minutes,l.leadSeconds,l.valid,l.missing,l.cloudyFraction,
        l.spatialLoss,l.rigidLoss,l.persistenceLoss,r.deltaPP,r.corrected,r.spoiled,p.deltaPP,p.corrected,p.spoiled].join(','));
    }
    return rows.join('\r\n')+'\r\n';
  }
  return {names,methods,pad,clock,quarter,row,csv};
})();
if(typeof module!=='undefined')module.exports=ReplicationPanel;

function replicationView(data,{save,signed}){
  const {names,methods,pad,clock,quarter,row,csv}=ReplicationPanel;
  const study=data.replication,{days,exclusions,hourly}=study;
  const byDate=new Map(days.map(d=>[d.date,d]));
  const hours=hourly.map(o=>o.hour);
  const $=id=>document.getElementById(id);
  const put=(id,t)=>{$(id).textContent=t;};
  const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
  const month=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const dateLabel=date=>Number(date.slice(8))+' '+month[Number(date.slice(5,7))-1]+' '+date.slice(0,4);
  const pct=(v,d=3)=>(100*v).toFixed(d)+'%';
  const cls=x=>Math.abs(x)<=1e-10?'':x<0?'rcLow':'rcHigh';
  const diff=(v,n=3)=>!cls(v)?(0).toFixed(n):Math.abs(v)<.5*10**(-n)?(v<0?'−':'+')+'<'+(10**(-n)).toFixed(n):signed(+v.toFixed(n),n);
  const short=v=>diff(v,Math.abs(v)>1e-10&&Math.abs(v)<.05?2:1);
  function mark(id,x){
    $(id).className=cls(x);put(id,diff(x)+' pp');
  }
  let date=days[0].date,hour=hours[0],minutes=60,benchmark='vsRigid',period=quarter(date);
  const lead=items=>row(items,minutes);
  const contrast=items=>lead(items)[benchmark];
  const current=()=>lead(byDate.get(date).origins.find(o=>o.hour===hour).leads);
  function rates(id,l){
    const scale=Math.max(.00001,...Object.keys(methods).map(k=>l[k]));
    $(id).innerHTML=Object.entries(methods).map(([k,name])=>
      '<div>'+name+'<i aria-hidden="true"><em style="width:'+100*l[k]/scale+'%"></em></i><b>'+pct(l[k])+'</b></div>').join('');
  }
  function totals(){
    const avg=lead(study.summary),v=avg[benchmark];
    put('rcScope',minutes+' min · Mean errors over '+avg.days+' dates');
    rates('rcMeans',avg);
    put('rcContrast','Spatial − '+names[benchmark].toLowerCase());
    mark('rcMean',v.deltaPP);
    put('rcMedian','Daily median '+diff(v.medianPP)+' pp');
    put('rcWins',v.wins+' of '+avg.days);
    put('rcOther',v.ties+(v.ties===1?' tie':' ties')+' · '+v.losses+(v.losses===1?' loss':' losses'));
    put('rcPositive','+ '+names[benchmark]+' better');
    const scale=Math.max(.00001,...hourly.map(o=>Math.abs(contrast(o.summary).deltaPP)));
    put('rcHourScope','Spatial minus '+names[benchmark].toLowerCase()+' at '+minutes+' minutes, in pp. Bars show means. W / T / L counts days won, tied and lost by spatial motion.');
    $('rcHourly').innerHTML='<div><span>UTC</span><span></span><span>Mean</span><span>Median</span><span>W / T / L</span></div>'+
      hourly.map(o=>{
        const c=contrast(o.summary),x=c.deltaPP,width=50*Math.abs(x)/scale;
        return '<div><span>'+clock(o.hour*60)+'</span><i aria-hidden="true"><em class="'+cls(x)+'" style="left:'+(x<0?50-width:50)+'%;width:'+width+'%"></em></i>'+
          '<span class="'+cls(x)+'">'+diff(x)+'</span><span>'+diff(c.medianPP)+'</span><span>'+[c.wins,c.ties,c.losses].join(' / ')+'</span></div>';
      }).join('');
  }
  function inspect(){
    const l=current(),change=l[benchmark];
    $('rcDate').value=date;$('rcHour').value=String(hour);
    put('rcTime',clock(hour*60)+' → '+clock(hour*60+minutes)+' UTC nominal · '+l.leadSeconds+' s');
    rates('rcErrors',l);
    put('rcCaseLabel','Spatial − '+names[benchmark].toLowerCase());
    mark('rcDifference',change.deltaPP);
    put('rcChange','Spatial motion corrected '+pct(change.corrected,2)+' of the scored area and introduced errors on '+pct(change.spoiled,2)+'.');
    put('rcCoverage',l.valid.toLocaleString('en-US')+' of 10,240 cells scored · '+pct(l.cloudyFraction,1)+' cloudy');
  }
  // Each quarter has three 4 × 4 origin grids. The fifth row uses the
  // registered day-level means. Missing dates stay in their calendar slots.
  const groups=[],cells=[],averages=[];
  function append(parent,tag,text='',css=''){
    const el=document.createElement(tag);el.className=css;el.textContent=text;parent.append(el);return el;
  }
  for(let q=0;q<4;q++){
    const button=append($('rcPeriods'),'button',month[q*3]+'–'+month[q*3+2]);
    const first=days.find(d=>quarter(d.date)===q);
    button.disabled=!first;
    if(!first)button.title='No complete dates in these months';
    button.onclick=()=>{
      if(!first)return;
      period=q;date=first.date;update();
    };
    groups.push(button);
  }
  for(let offset=0;offset<3;offset++){
    const grid=append($('rcMatrix'),'div');
    append(grid,'small','UTC','rcAxis');
    const heading=append(grid,'b');
    append(grid,'small','','rcAxis');
    for(const d of ['03','10','17','24'])append(grid,'small',d);
    for(const h of hours){
      append(grid,'small',pad(h),'rcAxis');
      for(const day of ['03','10','17','24']){
        const button=append(grid,'button');
        const cell={button,offset,day,h,heading};
        button.onclick=()=>{date=cell.date;hour=h;choose();};
        cells.push(cell);
      }
    }
    append(grid,'small','Avg','rcAxis');
    for(const day of ['03','10','17','24'])averages.push({el:append(grid,'em'),offset,day});
  }
  function calendar(){
    groups.forEach((g,i)=>pressed(g,i===period));
    const iso=(offset,day)=>'2023-'+pad(period*3+offset+1)+'-'+day;
    for(const c of cells){
      const {button,offset,h}=c;
      c.heading.textContent=month[period*3+offset];
      c.date=iso(offset,c.day);
      const d=byDate.get(c.date);
      button.disabled=!d;
      const x=d?contrast(d.origins.find(o=>o.hour===h).leads).deltaPP:0;
      button.title=dateLabel(c.date)+' · '+clock(h*60)+' UTC · '+(d?'Spatial minus '+names[benchmark].toLowerCase()+' '+diff(x)+' percentage points':'Excluded');
      button.setAttribute('aria-label',button.title);
      button.textContent=d?short(x):'—';
      button.className=cls(x);
      // A single colour scale across hours and quarters. Saturates at 5 pp.
      const alpha=.08+.27*Math.min(1,Math.abs(x)/5);
      button.style.backgroundColor=cls(x)?'rgba('+(x<0?'61,216,195':'248,142,67')+','+alpha+')':'';
    }
    for(const {el,offset,day} of averages){
      const key=iso(offset,day),d=byDate.get(key),x=d?contrast(d.leads).deltaPP:0;
      el.textContent=d?short(x):'—';el.className=cls(x);
      el.title=dateLabel(key)+' · '+(d?'Four-hour mean '+diff(x)+' pp':'Excluded');
    }
    choose();
  }
  function choose(){
    for(const c of cells)pressed(c.button,c.date===date&&c.h===hour);
    inspect();
  }
  function update(){
    for(const m of [30,60])pressed($('rc'+m),m===minutes);
    pressed($('rcRigid'),benchmark==='vsRigid');
    pressed($('rcStay'),benchmark==='vsPersistence');
    totals();calendar();
  }
  for(const d of days)$('rcDate').add(new Option(dateLabel(d.date),d.date));
  for(const h of hours)$('rcHour').add(new Option(clock(h*60)+' UTC',String(h)));
  $('rcDate').onchange=()=>{date=$('rcDate').value;period=quarter(date);update();};
  $('rcHour').onchange=()=>{hour=Number($('rcHour').value);choose();};
  for(const m of [30,60])$('rc'+m).onclick=()=>{minutes=m;update();};
  $('rcRigid').onclick=()=>{benchmark='vsRigid';update();};
  $('rcStay').onclick=()=>{benchmark='vsPersistence';update();};
  $('rcCSV').onclick=()=>save('ET-CM-7-forecasts.csv',csv(study),'text/csv;charset=utf-8');
  put('rcGapHeading',exclusions.length+' of 48 dates excluded');
  append($('rcGaps'),'p','Every scan must have all 22,528 cells valid. A missing scan or a single missing cell excludes the date from all four hours and both leads.');
  for(const e of exclusions){
    const details=e.gaps.map(g=>{
      const slot=g.reason.match(/^(Missing|Incomplete) .* (\d\d:\d\d):00\+00:00/);
      return slot?slot[2]+' UTC '+(g.phase==='inputs'?'input':'target')+(slot[1]==='Incomplete'?' with missing cells':' absent'):g.reason;
    });
    append($('rcGaps'),'p',dateLabel(e.date)+' · '+details.join(', '));
  }
  function snapshot(){
    return {view:'replication',experiment:'ET-CM-7',date,nominalOriginUTC:clock(hour*60),
      nominalTargetUTC:clock(hour*60+minutes),nominalLeadMinutes:minutes,comparison:benchmark,
      lossUnit:'fraction',contrastUnit:'percentage points',case:current(),daily:lead(byDate.get(date).leads),
      hourly:lead(hourly.find(o=>o.hour===hour).summary),overall:lead(study.summary)};
  }
  return {update,snapshot};
}
