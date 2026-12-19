'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const env=Environment.create(EVIDENCE);
  const door=$('entrance'), details=$('liveDetails');
  let canvas=$('earthNow');
  const weather=LiveWeather.create(request);
  const names=LiveLabels.create($('reliefNames'));
  let hideTimer;
  function hideControls(){
    clearTimeout(hideTimer);
    door.classList.remove('controls-visible');
  }
  function showControls(){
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
  const coords=p=>Math.abs(p.lat).toFixed(2)+'°'+(p.lat<0?'S':'N')+' · '+
    Math.abs(p.lon).toFixed(2)+'°'+(p.lon<0?'W':'E');
  const radius=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    return Math.min(.473*w,w<700 && w<h ? Math.max(h*.31,h/2-78) : h*.45);
  };
  let view, sun, draw, loading, research, timer, frame, moving=false, clouds=true;
  const visible=()=>!door.hidden && !document.hidden;

  function request(){
    if(!frame && visible())frame=requestAnimationFrame(paint);
  }
  function message(text){
    $('liveMessage').hidden=!text;
    $('liveMessage').textContent=text;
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
    const key=[field?.time,weather.status(),below,clouds].join('/');
    if(key===cloudKey)return;
    cloudKey=key;
    const time=field ? stamp(field.time) : '';
    const checking=weather.status()==='checking';
    const note=!clouds ? 'Satellite clouds are switched off.' :
      !field ? (checking?'Checking for a recent infrared image…':'No recent image available. The globe shows the surface only.') :
      'Infrared composite from '+format(time)+' UTC.'+(weather.status()==='retained'?' Refresh failed.':'')+
      (below?' Zoom out to see the clouds.':'');
    $('cloudNote').textContent=note;
    $('cloudCredit').hidden=!field;
    $('cloudCredit').textContent=field ? 'Contains modified EUMETSAT data '+time.slice(0,4)+'.' : '';
    if(below)$('liveCloud').removeAttribute('aria-pressed');
    else $('liveCloud').setAttribute('aria-pressed',String(clouds));
    $('liveCloud').title=below?'Zoom out to satellite clouds':note+' '+(clouds?'Hide':'Show')+' satellite clouds';
    $('liveCloud').setAttribute('aria-label',below?'Zoom out to satellite clouds':'Satellite clouds');
    $('cloudIcon').setAttribute('href',below?'#ridge':'#cloud');
    $('cloudSlash').style.display=clouds || below ? 'none' : '';
    $('cloudGap').style.display=clouds && !below && !field && !checking ? '' : 'none';
    $('cloudStamp').textContent=!clouds?'Off':below?'Surface':field?time.slice(11,16)+' UTC':checking?'…':'Unavailable';
  }

  function paint(){
    frame=0;
    if(!visible())return;
    $('liveCloud').disabled=!sun;
    if(!sun){
      names(view,radius(),null);
      showControls();
      updateCloud(null,1);
      $('liveDate').textContent=format($('liveTime').dateTime);
      for(const id of ['liveSun','liveCentre','liveHeight'])$(id).textContent='—';
      message('Solar geometry is available for 2000–2030 UTC. Check your device clock.');
      return;
    }
    const field=clouds ? weather.get() : null, weight=LiveEarth.cloudWeight(view.zoom);
    door.classList.toggle('zoomed',view.zoom>1.08);
    $('liveIn').disabled=view.zoom>=LiveGestures.maxZoom;
    $('liveOut').disabled=view.zoom<=1;
    updateCloud(field,weight);
    if(details.open){
      $('liveDate').textContent=format($('liveTime').dateTime);
      $('liveSun').textContent=coords(sun);
      $('liveCentre').textContent=coords(view);
      const z=env.terrain.sample(view.lat,view.lon);
      $('liveHeight').textContent=z===null?'No polar sample':z.toLocaleString('en-GB')+' m';
    }
    if(!draw)return;
    if(!$('liveMessage').hidden)message('');
    draw(view,radius(),sun,field,moving);
    names(view,radius(),sun);
    Object.assign(canvas.dataset,{lat:view.lat,lon:view.lon,zoom:view.zoom,cloudWeight:field?weight:0});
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
      return;
    }
    tick();
    if(!draw&&!loading){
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
        showControls();
        message('The globe could not load. The research explorer is still available.');
        console.error(error);
      });
    }
  }

  // The unfragmented URL always opens the clock-driven view. Research links
  // retain their own dates, including when returning from the live entrance.
  function route(){
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());
    let live=!location.hash || location.hash==='#live';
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
    document.querySelector('meta[name=theme-color]').content=live?'#222223':'#070c13';
    window.scrollTo(0,0);
    sync();
  }
  window.addEventListener('hashchange',route);
  window.addEventListener('pageshow',sync);
  document.addEventListener('visibilitychange',sync);
  route();
})();
