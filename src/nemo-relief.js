'use strict';
// Local tangent-plane display in kilometres. One surface vertex per original
// grid centre. East = +x, south = +z. The 3550 m drawing datum places the
// terrain about the origin. Readouts always come from the original grid.
function nemoRelief(T,grid,onPick) {
  const {width:w,height:h}=grid, depths=grid.depth.flat();
  const dx=1.219,dz=1.854,cx=(w-1)/2,cz=(h-1)/2;
  const object=new T.Group();
  const positions=[],colors=[],indices=[];
  const palette=[0x112846,0x18436a,0x13688a,0x2a959f,0x5bc8b6,0xa0f1d9]
    .map(v=>new T.Color(v));
  for(let i=0;i<depths.length;i++) {
    const row=Math.floor(i/w),col=i%w,d=depths[i];
    positions.push((col-cx)*dx,(3550-d)/1000,(row-cz)*dz);
    const f=T.MathUtils.clamp((3920-d)/(3920-3228),0,1)*(palette.length-1);
    const k=Math.min(Math.floor(f),palette.length-2);
    const tint=palette[k].clone().lerp(palette[k+1],f-k);
    colors.push(tint.r,tint.g,tint.b);
    if(row&&col) indices.push(i-w-1,i-1,i, i,i-w,i-w-1);
  }
  function geometry(p,c,ix) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  }
  const sheet=geometry(positions,colors,indices);
  // Isolines use the depth in metres interpolated on the same triangles that
  // are picked. Screen-space derivatives fade lines on steep, distant faces.
  sheet.setAttribute('depthMetres',new T.Float32BufferAttribute(depths,1));
  const bathy=new T.MeshLambertMaterial({vertexColors:true});
  bathy.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float depthMetres; varying float levels;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlevels = (depthMetres - 3550.) / 50.;');
    shader.fragmentShader='varying float levels;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float spread=fwidth(levels);
        float edge=abs(fract(levels + .5)-.5);
        float line=(1.-smoothstep(.07,.9,edge/max(.0001,spread)))
          * smoothstep(.0001,.004,spread) * (1.-smoothstep(.16,.66,spread));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.78,.85),line*.19);
      `);
  };
  const seabed=new T.Mesh(sheet,bathy);
  object.add(seabed);

  // The cut edge is a dark display plinth with no sub-bottom interpretation.
  const sides=[],tints=[],faces=[];
  for(const [start,count,step] of [[0,w,1],[w-1,h,w],[(h*w)-1,w,-1],[(h-1)*w,h,-w]]) {
    for(let n=0;n<count;n++) {
      const i=3*(start+n*step),base=sides.length/3;
      sides.push(positions[i],positions[i+1],positions[i+2],positions[i],-.409,positions[i+2]);
      tints.push(.006+colors[i]*.11,.018+colors[i+1]*.19,.041+colors[i+2]*.24,.004,.012,.027);
      if(n) faces.push(base-2,base,base-1,base-1,base,base+1);
    }
  }
  const rim=new T.Mesh(geometry(sides,tints,faces),new T.MeshLambertMaterial({vertexColors:true}));
  object.add(rim);

  // The gold cursor is an overlay. Keep it legible behind exaggerated ridges.
  const cursor=new T.Group();
  object.add(cursor);
  const gold=new T.MeshBasicMaterial({color:0xffcd6e,depthTest:false,depthWrite:false,transparent:true});
  const stem=new T.Mesh(new T.CylinderGeometry(.31,.18,12,10),gold);
  stem.position.y=6;
  stem.renderOrder=10;
  cursor.add(stem);
  const target=new T.Mesh(new T.RingGeometry(1.7,2.24,48),new T.MeshBasicMaterial({
    color:0xffda73,depthTest:false,depthWrite:false,transparent:true,side:T.DoubleSide
  }));
  target.rotation.x=-Math.PI/2;
  target.renderOrder=11;
  cursor.add(target);
  const rgba=new Uint8Array(128*128*4);
  for(let i=0;i<128*128;i++) {
    const distance=Math.hypot(i%128-63.5,Math.floor(i/128)-63.5)/64;
    const color=distance<.115?[255,249,206,255]:distance<.21?[255,190,57,255]:
      distance<.252?[56,36,13,250]:[255,190,57,Math.round(155*Math.exp(-5*(distance-.252)))];
    rgba.set(color,4*i);
  }
  const glow=new T.DataTexture(rgba,128,128);
  glow.colorSpace=T.SRGBColorSpace;
  glow.magFilter=T.LinearFilter;
  glow.minFilter=T.LinearFilter;
  glow.needsUpdate=true;
  const beacon=new T.Sprite(new T.SpriteMaterial({map:glow,depthTest:false,depthWrite:false}));
  beacon.scale.set(21,21,1);
  beacon.position.y=12;
  beacon.renderOrder=12;
  cursor.add(beacon);

  let active=Math.floor(cz)*w+Math.floor(cx);
  function select(index) {
    if(!Number.isInteger(index)||index<0||index>=depths.length) return;
    active=index;
    cursor.position.fromArray(positions,index*3);
    cursor.position.y*=seabed.scale.y;
  }
  function exaggerate(factor) {
    if(factor!==1&&factor!==45) return;
    seabed.scale.y=rim.scale.y=factor;
    select(active);
  }
  function pick(raycaster) {
    object.updateWorldMatrix(true,true);
    const hit=raycaster.intersectObjects([seabed,rim],false)[0];
    if(!hit||hit.object!==seabed) return;
    const p=seabed.worldToLocal(hit.point);
    const col=T.MathUtils.clamp(Math.round(cx+p.x/dx),0,w-1);
    const row=T.MathUtils.clamp(Math.round(cz+p.z/dz),0,h-1);
    const index=row*w+col;
    select(index);
    onPick(index);
    return index;
  }
  exaggerate(45);
  return {object,select,pick,exaggerate};
}
