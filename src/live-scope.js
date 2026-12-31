// A telescope on a fixed observer. The camera keeps its sub-observer point
// and roll while a window moves inside the disc. See docs/scope.md.
(function(){
  'use strict';
  const rad=Math.PI/180, tau=2*Math.PI, maxZoom=3072;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const mercator=s=>.5-Math.atanh(s)/tau;

  // Window coordinates e run right and up on the screen, in globe radii
  // from the disc centre. The camera's own q are north-up. A positive roll
  // turns the picture anticlockwise, so north points to (-sin, cos).
  function frame(view){
    const cam=Projection.basis(view.lat,view.lon), a=(view.roll||0)*rad;
    const cr=Math.cos(a), sr=Math.sin(a), x=view.x||0, y=view.y||0;
    const qx=cr*x+sr*y, qy=cr*y-sr*x, qz=Math.sqrt(Math.max(0,1-qx*qx-qy*qy));
    const centre=cam.invert(qx,qy);
    return {cam,cr,sr,x,y,qx,qy,qz,centre,
      // Longitude and sine of latitude at the window centre, for the patch.
      lon:centre?centre.lon:view.lon, s:clamp(cam.c*qy+cam.s*qz,-1,1),
      invert:(ex,ey)=>cam.invert(cr*ex+sr*ey,cr*ey-sr*ex),
      project(p){
        const q=cam.project(p);
        return {x:cr*q.x-sr*q.y,y:sr*q.x+cr*q.y,z:q.z};
      }};
  }

  // Mercator footprint of the window for the tile plan. The outline of a
  // smooth window carries its extremes, unless it holds a pole. Where the
  // limb crosses the window, follow the limb too.
  function extent(f,width,height,R){
    if(!f.centre || !(R>0 && width>0 && height>0))return null;
    const hx=width/(2*R), hy=height/(2*R);
    for(const lat of [90,-90]){
      const p=f.project({lat,lon:0});
      if(p.z>=0 && Math.abs(p.x-f.x)<=hx && Math.abs(p.y-f.y)<=hy)return null;
    }
    let half=0, north=-1, south=1, limb=false;
    function add(p){
      if(!p){limb=true;return;}
      half=Math.max(half,Math.abs(Projection.wrap(p.lon-f.lon)));
      const s=Math.sin(p.lat*rad);
      north=Math.max(north,s);south=Math.min(south,s);
    }
    add(f.centre);
    for(let i=0;i<=64;i++){
      const t=i/32-1;
      add(f.invert(f.x+hx*t,f.y-hy));add(f.invert(f.x+hx*t,f.y+hy));
      add(f.invert(f.x-hx,f.y+hy*t));add(f.invert(f.x+hx,f.y+hy*t));
    }
    if(limb){
      // Only an arc of the limb lies within reach of the window corners.
      const r=Math.hypot(f.x,f.y), reach=Math.hypot(hx,hy), towards=Math.atan2(f.y,f.x);
      const span=r>1e-12 ? Math.acos(clamp((1+r*r-reach*reach)/(2*r),-1,1)) : Math.PI;
      for(let i=0;i<=512;i++){
        const a=towards+span*(i/256-1), ex=Math.cos(a)*(1-1e-12), ey=Math.sin(a)*(1-1e-12);
        if(Math.abs(ex-f.x)<=hx && Math.abs(ey-f.y)<=hy)add(f.invert(ex,ey));
      }
    }
    const top=mercator(Math.min(1,north)), bottom=mercator(Math.max(-1,south)), pad=.02*(bottom-top);
    return {half:1.02*half/360,top:clamp(top-pad,0,1),bottom:clamp(bottom+pad,0,1)};
  }

  // Keep the eyepiece on the disc. At 1× the whole Earth fills it.
  function limit(view,radius,width,height){
    const zoom=clamp(view.zoom,1,maxZoom);
    const reach=Math.max(0,1-Math.min(width,height)/(2*radius*zoom)), r=Math.hypot(view.x,view.y);
    const k=r>reach ? reach/r : 1;
    return {...view,zoom,x:view.x*k||0,y:view.y*k||0};
  }
  // Points are CSS pixels from the centre of the window, y positive up.
  function zoomAt(view,point,zoom,radius){
    const a=radius*view.zoom, b=radius*clamp(zoom,1,maxZoom);
    return {...view,zoom:clamp(zoom,1,maxZoom),x:view.x+point.x/a-point.x/b,y:view.y+point.y/a-point.y/b};
  }
  function drag(view,from,to,radius){
    const R=radius*view.zoom;
    return {...view,x:view.x-(to.x-from.x)/R,y:view.y-(to.y-from.y)/R};
  }

  // One finger moves the window, two fingers or a wheel change the
  // magnification about the pointed place. At 1× a page keeps its scroll.
  function attach(canvas,{getView,setView,radius,onTap}){
    const points=new Map(), distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    let last, scale, tap, previousTap, tapTimer, timer, moving=false;
    function forgetTap(){
      clearTimeout(tapTimer);
      tap=previousTap=null;
    }
    function position(e){
      const box=canvas.getBoundingClientRect();
      return {x:e.clientX-box.left-box.width/2,y:box.top+box.height/2-e.clientY};
    }
    function midpoint(){
      const [a,b]=points.values();
      return b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.max(12,distance(a,b))} : a;
    }
    function rebase(){
      last=midpoint();
      scale=last?.span ? getView().zoom/last.span : 0;
    }
    function finish(){
      clearTimeout(timer);
      if(moving){moving=false;setView(getView(),false);}
    }
    function cancel(){
      for(const id of points.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
      points.clear();
      forgetTap();
      last=null;
      finish();
    }
    function adjust(next){
      moving=true;
      setView(next,true);
      clearTimeout(timer);
      timer=setTimeout(finish,140);
    }
    function zoom(factor,point={x:0,y:0}){
      const view=getView(), base=radius();
      if(base>0)adjust(zoomAt(view,point,view.zoom*factor,base));
    }
    function down(e){
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      const p=position(e);
      points.set(e.pointerId,p);
      clearTimeout(tapTimer);
      if(points.size===1)tap={...p,time:e.timeStamp};
      else forgetTap();
      rebase();
    }
    function move(e){
      if(!points.has(e.pointerId))return;
      const p=position(e), base=radius();
      if(tap && distance(tap,p)<4)return;
      forgetTap();
      points.set(e.pointerId,p);
      const next=midpoint();
      if(base>0 && last){
        const moved=drag(getView(),last,next,base);
        adjust(scale && next.span ? zoomAt(moved,next,scale*next.span,base) : moved);
      }
      last=next;
    }
    function release(e){
      if(!points.delete(e.pointerId))return;
      rebase();
      if(points.size)return;
      finish();
      const p=position(e);
      if(e.type==='pointerup' && tap && e.timeStamp-tap.time<300 && distance(tap,p)<6){
        if(previousTap && tap.time-previousTap.time<320 && distance(previousTap,p)<26){
          zoom(2,p);
          finish();
          previousTap=null;
        }else{
          previousTap={...p,time:e.timeStamp};
          if(onTap)tapTimer=setTimeout(()=>{previousTap=null;onTap();},320);
        }
      }else previousTap=null;
      tap=null;
    }
    function wheel(e){
      // An unmodified wheel over the whole disc belongs to the page.
      if(!(e.ctrlKey||e.metaKey) && getView().zoom<=1)return;
      e.preventDefault();
      if(points.size)return;
      forgetTap();
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);
      zoom(Math.exp(clamp(-dy*(e.ctrlKey ? .01 : .002),-.7,.7)),position(e));
    }
    function key(e){
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      const view=getView(), base=radius();
      if(['Home','0','Escape'].includes(e.key)){
        if(view.zoom<=1 && e.key==='Escape')return;
        cancel();
        setView({...view,zoom:1,x:0,y:0},false);
      }else if(['+','=','-'].includes(e.key)){
        zoom(e.key==='-'?1/1.5:1.5);
        finish();
      }else if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){
        if(view.zoom<=1)return;
        cancel();
        const step=.25/view.zoom;
        setView({...view,x:view.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),
          y:view.y+(e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0)},false);
      }else return;
      e.preventDefault();
    }
    const release3=['pointerup','pointercancel','lostpointercapture'];
    canvas.addEventListener('pointerdown',down);
    canvas.addEventListener('pointermove',move);
    for(const name of release3)canvas.addEventListener(name,release);
    canvas.addEventListener('wheel',wheel,{passive:false});
    canvas.addEventListener('keydown',key);
    return {zoom,cancel,detach(){
      cancel();
      canvas.removeEventListener('pointerdown',down);
      canvas.removeEventListener('pointermove',move);
      for(const name of release3)canvas.removeEventListener(name,release);
      canvas.removeEventListener('wheel',wheel);
      canvas.removeEventListener('keydown',key);
    }};
  }

  // The host supplies the observer, the Sun and any cloud image. All
  // surface detail comes from the Earth Twin layers.
  async function create(host,{load,radius,onchange,onTap,software=false,contours=true,language='en',label}={}){
    if(!host || !load)throw TypeError('A host element and loaders are required');
    const base=radius || (()=>Math.min(host.clientWidth,host.clientHeight)/2);
    const layer=(tag,z)=>{
      const el=document.createElement(tag);
      Object.assign(el.style,{position:'absolute',inset:'0',width:'100%',height:'100%',display:'block',zIndex:z});
      return el;
    };
    let canvas=layer('canvas',0);
    const lines=layer('canvas',1);
    lines.style.pointerEvents='none';
    lines.hidden=true;
    lines.setAttribute('aria-hidden','true');
    const [day,night,relief]=await load.maps();
    const map=LiveEarth.material([day,night],relief);
    const index=LiveTiles.coverage(await load.coverage());
    // The half-degree grid only schedules the depth requests. Fetch it on
    // the first close view. Without it the land tiles still load.
    let coarse, coarsePending;
    const ocean=LiveOcean.create({sample:(lat,lon)=>coarse ? coarse.sample(lat,lon) : NaN});
    let observer, sun, clouds=null, view={zoom:1,x:0,y:0}, moving=false, frameId=0, gone=false, signature='', last=null;
    let draw, gestures;
    const request=()=>{
      if(!frameId && !gone)frameId=requestAnimationFrame(paint);
    };
    const terrain=LiveTerrain.create(request,undefined,undefined,index,ocean);
    const isolines=LiveContours.create(lines);
    function bind(){
      canvas.tabIndex=0;
      canvas.setAttribute('role','img');
      if(label)canvas.setAttribute('aria-label',label);
      gestures=attach(canvas,{getView:()=>view,setView,radius:base,onTap});
    }
    function setView(next,inMotion){
      view=limit(next,base(),host.clientWidth,host.clientHeight);
      moving=!!inMotion;
      canvas.style.touchAction=view.zoom>1?'none':'pan-y';
      request();
    }
    try{
      draw=LiveEarth.renderer(canvas,map,request,software);
    }catch(error){
      // A canvas that failed in WebGL cannot return to 2D. Use a fresh one.
      console.warn('Using the software renderer',error);
      canvas=layer('canvas',0);
      draw=LiveEarth.renderer(canvas,map,request,true);
    }
    bind();
    canvas.style.touchAction='pan-y';
    if(getComputedStyle(host).position==='static')host.style.position='relative';
    host.append(canvas,lines);
    const resize=new ResizeObserver(()=>setView(view,false));
    resize.observe(host);

    function paint(){
      frameId=0;
      if(gone || !observer || !sun)return;
      const w=host.clientWidth, h=host.clientHeight, R=base();
      if(!(w>0 && h>0 && R>0))return;
      const {zoom,x,y}=view, camera={lat:observer.lat,lon:observer.lon,roll:observer.roll||0,zoom,x,y};
      const f=frame(camera), centre=f.centre;
      let patch=null, local=null;
      if(zoom>=4 && centre && !coarse && !coarsePending){
        coarsePending=load.coarse().then(data=>{coarse=Terrain.create(data);})
          .catch(()=>{coarse={sample:()=>NaN};}).then(request);
      }
      if(zoom>=4 && centre && coarse){
        const footprint=extent(f,w,h,R*zoom);
        if(footprint)local={lat:centre.lat,lon:centre.lon,zoom,extent:footprint};
      }
      if(local)patch=terrain.update(local,R,w,h,moving);
      else terrain.update({lat:0,lon:0,zoom:1},R,w,h,moving);
      const scoped={...camera,scope:f};
      draw(scoped,R,sun,clouds,moving,patch);
      const step=isolines(patch,scoped,R,sun,moving,contours,language);
      const sample=zoom>4 && patch && local ? LiveTerrain.inspect(patch,local,index) : null;
      const sea=patch?.ocean?.source||'';
      const sources=['etopo'];
      if(patch && zoom>4){
        if(patch.levels.size)sources.push('mapterhorn');
        if(patch.levels.size<patch.tiles.length && patch.grid)sources.push('mapzen');
        if(patch.outline)sources.push('land');
        if(sea)sources.push(sea);
      }
      const {seaInterval,landInterval}=lines.dataset;
      last={zoom,x,y,centre:centre&&{lat:centre.lat,lon:centre.lon},
        // Cosine of the angle between the line of sight and the local
        // vertical at the centre. Ground detail shrinks with it.
        obliquity:f.qz,loading:terrain.loading()||!!(zoom>=4 && !coarse),sources,
        relief:sample ? {source:sample.source,level:sample.level??null,spacing:Math.round(sample.step),
          height:sample.height===null||sample.height===undefined?null:Math.round(sample.height)} : null,
        clouds:clouds ? LiveEarth.cloudWeight(zoom) : 0,
        contours:step ? {land:Number(landInterval)||null,sea:Number(seaInterval)||null,step} : null};
      const key=JSON.stringify(last);
      if(key!==signature){
        signature=key;
        Object.assign(canvas.dataset,{zoom,x,y,relief:sample?.source||'base',ocean:sea,sources:sources.join(' ')});
        onchange?.(last);
      }
    }

    return {
      interface:1,
      set(next){
        if(next.observer)observer=next.observer;
        if(next.sun)sun=next.sun;
        if('clouds' in next)clouds=next.clouds||null;
        if('contours' in next)contours=!!next.contours;
        if(next.language)language=next.language;
        request();
      },
      state:()=>last,
      view:()=>({...view}),
      zoom(factor){
        gestures.zoom(factor);
      },
      reset(){
        gestures.cancel();
        setView({zoom:1,x:0,y:0},false);
      },
      look(next){
        gestures.cancel();
        setView({...view,...next},false);
      },
      destroy(){
        gone=true;
        cancelAnimationFrame(frameId);
        resize.disconnect();
        gestures.detach();
        terrain.cancel();
        canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
        canvas.remove();
        lines.remove();
      }
    };
  }

  // Credits a host must show while the named source is on screen.
  const credits={
    etopo:{label:'NOAA ETOPO 2022',href:'https://doi.org/10.25921/fd45-gt74'},
    mapterhorn:{label:'© Mapterhorn',href:'https://mapterhorn.com/attribution/'},
    mapzen:{label:'Mapzen Terrain Tiles',href:'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'},
    land:{label:'Natural Earth · World Atlas',href:'https://github.com/topojson/world-atlas'},
    noaa:{label:'NOAA NCEI DEM Global Mosaic',href:'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer'},
    emodnet:{label:'EMODnet Bathymetry 2024',href:'https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1'}
  };
  globalThis.LiveScope={frame,extent,limit,zoomAt,drag,attach,create,credits,maxZoom};
  if(typeof module!=='undefined')module.exports=globalThis.LiveScope;
})();
