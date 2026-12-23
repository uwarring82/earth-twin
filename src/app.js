'use strict';
function observatory(env){
const $=id=>document.getElementById(id);
if(location.protocol==='file:')$('package').hidden=true;
const icon=id=>'<svg class="icon" aria-hidden="true"><use href="#'+id+'"/></svg>';
const put=(id,t)=>{$(id).textContent=t;};
const signed=(n,d=1)=>(n>0?'+':'')+n.toFixed(d).replace('-','−');
const coord=(lat,lon,d=2)=>Math.abs(lat).toFixed(d)+'°'+(lat<0?'S':'N')+' · '+Math.abs(lon).toFixed(d)+'°'+(lon<0?'W':'E');
const flux=(x,s=false,dp=1)=>x==null?'—':(s?signed(x,dp):x.toFixed(dp).replace('-','−'))+' <small>W/m²</small>';
const obs=EVIDENCE.observations,station=obs.station;
const pad=n=>String(n).padStart(2,'0');
const hm=i=>pad(Math.floor(i/60))+':'+pad(i%60);
let mode='solar',nemo=null;
const nemoData=EVIDENCE.pointNemo,renderNemo=pointNemoCard($('nemoCard'),nemoData);
const gauge={name:env.gauge.name,lat:env.gauge.lat,lon:env.gauge.lon};
const presets=[station,gauge,{name:'Freiburg',lat:48,lon:7.85},{name:'Quito',lat:-.18,lon:-78.47},
  {name:'Tromsø',lat:69.65,lon:18.96},{name:'Cape Town',lat:-33.92,lon:18.42},
  {name:'Tokyo',lat:35.68,lon:139.69}];
const day=obs.rows.map((_,i)=>Model.record(obs,i)),stats=Model.stats(day);
let date=obs.date,minute=1140,point=station,lab=false,playing=null,full=false;
let arcKey='',arcData=[],labKey='',g;
const globe=globeView($('world'),p=>selectPoint({name:'Map point',lat:+p.lat.toFixed(3),lon:+p.lon.toFixed(3)},false),env);
const atlas=atlasPanel(env,{jump,pick:selectPoint,save,coord,hm,signed});
let fields, nemoVisit;
let fieldKey=null,previousStudy='chesapeake';
function linkView(key){
  // A fragment identifies the study. Its changing time and map selection are exported separately.
  if((location.protocol!=='file:'||Links.isSun(location.hash))&&location.hash!=='#'+key)history.replaceState(null,'','#'+key);
}
function setField(key){
  if(!key)return showField(null);
  records.load(['fields',key],()=>showField(key),()=>{
    if(location.hash==='#'+key)location.hash='solar';
  });
}
function showField(key){
  if(key){
    fields??=fieldView(EVIDENCE,{save,icon,signed,coord});
    leaveNemo();
  }
  fieldKey=key;
  $('study').setAttribute('aria-pressed',String(!!key));
  fields?.show(key);
  if(!key)return;
  linkView(key);stop();previousStudy=key;lab=false;
  $('lab').hidden=$('viewer').hidden=$('timeline').hidden=$('scaleBar').hidden=true;
  $('observe').setAttribute('aria-pressed','false');$('explore').setAttribute('aria-pressed','false');
  window.scrollTo(0,0);
}
$('study').onclick=()=>setField(previousStudy);
document.querySelectorAll('[data-field]').forEach(btn=>btn.onclick=()=>setField(btn.dataset.field));
const switches=document.querySelectorAll('[data-layer]');
function chooseLayer(key,reset=false){
  leaveNemo();
  stop();mode=key;
  if(mode==='water'){
    if(date!==env.gauge.date || reset)minute=1140;
    point=gauge;date=env.gauge.date;globe.focus(point,true);
  }
  if(mode!=='water'&&reset){point=station;date=obs.date;minute=1140;globe.focus(point,true);}
  if(lab||fieldKey)explore();else update();
}
switches.forEach(btn=>btn.onclick=()=>{linkView(btn.dataset.layer);chooseLayer(btn.dataset.layer);});
$('localStudy').onclick=()=>setField(mode==='relief'?'valley':'chesapeake');
$('resetGauge').onclick=()=>chooseLayer('water',true);
const arc=plot($('arc'),{},jump),irr=plot($('irrPlot'),{},jump),res=plot($('resPlot'),{},jump);
const cool='#77ccff',warm='#ffc369';
const jumpButtons=document.querySelectorAll('[data-jump]');
const stamp=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
function update(){
  g=Model.geometry(date,minute,point);
  const linked=Links.parse(location.hash);
  if(linked!==null&&(g.t!==linked||mode!=='solar'||lab))history.replaceState(null,'','#'+mode);
  $('scrub').value=minute;
  $('scrub').style.setProperty('--at',(minute/1439*100)+'%');
  $('scrub').setAttribute('aria-valuetext',hm(minute)+' UTC');
  $('time').value=hm(minute);put('stamp',stamp.format(g.t));
  const moon=Links.moon(g.t);
  for(const id of ['moonLink','nemoMoon']){
    $(id).hidden=!moon;$(id).href=moon||'';
  }
  if(lab){updateLab();return;}
  globe.update(point,g.sun,mode);
  atlas(mode,point,date,minute);
  $('nemoMoon').href=$('moonLink').href;
  switches.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.layer===mode)));
  $('solarInfo').hidden=mode!=='solar';
  const local=Model.matches(obs,date,point);
  put('place',point.name);put('coords',coord(point.lat,point.lon,point.name==='Map point'||env.isGauge(point)?3:2)+(point===station&&mode==='solar'?' · 2,317 m':''));
  if(mode!=='solar'){$('readings').hidden=$('elsewhere').hidden=true;return;}
  put('alt',g.alt.toFixed(1).replace('-','−')+'°');
  put('az',g.az===null?'—':((Math.round(g.az*10)/10)%360).toFixed(1)+'°');
  $('lightState').innerHTML=g.alt>0?icon('sun')+'Daylight':icon('moon')+'Below horizon';
  $('lightState').classList.toggle('night',g.alt<=0);
  const key=[point.lat,point.lon,date].join('/');
  if(key!==arcKey){
    arcKey=key;arcData=Model.series(date,point);
    arc.refresh({series:[[arcData,warm]],min:Math.min(-8,...arcData)-2,max:Math.max(8,...arcData)+2,
      ticks:[0],range:[0,1440],step:360,solar:true});
    const minutes=arcData.filter(x=>x>0).length;
    put('duration',Math.floor(minutes/60)+' h '+pad(minutes%60)+' min');
    $('arc').setAttribute('aria-label','Solar elevation over the UTC day from '+Math.min(...arcData).toFixed(1)+' to '+Math.max(...arcData).toFixed(1)+' degrees. Use the timeline to select a minute.');
  }
  arc.move(minute);$('readings').hidden=!!nemo||!local;$('elsewhere').hidden=!!nemo||local;
  if(local){
    const s=day[minute];
    $('ghi').innerHTML=flux(s.ghi);$('total').innerHTML=flux(s.sum);$('diff').innerHTML=flux(s.residual,true);
    put('qc',s.eligible?'1 min average ending at '+hm(minute)+' UTC':s.reason+' · Reconstruction excluded');
  }else put('subpoint',coord(g.sun.lat,g.sun.lon,1));
}
function updateLab(){
  const s=day[minute];
  if(minute<900 || minute>1380)full=true;
  const key=String(full);
  if(labKey!==key){
    labKey=key;
    put('extent',full?'Daylight detail':'Full day');
    const config={range:full?[0,1440]:[900,1380],step:full?(innerWidth<600?360:180):120};
    irr.refresh({...config,series:[[day.map(a=>a.ghi),cool],[day.map(a=>a.sum),warm,true]],min:-18,max:612,ticks:[0,200,400,600]});
    res.refresh({...config,series:[[day.map(a=>a.residual),warm]],min:-18,max:5,ticks:[-15,-10,-5,0,5]});
  }
  irr.move(minute);res.move(minute);
  put('minute',hm(minute)+' UTC');
  put('mobileResidual',hm(minute)+' UTC · '+(s.eligible?'Residual '+signed(s.residual,2)+' W/m²':s.reason));
  $('components').innerHTML=[['Global horizontal',s.ghi],['Direct normal',s.dni],['Diffuse horizontal',s.dhi],['Reconstructed',s.sum]]
    .map(([n,x])=>'<div class="row"><span>'+n+'</span><strong>'+flux(x)+'</strong></div>').join('');
  put('midAlt',s.alt.toFixed(3).replace('-','−')+'°');
  $('res').innerHTML=flux(s.residual,true,2);
  $('noaaRes').innerHTML=flux(s.archivedResidual,true,2);
  put('verdict',s.eligible?'All three quality flags pass. The Sun is at least 10° above the geometric horizon.':s.reason+'. The reconstruction is excluded. Negative readings at night are retained.');
}
function goLab(){
  leaveNemo();
  setField(null);
  stop();mode='solar';$('scaleBar').hidden=true;$('timeline').hidden=false;
  if(!Model.matches(obs,date,point)){date=obs.date;minute=1140;globe.focus(station,true);}
  point=station;lab=true;full=minute<900||minute>1380;
  $('lab').hidden=false;$('viewer').hidden=true;$('observe').setAttribute('aria-pressed','true');$('explore').setAttribute('aria-pressed','false');
  labKey='';update();window.scrollTo(0,0);
}
function explore(){
  setField(null);
  stop();lab=false;$('lab').hidden=true;$('viewer').hidden=false;
  $('observe').setAttribute('aria-pressed','false');$('explore').setAttribute('aria-pressed','true');
  arcKey='';update();window.scrollTo(0,0);
}
function replay(){leaveNemo();mode='solar';date=obs.date;minute=1140;point=station;globe.focus(point,true);explore();}
function selectPoint(p,centre=true){
  if(nemo)return;
  stop();
  point=p.lat===station.lat&&p.lon===station.lon?station:env.isGauge(p)?gauge:p;
  if(centre)globe.focus(point);
  update();
}
function jump(i){stop();minute=Math.max(0,Math.min(1439,i));update();}
function stop(){
  if(playing!==null){cancelAnimationFrame(playing);playing=null;}
  $('play').innerHTML=icon('play-sign');$('play').setAttribute('aria-label','Play day');
}
$('play').onclick=()=>{
  if(playing!==null){stop();return;}
  $('play').innerHTML=icon('pause-sign');$('play').setAttribute('aria-label','Pause');
  const start=performance.now(),at=minute,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last=0;
  const frame=now=>{
    if(reduced){
      const next=(at+Math.floor((now-start)/1000)*60)%1440;
      if(next!==minute){minute=next;update();}
    }else if(now-last>48){
      minute=(at+Math.floor((now-start)*.06))%1440;last=now;update();
    }
    playing=requestAnimationFrame(frame);
  };
  playing=requestAnimationFrame(frame);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
$('scrub').oninput=e=>jump(+e.target.value);
$('time').onfocus=e=>{stop();e.target.select();};
$('time').onkeydown=e=>{if(e.key==='Enter')e.target.blur();};
$('time').onchange=e=>{
  const v=e.target.value.replace(/^(\d{2})(\d{2})$/,'$1:$2');
  if(/^([01]\d|2[0-3]):[0-5]\d$/.test(v))jump(+v.slice(0,2)*60+ +v.slice(3));else e.target.value=hm(minute);
};
$('explore').onclick=()=>{leaveNemo();linkView(mode);explore();};
$('observe').onclick=$('inspect').onclick=()=>{goLab();linkView('station/'+hm(minute));};
$('replay').onclick=replay;
$('original').onclick=()=>{$('dates').close();replay();};
$('now').onclick=()=>{
  const now=new Date(),dateNow=now.toISOString().slice(0,10);
  if(!Model.dateOK(dateNow)){$('dateBtn').click();return;}
  date=dateNow;minute=now.getUTCHours()*60+now.getUTCMinutes();explore();
};
$('dateBtn').onclick=()=>{stop();$('date').value=date;$('dates').showModal();};
$('changeDate').onsubmit=e=>{
  e.preventDefault();const d=$('date').value;
  if(Model.dateOK(d)){date=d;$('dates').close();explore();}
};
$('extent').onclick=()=>{stop();full=!full;if(!full&&(minute<900||minute>1380))minute=1140;update();};
jumpButtons.forEach(b=>b.onclick=()=>jump(+b.dataset.jump));
$('summary').innerHTML='<span><b>'+stats.n+'</b> minutes</span><span>Mean <b>'+signed(stats.mean,2)+'</b> W/m²</span><span>RMS <b>'+stats.rms.toFixed(2)+'</b> W/m²</span>';
$('choose').onclick=()=>{stop();$('latitude').value=point.lat;$('longitude').value=point.lon;$('location').showModal();};
for(const p of presets){
  const button=document.createElement('button');
  button.innerHTML=p.name+'<span>'+(p===station?'NOAA · Colorado':p===gauge?'NOAA · Virginia':coord(p.lat,p.lon))+'</span>';
  button.onclick=()=>{$('location').close();selectPoint(p);};
  $('presets').append(button);
}
$('manual').onsubmit=e=>{
  e.preventDefault();$('location').close();
  selectPoint({name:'Coordinates',lat:+$('latitude').value,lon:+$('longitude').value});
};
$('methods').onclick=()=>{stop();fields?.stop();$('moonLink').parentElement.hidden=!!fieldKey;$('moonHeading').hidden=!!fieldKey;$('evidence').showModal();};
document.querySelectorAll('#observatory dialog .x').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.querySelectorAll('#observatory dialog').forEach(d=>d.addEventListener('click',e=>{
  if(e.target===d&&e.target.getBoundingClientRect){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}
}));
$('plus').onclick=()=>globe.changeZoom(1.25);
$('minus').onclick=()=>globe.changeZoom(.8);
$('centre').onclick=()=>globe.focus(point);
function layerBox(open){$('layerBox').hidden=!open;$('layersButton').setAttribute('aria-expanded',String(open));}
$('layersButton').onclick=()=>layerBox($('layerBox').hidden);
document.addEventListener('keydown',e=>{if(e.key==='Escape')layerBox(false);});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#layerBox,#layersButton'))layerBox(false);});
$('layerBox').onchange=()=>globe.layers({grid:$('grid').checked,lights:$('lights').checked,sun:$('sunPoint').checked,contour:$('contour').checked,shade:$('shade').checked});
function save(name,bytes,type='application/json'){
  const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
}
$('csv').onclick=()=>save('Alamosa-2016-01-01.csv',Model.csv(day),'text/csv;charset=utf-8');
$('dataFile').onclick=()=>records.load(Object.keys(recordFiles),()=>{
  save('Earth-Twin-evidence.json',JSON.stringify(EVIDENCE,null,2));
});
$('snapshot').onclick=()=>save('Earth-Twin-state.json',JSON.stringify(fieldKey?{version:EVIDENCE.catalogue.version,...fields.snapshot()}:{
  version:EVIDENCE.catalogue.version,view:lab?'irradiance':mode,environment:env.inspect(point,date,minute),
  clock_note:'The solar clock does not date the multi-epoch relief or the fixed March 2026 monthly cloud product.',
  utc:new Date(g.t).toISOString(),location:point,angles:'degrees N and E positive, azimuth clockwise from true north',
  model:'solar-usno-1',geometry_at_utc:g,
  measured:Model.matches(obs,date,point)?{source:obs.id,units:'W m-2',midpoint_ms_utc:day[minute].mid,record:day[minute]}:null,
  map:'earth-phases-static-maps',limits:'Geometric angles, no refraction or terrain. See companion evidence JSON for flags and provenance.'
},null,2));
let seed=71499;
function random(){seed=(seed*16807)%2147483647;return seed/2147483647;}
for(let k=0;k<640;k++){
  const star=document.createElement('i');
  star.style.cssText='left:'+random()*100+'%;top:'+random()*100+'%;opacity:'+(.09+random()*.5)+';transform:scale('+(random()**5*1.6+.7)+')';
  $('sky').append(star);
}

function nemoVisibility(active){
  $('nemoView').hidden=!active;
  $('nemoGuides').hidden=!active;
  $('viewer').classList.toggle('nemo',active);
  for(const id of ['openNemo','locationLabel','choose','coords'])$(id).hidden=active;
  put('solarLabel',active?'Solar position · Model':'Solar position');
}
function setNemoPosition(id){
  const position=nemoData.positions.find(p=>p.id===id);
  point={...position,name:nemoData.name};mode='solar';
  document.querySelectorAll('[name=nemoPosition]').forEach(r=>r.checked=r.value===id);
  const suffix=id==='dcw-2002'?'/2002':'';
  $('visitNemo').href='#place/point-nemo/horizon'+suffix;
  for(const a of document.querySelectorAll('[data-nemo-page]'))a.href='#place/point-nemo/'+a.dataset.nemoPage+suffix;
  renderNemo(position);globe.guides(nemoData.coasts.points);
  globe.focus(point);update();
}
function openNemo(){
  if(nemo)return;
  nemo={mode,point,date,minute,hash:'#'+mode};
  stop();setField(null);lab=false;
  $('lab').hidden=true;$('viewer').hidden=false;$('timeline').hidden=false;$('scaleBar').hidden=true;
  $('observe').setAttribute('aria-pressed','false');$('explore').setAttribute('aria-pressed','true');
  // A visitor arrives in the present; leaving restores the previous date and time.
  const now=new Date(),today=now.toISOString().slice(0,10);
  if(Model.dateOK(today)){date=today;minute=now.getUTCHours()*60+now.getUTCMinutes();}
  nemoVisibility(true);setNemoPosition('osm-2022');$('nemoTitle').focus();
}
function leaveNemo(){
  if(!nemo)return false;
  const previous=nemo;nemo=null;
  ({mode,point,date,minute}=previous);
  globe.guides([]);nemoVisibility(false);globe.focus(point);
  if(/^#place\/point-nemo(?:\/|$)/.test(location.hash))history.replaceState(null,'',previous.hash);
  update();return true;
}
$('leaveNemo').onclick=()=>{leaveNemo();$('openNemo').focus();};
document.querySelectorAll('[name=nemoPosition]').forEach(r=>r.onchange=()=>setNemoPosition(r.value));

let missingRecord;
function openStationHash(){
  missingRecord?.remove();missingRecord=null;
  const hash=location.hash,key=hash.slice(1),linked=Links.parse(hash);
  if(linked!==null){
    leaveNemo();
    history.replaceState(null,'',hash);
    const iso=new Date(linked).toISOString();
    mode='solar';date=iso.slice(0,10);minute=Number(iso.slice(11,13))*60+Number(iso.slice(14,16));
    point=station;$('timeline').hidden=false;$('scaleBar').hidden=true;
    globe.focus(point,true);explore();return true;
  }
  if(key==='place/point-nemo'){openNemo();return true;}
  if(key.startsWith('place/point-nemo/')){
    const target=NemoData.route(hash);
    if(target){
      openNemo();
      if(point.id!==target.position)setNemoPosition(target.position);
      stop();
      records.load(['nemoRecords'],()=>{
        nemoVisit??=createNemoVisit();
        nemoVisit(target,Date.parse(date+'T'+hm(minute)+':00Z'));
      },()=>history.replaceState(null,'','#place/point-nemo'));
      return true;
    }
    history.replaceState(null,'','#place/point-nemo');
    openNemo();
    missingRecord=document.createElement('p');
    missingRecord.id='nemoMissing';
    missingRecord.setAttribute('role','status');
    $('nemoTitle').after(missingRecord);
    missingRecord.textContent='Point Nemo record not found. Choose an available record below.';
    return true;
  }
  if(['chesapeake','valley','motion','spatial','replication','forecast'].includes(key)){setField(key);return true;}
  if(leaveNemo())return true;
  if(['water','relief','clouds','solar'].includes(key)){chooseLayer(key,true);return true;}
  const requested=Model.stationMinute(location.hash);
  if(requested===null)return false;
  date=obs.date;point=station;minute=requested;globe.focus(station,true);goLab();return true;
}
return {open:openStationHash,pause(){leaveNemo();stop();fields?.stop();layerBox(false);}};
}
