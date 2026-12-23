'use strict';
// Camera at 2.8 m. A logarithmic camera-relative ocean mesh keeps nearby
// crests resolved. Phase follows deep-water dispersion; wind, wave spectrum,
// foam, sky colours and cloud field are artistic choices, not a weather feed.
function nemoOcean(T){
  const scene=new T.Scene(),camera=new T.Camera();
  const uniforms={
    aspect:{value:1},head:{value:0},elapsed:{value:0},sunDir:{value:new T.Vector3()},
  };
  const shared=`
    uniform float aspect,head,elapsed;
    uniform vec3 sunDir;
    mat2 bearing(){float c=cos(head),s=sin(head);return mat2(c,-s,s,c);}
    float hash(vec2 p){
      vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float noise2(vec2 uv){
      vec2 i=floor(uv),f=fract(uv);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    vec3 sky(vec3 d){
      float a=clamp(d.y,0.,1.),mu=max(dot(d,sunDir),0.);
      float day=smoothstep(-.17,.13,sunDir.y),low=1.-smoothstep(.07,.52,sunDir.y);
      vec3 zenith=mix(vec3(.016,.039,.096),vec3(.115,.345,.57),day);
      vec3 horizon=mix(vec3(.18,.26,.34),vec3(.85,.89,.92),day);
      float warm=low*smoothstep(-.23,-.025,sunDir.y)*(.24+.76*mu*mu);
      horizon=mix(horizon,vec3(1.,.61,.36),warm);
      vec3 col=mix(zenith,horizon,exp(-a*4.5));
      col+=vec3(.19,.109,.054)*pow(mu,8.)*day+vec3(.59,.43,.22)*pow(mu,340.)*day;
      return col;
    }
  `;
  function add(geo,vertexShader,fragmentShader){
    const m=new T.ShaderMaterial({uniforms,vertexShader:shared+vertexShader,
      fragmentShader:shared+fragmentShader,side:T.DoubleSide});
    const mesh=new T.Mesh(geo,m);
    mesh.frustumCulled=false;mesh.renderOrder=scene.children.length;scene.add(mesh);
  }
  add(new T.PlaneGeometry(2,2),`
    varying vec3 ray;
    void main(){
      vec2 xz=bearing()*vec2(.5*position.x*aspect,1.);
      ray=vec3(xz.x,.5*position.y-.038,xz.y);
      gl_Position=vec4(position.xy,.99999,1.);
    }`,`
    varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      vec3 c=sky(d);
      float light=smoothstep(-.16,.11,sunDir.y);
      vec2 p=2.15*d.xz/(max(d.y,.0)+.07)+vec2(elapsed*.009,0.);
      mat2 m=mat2(1.76,-1.13,1.13,1.76);
      float f=.5*noise2(p);p=m*p;f+=.25*noise2(p);p=m*p;f+=.125*noise2(p);
      p=m*p;f+=.0625*noise2(p)+.03125*noise2(m*p);
      float opacity=smoothstep(.43,.75,f)*smoothstep(.0,.08,d.y);
      float glow=max(0.,dot(sunDir,d));
      vec3 dusk=vec3(.82,.56,.45)+vec3(.4,.25,.13)*pow(glow,5.);
      vec3 cloud=mix(vec3(.08,.14,.21),mix(dusk,vec3(.98),smoothstep(.05,.4,sunDir.y)),light);
      c=mix(c,cloud*(1.12-.33*opacity),opacity*.88);
      float disk=1.-smoothstep(.005,.007,length(sunDir-d));
      c+=disk*vec3(1.,.96,.79)*(1.-opacity)*smoothstep(-.004,.003,d.y);
      vec2 st=d.xz/(.08+max(d.y,.0))*185.;
      c+=smoothstep(.998,1.,hash(floor(st)))*(1.-smoothstep(.0,.34,length(fract(st)-.5)))*
         (1.-light)*smoothstep(.03,.25,d.y);
      gl_FragColor=vec4(c,1.);
    }`);
  add(new T.PlaneGeometry(1,1,210,185),`
    varying vec3 ray;
    varying vec2 slopes;
    void main(){
      float dist=2.*exp((position.y+.5)*7.);
      vec2 xz=bearing()*vec2(position.x*aspect,1.)*dist;
      float elevation=0.;
      slopes=vec2(0.);
      float k=.078,amplitude=.70;
      for(int i=0;i<13;i++){
        float theta=.9+1.12*sin(2.4*float(i))+float(i)*.08;
        vec2 dir=vec2(sin(theta),cos(theta));
        float phase=k*dot(dir,xz)-sqrt(9.81*k)*elapsed+float(i)*12.79;
        float a=amplitude*(1.-smoothstep(80.,390.,dist*k));
        elevation+=a*sin(phase);
        slopes+=a*k*dir*cos(phase);
        k*=1.68;
        amplitude*=.61;
      }
      ray=vec3(xz.x,elevation-2.8,xz.y);
      gl_Position=vec4(2.*position.x*dist,2.*ray.y+.076*dist,dist-1.,dist);
    }`,`
    varying vec3 ray;
    varying vec2 slopes;
    void main(){
      vec3 v=normalize(ray);
      float dist=length(ray);
      vec2 p=ray.xz+elapsed*vec2(.29,-.15);
      vec2 ripple=vec2(noise2(p*3.1),noise2(p*3.6+7.))+vec2(noise2(p*8.9),noise2(p*9.6))*.68-.84;
      vec2 grad=slopes+ripple*.195/(1.+dist*.021);
      vec3 normal=normalize(vec3(-grad.x,1.,-grad.y));
      vec3 r=reflect(v,normal);
      float ndv=clamp(-dot(v,normal),0.,1.);
      float fresnel=.026+.95*pow(1.-ndv,4.);
      float day=smoothstep(-.16,.12,sunDir.y);
      vec3 blue=mix(vec3(.018,.051,.092),vec3(.062,.259,.323),day);
      blue*=.75+.42*normal.z+.3*dot(sunDir,normal);
      vec3 c=mix(blue,sky(r)*vec3(.67,.79,.87),fresnel);
      float spec=max(dot(r,sunDir),0.);
      c+=vec3(1.,.78,.44)*(5.*pow(spec,1800.)+.47*pow(spec,60.))*day*smoothstep(-.02,.04,sunDir.y);
      c=mix(c,sky(v),.62*smoothstep(100.,1800.,dist));
      gl_FragColor=vec4(c,1.);
    }`);
  return {scene,camera,paint(renderer,width,height,heading,sun,seconds){
    const rad=Math.PI/180,az=sun.az*rad,alt=sun.alt*rad;
    uniforms.head.value=heading*rad;uniforms.aspect.value=width/height;
    uniforms.elapsed.value=seconds;
    uniforms.sunDir.value.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),Math.cos(az)*Math.cos(alt));
    renderer.render(scene,camera);
  }};
}
