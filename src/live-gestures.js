// North-up orthographic camera. Distances are CSS pixels, y positive up.
(function(){
  'use strict';
  const rad=Math.PI/180, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const maxZoom=3072;
  const magnify=n=>clamp(n,1,maxZoom);
  function parseView(hash){
    if(!/^#live\/-?\d+(?:\.\d+)?\/-?\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/.test(hash))return null;
    const [,lat,lon,zoom]=hash.split('/').map(Number);
    if(Math.abs(lat)>90 || Math.abs(lon)>180 || zoom<1 || zoom>maxZoom)return null;
    return {lat,lon:Projection.wrap(lon),zoom};
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

  function move(view,from,to,zoom,radius){
    const r=radius*view.zoom, R=radius*zoom;
    const u=from.x/r, v=from.y/r, x=to.x/R, y=to.y/R;
    const anchor=Projection.basis(view.lat,view.lon).invert(u,v);
    // Outside the disk, or if a north-up solution is impossible, continue
    // panning by relative displacement. Pinching empty space zooms centrally.
    let north=(from.y-to.y)/R, east=(from.x-to.x)/R;
    if(anchor && x*x+y*y<=1){
      // Invert the projection for the new camera, keeping the same geographic
      // point under the moving fingertip or pinch midpoint. There are two
      // longitude branches for points seen over a pole. Keep the current one.
      const a=anchor.lat*rad, c=Math.cos(a);
      if(Math.abs(x)<c && c>1e-8){
        const h=Math.asin(x/c);
        const delta=Math.cos((anchor.lon-view.lon)*rad)<0 ? Math.PI-h : h;
        const z=Math.sqrt(Math.max(0,1-x*x-y*y));
        const lat=Math.atan2(Math.sin(a),c*Math.cos(delta))-Math.atan2(y,z);
        const dLat=Projection.wrap(lat/rad-view.lat)*rad;
        const dLon=Projection.wrap(anchor.lon-delta/rad-view.lon)*rad;
        // Limit the singular angular gain at a pole or the limb.
        const limit=5*Math.hypot(x-u,y-v);
        if(Math.hypot(dLat,dLon)<=limit){north=dLat; east=dLon;}
      }
    }
    return {lat:clamp(view.lat+north/rad,-90,90),lon:Projection.wrap(view.lon+east/rad),zoom};
  }

  function attach(canvas,{getView,setView,radius,reset,onTap}){
    const points=new Map();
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
      for(const id of points.keys()){
        if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
      }
      points.clear();
      forgetTap();
      last=null;
      finish();
    }
    function adjust(from,to,zoom){
      const base=radius();
      if(!(base>0))return;
      moving=true;
      setView(move(getView(),from,to,zoom,base),true);
      clearTimeout(timer);
      timer=setTimeout(finish,140);
    }
    function zoom(factor){
      cancel();
      const view=getView();
      setView({...view,zoom:magnify(view.zoom*factor)},false);
    }
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      const p=position(e);
      points.set(e.pointerId,p);
      // A second contact can be a pinch or a double tap. Never flash
      // controls while zooming, including when a second finger lands late.
      clearTimeout(tapTimer);
      if(points.size===1)tap={...p,time:e.timeStamp};
      else forgetTap();
      rebase();
    });
    canvas.addEventListener('pointermove',e=>{
      if(!points.has(e.pointerId))return;
      const p=position(e);
      if(tap && distance(tap,p)<4)return;
      forgetTap();
      points.set(e.pointerId,p);
      const next=midpoint();
      adjust(last,next,scale ? magnify(scale*next.span) : getView().zoom);
      last=next;
    });
    function release(e){
      if(!points.delete(e.pointerId))return;
      // A remaining finger now owns a fresh anchor, never the old midpoint.
      rebase();
      if(points.size)return;
      finish();
      const p=position(e);
      if(e.type==='pointerup' && tap && e.timeStamp-tap.time<300 && distance(tap,p)<6){
        if(previousTap && tap.time-previousTap.time<320 && distance(previousTap,p)<26){
          adjust(p,p,magnify(getView().zoom*2));
          finish();
          previousTap=null;
        }else{
          previousTap={...p,time:e.timeStamp};
          if(onTap)tapTimer=setTimeout(()=>{previousTap=null;onTap();},320);
        }
      }else previousTap=null;
      tap=null;
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,release);
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      if(points.size)return;
      forgetTap();
      const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);
      const factor=Math.exp(clamp(-dy*(e.ctrlKey ? .01 : .002),-.7,.7));
      const p=position(e);
      adjust(p,p,magnify(getView().zoom*factor));
    },{passive:false});
    canvas.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.key==='Home'){cancel();reset();}
      else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?1/1.5:1.5);
      else if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){
        cancel();
        const view=getView(), step=10/view.zoom;
        const dLat=e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0;
        const dLon=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0;
        setView({...view,lat:clamp(view.lat+dLat,-90,90),lon:Projection.wrap(view.lon+dLon)},false);
      }else return;
      e.preventDefault();
    });
    return {zoom,cancel};
  }
  globalThis.LiveGestures={attach,maxZoom,parseView};
  if(typeof module!=='undefined')module.exports=globalThis.LiveGestures;
})();
