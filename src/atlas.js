'use strict';
// Spatial profiles and observed hourly water levels use distinct x axes.
function atlasPanel(env,{jump,pick,save,coord,hm,signed}){
  const $=id=>document.getElementById(id);
  const put=(id,t)=>{$(id).textContent=t;};
  const {gauge}=env,area=$('atlasPlot'),cyan='#83d8ea';
  let mode,site,minute,date,range,series,cursor,sourceKey='',drawKey='';
  const height=n=>n===null?'No data':(n<0?'−':'')+Math.abs(n).toLocaleString('en-US')+' m';
  const percent=n=>n===null?'No data':(n*100).toFixed(1)+'%';
  function legend(){
    const relief=mode==='relief';
    const stops=relief?Environment.reliefRamp:Environment.cloudRamp;
    const pos=v=>(v-stops[0][0])/(stops.at(-1)[0]-stops[0][0])*100;
    $('swath').style.background='linear-gradient(90deg,'+stops.map(([v,r,g,b])=>'rgb('+[r,g,b].join(',')+') '+pos(v)+'%').join(',')+')';
    const labels=relief?[[-10500,'−10.5'],[-6000,'−6'],[-3000,'−3'],[0,'0'],[3000,'+3'],[6200,'+6.2']]:[[0,'0%'],[.25,'25%'],[.5,'50%'],[.75,'75%'],[1,'100%']];
    $('scaleTicks').innerHTML=labels.map(([x,t])=>'<span style="left:'+pos(x)+'%">'+t+'</span>').join('');
    put('scaleName',relief?'Global relief · km':'Mean cloud fraction');
    put('scaleSource',relief?'ETOPO1 · 0.5° grid':'Terra MODIS · March 2026');
    $('scaleCaveat').innerHTML=relief?'Static · nominal sea level':'<i></i> Missing data';
  }
  function chart(){
    if(!area.clientWidth||!series?.length)return;
    const water=mode==='water',relief=mode==='relief';
    const W=area.clientWidth,H=area.clientHeight,left=water?42:relief?39:36,right=W-7;
    const X=i=>left+i*(right-left)/(series.length-1);
    const Y=v=>12+(H-40)*(range[1]-v)/(range[1]-range[0]);
    const axes=water?[-.1,0,.2,.4]:relief?[-10000,-5000,0,5000]:[0,.5,1];
    let s='<svg aria-hidden="true" font-family="var(--mono)" font-size="12" fill="#afbecd">';
    for(const v of axes){
      const label=water?v.toFixed(1):relief?String(v/1000):100*v+'%';
      s+='<path d="M'+left+' '+Y(v)+' H'+right+'" stroke="'+(v===0?'#687b91':'#303d4e')+'"/><text x="'+(left-7)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+label+'</text>';
    }
    const ticks=water?[[0,'00'],[6,'06'],[12,'12'],[18,'18'],[23,'23h']]:[[0,'180°W'],[(series.length-1)/2,'0°'],[series.length-1,'180°E']];
    for(const [i,t] of ticks)s+='<text x="'+X(i)+'" y="'+(H-5)+'" text-anchor="'+(i===0?'start':i===series.length-1?'end':'middle')+'">'+t+'</text>';
    let d='',pen=false;
    series.forEach((v,i)=>{
      if(v===null){pen=false;return;}
      if(water)s+='<path d="M'+X(i)+' '+Y(0)+' V'+Y(v)+'" stroke="#47798e" stroke-width="2"/><circle cx="'+X(i)+'" cy="'+Y(v)+'" r="2.9" fill="'+cyan+'"/>';
      else {d+=(pen?'L':'M')+X(i).toFixed(2)+' '+Y(v).toFixed(2);pen=true;}
    });
    if(!water)s+='<path d="'+d+'" stroke="'+cyan+'" stroke-width="1.25" fill="none"/>';
    const v=series[cursor];
    s+='<path d="M'+X(cursor)+' 4 V'+(H-25)+'" stroke="#ffc369" stroke-dasharray="3 3"/>';
    if(v!==null)s+='<circle r="4.8" cx="'+X(cursor)+'" cy="'+Y(v)+'" stroke="#20252c" stroke-width="1.5" fill="#ffc369"/>';
    area.innerHTML=s+'</svg>';
    area.onclick=e=>{
      const i=Math.round((e.clientX-area.getBoundingClientRect().left-left)/(right-left)*(series.length-1));
      if(i<0||i>=series.length)return;
      if(water)jump(i*60);
      else pick({name:'Map point',lat:site.lat,lon:(i+.5)*360/series.length-180});
    };
  }
  function grid(){
    const relief=mode==='relief',grid=relief?env.terrain:env.clouds;
    const c=grid.cell(site.lat,site.lon);
    put('quantity',relief?'Grid elevation':'Cloud fraction');
    put('provider',relief?'NOAA':'NASA');
    put('reading',!c?'No data':relief?height(c.height):percent(c.fraction));
    put('reference',relief?'Relative to nominal sea level · ETOPO1':'March 2026 mean · Terra MODIS');
    put('stripLabel',c?'West to east along '+Math.abs(c.lat)+'°'+(c.lat<0?'S':'N')+(relief?' · km':''):'No unique cell at a pole');
    $('limits').innerHTML=c?'<div class="row"><span>Cell centre</span><strong>'+coord(c.lat,c.lon,relief?2:1)+'</strong></div><div class="row"><span>Grid spacing</span><strong>'+(relief?'0.5°':'1°')+'</strong></div>':'';
    put('sampling',relief?(site===EVIDENCE.observations.station?'Station height is 2,317 m. Grid height refers to the nearby cell centre.':'Radar, altimetry and surveys contribute. The grid cannot resolve local shorelines.'):'Fixed monthly mean. Hatching marks gaps. The dark line traces the 0 m relief contour when enabled.');
    $('resetGauge').hidden=true;$('layerCSV').hidden=area.hidden=!c;
    $('layerCSV').innerHTML=download+'Export latitude profile';
    area.setAttribute('aria-label',$('stripLabel').textContent+'. Select a longitude using the location menu, or export the whole profile.');
    if(!c){series=[];return;}
    series=env.transect(mode,c.lat).map(t=>relief?t.height:t.fraction);
    cursor=Math.round((c.lon+180)*series.length/360-.5);
    range=relief?[-10500,6200]:[0,1];
    chart();
  }
  const download=$('layerCSV').querySelector('svg').outerHTML;
  function gaugeData(){
    const s=env.levelAt(site,date,minute);
    put('quantity','Water level');put('provider','NOAA CO-OPS');
    put('reading',s?signed(s.level,3)+' m':'No record');
    put('reference',s?'NAVD88 · Observed at '+hm(s.minute)+' UTC':'The record is local to Sewells Point, Virginia, on 1 January 2016 UTC.');
    area.hidden=$('layerCSV').hidden=$('stripLabel').hidden=!s;
    $('resetGauge').hidden=!!s;
    $('limits').innerHTML='';
    if(!s){series=[];put('sampling','Select the gauge to inspect the hourly observations.');return;}
    const r=Water.range(gauge);
    series=Array.from({length:24},(_,i)=>Water.at(gauge,date,i*60)?.level??null);
    cursor=s.minute/60;range=[-.14,.5];
    area.setAttribute('aria-label','24 hourly water heights in metres NAVD88. Use UTC input for the selected hour or download all readings.');
    put('stripLabel','Hourly samples · 1 Jan 2016 UTC');
    $('limits').innerHTML='<div class="row"><span>Sample low</span><strong>'+signed(r.min,3)+' m</strong></div><div class="row"><span>Sample high</span><strong>'+signed(r.max,3)+' m</strong></div>';
    put('sampling',(s.ageMinutes?s.ageMinutes+' min since this sample. ':'')+'Gauge 8638610 · Virginia. Heights use a local vertical reference. No interpolation or tide prediction.');
    $('layerCSV').innerHTML=download+'Export hourly levels';
    chart();
  }
  $('layerCSV').onclick=()=>{
    if(mode==='water'){
      const rows=gauge.rows.map(([i,h,f,s])=>[gauge.code,date+'T'+hm(i)+':00Z',h,gauge.datum,s,...f].join(','));
      save('Sewells-Point-'+date+'.csv',['station,utc,water_level_m,datum,sigma_m,inferred,limit',...rows].join('\r\n')+'\r\n','text/csv');
    }else save('Earth-Twin-'+mode+'-profile.csv',env.exportProfile(mode,site.lat),'text/csv');
  };
  new ResizeObserver(chart).observe(area);
  return (selected,p,d,i)=>{
    mode=selected;site=p;date=d;minute=i;
    const fixed=env.staticMode(mode);
    put('localStudy',mode==='relief'?'Compare local SRTM terrain →':mode==='water'?'Compare four gauges in 2024 →':'Replay seven GOES-16 scans →');
    $('atlas').hidden=mode==='solar';
    $('scaleBar').hidden=!fixed;$('timeline').hidden=fixed;
    for(const id of ['lights','sunPoint'])$(id).parentNode.hidden=fixed;
    $('contour').parentNode.hidden=mode!=='clouds';
    $('shade').parentNode.hidden=mode!=='relief';
    put('layerNote',mode==='clouds'?'The dark line marks zero on the coarse relief grid. It is an approximate geographic guide.':
      mode==='relief'?'Shading highlights gradients. Turn it off to compare the map to the colour scale.':'Static land and lights. Colours and glow are illustrative.');
    if(fixed&&sourceKey!==mode)legend();
    sourceKey=mode;
    const next=[mode,p.lat,p.lon,d,mode==='water'?minute:0].join(':');
    if(next===drawKey)return;
    drawKey=next;
    $('stripLabel').hidden=false;
    series=[];
    if(fixed)grid();else if(mode==='water')gaugeData();
  };
}
