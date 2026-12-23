'use strict';
function fieldView(data,{save,icon,signed,coord}){
  const $=id=>document.getElementById(id);
  const put=(id,t)=>{$(id).textContent=t;};
  const {sky,gauges,coast,forecast}=data, stations=gauges.stations;
  const bay=Bay.create(data);
  const valley=valleyView(data,save);
  let replication, spatial, motion;
  const fmt=h=>String(h).padStart(2,'0')+':00';
  const unit=v=>v==null?'—':signed(v,3)+' m';
  const classes=['Clear','Cloudy'];
  const choice=(el,active)=>el.setAttribute('aria-pressed',String(active));
  let view=null,hour=17,selected=0,cell=bay.locate(stations[0]),timer=null,lead=0;

  // Separate hourly marks. No predicted or measured heights between samples.
  function dots(el,series,h,isTest=false){
    const W=el.clientWidth,H=el.clientHeight;
    if(W<100)return;
    const left=38,right=W-11,min=isTest?-.6:-.4,max=.5;
    const X=i=>left+i*(right-left)/23,Y=v=>11+(H-40)*(max-v)/(max-min);
    let s='<svg aria-hidden="true" font-family="var(--mono)" font-size="12" fill="#b9c9dd">';
    for(const n of (isTest?[-.6,-.4,-.2,0,.2,.4]:[-.4,-.2,0,.2,.4])){
      s+='<path d="M'+left+' '+Y(n)+' H'+right+'" stroke="'+(n===0?'#687b91':'#303d4e')+'"/><text x="30" y="'+(Y(n)+4)+'" text-anchor="end">'+n.toFixed(1)+'</text>';
    }
    for(const i of [0,6,12,18,23])s+='<text x="'+X(i)+'" y="'+(H-5)+'" text-anchor="middle">'+fmt(i).slice(0,2)+'</text>';
    s+='<path d="M'+X(h)+' 3 V'+(H-24)+'" stroke="#ffc369" stroke-dasharray="3 3"/>';
    if(isTest)s+='<path d="M'+left+' '+Y(forecast.hours[0].persistence)+' H'+right+'" stroke="#ffc369" stroke-dasharray="6 4" stroke-width="2"/>';
    series.forEach((v,i)=>{
      if(!Number.isFinite(v))return;
      s+='<path d="M'+X(i)+' '+Y(0)+' V'+Y(v)+'" stroke="#47798e" stroke-width="2"/><circle cx="'+X(i)+'" cy="'+Y(v)+'" r="'+(i===h?5:3.1)+'" fill="'+(i===h&&!isTest?'#ffc369':'#77ccff')+'" stroke="'+(i===h?'white':'none')+'"/>';
    });
    el.innerHTML=s+'</svg>';
    el.onclick=e=>{
      const i=Math.max(0,Math.min(23,Math.round((e.clientX-el.getBoundingClientRect().left-left)*23/(right-left))));
      if(isTest){lead=i;renderTide();}else chooseHour(i);
    };
  }
  function mask(canvas,frame){
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const image=ctx.createImageData(sky.width,sky.height),pixels=image.data;
    const palette={'0':[23,103,142,255],'1':[192,214,223,255],'9':[151,84,129,255]};
    for(let i=0;i<sky.width*sky.height;i++)pixels.set(palette[frame?.mask[i]??'9'],i*4);
    ctx.putImageData(image,0,0);
  }
  function mark(el,location){
    const {x,y}=bay.project(location.lat,location.lon);
    el.style.left=100*x+'%';el.style.top=100*y+'%';
  }
  const coastline=coast.lines.map(line=>line.map(([lon,lat],i)=>{
    const {x,y}=bay.project(lat,lon);
    return (i===0?'M':'L')+(x*550).toFixed(2)+' '+(y*400).toFixed(2);
  }).join('')).join('');
  $('coastMap').innerHTML='<path fill="none" stroke="#f1fafb" stroke-width="2.1" d="'+coastline+'"/><path fill="none" stroke="#183848" stroke-width="1" d="'+coastline+'"/>';
  $('showCoast').onchange=()=>{$('coastMap').style.display=$('showCoast').checked?'':'none';};
  const film=sky.frames.map(f=>{
    const button=document.createElement('button'),c=document.createElement('canvas');
    c.width=sky.width;c.height=sky.height;c.setAttribute('aria-hidden','true');
    mask(c,f);
    button.append(c,fmt(f.hour).slice(0,2)+'h');
    button.setAttribute('aria-label','Scan at '+f.start.slice(11,19)+' UTC');
    button.onclick=()=>chooseHour(f.hour);
    $('film').append(button);return button;
  });
  const rows=stations.map((s,i)=>{
    const pin=document.createElement('button'),row=document.createElement('button');
    const name=s.name.split(' USCG')[0];
    pin.textContent=String(i+1);mark(pin,s);pin.setAttribute('aria-label','Locate '+name);
    pin.title=s.name;
    const label=document.createElement('b');
    row.innerHTML='<span>'+(i+1)+'</span>';row.append(name,label);
    pin.onclick=row.onclick=()=>{stop();selected=i;cell=bay.locate(s);renderBay();};
    $('gaugeRows').append(row);$('bayPins').append(pin);
    return {pin,row,label};
  });
  function renderCell(){
    mark($('probe'),cell);
    const at=bay.inspect(hour,cell),code=at?.code;
    const same=bay.locate(stations[selected]);
    const match=same.row===cell.row&&same.col===cell.col;
    $('probe').hidden=match;
    put('cellResult',(match?'Gauge cell':'Map cell')+' · '+(code==null?'No classification':classes[code]));
    put('cellLocation',coord(cell.lat,cell.lon,5));
  }
  function renderBay(){
    const f=bay.frame(hour),station=stations[selected],reading=bay.getSample(station,hour);
    mask($('bayPixels'),f);
    $('gapKey').hidden=!!f&&!f.missing;
    put('bayStamp',f?f.start.slice(11,21)+'–'+f.end.slice(11,21)+' UTC':'No scan in this hour');
    put('bayShare',f?(100*f.cloudy/(f.mask.length-f.missing)).toFixed(1)+'% cloudy':'No coverage');
    film.forEach((b,i)=>choice(b,sky.frames[i].hour===hour));
    rows.forEach(({pin,row,label},i)=>{
      choice(pin,i===selected);choice(row,i===selected);
      label.textContent=unit(bay.getSample(stations[i],hour)?.level);
    });
    renderCell();
    put('bayHour',fmt(hour)+' UTC');
    put('bayTitle',station.name);
    put('gaugeLoc',station.id+' · '+coord(station.lat,station.lon,4));
    $('bayRange').value=hour;
    $('bayRange').setAttribute('aria-valuetext',fmt(hour)+' UTC · '+unit(reading?.level));
    const max=station.samples.filter(a=>a.valid).sort((a,b)=>b.level-a.level)[0];
    dots($('bayChart'),station.samples.map(a=>a.valid?a.level:null),hour);
    put('gaugeSpread',reading?'σ '+reading.sigma.toFixed(3)+' m':'Unavailable');
    put('bayHigh',max?'Hourly high at '+fmt(max.hour):'');
    put('bayOffsets',f?'Gauge readings are on the hour. The satellite scan begins 77.3 s later. σ describes the spread of one-second samples.':'The seven selected scans cover 15–21 UTC. Choose a thumbnail to return. No cloud data are inferred between scans.');
  }
  function stop(){
    if(timer!==null)clearInterval(timer);
    timer=null;$('bayPlay').innerHTML=icon('play-sign')+'Play scans';
  }
  function chooseHour(n){stop();hour=n;renderBay();}
  $('bayRange').oninput=e=>chooseHour(+e.target.value);
  $('bayPlay').onclick=()=>{
    if(timer!==null){stop();return;}
    if(!bay.frame(hour)||hour===21){hour=15;renderBay();}
    $('bayPlay').innerHTML=icon('pause-sign')+'Pause';
    timer=setInterval(()=>{hour=hour===21?15:hour+1;renderBay();},1250);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  $('bayOffshore').onclick=()=>{
    stop();cell=bay.locate({lat:36.234375,lon:-75.390625});hour=17;renderBay();
  };
  $('bayPixels').onclick=e=>{
    const b=e.currentTarget.getBoundingClientRect();
    const picked=bay.gridCell(Math.floor((e.clientY-b.top)/b.height*sky.height),Math.floor((e.clientX-b.left)/b.width*sky.width));
    if(picked){stop();cell=picked;renderCell();}
  };
  $('bayPixels').onkeydown=e=>{
    const shift={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];
    if(!shift)return;
    e.preventDefault();stop();
    cell=bay.gridCell(cell.row+shift[0],cell.col+shift[1])??cell;renderCell();
  };
  $('bayCSV').onclick=()=>save('Chesapeake-2024-01-01.csv',bay.csv(),'text/csv;charset=utf-8');
  function renderTide(){
    const entry=forecast.hours[lead];
    put('issuedUTC',forecast.issued.slice(11,19)+' UTC');
    put('persistTime',forecast.observation.slice(11,16)+' UTC');
    put('persistAge',Math.floor(forecast.ageSeconds/60)+' min '+forecast.ageSeconds%60+' s');
    put('tideTime',fmt(lead)+' UTC');
    put('tideRead',unit(entry.tide)+' vs '+unit(entry.persistence));
    $('tideRange').value=lead;
    $('tideRange').setAttribute('aria-valuetext',fmt(lead)+' UTC · NOAA '+unit(entry.tide)+' · persistence '+unit(entry.persistence));
    dots($('tideChart'),forecast.hours.map(a=>a.tide),lead,true);
  }
  $('tideRange').oninput=e=>{lead=+e.target.value;renderTide();};
  $('tideExport').onclick=()=>save('ET-TIDE-1.json',JSON.stringify(forecast,null,2)+'\n');
  function update(){
    if(view==='chesapeake')renderBay();
    if(view==='forecast')renderTide();
    if(view==='valley')valley.update();
    if(view==='motion')motion.update();
    if(view==='spatial')spatial.update();
    if(view==='replication')replication.update();
  }
  function show(key){
    stop();view=key;
    if(key==='motion')motion??=motionView(data,{save,icon,signed,coord});
    if(key==='spatial')spatial??=spatialView(data,{save,signed,coord});
    if(key==='replication')replication??=replicationView(data,{save,signed});
    $('fields').hidden=!view;
    document.querySelectorAll('[data-field]').forEach(btn=>{
      choice(btn,btn.dataset.field===view);$('field-'+btn.dataset.field).hidden=btn.dataset.field!==view;
    });
    update();
  }
  function snapshot(){
    if(view==='chesapeake')return {...bay.snapshot(hour,selected,cell),coast:$('showCoast').checked};
    if(view==='forecast')return {view,source:forecast.id,issued:forecast.issued,target:forecast.target,datum:forecast.datum,units:'m',predictions:forecast.hours[lead]};
    if(view==='motion')return motion.snapshot();
    if(view==='spatial')return spatial.snapshot();
    if(view==='replication')return replication.snapshot();
    if(view==='valley')return {view,...valley.snapshot()};
    return null;
  }
  window.addEventListener('resize',update);
  return {show,stop,snapshot};
}
