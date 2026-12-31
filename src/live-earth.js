// Orthographic Earth with Earth Phases finish III. The view and cloud blend
// affect the illustration only. See docs/entrance.md for attribution.
(function(){
  'use strict';
  const unit = t => Math.max(0, Math.min(1,t));
  function smooth(x){
    const t=unit(x);
    return t*t*(3-2*t);
  }

  function opening(sun){
    // Leave room for both city lights and daylight. Prefer land crossings
    // over a view straight into the central Pacific. Hold still after opening.
    const delta=50+sun.lat*.42;
    const east=Projection.wrap(sun.lon+delta);
    const lon=east < -112 || east > 157 ? Projection.wrap(sun.lon-delta) : east;
    return {lat:23, lon, zoom:1};
  }

  function cloudWeight(zoom){
    return 1-smooth((zoom-1.3)/1.7);
  }

  // Four zoom doublings give the city lights a gradual, reversible fade.
  // Apply it after the threshold and tone curve so faint lights also persist.
  function cityWeight(zoom){
    return 1-smooth(Math.log2(zoom/4)/4);
  }

  // Preserve the night map's red channel for the original explorer. Reuse
  // its other channels for ocean tint, mean RGB and ETOPO 2022 hillshade.
  // The numeric ETOPO1 grid remains a separate product.
  function material([day,night],relief){
    const {w,h,bytes}=night, rgb=day.bytes;
    if(day.w!==w||day.h!==h||relief.w!==w||relief.h!==h)throw Error('Unmatched map dimensions');
    for(let k=0;k<bytes.length;k+=4){
      bytes[k+1]=255*unit((rgb[k+2]-rgb[k])/48);
      bytes[k+2]=(rgb[k]+rgb[k+1]+rgb[k+2])/3;
      bytes[k+3]=relief.bytes[k];
    }
    return night;
  }

  // Silver on the left through warm gold on the right, with a separate
  // marine night. The same transform appears in the Canvas fallback.
  const fragment=`#version 300 es
    precision highp float;
    uniform sampler2D ground, weather, terrain;
    uniform vec4 patchBox;
    uniform float detail, patchV;
    uniform bool coast;
    uniform vec3 light, camera;
    uniform vec2 centre;
    uniform float radius, opacity, lights;
    // Telescope window. scope holds the cosine and sine of the roll and the
    // window centre on the disc. origin holds that centre in camera
    // coordinates with its longitude denominator. originLat holds the sine
    // and squared cosine of its latitude.
    uniform bool tele;
    uniform vec4 scope, origin;
    uniform vec2 originLat;
    out vec4 pixel;
    void main(){
      vec2 e=(gl_FragCoord.xy-centre)/radius, p=e, dq=e;
      if(tele){
        dq=vec2(scope.x*e.x+scope.y*e.y,scope.x*e.y-scope.y*e.x);
        p=origin.xy+dq;
        e+=scope.zw;
      }
      float r=length(e);
      if(r>1.+.5/radius){pixel=vec4(0.);return;}
      float z=sqrt(max(0.,1.-dot(p,p)));
      float s=clamp(camera.x*p.y+camera.y*z,-1.,1.);
      float dlon=atan(p.x,camera.x*z-camera.y*p.y)/6.28318530718;
      vec2 uv=vec2(camera.z+dlon,.5-asin(s)/3.14159265359);
      vec4 texel=texture(ground,uv);
      float blend=0.;
      if(detail>0. && abs(s)<.99627208){
        // Absolute float UVs round away metres at deep zoom. Work relative
        // to the centre using z-1 = -dot(p,p)/(1+z) and the atanh difference.
        float du=patchBox.x+dlon, dv;
        float ds=camera.x*p.y-camera.y*dot(p,p)/(1.+z);
        float denom=camera.x*camera.x-camera.y*ds;
        bool local=camera.x>.08;
        if(tele){
          // The same differences, taken from the window centre. Longitude
          // uses atan(a)-atan(b) and latitude the atanh addition formula.
          float dz=-dot(dq,2.*origin.xy+dq)/max(z+origin.z,1e-6);
          float dD=camera.x*dz-camera.y*dq.y;
          du=patchBox.x+atan(dq.x*origin.w-origin.x*dD,
            (camera.x*z-camera.y*p.y)*origin.w+p.x*origin.x)/6.28318530718;
          ds=camera.x*dq.y+camera.y*dz;
          denom=originLat.y-originLat.x*ds;
          local=originLat.y>.0064;
        }
        if(local && abs(ds)<.02*denom){
          float t=ds/denom;
          // Avoid cancellation in log-based implementations of atanh.
          dv=patchBox.y-t*(1.+t*t/3.)/6.28318530718;
        }else dv=.5-atanh(s)/6.28318530718-patchV;
        vec2 cell=.5+vec2(du-floor(du+.5),dv)*patchBox.zw;
        vec4 high=texture(terrain,cell);
        if(!coast)high.g=texel.g;
        blend=high.r*detail;
        texel.gba=mix(texel.gba,high.gba,blend);
      }
      float cloud=texture(weather,uv).r*opacity;
      float mu=dot(light,vec3(p,z));
      float day=clamp(.5+mu*24.,0.,1.);
      float lit=day*(.25+.75*pow(max(0.,mu),1./3.));
      float ocean=texel.g, gain=texel.a*255./128.;
      // The foil runs across the screen, whatever the roll.
      float foil=clamp(.51+.84*e.x-.30*e.y,0.,1.);
      float rim=pow(1.-z,5.);
      float ink=(.44+.62*texel.b)*(1.-.77*ocean)*gain;
      float tone=lit*(mix(ink,1.14,cloud)+.24*rim);
      float sea=(1.-cloud)*ocean*lit*gain;
      float night=(1.-day)*(1.+rim*.8)*mix(.68+.32*gain,(.45+1.4*gain)*(1.-.4*ocean),blend);
      float mist=(1.-day)*cloud;
      float city=pow(clamp((texel.r*255.-12.)/185.,0.,1.),.76)*(1.-day)*(1.-.75*cloud)*lights;
      vec3 rgb=tone*(vec3(221,231,249)+foil*vec3(40,-38,-153))
             +sea*vec3(2,28,70)+night*vec3(3,17,34)
             +mist*vec3(24,37,51)+city*vec3(340,246,122);
      pixel=vec4(rgb/255.,clamp(.5+(1.-r)*radius,0.,1.));
    }`;

  function gpu(gl,map){
    if(gl.getParameter(gl.MAX_TEXTURE_SIZE)<map.w)throw Error('Insufficient WebGL texture size');
    const program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
      void main(){
        gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
      }`);
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    function allocate(index,name){
      gl.activeTexture(gl.TEXTURE0+index);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(program,name),index);
    }
    allocate(0,'ground');
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,map.w,map.h,0,gl.RGBA,gl.UNSIGNED_BYTE,map.bytes);
    allocate(1,'weather');
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(1));
    allocate(2,'terrain');
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL map upload failed');
    const loc=name=>gl.getUniformLocation(program,name);
    const centre=loc('centre'), camera=loc('camera'), sun=loc('light'), radius=loc('radius'), opacity=loc('opacity');
    const box=loc('patchBox'), patchV=loc('patchV'), detail=loc('detail'), coast=loc('coast'), lights=loc('lights');
    const tele=loc('tele'), pane=loc('scope'), origin=loc('origin'), originLat=loc('originLat');
    let previous=null, patch=null;
    return (w,h,R,view,light,weather,weight,terrain,amount,cityOpacity,scope)=>{
      if(weather && weather!==previous){
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,weather.width,weather.height,0,gl.RED,gl.UNSIGNED_BYTE,weather.data);
        previous=weather;
      }
      if(terrain && terrain!==patch){
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,terrain.w,terrain.h,0,gl.RGBA,gl.UNSIGNED_BYTE,terrain.bytes);
        gl.uniform1f(patchV,terrain.v);
        gl.uniform1i(coast,terrain.coast?1:0);
        patch=terrain;
      }
      if(terrain){
        // Subtract the patch centre in double precision before upload,
        // including the world wrap when a drag crosses the date line.
        const at=scope||view;
        const du=.5+at.lon/360-terrain.u;
        const dv=Math.abs(at.s)<1 ? .5-Math.atanh(at.s)/(2*Math.PI)-terrain.v : 0;
        gl.uniform4f(box,du-Math.round(du),dv,terrain.sx,terrain.sy);
      }
      gl.uniform1i(tele,scope?1:0);
      if(scope){
        gl.uniform4f(pane,scope.cr,scope.sr,scope.x,scope.y);
        gl.uniform4f(origin,scope.qx,scope.qy,scope.qz,view.c*scope.qz-view.s*scope.qy);
        gl.uniform2f(originLat,scope.s,1-scope.s*scope.s);
      }
      gl.uniform1f(detail,terrain?amount:0);
      gl.viewport(0,0,w,h);
      gl.uniform2f(centre,w/2,h/2);
      gl.uniform1f(radius,R);
      gl.uniform3f(camera,view.c,view.s,.5+view.lon/360);
      gl.uniform3f(sun,light.x,light.y,light.z);
      gl.uniform1f(opacity,weather ? weight : 0);
      gl.uniform1f(lights,cityOpacity);
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }

  // Match the GPU's linear filtering between texel centres. Longitude
  // repeats at the date line and latitude stops at the last polar row.
  function sample(bytes,w,h,u,v,out){
    const x=u*w-.5, y=Math.max(0,Math.min(h-1,v*h-.5));
    const i=Math.floor(x), j=Math.floor(y), fx=x-i, fy=y-j;
    const left=i<0?w-1:i, right=i+1===w?0:i+1;
    const a=4*(j*w+left), b=4*(j*w+right), stride=j===h-1?0:4*w;
    for(let k=0;k<out.length;k++){
      const top=bytes[a+k]*(1-fx)+bytes[b+k]*fx;
      const bottom=bytes[a+stride+k]*(1-fx)+bytes[b+stride+k]*fx;
      out[k]=top*(1-fy)+bottom*fy;
    }
  }

  // CPU reference and fallback. Use a smaller backing store while moving.
  function software(ctx,map){
    const {w:W,h:H,bytes}=map;
    const texel=new Float64Array(4), high=new Float64Array(4), local=new Float64Array(2);
    return (w,h,R,view,light,weather,weight,terrain,amount,cityOpacity=1,scope)=>{
      const image=ctx.createImageData(w,h), out=image.data;
      // The disc centre leaves the canvas centre in a telescope window.
      const cr=scope?scope.cr:1, sr=scope?scope.sr:0;
      const cx=w/2-(scope?scope.x*R:0), cy=h/2+(scope?scope.y*R:0);
      for(let j=0;j<h;j++){
        const ey=(cy-j-.5)/R, half=R*Math.sqrt(Math.max(0,1-ey*ey));
        for(let i=Math.max(0,Math.ceil(cx-half-.5));i<Math.min(w,cx+half-.5);i++){
          const ex=(i+.5-cx)/R, z=Math.sqrt(Math.max(0,1-ex*ex-ey*ey));
          const x=cr*ex+sr*ey, y=cr*ey-sr*ex;
          const u=(1.5+view.lon/360+Math.atan2(x,view.c*z-view.s*y)/(Math.PI*2))%1;
          const s=Math.max(-1,Math.min(1,view.c*y+view.s*z));
          const v=.5-Math.asin(s)/Math.PI;
          sample(bytes,W,H,u,v,texel);
          let blend=0;
          if(terrain && LiveTerrain.locate(terrain,u,s,local)){
            sample(terrain.bytes,terrain.w,terrain.h,local[0],local[1],high);
            if(!terrain.coast)high[1]=texel[1];
            blend=amount*high[0]/255;
            for(let k=1;k<4;k++)texel[k]+=(high[k]-texel[k])*blend;
          }
          const p=(j*w+i)*4;
          const cloud=weather && weight ? weight*weather.data[(u*weather.width|0)+weather.width*Math.min(weather.height-1,v*weather.height|0)]/255 : 0;
          const mu=light.x*x+light.y*y+light.z*z;
          const day=unit(.5+mu*24), lit=day*(.25+.75*Math.cbrt(Math.max(0,mu)));
          const foil=unit(.51+.84*ex-.30*ey), rim=(1-z)**5, gain=texel[3]/128;
          const ocean=texel[1]/255, ink=(.44+.62*texel[2]/255)*(1-.77*ocean)*gain;
          const tone=lit*((1-cloud)*ink+1.14*cloud+.24*rim), sea=(1-cloud)*ocean*lit*gain;
          const night=(1-day)*(1+.8*rim)*((1-blend)*(.68+.32*gain)+blend*(.45+1.4*gain)*(1-.4*ocean));
          const mist=(1-day)*cloud;
          const city=cityOpacity && day<1 && texel[0]>12
            ? unit((texel[0]-12)/185)**.76*(1-day)*(1-.75*cloud)*cityOpacity : 0;
          out[p]=tone*(221+40*foil)+sea*2+night*3+mist*24+city*340;
          out[p+1]=tone*(231-38*foil)+sea*28+night*17+mist*37+city*246;
          out[p+2]=tone*(249-153*foil)+sea*70+night*34+mist*51+city*122;
          out[p+3]=255;
        }
      }
      ctx.putImageData(image,0,0);
    };
  }

  function renderer(canvas,map,redraw,forceSoftware=false){
    const gl=forceSoftware ? null : canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false});
    let draw=gl ? gpu(gl,map) : software(canvas.getContext('2d'),map);
    const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    let arrival=null;
    canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
    canvas.addEventListener('webglcontextrestored',()=>{draw=gpu(gl,map);redraw();});
    return (view,radius,sun,weather,moving,terrain)=>{
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width||!height||gl?.isContextLost())return;
      const maxPixels=gl ? 4600000 : moving ? 140000 : 1150000;
      const scale=Math.min(globalThis.devicePixelRatio||1,Math.sqrt(maxPixels/(width*height)),4096/Math.max(width,height));
      const w=Math.round(width*scale), h=Math.round(height*scale);
      if(canvas.width!==w)canvas.width=w;
      if(canvas.height!==h)canvas.height=h;
      const camera=Projection.basis(view.lat,view.lon), light=camera.project(sun);
      const R=radius*scale*view.zoom, scope=view.scope;
      // Sine of the solar elevation at the centre of the picture.
      const noon=scope ? light.x*scope.qx+light.y*scope.qy+light.z*scope.qz : light.z;
      let amount=smooth((view.zoom-4)/4);
      // Ease in the brighter night shading on first coverage. Keep the
      // same ramp through refinements, pans and shoreline updates.
      if(!terrain)arrival=null;
      else{
        const now=performance.now();
        if(arrival===null)arrival=noon<Math.hypot(w,h)/(2*R)+1/48 && !reduced?.matches ? now : -Infinity;
        if(amount && now-arrival<360){
          amount*=smooth((now-arrival)/360);
          redraw();
        }
      }
      draw(w,h,R,camera,light,weather,cloudWeight(view.zoom),
        amount?terrain:null,amount,cityWeight(view.zoom),scope);
    };
  }
  globalThis.LiveEarth={opening,cloudWeight,material,renderer};
  if(typeof module!=='undefined')module.exports={opening,cloudWeight,cityWeight,material,software,renderer};
})();
