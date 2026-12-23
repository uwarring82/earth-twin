'use strict';
function createNemoVisit(){
  const $=id=>document.getElementById(id);
  const dialog=$('nemoDive'),note=$('nmNote'),stage=$('nmStage');
  const data=EVIDENCE.pointNemo,{argo,grid,media}=EVIDENCE.nemoRecords;
  const rays=data.coasts.points;
  const {photos,cell,nearest}=NemoData;
  const images=new Map();
  let active,position,instant,stop=()=>{};
  const row=()=>{const r=document.createElement('div');r.className='nmRow';note.append(r);return r;};
  const text=(tag,copy,parent=note,cls='')=>{
    const el=document.createElement(tag);el.className=cls;el.textContent=copy;parent.append(el);return el;
  };
  function button(parent,copy,fn,cls=''){
    const b=text('button',copy,parent,cls);b.onclick=fn;return b;
  }
  function next(id,label){
    return button(note,label+'  →',()=>visit(id,true),'nmNext');
  }
  function link(parent,copy,url){
    const a=text('a',copy,parent);a.href=url;a.target='_blank';a.rel='noopener';return a;
  }
  function credits(links,copy){
    text('p',twinReview(data.review_status[active]),note,'nmReview nmLimit');
    const details=document.createElement('details');note.append(details);
    text('summary','Sources & methods',details);
    for(const [label,url] of links)link(details,label+' ↗',url);
    if(copy)text('p',copy,details);
  }
  function intro(category,title,copy){
    text('small',category);text('h2',title);if(copy)text('p',copy);
  }
  function imageURL(m){
    if(!images.has(m.key)){
      const buffer=Uint8Array.from(atob(m.bytes64),c=>c.charCodeAt(0));
      images.set(m.key,URL.createObjectURL(new Blob([buffer],{type:m.path.endsWith('.png')?'image/png':'image/jpeg'})));
    }
    return images.get(m.key);
  }
  function download(label,name,data,type){
    const b=button(note,label+'  ↓',()=>{
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    },'nmDownload');
    return b;
  }
  function mediaView(item){
    const a=link(stage,'',imageURL(item));a.className='nmPlate';a.setAttribute('aria-label','Open full-size image in a new tab');
    const img=new Image();img.src=a.href;img.alt=item.alt;a.append(img);
    text('span',item.credit,a,'nmCredit');
  }
  function filmstrip(){
    const rail=text('div','',note,'nmFilm');
    for(const m of media){
      const b=button(rail,'',()=>visit(m.key,true));b.title=m.name;
      b.setAttribute('aria-label',m.name);b.setAttribute('aria-pressed',String(m.key===active));
      const im=new Image();im.src=imageURL(m);im.alt='';b.append(im);
    }
  }
  function archive(id){
    const i=media.findIndex(m=>m.key===id),m=media[i];
    mediaView(m);
    intro('Archive 0'+(i+1)+' / 06   ·   '+(m.date||'APEX'),m.name);
    filmstrip();
    text('p',m.caption);
    if(id==='reflections'){
      text('p','Point Nemo is a reference for the remoteness of this ocean. The record gives no seabed impact location at the point.',note,'nmLimit');
    }
    next(photos[(i+1)%photos.length],i===5?'Return to the APEX photograph':'Next · '+media[i+1].name);
    link(note,m.id+' ↗',m.article||m.source);
    if(m.footage)link(note,'ESA film ↗',m.footage);
    const links=[['Source record',m.source],['Original file',m.original||m.download]];
    if(m.context)links.push(['Mission report',m.context]);
    for(const t of m.terms)links.push([t.includes('esa.int')?'ESA terms':t.includes('nasa.gov')?'NASA guidelines':'CC BY 4.0',t]);
    credits(links,m.credit+' · '+m.rights+' '+m.processing+'.');
  }
  const geo=(p,places=4)=>Math.abs(p.lat).toFixed(places)+'°\u00a0S  '+Math.abs(p.lon).toFixed(places)+'°\u00a0W';
  // With a stacked layout a control can be below the fold. Show its result.
  function reveal(){if($('nmBody').scrollTop)$('nmBody').scrollTop=0;}
  function horizon(){
    const sundown=NemoData.evening(instant,position);
    const solar=t=>Solar.local(Solar.at(t),position.lat,position.lon);
    const options={sun:solar(sundown),heading:0,label:'Model ocean. Drag horizontally or use left and right arrow keys to turn. Home faces the Sun.',fallback:reload};
    const view=nemoScene(stage,'horizon',options);
    stop=()=>view?.stop();
    let fallback;
    if(!view){
      stage.classList.add('nm2d');
      fallback=text('div','',stage,'nmCompass');
      text('span','N',fallback);text('span','E',fallback);text('span','S',fallback);text('span','W',fallback);
      fallback.append(document.createElement('i'));
    }
    const look=text('div','',stage,'nmLook');
    const heading=text('span','',look);
    const markers=text('div','',stage,'nmMarkers');
    const foot=text('div','',stage,'nmLegend');
    text('span',view?'Simulated sea · drag to turn':'Compass view · 3D unavailable',foot);
    const clock=text('span','',foot);
    intro('01   /   At sea','Beyond the horizon','Turn towards each coast. Even the nearest land is about 2,700 km away, far beyond sight from the surface.');
    const guides=text('div','',note,'nmGuides');
    const directions=rays.map(q=>{
      const az=NemoData.bearing(position,q),name=q.short_name||q.name;
      const b=button(guides,name,()=>{aim(az);reveal();});b.title=q.region;
      text('span',az.toFixed(1)+'°',b);
      text('b',data.coasts.distance_km[position.id][q.id].toFixed(1)+' km',b);
      const mark=text('span',name,markers);mark.hidden=true;
      return {b,az,mark};
    });
    function aim(degrees){
      options.heading=(degrees+3600)%360;
      const a=options.heading;
      heading.textContent=String(Math.round(a)%360).padStart(3,'0')+'°  '+['N','NE','E','SE','S','SW','W','NW'][Math.round(a/45)%8];
      if(fallback)fallback.lastChild.style.transform='rotate('+a+'deg)';
      for(const {b,az,mark} of directions){
        const off=(az-a+540)%360-180;
        b.setAttribute('aria-pressed',String(Math.abs(off)<.15));
        const f=.5+Math.tan(off*Math.PI/180)*stage.clientHeight/stage.clientWidth;
        mark.hidden=!view||Math.abs(off)>80||f<.12||f>.88;
        mark.style.left=(100*f)+'%';
      }
      view?.draw();
    }
    options.turn=dx=>aim(options.heading+dx*180/Math.PI);
    options.faceSun=()=>aim(options.sun.az);
    const picker=row();
    function light(t){
      options.sun=solar(t);
      clock.textContent=new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC';
      evening.setAttribute('aria-pressed',String(t===sundown));
      selected.setAttribute('aria-pressed',String(t===instant));
      label.textContent='Solar elevation '+options.sun.alt.toFixed(1)+'°  ·  azimuth '+options.sun.az.toFixed(1)+'°';
      options.faceSun();
    }
    const evening=button(picker,'Evening',()=>{light(sundown);reveal();});
    const selected=button(picker,'Globe UTC',()=>{light(instant);reveal();});
    const label=text('p','',note,'nmLimit');
    light(sundown);
    if(view){
      const motion=button(stage,'',()=>{view.toggle();motion.textContent=view.playing()?'Ⅱ  Pause':'▷  Play';},'nmMotion');
      motion.textContent=view.playing()?'Ⅱ  Pause':'▷  Play';
    }
    const observer=new ResizeObserver(()=>aim(options.heading));observer.observe(stage);
    stop=()=>{observer.disconnect();view?.stop();};
    next('float','Inspect an Argo float');
    credits([['How Point Nemo was calculated',data.sources['lukatela-revisited'].url],['Coastline data',data.sources['osm-coastlines'].url],['Solar geometry','https://aa.usno.navy.mil/faq/sun_approx']],
      'The opening view faces the Sun near 4° elevation in the evening on the globe’s UTC date. Globe UTC uses the minute selected on the globe. Sea state, stars, colours and clouds are illustrative. Bearings use a spherical Earth. Distances use WGS 84 and the same three coast points for both solutions. © OpenStreetMap contributors, ODbL.');
  }
  function station(){
    return 'Float '+argo.wmo+' · cycle '+argo.cycle+' · about '+argo.distance_km[position.id].toFixed(1)+' km from the '+position.id.slice(-4)+' point.';
  }
  function floatTimes(){
    const utc=iso=>iso.slice(0,19).replace('T',' ')+' UTC';
    text('p','Profile time '+utc(argo.date_utc)+'. '+argo.positioning+' fix '+utc(argo.position_utc)+'.',note,'nmTiming');
    text('p','The file gives one time and one position for all '+argo.samples.length+' levels. An ascent from about 2,000 dbar can take hours. The interval between these timestamps does not measure the ascent.',note,'nmLimit');
  }
  function model(kind){
    const float=kind==='float',m=media[float?0:1];
    const view=nemoScene(stage,kind,{
      tag:float?'Sensor data':'Docking view',open:()=>visit(float?'profile':'approach',true),
      label:(float?'APEX float':'Jules Verne')+' illustration. Drag, pinch or use arrow keys and plus or minus. Home resets.',fallback:reload});
    stop=()=>view?.stop();
    if(view){
      text('div','3D illustration  ·  Drag to rotate',stage,'nmModelLabel');
    }else{
      mediaView(m);
      text('div','Photo  ·  3D unavailable',stage,'nmModelLabel');
    }
    if(float){
      intro('02   /   Ocean instrument','An Argo float','A pump moves oil into an external bladder. As the float displaces more water, it rises. Sensors near the top measure pressure, temperature and conductivity on the way up.');
      text('p',station());
      floatTimes();
      text('p','The illustration shows the APEX family. The deck photograph shows a different instrument in the Atlantic.',note,'nmLimit');
      next('profile','Explore all 71 measurements');
      next('deck','Compare with a real APEX');
      link(note,'How Argo works ↗','https://argo.ucsd.edu/how-do-floats-work/');
      credits([['Example ascent from 2,000 dbar · WHOI','https://bcodata.whoi.edu/CLIVAR_AEROSOL/CLIVAR_P02_2004ado.pdf#page=12'],['Argo schematics','https://argo.ucsd.edu/outreach/media/schematics/'],['APEX photograph',m.source],['Original profile · NetCDF',argo.source.url]],'Illustrative dimensions, sensor fittings, colours and material finishes. The file reports coordinates to 0.001°. It does not specify the Argos accuracy class. '+argo.source.credit+'.');
    }else{
      intro('05   /   Orbital hardware','Jules Verne','Turn ESA’s first Automated Transfer Vehicle around. The docking port faced the space station. Four main engines at the other end helped bring the freighter back into the atmosphere.');
      text('p','On 29 September 2008, two aircraft watched it break apart over the South Pacific. The model shows its orbital configuration. No debris is placed at Point Nemo.',note,'nmLimit');
      next('approach','Compare the docking face');
      next('breakup','See the reentry');
      link(note,'ESA vehicle design ↗','https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/ATV/ATV_configuration');
      credits([['ATV mission',m.context],['Engines','https://www.esa.int/articles/about-us/directorates/human-and-robotic-exploration/low-earth-orbit/international-space-station/atv/atv-service-module'],['Airborne observation',media[5].source],['NASA station transition report, 2022',data.sources['nasa-transition-2022'].url+'#page=11'],['NASA deorbit analysis, 2024',data.sources['nasa-deorbit-2024'].url+'#page=6']],
        'Materials and dimensions are illustrative. The 2022 ISS transition report mentions the area around Point Nemo. The 2024 analysis describes an uninhabited ocean region. Neither supplies a local wreck position.');
    }
  }
  function profile(){
    stop=nemoProfile(stage,note,argo);
    note.querySelector('.nmCastFind').addEventListener('click',reveal);
    text('p',station()+' The deepest sample reaches about 1,971 m. The data stop well above the seafloor.',note,'nmLimit');
    floatTimes();
    next('relief','Find the float on the seafloor grid');
    download('Download 71 samples','Argo-5903961-125.csv',[argo.columns,...argo.samples].map(r=>r.join(',')).join('\r\n')+'\r\n','text/csv');
    link(note,'Argo source · NetCDF ↗',argo.source.url);
    credits([['Argo GDAC',argo.source.doi],['Quality flags',argo.source.qc_url],['Depth conversion',argo.depth_source],['Data acknowledgement',argo.source.rights_url]],
      argo.source.credit+'. '+argo.source.rights+' ARGOS fix at '+geo(argo,3)+'. '+argo.scope+' '+argo.selection+' Delayed-mode adjusted values, QC 1. File error estimates are 2.4 dbar, 0.002 °C and 0.01 in practical salinity. '+argo.depth_method);
  }
  function relief(){
    const ix=nearest(grid,position),ai=nearest(grid,argo);
    const depthScale=NemoData.depthScale(grid);
    const options={grid,depthScale,pick:select,label:'NOAA relief. Tap the terrain to sample a cell. Drag to turn, pinch to zoom. Arrow keys rotate. Home resets.',fallback:reload};
    const view=nemoScene(stage,'relief',options);
    stop=()=>view?.stop();
    let flat;
    if(!view){
      flat=document.createElement('canvas');
      flat.className='nmFlat';flat.width=grid.width*4;flat.height=grid.height*6;
      flat.setAttribute('aria-label','Depth grid, north up. Tap a cell or use the controls to select a location.');
      stage.append(flat);
      flat.onclick=e=>{
        const r=flat.getBoundingClientRect();
        select(Math.floor((e.clientY-r.top)*grid.height/r.height)*grid.width+Math.floor((e.clientX-r.left)*grid.width/r.width));
      };
    }
    const cap=text('div','',stage,'nmModelLabel');
    const scale=text('div','',stage,'nmScale');
    const metres=d=>d.toLocaleString('en-US')+' m';
    text('span',metres(depthScale.min),scale);text('i','',scale);text('span',metres(depthScale.max),scale);
    intro('04   /   NOAA ETOPO 2022','The seafloor');
    const depth=text('div','',note,'nmBig'),coords=text('div','',note,'nmLimit');
    depth.setAttribute('aria-live','polite');
    const targets=row();
    const jump=[...data.positions,argo].map(p=>{
      const index=nearest(grid,p);
      const b=button(targets,p===argo?'Float fix':p.id.slice(-4),()=>{select(index);reveal();});
      return {index,b};
    });
    if(view){
      const scaleRow=row();
      const toggle=button(scaleRow,'',()=>{change(!expanded);reveal();});
      let expanded;
      function change(value){
        expanded=value;
        toggle.textContent=value?'Use true scale':'Exaggerate relief';
        cap.textContent='Height ×'+(value?45:1)+'  ·  Contours 50 m';
        view.terrain.exaggerate(value?45:1);view.draw();
      }
      change(true);
    }else cap.textContent='Plan view · 3D unavailable';
    function select(index){
      const at=cell(grid,index);
      if(view){view.terrain.select(index);view.draw();}
      else{
        const ctx=flat.getContext('2d');
        grid.depth.forEach((r,y)=>r.forEach((d,x)=>{
          const f=depthScale.fraction(d);
          ctx.fillStyle='rgb('+(15+115*f*f)+','+(40+196*f)+','+(75+138*f)+')';
          ctx.fillRect(x*4,y*6,4,6);
        }));
        ctx.beginPath();ctx.arc((index%grid.width)*4+2,Math.floor(index/grid.width)*6+3,6,0,Math.PI*2);
        ctx.fillStyle='#ffcb60';ctx.fill();ctx.stroke();
      }
      depth.textContent=metres(at.depth);coords.textContent=geo(at)+' · cell centre';
      for(const item of jump)item.b.setAttribute('aria-pressed',String(index===item.index));
    }
    select(ix);
    text('p','Tap a cell to read its depth. The two Point Nemo estimates are about 14 km apart. At the float’s position the grid gives '+cell(grid,ai).depth.toLocaleString('en-US')+' m below EGM2008.');
    text('p','Each reading is a cell in a 1 arc-minute relief model. The gold marker snaps to the nearest grid centre. It does not mark a sounding or a wreck.',note,'nmLimit');
    download('Download depth grid','Point-Nemo-ETOPO.json',JSON.stringify(grid),'application/json');
    link(note,'NOAA ETOPO ↗',grid.doi);
    credits([['NOAA model','https://www.ncei.noaa.gov/products/etopo-global-relief-model']],grid.provider+'. The window spans about 146 × 148 km. Elevations rounded to metres. The initial vertical exaggeration is 45× in 3D. Triangles join adjacent cells. The block below them is a display base.');
  }
  function reload(){if(dialog.open)visit(active);}
  function visit(id,focus=false){
    stop();stop=()=>{};
    if(id==='archive')id='breakup';
    active=id;
    stage.className='';stage.replaceChildren();note.replaceChildren();
    const key=photos.includes(id)?'archive':id;
    dialog.dataset.mode=key;
    for(const b of dialog.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===key));
    if(key==='archive')archive(id);
    else if(key==='horizon')horizon();
    else if(key==='relief')relief();
    else if(key==='profile')profile();
    else model(key);
    const layers=twinLayers(EVIDENCE.twinLayers,'earth','point-nemo',id,earth=>visit(earth.record,true));
    note.insertBefore(layers,note.querySelector(':scope > details'));
    if(key==='float'||key==='atv'||key==='relief'){
      const d=document.createElement('details');note.append(d);text('summary','Three.js licence',d);
      text('p',EVIDENCE.nemoRecords.license,d);
    }
    note.scrollTop=$('nmBody').scrollTop=0;
    const hash=NemoData.link(id,position.id);
    if(location.hash!==hash)history.replaceState(null,'',hash);
    const h=note.querySelector('h2');h.tabIndex=-1;
    if(focus)h.focus({preventScroll:true});
  }
  function leave(){
    dialog.close();
    history.replaceState(null,'','#place/point-nemo');
    $('visitNemo').focus({preventScroll:true});
    $('nemoTitle').scrollIntoView({block:'nearest'});
  }
  dialog.oncancel=e=>{e.preventDefault();leave();};
  dialog.onclose=()=>{if(!dialog.open){stop();stop=()=>{};}};
  $('nmExit').onclick=leave;
  for(const b of dialog.querySelectorAll('[data-view]'))b.onclick=()=>visit(b.dataset.view,true);
  return (target,t)=>{
    instant=t;position=data.positions.find(p=>p.id===target.position);
    $('nmCoords').textContent=geo(position)+' · '+position.id.slice(-4);
    if(!dialog.open)dialog.showModal();
    visit(target.id);
  };
}
