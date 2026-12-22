'use strict';
// Decode once for both the live entrance and the research views. Only the
// red channel of the second image carries night-light information.
let decodedEarth;
async function imagePixels(url){
  const img=new Image(); img.src=url; await img.decode();
  const back=document.createElement('canvas'), w=back.width=img.width, h=back.height=img.height;
  const c=back.getContext('2d'); c.drawImage(img,0,0);
  const bytes=c.getImageData(0,0,w,h).data;
  back.width=back.height=0;
  return {w,h,bytes};
}
function earthMaps(){
  return decodedEarth ??= Promise.all([imagePixels(ASSETS.day), imagePixels(ASSETS.night)]).catch(error=>{
    decodedEarth=null;
    throw error;
  });
}
// Canvas 2D reference renderer. A camera change resamples the maps, while a
// clock change needs just a dot product and lookup per visible pixel.
function globeView(el, onPick, env) {
  let mode="solar",contour=true,shade=true,guides=[];
  const canvas=el.querySelector('canvas'), name=document.getElementById('marker'),
    zenith=document.getElementById('zenith'),ctx=canvas.getContext('2d',{alpha:true});
  let maps=null, cache, sun, site, lat=19, lon=-66, zoom=1, grid=false, lights=true, showSun=true;
  let frame=0, timer=0, width,height,radius, camera, scale=1, drag=null;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  if(ctx) earthMaps().then(data=>{
    maps=data; el.classList.add('loaded'); request(true);
  }).catch(unavailable);
  else unavailable();
  function unavailable(){document.getElementById('loading').textContent='Map unavailable. Select a location in the panel to use the model.';}
  function request(resample=false){
    if(resample) cache=null;
    if(!frame)frame=requestAnimationFrame(draw);
  }
  function sample(){
    width=el.clientWidth; height=el.clientHeight;
    if(!width || !height)return;
    const small=width<620;
    radius=Math.min(width*(small ? .435 : .407),height*(small ? .44 : .438))*zoom;
    camera=Projection.basis(lat,lon);
    scale=Math.min(devicePixelRatio||1.25, (drag?530:1170)/Math.min(width,height));
    const W=canvas.width=Math.floor(width*scale),H=canvas.height=Math.floor(height*scale);
    const R=radius*scale;
    const buf=ctx.createImageData(W,H),pix=buf.data;
    const [day,night]=maps;
    const N=W*H, surface=new Uint8Array(N*4), zs=new Float32Array(N);
    const spans=[],angles=new Float32Array(W);
    for(let i=0;i<W;i++)angles[i]=(i+.5-W/2)/R;
    for(let j=0;j<H;j++){
      const y=(H/2-j-.5)/R, half=Math.sqrt(Math.max(0,1-y*y))*R;
      const a=Math.max(0,Math.ceil(W/2-half-.5)),b=Math.min(W,Math.ceil(W/2+half-.5));
      spans.push([a,b,y]);
      for(let i=a;i<b;i++){
        const x=angles[i], z=Math.sqrt(Math.max(0,1-y*y-x*x)), k=j*W+i, p=k*4;
        zs[k]=z;
        const u=(1.5+lon/360+Math.atan2(x,camera.c*z-camera.s*y)/(Math.PI*2))%1;
        const v=0.5-Math.asin(clamp(camera.c*y+camera.s*z,-1,1))/Math.PI;
        const idx=4*((u*day.w|0)+Math.min(day.h-1,v*day.h|0)*day.w);
        surface[p]=day.bytes[idx];surface[p+1]=day.bytes[idx+1];surface[p+2]=day.bytes[idx+2];
        surface[p+3]=night.bytes[idx];pix[p+3]=255;
        if(env.staticMode(mode)){
          const lat=90-180*v,longitude=360*u-180;
          Environment.paint(mode,env,lat,longitude,surface,p,i,j,shade);
          if(mode==='clouds'){
            const h=env.terrain.smooth(lat,longitude);
            surface[p+3]=h===null?0:h>=0?2:1;
          }
        }
      }
    }
    cache={W,H,buf,pix,surface,zs,angles,spans};
  }
  function draw(){
    frame=0;if(!maps||!sun)return;
    if(!cache)sample(); if(!cache)return;
    const {W,H,buf,pix,surface,zs,angles,spans}=cache;
    const light=camera.project(sun),fixed=env.staticMode(mode);
    const halfLength=Math.sqrt(2+2*light.z);
    for(let j=0;j<H;j++){
      const [a,b,y]=spans[j],yl=y*light.y;
      for(let i=a;i<b;i++){
        const k=j*W+i,p=k*4,z=zs[k],mu=angles[i]*light.x+yl+z*light.z;
        if(fixed){
          // One-pixel zero contour is a separate, optional map guide.
          const c=surface[p+3],left=i>0?surface[p-1]:0,above=j>0?surface[p-4*W+3]:0;
          const guide=mode==='clouds'&&contour&&c&&((left&&left!==c)||(above&&above!==c));
          const gain=guide ? .60 : 1;
          pix[p]=surface[p]*gain;
          pix[p+1]=surface[p+1]*gain;
          pix[p+2]=surface[p+2]*gain;
          continue;
        }
        const t=clamp(0.5+mu*5.5,0,1), day=t*t*(3-2*t);
        const lum=day*(.54+.62*Math.sqrt(Math.max(0,mu)));
        const glow=lights?Math.max(0,surface[p+3]-13)*(1-day):0;
        const rim=1-z, haze=rim*rim*rim*(.25+.75*day),
          air=haze*(.32+.68*rim*rim*rim);
        const r=surface[p],g=surface[p+1],b0=surface[p+2];
        const ocean=b0>g*1.25 && b0>r*1.5;
        // Illustrative water highlight from the Sun/view bisector. The
        // colour heuristic has no role in the solar or station calculations.
        const h=ocean&&mu>0&&halfLength>0?clamp((mu+z)/halfLength,0,1):0;
        const h4=h*h*h*h,h16=h4*h4*h4*h4,h64=h16*h16*h16*h16;
        const gloss=day*h64*(32+58*h64*h64);
        const intensity=lum*(ocean ? .64 : 1);
        pix[p]=4+r*(intensity+.065)+glow*1.22+air*66+gloss*.88;
        pix[p+1]=10+g*(intensity+.105)+glow*.82+air*161+day*(ocean?12:0)+gloss;
        pix[p+2]=21+b0*(intensity*.89+.135)+glow*.37+air*236+day*(ocean?14:0)+gloss;
      }
    }
    ctx.putImageData(buf,0,0);
    ctx.save();ctx.scale(scale,scale);ctx.translate(width/2,height/2);
    ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);
    ctx.strokeStyle='rgba(134,206,255,.62)';ctx.lineWidth=1.2;
    ctx.shadowColor='#4399ff';ctx.shadowBlur=12*scale;ctx.stroke();ctx.shadowBlur=0;
    ctx.clip();if(grid)drawGrid();drawGuides();ctx.restore();
    showMarker(name,site,true); showMarker(zenith,sun,showSun&&!fixed);
    el.style.setProperty('--diameter',radius*2+'px');
    el.style.setProperty('--shine',(fixed ? .2 : .3+light.z*.15).toFixed(2));
  }
  function showMarker(node,point,visible){
    const a=camera.project(point),x=width/2+a.x*radius,y=height/2-a.y*radius;
    node.hidden=!(visible&&a.z>0&&x>6&&y>6&&x<width-6&&y<height-6);
    node.style.left=x+'px';node.style.top=y+'px';
    node.classList.toggle('flip',x>width-138);node.classList.toggle('low',y<60);
  }

  // Spherical interpolation is an illustrative great-circle guide, not the
  // WGS 84 distance calculation used by the place record.
  function drawGuides(){
    if(!site)return;
    const rad=Math.PI/180;
    const vector=p=>[Math.cos(p.lat*rad)*Math.cos(p.lon*rad),Math.cos(p.lat*rad)*Math.sin(p.lon*rad),Math.sin(p.lat*rad)];
    const a=vector(site);
    ctx.strokeStyle='#ffc369';ctx.fillStyle='#ffc369';ctx.lineWidth=1.5;
    ctx.setLineDash([5,4]);
    for(const coast of guides){
      const b=vector(coast),angle=Math.acos(Math.max(-1,Math.min(1,a.reduce((s,v,i)=>s+v*b[i],0))));
      ctx.beginPath();let visible=false;
      for(let i=0;i<=80;i++){
        const t=i/80,u=Math.sin((1-t)*angle)/Math.sin(angle),v=Math.sin(t*angle)/Math.sin(angle);
        const q=a.map((x,j)=>u*x+v*b[j]);
        const p=camera.project({lat:Math.atan2(q[2],Math.hypot(q[0],q[1]))/rad,lon:Math.atan2(q[1],q[0])/rad});
        if(p.z>0){if(visible)ctx.lineTo(p.x*radius,-p.y*radius);else ctx.moveTo(p.x*radius,-p.y*radius);}
        visible=p.z>0;
      }
      ctx.stroke();
      const p=camera.project(coast);
      if(p.z>0){
        ctx.beginPath();ctx.arc(p.x*radius,-p.y*radius,3,0,Math.PI*2);ctx.fill();
        // Western labels run leftwards and eastern ones rightwards, so the two island names stay apart.
        const west=coast.lon<site.lon;
        ctx.font='12px sans-serif';ctx.textAlign=west?'right':'left';
        ctx.fillText(coast.name.split(',')[0],p.x*radius+(west?-6:6),-p.y*radius-9,radius);
      }
    }
    ctx.setLineDash([]);
  }

  function drawGrid(){
    ctx.lineWidth=.85;ctx.strokeStyle='rgba(212,237,255,.25)';
    function line(make,low,hi){
      ctx.beginPath();let last=false;
      for(let j=low;j<=hi;j++){
        const p=camera.project(make(j));
        if(p.z>0){
          if(last)ctx.lineTo(p.x*radius,-p.y*radius);else ctx.moveTo(p.x*radius,-p.y*radius);
        }
        last=p.z>0;
      }
      ctx.stroke();
    }
    for(let i=-180;i<180;i+=15)line(lat=>({lat,lon:i}),-90,90);
    for(let i=-75;i<=75;i+=15)line(lon=>({lat:i,lon}),-180,180);
  }
  function focus(p,overview=false){
    lat=overview?19:p.lat;lon=overview?-66:p.lon;zoom=1;syncZoom();request(true);
  }
  function syncZoom(){
    document.getElementById('plus').disabled=zoom>=3;
    document.getElementById('minus').disabled=zoom<=.7;
  }
  function changeZoom(factor){zoom=clamp(zoom*factor,.7,3);syncZoom();request(true);}
  canvas.onpointerdown=e=>{
    if(!maps||!camera||!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,lat,lon,moved:false};canvas.classList.add('grabbing');
  };
  canvas.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<5)return;
    drag.moved=true;
    lat=clamp(drag.lat+dy/radius*65,-90,90);
    lon=Projection.wrap(drag.lon-dx/radius*65); request(true);
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{if(drag){drag=null;request(true);}canvas.classList.remove('grabbing');};
  canvas.onpointerup=e=>{
    if(!drag||!e.isPrimary)return;
    if(!drag.moved){
      const rect=canvas.getBoundingClientRect();
      const p=camera.invert((e.clientX-rect.left-width/2)/radius,(height/2-e.clientY+rect.top)/radius);
      if(p)onPick(p);
    }
    drag=null;canvas.classList.remove('grabbing');request(true);
  };
  canvas.onkeydown=e=>{
    const key=e.key;
    if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(key)){
      lon=Projection.wrap(lon+(key==='ArrowRight'?10:key==='ArrowLeft'?-10:0));
      lat=clamp(lat+(key==='ArrowUp'?10:key==='ArrowDown'?-10:0),-90,90);
    }else if(key==='Enter')onPick({lat,lon});
    else if(key==='Home')focus(site);
    else if(key==='+'||key==='-')changeZoom(key==='+'?1.2:1/1.2);
    else return;
    e.preventDefault();request(true);
  };
  canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey||width<700)return;
    e.preventDefault();clearTimeout(timer);timer=setTimeout(()=>request(true),100);
    changeZoom(e.deltaY<0?1.08:1/1.08);
  },{passive:false});
  new ResizeObserver(()=>request(true)).observe(el);
  return {focus,changeZoom,guides(points){guides=points;request();},update(p,s,newMode){
    if(newMode!==mode){mode=newMode;cache=null;}
    site=p;sun=s;name.querySelector('span').textContent=p.name;request();
  },layers(l){grid=l.grid;lights=l.lights;showSun=l.sun;contour=l.contour;const refresh=shade!==l.shade;shade=l.shade;request(refresh);}};
}
