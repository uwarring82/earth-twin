'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const env=Environment.create(EVIDENCE);
  const door=$('entrance'), details=$('liveDetails');
  let canvas=$('earthNow');
  const weather=LiveWeather.create(request);
  const index=LiveTiles.coverage(terrainIndex);
  const terrain=LiveTerrain.create(request,undefined,undefined,index,LiveOcean.create(env.terrain));
  const contours=LiveContours.create($('liveLines'));
  $('contourToggle').onchange=request;
  const names=LiveLabels.create($('reliefNames'),EVIDENCE.liveNames);
  const archiveTitle=document.title;
  let language, text, coords, precise;
  function localize(){
    const lang=LiveLanguage.choose(navigator.languages?.length ? navigator.languages : [navigator.language]);
    if(lang!==language){
      language=lang;
      text=EVIDENCE.liveStrings[lang];
      coords=LiveLanguage.coordinates(lang);
      precise=LiveLanguage.coordinates(lang,4);
      LiveLanguage.apply(door,lang,text);
      if(!$('liveMessage').hidden)message(sun?text.loadError:text.range);
    }
    document.documentElement.lang=door.hidden?'en':lang;
    document.title=door.hidden?archiveTitle:'Earth Twin · '+text.title;
    request();
  }
  let hideTimer;
  let hintDone=false, hintTimer;
  function dismissHint(){
    hintDone=true;
    clearTimeout(hintTimer);
    $('firstHint').hidden=true;
  }
  function showHint(){
    if(hintDone||hintTimer)return;
    $('firstHint').hidden=false;
    hintTimer=setTimeout(dismissHint,8000);
  }
  document.addEventListener('keydown',dismissHint,{capture:true});
  door.addEventListener('pointerdown',event=>{
    if(event.target===canvas)dismissHint();
  },{capture:true});
  function hideControls(){
    clearTimeout(hideTimer);
    door.classList.remove('controls-visible');
  }
  function showControls(){
    dismissHint();
    clearTimeout(hideTimer);
    if(!visible()||details.open)return;
    door.classList.add('controls-visible');
    hideTimer=setTimeout(()=>{
      // Never take a focused control away from a keyboard user.
      if(!details.open && !door.querySelector('button:focus-visible,a:focus-visible'))hideControls();
    },4000);
  }
  function tap(){
    if(door.classList.contains('controls-visible'))hideControls();
    else showControls();
  }
  door.addEventListener('click',event=>{
    if(event.target.closest('.liveBottom,.liveIdentity'))showControls();
  });
  document.addEventListener('keydown',event=>{
    if(!visible()||details.open)return;
    if(event.key==='Tab')showControls();
    if(event.target===canvas && ['Enter',' '].includes(event.key)){
      event.preventDefault();
      tap();
    }
    if(event.key==='Escape'){
      if(door.contains(document.activeElement))canvas.focus({preventScroll:true});
      hideControls();
    }
  });
  door.addEventListener('focusout',()=>{
    if(door.classList.contains('controls-visible'))showControls();
  });
  details.addEventListener('close',showControls);
  const stamp=ms=>new Date(ms).toISOString();
  const format=iso=>iso.slice(0,10)+' · '+iso.slice(11,19);
  const radius=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    return Math.min(.473*w,w<700 && w<h ? Math.max(h*.31,h/2-78) : h*.45);
  };
  let loadFailed=false;
  let view, sun, draw, loading, research, timer, frame, moving=false, clouds=true;
  const visible=()=>!door.hidden && !document.hidden;

  function request(){
    if(!frame && visible())frame=requestAnimationFrame(paint);
  }
  function message(text){
    $('liveMessage').hidden=!text;
    $('liveError').textContent=text;
    $('liveRetry').hidden=!text||!loadFailed;
    canvas.style.visibility=text?'hidden':'visible';
  }
  function setView(next,inMotion){
    if(inMotion)hideControls();
    view=next;
    moving=inMotion;
    request();
  }
  function reset(){
    if(sun)setView(LiveEarth.opening(sun),false);
  }
  const resize=new ResizeObserver(request);
  function bindCanvas(){
    resize.observe(canvas);
    return LiveGestures.attach(canvas,{getView:()=>view,setView,radius,reset,onTap:tap});
  }
  let gestures=bindCanvas();
  $('liveIn').onclick=()=>gestures.zoom(1.6);
  $('liveOut').onclick=()=>gestures.zoom(1/1.6);
  $('liveReset').onclick=()=>{gestures.cancel();reset();};
  $('liveInfo').onclick=()=>{details.showModal();request();};
  details.querySelector('.x').onclick=()=>details.close();
  details.addEventListener('click',e=>{
    if(e.target!==details)return;
    const r=details.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)details.close();
  });
  $('liveCloud').onclick=()=>{
    if(view.zoom>=3){
      gestures.cancel();
      setView({...view,zoom:1},false);
      clouds=true;
    }else clouds=!clouds;
    if(!clouds)weather.pause();
    else weather.tick(Date.now());
    request();
  };

  let cloudKey='';
  function updateCloud(field,weight){
    const below=weight===0;
    const key=[language,field?.time,weather.status(),below,clouds].join('/');
    if(key===cloudKey)return;
    cloudKey=key;
    const time=field ? stamp(field.time) : '';
    const checking=weather.status()==='checking';
    const note=!clouds ? text.disabled :
      !field ? (checking?text.checking:text.missing) :
      [text.composite.replace('{time}',format(time)),weather.status()==='retained' && text.failed,
        below && text.above].filter(Boolean).join(language==='zh-Hans'?'':' ');
    $('cloudNote').textContent=note;
    $('cloudCredit').hidden=!field;
    $('cloudCredit').textContent=field ? text.credit.replace('{year}',time.slice(0,4)) : '';
    if(below)$('liveCloud').removeAttribute('aria-pressed');
    else $('liveCloud').setAttribute('aria-pressed',String(clouds));
    $('liveCloud').title=below?text.return:note+' '+(clouds?text.hide:text.show);
    $('liveCloud').setAttribute('aria-label',below?text.return:text.clouds);
    $('cloudIcon').setAttribute('href',below?'#ridge':'#cloud');
    $('cloudSlash').style.display=clouds || below ? 'none' : '';
    $('cloudGap').style.display=clouds && !below && !field && !checking ? '' : 'none';
    $('cloudStamp').textContent=!clouds?text.off:below?text.surface:field?time.slice(11,16)+' UTC':checking?'…':text.unavailable;
  }

  function paint(){
    frame=0;
    if(!visible())return;
    $('liveCloud').disabled=!sun;
    if(!sun){
      terrain.cancel();
      names(view,radius(),null,language);
      showControls();
      updateCloud(null,1);
      $('liveDate').textContent=format($('liveTime').dateTime);
      for(const id of ['liveSun','liveCentre','liveHeight','liveRelief'])$(id).textContent='—';
      $('liveScale').hidden=$('ibizaCredit').hidden=$('tileCredit').hidden=true;
      contours(null);
      $('contourStep').textContent='';
      message(text.range);
      return;
    }
    const field=clouds ? weather.get() : null, weight=LiveEarth.cloudWeight(view.zoom);
    door.classList.toggle('zoomed',view.zoom>1.08);
    $('liveIn').disabled=view.zoom>=LiveGestures.maxZoom;
    $('liveOut').disabled=view.zoom<=1;
    updateCloud(field,weight);
    const base=radius();
    const patch=draw && terrain.update(view,base,canvas.clientWidth,canvas.clientHeight,moving);
    const sample=view.zoom>4 && LiveTerrain.inspect(patch,view,index);
    const source=sample?.source;
    const local=source==='ign' || source==='osm';
    $('ibizaCredit').hidden=!patch?.parts || view.zoom<=4;
    const seaSource=patch?.ocean?.source;
    const seabed=source==='noaa' || source==='emodnet';
    $('landCredit').hidden=!patch?.levels.size;
    $('noaaCredit').hidden=seaSource!=='noaa';
    $('emodCredit').hidden=seaSource!=='emodnet';
    $('tileCredit').hidden=(!patch?.levels.size && !seaSource) || view.zoom<=4;
    const scale=$('liveScale');
    scale.hidden=view.zoom<4;
    if(!scale.hidden){
      const R=base*view.zoom;
      const km=[1000,500,200,100,50,20,10,5,2,1,.5,.2,.1,.05].find(d=>2*R*Math.sin(d/12742)<=108) || .05;
      scale.style.setProperty('--span',2*R*Math.sin(km/12742)+'px');
      scale.textContent=(terrain.loading()?'… ':'')+view.zoom.toLocaleString(language,{maximumFractionDigits:1})+'× · '+(km<1?Math.round(km*1000)+' m':km+' km');
    }
    if(details.open){
      $('liveDate').textContent=format($('liveTime').dateTime);
      $('liveSun').textContent=coords(sun);
      $('liveCentre').textContent=(view.zoom>=256?precise:coords)(view);
      const z=sample?sample.height:env.terrain.sample(view.lat,view.lon);
      $('seaDatum').hidden=!seaSource;
      $('seaDatum').textContent=seaSource ? text.water+' · '+(seaSource==='emodnet'?text.datumLat:text.datumNoaa) : '';
      $('liveHeightLabel').textContent=seabed?text.seabed:local?text.ground:sample?text.tileHeight:text.height;
      $('liveHeight').textContent=sample?(z===null?'—':'≈'+Math.round(z).toLocaleString(language).replace('-', '−')+' m')
        : z===null?text.polar:z.toLocaleString(language)+' m';
      const provider=source==='mapterhorn'?'Mapterhorn':'Mapzen';
      const spacing=sample?' · ≈'+Math.round(sample.step)+' m':'';
      $('liveRelief').textContent=!source ? 'ETOPO 2022'+(terrain.loading()?' …':'')
        : source==='noaa' ? 'NOAA · DEM'+spacing
        : source==='emodnet' ? 'EMODnet · ≈'+Math.round(sample.step)+' × 116 m'
        : local ? (source==='ign'?'IGN · MDT05':'OSM · '+text.sea)+spacing
        : provider+' · z'+sample.level+spacing;
      const hint=source==='mapterhorn' && sample.category>=2;
      $('fineNote').hidden=!hint;
    }
    if(!draw)return;
    if(!$('liveMessage').hidden)message('');
    draw(view,base,sun,field,moving,patch);
    showHint();
    names(view,radius(),sun,language);
    const step=contours(patch,view,base,sun,moving,$('contourToggle').checked,language);
    const {seaInterval,landInterval}=$('liveLines').dataset;
    const interval=m=>Number(m).toLocaleString(language)+' m';
    $('contourStep').textContent=seaInterval && landInterval && seaInterval!==landInterval ?
      text.land+' '+interval(landInterval)+' · '+text.water+' '+interval(seaInterval)
      : step?text.interval+' '+interval(step):'';
    Object.assign(canvas.dataset,{lat:view.lat,lon:view.lon,zoom:view.zoom,cloudWeight:field?weight:0,
      relief:source||'base',ocean:seaSource||'',terrainLevel:sample&&!seabed?sample.level??patch.z:'',
      terrainSpacing:sample?Math.round(sample.step):'',coverage:sample?.category??''});
  }

  function tick(){
    clearTimeout(timer);
    if(!visible())return;
    // Reread the wall clock on every tick. There is no elapsed-time simulation.
    const ms=Date.now(), iso=stamp(ms);
    $('liveTime').dateTime=iso;
    $('liveTime').textContent=iso.slice(11,19);
    $('liveTime').title=format(iso)+' UTC';
    sun=Model.dateOK(iso.slice(0,10)) ? Solar.at(ms) : null;
    if(!view)view=sun ? LiveEarth.opening(sun) : {lat:0,lon:0,zoom:1};
    if(sun && clouds)weather.tick(ms);
    else if(!sun)weather.pause();
    request();
    timer=setTimeout(tick,1000-ms%1000);
  }
  function sync(){
    if(!visible()){
      hideControls();
      clearTimeout(timer);
      gestures.cancel();
      cancelAnimationFrame(frame);
      frame=0;
      weather.pause();
      terrain.cancel();
      return;
    }
    tick();
    if(!draw&&!loading&&!loadFailed){
      loading=Promise.all([earthMaps(),imagePixels(ASSETS.relief)]).then(([maps,relief])=>{
        const map=LiveEarth.material(maps,relief);
        try{
          draw=LiveEarth.renderer(canvas,map,request);
        }catch(error){
          // A WebGL canvas cannot be reused as a 2D context. Bind the same
          // controls to a fresh canvas if a driver rejects this shader/atlas.
          console.warn('Using the software renderer',error);
          gestures.cancel();
          resize.unobserve(canvas);
          const fresh=canvas.cloneNode(false);
          canvas.replaceWith(fresh);
          canvas=fresh;
          gestures=bindCanvas();
          draw=LiveEarth.renderer(canvas,map,request,true);
        }
        request();
      }).catch(error=>{
        loading=null;
        decodedEarth=null;
        loadFailed=true;
        showControls();
        message(text.loadError);
        console.error(error);
      });
    }
  }

  $('liveRetry').onclick=()=>{
    if(!loadFailed||loading)return;
    loadFailed=false;
    message('');
    canvas.focus({preventScroll:true});
    hideControls();
    sync();
  };

  // The unfragmented URL always opens the clock-driven view. Research links
  // retain their own dates, including when returning from the live entrance.
  function route(){
    records.stop();
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    const bad=Links.isSun(location.hash)&&Links.parse(location.hash)===null;
    $('sunError').hidden=!bad;
    const target=LiveGestures.parseView(location.hash);
    if(target){gestures.cancel();view=target;}
    let live=!!target || bad || !location.hash || location.hash==='#live';
    if(!live){
      door.hidden=true;
      $('observatory').hidden=false;
      document.body.classList.remove('live');
      research ??= observatory(env);
      live=!research.open();
    }
    if(live)research?.pause();
    door.hidden=!live;
    $('observatory').hidden=live;
    document.body.classList.toggle('live',live);
    localize();
    document.querySelector('meta[name=theme-color]').content=live?'#222223':'#070c13';
    window.scrollTo(0,0);
    sync();
  }
  window.addEventListener('hashchange',route);
  window.addEventListener('languagechange',localize);
  window.addEventListener('pageshow',sync);
  document.addEventListener('visibilitychange',sync);
  route();
})();
