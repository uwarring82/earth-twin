// Display-only bathymetry. One bounded source grid per settled viewport.
// The legacy terrain grid and all research records remain independent.
(function(){
  'use strict';
  const lat=v=>Math.atan(Math.sinh(Math.PI*(1-2*v)))*180/Math.PI;
  const limit=x=>Math.min(1,Math.max(0,x));
  function bounds(box){
    const {u,v,sx,sy}=box;
    return {west:(u-.5-.5/sx)*360,east:(u-.5+.5/sx)*360,
      north:lat(v-.5/sy),south:lat(v+.5/sy)};
  }

  // The half-degree ETOPO1 grid is a scheduling hint only. Check the
  // downloaded grid too before bypassing land on an open-ocean view.
  function probe(box,coarse){
    if(box.local)return 'mixed';
    const {west,east,north,south}=bounds(box);
    let sea=false,deep=true;
    const nx=Math.min(48,Math.ceil((east-west)*2)+1),ny=Math.min(48,Math.ceil((north-south)*2)+1);
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      const lon=west-.25+(east-west+.5)*i/nx;
      const m=coarse.sample(south-.25+(north-south+.5)*j/ny,((lon+540)%360)-180);
      if(m<0)sea=true;
      if(!(m< -200))deep=false;
    }
    return deep?'deep':sea?'mixed':'land';
  }

  async function limited(read,arg,signal,ms){
    if(signal.aborted)throw Error('Cancelled');
    const req=new AbortController(),abort=()=>req.abort(),timer=setTimeout(abort,ms);
    signal.addEventListener('abort',abort,{once:true});
    try{
      const data=await read(arg,req.signal);
      if(req.signal.aborted || !data.grid.some(m=>m<0))throw Error('No bathymetry');
      return data;
    }finally{
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
    }
  }

  function create(coarse,world=LiveNoaa,europe=LiveEmodnet){
    const cache=new Map();
    async function read(box,signal){
      if(signal.aborted)throw Error('Cancelled');
      const key=box.id;
      if(cache.has(key)){
        const field=cache.get(key);
        cache.delete(key);cache.set(key,field);
        return field;
      }
      const extent=bounds(box);
      let field;
      if(europe.eligible(extent)){
        try{
          const data=await limited(europe.fetchGrid,extent,signal,35000);
          field={...data,source:'emodnet'};
        }catch{/* Try the global mosaic if the WCS is unavailable. */}
      }
      if(!field){
        const data=await limited(world.fetchGrid,box,signal,36000);
        field={...data,source:'noaa'};
      }
      if(signal.aborted)throw Error('Cancelled');
      field.deep=field.grid.every(m=>m< -20);
      cache.set(key,field);
      if(cache.size>4)cache.delete(cache.keys().next().value);
      return field;
    }
    return {probe:box=>probe(box,coarse),read};
  }

  // The NOAA raster is in Web Mercator. EMODnet reports outer cell
  // bounds in degrees, which must be projected separately for each row.
  function resample(box,field){
    const {w,h}=box, {grid}=field, cols=field.w,rows=field.h;
    const geo=field.source==='emodnet',b=bounds(box);
    const begin=geo?(b.west-field.west)/(field.east-field.west)*cols:0;
    const step=geo?(b.east-b.west)/(field.east-field.west)*cols/w:cols/w;
    const left=new Int32Array(w),weight=new Float32Array(w);
    for(let x=0;x<w;x++){
      const cell=begin+(x+.5)*step;
      if(cell<0 || cell>cols){left[x]=-1;continue;}
      const a=Math.max(0,Math.min(cols-1,cell-.5));
      left[x]=Math.min(cols-2,Math.floor(a));weight[x]=a-left[x];
    }
    return j=>{
      const v=box.v+((j+.5)/h-.5)/box.sy;
      const y=geo?(field.north-lat(v))/(field.north-field.south):(j+.5)/h;
      if(y<0 || y>1)return ()=>NaN;
      const a=Math.max(0,Math.min(rows-1,y*rows-.5)),row=Math.min(rows-2,Math.floor(a)),t=a-row;
      return i=>{
        if(left[i]<0)return NaN;
        const k=row*cols+left[i],s=weight[i];
        const nw=grid[k],ne=grid[k+1],sw=grid[k+cols],se=grid[k+cols+1];
        // Never slope a sounding towards a land elevation or a void.
        if(!(Math.max(nw,ne,sw,se)<=0))return NaN;
        return (nw*(1-s)+ne*s)*(1-t)+(sw*(1-s)+se*s)*t;
      };
    };
  }

  // The validity mask can be much coarser than the charted coast. Fade
  // the ink at its boundary without altering depths or extending coverage.
  function feather(wet,w,h,radius){
    const d=Uint8Array.from(wet,v=>v*255);
    // Chamfer distance in thirds of a pixel, saturated beyond the fade.
    for(const dir of [1,-1]){
      const next=w*dir;
      for(let k=dir>0?0:d.length-1;k>=0 && k<d.length;k+=dir){
        if(!d[k])continue;
        const x=k%w,prev=k-next;
        if(x+dir>=0 && x+dir<w && prev>=0 && prev<d.length)d[k]=Math.min(d[k],d[prev+dir]+4);
        if(prev>=0 && prev<d.length)d[k]=Math.min(d[k],d[prev]+3);
        if(x-dir>=0 && x-dir<w){
          d[k]=Math.min(d[k],d[k-dir]+3);
          if(prev>=0 && prev<d.length)d[k]=Math.min(d[k],d[prev-dir]+4);
        }
      }
    }
    const width=Math.min(250,3*radius);
    for(let i=0;i<d.length;i++){
      const t=limit((d[i]-2)/width);
      d[i]=Math.round(255*t*t*(3-2*t));
    }
    return d;
  }

  function paint(box,patch,field){
    if(!field)return patch;
    const {w,h}=box,n=w*h;
    const grid=patch?patch.grid.slice():new Float32Array(n).fill(NaN);
    const bytes=patch?patch.bytes.slice():new Uint8ClampedArray(4*n);
    const wet=new Uint8Array(n),sample=resample(box,field);
    let count=0;
    for(let j=0;j<h;j++){
      const row=sample(j);
      for(let i=0;i<w;i++){
        const k=j*w+i,local=patch?.survey?.[k];
        if(local===1)continue;
        if(!local && patch){
          if(patch.coast && (bytes[4*k] || patch.outline) && bytes[4*k+1]<128)continue;
          if(grid[k]>0)continue;
        }
        const m=row(i);
        if(!(m<0 && m>=-12000))continue;
        grid[k]=m;wet[k]=1;count++;
      }
    }
    if(!count)return patch;
    const fade=count<n?feather(wet,w,h,Math.max(4,1.35*w/field.w,1.35*h/field.h)):null;
    for(let j=1;j<h-1;j++){
      const metres=40075016.686/(w*box.sx)/Math.cosh(Math.PI*(1-2*(box.v+((j+.5)/h-.5)/box.sy)));
      for(let i=1;i<w-1;i++){
        const k=j*w+i;
        if(!wet[k])continue;
        const m=grid[k],b=4*k;
        const dx=wet[k+1]&&wet[k-1]?grid[k+1]-grid[k-1]:0;
        const dy=wet[k+w]&&wet[k-w]?grid[k+w]-grid[k-w]:0;
        // A fixed NW light makes submarine relief legible even at night.
        const slope=(dx+dy)/Math.sqrt((.15*metres+1.5)**2+2*(dx*dx+dy*dy));
        const depth=Math.log1p(-m/300)/Math.log1p(11000/300);
        const gain=(1.34-.72*depth)*(1+.70*slope);
        bytes[b]=255*limit(Math.min(i,j,w-1-i,h-1-j)/4);
        const f=fade?fade[k]/255:1;
        bytes[b+1]=255;
        bytes[b+2]=53+f*(69-78*depth);
        bytes[b+3]=148+f*(128*gain-148);
      }
    }
    return {...(patch||box),grid,bytes,wet,fade,coast:true,levels:patch?.levels||new Map(),
      partial:patch?.partial??false,ocean:{source:field.source,w:field.w,h:field.h}};
  }
  globalThis.LiveOcean={create,paint};
  if(typeof module!=='undefined')module.exports={create,paint,bounds,probe,resample};
})();
