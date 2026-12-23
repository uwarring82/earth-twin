'use strict';
// A single, lazily allocated context serves all the inspection views.
// Static geometry renders on demand. Only the sea has a clock.
const nemoScene=(()=>{
  let T,renderer,canvas,failed=false,retire=()=>{},refresh=()=>{};
  function start(stage,kind,options){
    retire();
    if(failed)return null;
    if(!renderer){
      try{
        T=nemoThree();canvas=document.createElement('canvas');
        renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
        canvas.addEventListener('webglcontextlost',e=>{
          e.preventDefault();failed=true;const rerender=refresh;retire();rerender();
        });
      }catch{failed=true;return null;}
    }
    const sea=kind==='horizon',map=kind==='relief';
    const ocean=sea?nemoOcean(T):null;
    const scene=sea?ocean.scene:new T.Scene();
    const camera=sea?ocean.camera:new T.PerspectiveCamera(33,1,.05,1800);
    const terrain=map?nemoRelief(T,options.grid,options.pick,options.depthScale):null;
    let group,extent,anchor,hotspot;
    const project=new T.Vector3();
    function positionLink(w,h){
      if(!hotspot)return;
      // Inspection links overlay the display, never the georeferenced map.
      project.copy(anchor).applyMatrix4(group.matrixWorld).project(camera);
      const left=w*(1+project.x)/2,top=canvas.offsetTop+h*(1-project.y)/2;
      const outside=left<12||left>w-12||top<44||top>stage.clientHeight-58;
      const behind=kind==='atv' && Math.cos(x)*Math.cos(y)<.22;
      hotspot.hidden=outside||behind;
      const compact=kind==='atv'&&w<480;
      hotspot.firstChild.textContent=compact?'Photo →':options.tag+' →';
      hotspot.classList.toggle('toLeft',left>w-(compact?112:154));
      hotspot.style.left=left+'px';hotspot.style.top=top+'px';
    }
    if(!sea){
      group=new T.Group();
      if(map){
        group.add(terrain.object);
        extent=210;
      }else{
        const model=nemoHardware(T,kind),box=new T.Box3().setFromObject(model);
        model.position.sub(box.getCenter(new T.Vector3()));
        group.add(model);
        anchor=(kind==='float'?new T.Vector3(.13,3.8,.12):new T.Vector3(0,0,5.3)).add(model.position);
        hotspot=document.createElement('button');hotspot.className='nmSpot';hotspot.hidden=true;
        const caption=document.createElement('span');hotspot.setAttribute('aria-label',options.tag);
        hotspot.append(caption);hotspot.onclick=options.open;stage.append(hotspot);
        extent=box.getSize(new T.Vector3());
      }
      const sky=new T.HemisphereLight(0xfffaff,0x40516c,1.65);
      const key=new T.DirectionalLight(0xfff1d9,2.4),fill=new T.DirectionalLight(0x9fe5ff,1.6);
      key.position.set(-3,5,4);fill.position.set(1,1,-3);
      scene.add(group,sky,key,fill);
    }
    const abort=new AbortController(),listen=(el,name,fn,opts={})=>
      el.addEventListener(name,fn,{...opts,signal:abort.signal});
    canvas.className='nmCanvas';canvas.tabIndex=0;
    canvas.setAttribute('aria-label',options.label);
    stage.prepend(canvas);
    let elapsed=2,playing=sea&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    let x,y,scale,request=0,stamp=0,dead=false;
    const clamp=T.MathUtils.clamp;
    function frame(ms){
      request=0;
      if(dead||document.hidden)return;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w<1||h<1)return;
      const d=Math.min(devicePixelRatio,2,Math.sqrt((sea?880000:1900000)/(w*h)));
      const rw=Math.round(w*d),rh=Math.round(h*d);
      if(rw!==canvas.width||rh!==canvas.height)renderer.setSize(rw,rh,false);
      if(sea){
        if(playing){
          if(stamp>0&&ms-stamp<41){draw();return;}
          if(stamp)elapsed+=Math.min(.2,(ms-stamp)/1000);
          stamp=ms;draw();
        }
        ocean.paint(renderer,w,h,options.heading,options.sun,elapsed);
        return;
      }
      const aspect=w/h;
      const size=map?Math.max(156,extent/aspect):Math.max(extent.y,extent.x/aspect);
      camera.position.z=size/(2*Math.tan(camera.fov*Math.PI/360)*.78*scale)+(map?46:extent.z*.36);
      camera.aspect=aspect;camera.updateProjectionMatrix();
      group.rotation.set(x,y,0,'XYZ');
      renderer.render(scene,camera);
      positionLink(w,h);
    }
    function draw(){if(!dead&&!request)request=requestAnimationFrame(frame);}
    function reset(){
      x=map ? .72 : kind==='float' ? .15 : -.25;
      y=map?-.38:kind==='float'?0:.62;
      scale=1;draw();
    }
    function move(dx,dy,ratio=1){
      if(sea)options.turn(dx);
      else {
        x=clamp(x+dy,map ? .18 : -1.52,1.55);
        y+=dx;scale=clamp(scale*ratio,.65,map?2.45:3.3);
      }
      draw();
    }
    const observer=new ResizeObserver(draw);observer.observe(stage);
    listen(document,'visibilitychange',()=>{stamp=0;draw();});
    const pointers=new Map();
    let startPoint=null,gap=0;
    const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
    listen(canvas,'pointerdown',e=>{
      if(e.button!==0)return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      startPoint=pointers.size===1?[e.clientX,e.clientY]:null;
      if(pointers.size===2)gap=distance();
    });
    listen(canvas,'pointermove',e=>{
      const p=pointers.get(e.pointerId);if(!p)return;
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      p.x=e.clientX;p.y=e.clientY;
      if(startPoint&&Math.hypot(p.x-startPoint[0],p.y-startPoint[1])>5)startPoint=null;
      if(pointers.size===1)move(sea?-dx/stage.clientHeight:dx*.011,dy*.009);
      else if(!sea&&pointers.size===2){
        const next=distance();if(gap>0&&next>0)move(0,0,next/gap);gap=next;
      }
    });
    function release(e){
      if(startPoint&&map&&e.type==='pointerup'){
        const r=canvas.getBoundingClientRect(),ray=new T.Raycaster();
        ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera);
        terrain.pick(ray);draw();
      }
      startPoint=null;pointers.delete(e.pointerId);
    }
    for(const name of ['pointerup','lostpointercapture','pointercancel'])listen(canvas,name,release);
    if(!sea)listen(canvas,'wheel',e=>{
      e.preventDefault();move(0,0,Math.exp(-clamp(e.deltaY,-150,150)*.002));
    },{passive:false});
    listen(canvas,'keydown',e=>{
      const cmd={ArrowLeft:[-.16,0],ArrowRight:[.16,0],ArrowUp:[0,.13],ArrowDown:[0,-.13],
        '+':[0,0,1.22],'=':[0,0,1.22],'-':[0,0,.82]}[e.key];
      if(cmd){e.preventDefault();move(...cmd);}
      if(e.key==='Home')sea?options.faceSun():reset();
    });
    if(!sea){
      const controls=document.createElement('div');controls.className='nmTools';
      for(const [text,title,action] of [
        ['↶','Turn left',()=>move(-.30,0)],['↷','Turn right',()=>move(.30,0)],
        ['−','Zoom out',()=>move(0,0,1/1.26)],['+','Zoom in',()=>move(0,0,1.26)],
        ['Reset','Reset view',reset]]){
        const b=document.createElement('button');b.textContent=text;b.title=title;
        b.setAttribute('aria-label',title);b.onclick=action;controls.append(b);
      }
      stage.append(controls);
    }
    reset();
    refresh=options.fallback;
    retire=()=>{
      if(dead)return;
      dead=true;abort.abort();observer.disconnect();cancelAnimationFrame(request);
      scene.traverse(m=>{m.geometry?.dispose();m.material?.map?.dispose();m.material?.dispose();});
      canvas.remove();refresh=()=>{};
    };
    return {terrain,draw,playing:()=>playing,toggle(){playing=!playing;stamp=0;draw();},stop:retire};
  }
  return start;
})();
