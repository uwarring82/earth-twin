'use strict';
// Original display models. Neither instrument serial numbers nor locations are
// implied. All geometry, lettering and solar-cell patterns are made here.
function nemoHardware(T,kind) {
  const tau=Math.PI*2, graph=new T.Group(), signs=[-1,1];
  const white=0xe6e5dc, alloy=0xb3c0c6, steel=0x6a7981, rubber=0x252932,
    black=0x0d1520, brass=0xcb8a37, yellow=0xffc326;
  function place(parent,object,x,y,z) {
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  }
  const frame=(g,x,y,z)=>place(g,new T.Group(),x,y,z);
  function part(g,tint,x,y,z,geo,finish='satin') {
    const mesh=place(g,new T.Mesh(geo,null),x,y,z);
    mesh.userData={tint,finish};
    return mesh;
  }
  const box=(g,c,x,y,z,w,h,d)=>part(g,c,x,y,z,new T.BoxGeometry(w,h,d));
  const drum=(g,c,x,y,z,r,h,top=r,n=24)=>
    part(g,c,x,y,z,new T.CylinderGeometry(top,r,h,n));
  function link(g,c,a,b,r) {
    const v=new T.Vector3(...a),w=new T.Vector3(...b);
    const bar=drum(g,c,...v.clone().lerp(w,.5).toArray(),r,v.distanceTo(w),r,10);
    bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),w.sub(v).normalize());
  }
  function tube(g,c,r,points) {
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    part(g,c,0,0,0,new T.TubeGeometry(path,24,r,8,false));
  }
  function ring(g,c,r,y,h) {
    const rim=part(g,c,0,y,0,new T.TorusGeometry(r,h,8,48));
    rim.rotation.x=Math.PI/2;
  }
  // With no DOM the same silhouettes remain available for geometry checks.
  const finishes={satin:{metalness:.26,roughness:.48}};
  function surface(key,fallback,paint) {
    finishes[key]={color:fallback,metalness:.12,roughness:.4};
    if(typeof document==='undefined') return;
    const sheet=document.createElement('canvas');
    sheet.width=512;
    sheet.height=256;
    const ctx=sheet.getContext('2d');
    if(!ctx) return;
    paint(ctx);
    const map=new T.CanvasTexture(sheet);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    Object.assign(finishes[key],{map,color:0xffffff});
  }
  function floatBody() {
    // Core-float family, stylised: antenna, CTD plumbing, pressure case,
    // damping disk and lower buoyancy assembly. No particular WMO float.
    const shell=(c,y,r,h,top=r)=>drum(graph,c,0,y,0,r,h,top,64);
    shell(yellow,0,.49,5.6);
    for(const y of [-2.7,-1.62,1.08,2.72]) shell(0xd8870b,y,.492,.025);
    shell(0xf19c0a,1.14,.495,.12);
    shell(white,1.21,.69,.048);
    shell(alloy,1.24,.535,.035);
    shell(0xf79314,-2.72,.498,.1);
    shell(rubber,-2.84,.475,.13);
    shell(steel,-2.953,.42,.12);
    shell(black,-3.11,.34,.26,.4);
    shell(yellow,-3.3,.68,.26);
    shell(0xffae0a,-3.125,.68,.11,.44);
    shell(rubber,-3.47,.36,.1);
    shell(steel,-3.54,.21,.08,.28);
    shell(black,-3.593,.14,.037);
    for(let i=0;i<12;i++){
      const lug=frame(graph,0,-3.204,0);
      lug.rotation.y=i*tau/12;
      drum(lug,steel,0,-.245,.53,.024,.044,.024,6);
      box(lug,0xed9b13,0,0,.666,.028,.113,.028);
    }
    // A small graphic wrapped directly over the barrel.
    surface('label',yellow,c=>{
      c.fillStyle='#ffcf32'; c.fillRect(0,0,512,256);
      c.fillStyle='#192b34'; c.textAlign='center';
      c.font='bold 142px sans-serif'; c.fillText('Argo',256,142);
      c.font='bold 35px sans-serif'; c.fillText('PROFILING FLOAT',256,214);
    });
    for(const phase of [0,Math.PI]) {
      const patch=new T.CylinderGeometry(.496,.496,.56,36,1,true,phase-1.11,2.22);
      part(graph,0xffffff,0,2.023,0,patch,'label');
      const scale=frame(graph,0,0,0);
      scale.rotation.y=phase+1.5;
      for(let j=0;j<12;j++) box(scale,0xb1461d,0,1.37+.117*j,.492,j%3?.075:.16,.017,.007);
    }
    shell(steel,2.814,.485,.058);
    shell(rubber,2.944,.493,.214,.381);
    shell(black,3.073,.381,.066);
    for(let j=0;j<8;j++){
      const a=tau*j/8;
      drum(graph,alloy,.32*Math.sin(a),3.12,.32*Math.cos(a),.029,.056,.029,6);
    }
    // Antenna and cable strain relief.
    const aerial=frame(graph,-.184,3.108,-.07);
    for(const [color,y,r,h,top] of [
      [steel,.06,.113,.12],[black,.24,.082,.26],[0x48515a,.95,.051,1.19,.042],
      [rubber,1.62,.084,.23,.06],[alloy,1.736,.059,.022]
    ]) drum(aerial,color,0,y,0,r,h,top);
    for(let i=0;i<4;i++) drum(aerial,steel,0,.16+.05*i,0,.086,.016);
    // Protective rails and the conductivity cell. Hose routed behind it.
    const ctd=frame(graph,.122,3.1,.037);
    drum(ctd,white,0,.16,0,.145,.32);
    drum(ctd,steel,0,.43,0,.175,.27);
    drum(ctd,rubber,0,.814,0,.101,.5);
    for(const y of [.57,1.067]) drum(ctd,alloy,0,y,0,.12,.064);
    drum(ctd,white,0,1.166,0,.071,.15);
    for(const s of signs) {
      link(ctd,rubber,[s*.136,.27,.078],[s*.136,1.32,.078],.027);
      link(ctd,steel,[s*.136,1.32,.078],[0,1.32,-.113],.024);
    }
    box(ctd,rubber,0,1.32,.077,.32,.052,.09);
    tube(ctd,alloy,.03,[[.11,.4,-.14],[.179,.75,-.126],[.14,1.17,-.1],[0,1.206,0]]);
    tube(ctd,rubber,.025,[[-.14,.33,-.12],[-.2,.18,-.21],[-.2,.065,-.14],[-.16,0,-.125]]);
  }
  function spacecraft() {
    // Local Y is the cargo axis. The finished docking probe points towards +Z.
    // Approximate ESA configuration (4.5 m diameter and 22.3 m array span).
    graph.rotation.x=Math.PI/2;
    const hull=(color,y,r,h,top=r)=>drum(graph,color,0,y,0,r,h,top,56);
    // Wrinkles on the thermal blankets break up the reflection. The waviness
    // is a graphic treatment, with no material or engineering interpretation.
    function foil(y,inner,outer,slope,texture) {
      const positions=[],indices=[],uv=[];
      const rows=12,columns=128;
      for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++) {
        const u=i/columns,v=j/rows,r=inner+(outer-inner)*v,a=tau*u;
        const crease=Math.cos(47*a+v*4)+.6*Math.cos(88*a-8*v)+
          .32*Math.sin((i%columns)*5476+j*434);
        const height=y+slope*v+crease*texture*Math.sin(Math.PI*v);
        positions.push(r*Math.sin(a),height,r*Math.cos(a));
        uv.push(u,v);
        if(i>0&&j>0) {
          const d=positions.length/3-1,c=d-1,b=d-columns-1,a0=b-1;
          if(slope<0) indices.push(a0,c,d,d,b,a0);
          else indices.push(a0,b,d,d,c,a0);
        }
      }
      const sheet=new T.BufferGeometry();
      sheet.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      sheet.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      sheet.setIndex(indices); sheet.computeVertexNormals();
      part(graph,0xcecabe,0,0,0,sheet);
    }
    hull(steel,-.22,2.17,8.48);
    for(const [y,h,r,count,colors] of [
      [-3.02,2.63,2.204,18,[0xdfded6,0xcacdd0,0xe4e0d6]],
      [-1.34,.68,2.223,18,[0x9ca5ae,0xc8ced0]],
      [.05,1.92,2.203,24,[0xeae8dc,0xdedbcf]],
      [2.478,2.869,2.208,24,[0xd0cdc0,0xe4dfcd,0xdad7ca]]
    ]) {
      for(let i=0;i<count;i++) {
        const panel=frame(graph,0,y,0);
        panel.rotation.y=tau*i/count;
        const w=2*r*Math.tan(Math.PI/count);
        box(panel,colors[i%colors.length],0,0,r,w-.019,h,.045);
        for(const s of signs) {
          box(panel,alloy,s*w*.42,0,r+.026,.016,h*.957,.009);
          box(panel,steel,s*w*.33,h*.43,r+.03,.045,.04,.022);
        }
      }
    }
    for(const y of [-4.39,-1.685,-.98,1.02,3.95]) ring(graph,alloy,2.184,y,.054);
    hull(steel,4.045,2.205,.139,2.125);
    foil(4.451,.834,2.127,-.336,.03);
    hull(black,4.462,.858,.11);
    hull(alloy,4.543,.797,.096);
    hull(steel,4.609,.635,.05);
    hull(rubber,4.647,.521,.046);
    hull(steel,4.705,.305,.114,.184);
    hull(alloy,5.035,.051,.66);
    hull(brass,5.356,.105,.114,.054);
    for(let j=0;j<16;j++) {
      const a=tau*j/16;
      const front=frame(graph,0,0,0);
      front.rotation.y=a;
      drum(front,steel,0,4.6,.716,.036,.048,.036,6);
      link(front,steel,[0,4.468,.88],[0,4.131,2.114],.013);
      if(j===0||j===8) {
        box(front,steel,0,4.424,1.408,.48,.246,.553);
        for(const s of signs) {
          box(front,alloy,s*.11,4.582,1.4,.187,.158,.33);
          drum(front,black,s*.11,4.662,1.4,.067,.039);
        }
        tube(front,rubber,.019,[[.207,4.492,1.456],[.31,4.414,1.421],
          [.31,4.286,1.752],[.216,4.184,2.04]]);
      }
      if(j%4===2) {
        box(front,steel,0,4.328,1.482,.41,.247,.46);
        drum(front,brass,0,4.473,1.48,.154,.084);
        drum(front,black,0,4.53,1.48,.119,.052);
        box(front,steel,0,3.427,2.29,.343,.509,.23);
        for(const s of signs) drum(front,rubber,s*.08,3.718,2.287,.048,.107,.076);
      }
    }
    hull(steel,-4.528,2.18,.167,2.214);
    foil(-4.7,.854,2.175,.08,.019);
    hull(steel,-4.708,.926,.071);
    for(let i=0;i<4;i++) {
      const bell=frame(graph,0,-4.68,0);
      bell.rotation.y=(i+.5)*tau/4;
      drum(bell,brass,0,-.025,1.316,.289,.147);
      drum(bell,rubber,0,-.315,1.316,.337,.456,.136);
      drum(bell,steel,0,-.547,1.316,.353,.034);
      drum(bell,black,0,-.569,1.316,.304,.019);
      box(bell,steel,0,.653,2.218,.51,.51,.26);
      for(const s of signs) drum(bell,rubber,.125*s,.335,2.226,.114,.161,.072);
      link(bell,steel,[0,-.017,.904],[0,.052,2.124],.021);
    }
    const mast=frame(graph,0,-.88,0);
    box(mast,steel,0,0,-2.23,.23,.334,.168);
    link(mast,alloy,[0,0,-2.25],[0,0,-3.64],.025);
    box(mast,white,0,0,-3.66,.102,.127,.225);
    // The four hinged panels per wing have metallic backs and painted cells.
    surface('cells',0x21498d,c=>{
      c.fillStyle='#97adca'; c.fillRect(0,0,512,256);
      const palette=['#284682','#355b9e','#264a91','#244388','#345597'];
      for(let j=0;j<10;j++) for(let i=0;i<20;i++) {
        const x=i*25.6,y=j*25.6;
        c.fillStyle=palette[(i*3+j*j+i*j)%5];
        c.fillRect(x+1,y+1,24.3,24.3);
        c.fillStyle='#6383ba';
        c.fillRect(x+12,y+1,.8,23);
      }
      c.fillStyle='#121e3a'; c.fillRect(0,125,512,6);
      c.fillStyle='#c1cad5'; c.fillRect(0,127,512,2);
    });
    for(const x of signs) for(const y of signs) {
      const arm=frame(graph,0,-2.99,0);
      arm.rotation.y=Math.atan2(y*.393,x*.92);
      box(arm,steel,2.243,0,0,.28,.414,.55);
      link(arm,brass,[2.344,0,0],[3.57,0,0],.062);
      for(const s of signs) link(arm,alloy,[3.123,0,0],[3.52,0,.49*s],.029);
      for(let i=0;i<4;i++) {
        const center=3.526+1.906*(i+.5);
        box(arm,alloy,center,0,0,1.87,.052,1.207);
        const cells=part(arm,0xffffff,center,.028,0,new T.PlaneGeometry(1.829,1.17),'cells');
        cells.rotation.x=-Math.PI/2;
        for(const s of signs) {
          box(arm,steel,center-.956,0,.357*s,.114,.085,.141);
          box(arm,0x959b9d,center,-.036,.36*s,1.82,.028,.043);
        }
        box(arm,0xd9d3be,center,-.039,0,1.81,.036,.103);
      }
    }
  }
  if(kind==='float') floatBody();
  else if(kind==='atv') spacecraft();
  else throw new Error('Unknown Point Nemo hardware');

  // Merge fittings by finish so each exhibit draws in two calls.
  graph.updateMatrixWorld(true);
  const batches=new Map(), result=new T.Group();
  graph.traverse(mesh=>{
    if(!mesh.isMesh) return;
    const {finish,tint}=mesh.userData;
    if(!batches.has(finish)) batches.set(finish,{position:[],normal:[],color:[],uv:[],indices:[]});
    const batch=batches.get(finish),base=batch.position.length/3,colour=new T.Color(tint);
    const geo=mesh.geometry.applyMatrix4(mesh.matrixWorld);
    for(const name of ['position','normal','uv'])
      for(const v of geo.attributes[name].array) batch[name].push(v);
    for(let i=0;i<geo.attributes.position.count;i++) batch.color.push(colour.r,colour.g,colour.b);
    for(const id of geo.index.array) batch.indices.push(id+base);
  });
  for(const [key,batch] of batches) {
    const geometry=new T.BufferGeometry();
    for(const attr of ['position','normal','color','uv'])
      geometry.setAttribute(attr,new T.Float32BufferAttribute(batch[attr],attr==='uv'?2:3));
    geometry.setIndex(batch.indices);
    const material=new T.MeshStandardMaterial({vertexColors:true,...finishes[key]});
    result.add(new T.Mesh(geometry,material));
  }
  return result;
}
