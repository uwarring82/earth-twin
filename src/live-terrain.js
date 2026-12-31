// Display-only detail for the entrance. Coordinates are normalized XYZ
// Web Mercator with y increasing southward. See docs/entrance.md.
(function(){
  'use strict';
  const size=256, tau=2*Math.PI, rad=Math.PI/180;
  const mercator=s=>.5-Math.atanh(s)/tau;
  const spacing=(z,lat)=>40075016.686*Math.cos(lat*rad)/(size*2**z);
  const clamp=x=>Math.max(0,Math.min(1,x));

  function plan(view,radius,width,height,index){
    if(view.zoom<4 || !(radius>0 && width>0 && height>0) || Math.abs(view.lat)>=85.05112878)return null;
    const R=radius*view.zoom, x=width/(2*R), y=height/(2*R);
    const a=view.lat*rad, s=Math.sin(a), c=Math.cos(a), u=.5+view.lon/360;
    let half, top, bottom;
    if(view.extent){
      // A telescope window is oblique. LiveScope measures its footprint.
      ({half,top,bottom}=view.extent);
    }else{
      const near=Math.sqrt(1-x*x-y*y), far=Math.sqrt(1-y*y);
      // When the view reaches across a pole, a single local Mercator
      // rectangle cannot cover it. Leave that view on the global map.
      if(!(c*near>Math.abs(s)*y))return null;
      half=Math.atan2(x,c*near-Math.abs(s)*y)/tau;
      top=clamp(mercator(Math.min(1,c*y+Math.max(s*near,s*far))));
      bottom=clamp(mercator(Math.max(-1,-c*y+Math.min(s*near,s*far))));
    }
    // Keep an unwrapped x origin even across ±180°. Budget by projected
    // footprint, including a small border for gradients and filtering.
    const ibiza=view.zoom>=80 && globalThis.LiveIbiza?.inside(view);
    // Only choose a level above the planet layer where a fine archive
    // exists. Further poleward, z13 already samples at 10 m or better.
    const extra=ibiza || !index || index.fine(u,mercator(s));
    const maxZ=extra && spacing(13,view.lat)>10 ? 14 : 13;
    for(let z=maxZ;z>=4;z--){
      const n=2**z, pad=4/size;
      const left=Math.floor((u-half)*n-pad), right=Math.ceil((u+half)*n+pad);
      const north=Math.max(0,Math.floor(top*n-pad)), south=Math.min(n,Math.ceil(bottom*n+pad));
      const cols=right-left, rows=south-north;
      if(cols*rows>30 || cols>8 || rows>8)continue;
      const tiles=[];
      for(let j=north;j<south;j++)for(let i=left;i<right;i++){
        const key=z+'/'+((i+n)%n)+'/'+j;
        tiles.push({key,x:(i-left)*size,y:(j-north)*size,
          distance:Math.hypot(i+.5-u*n,j+.5-mercator(s)*n)});
      }
      tiles.sort((a,b)=>a.distance-b.distance);
      const box={id:[z,left,north,cols,rows].join('/'),z,w:cols*size,h:rows*size,
        u:(left+cols/2)/n,v:(north+rows/2)/n,sx:n/cols,sy:n/rows,tiles};
      if(ibiza){
        const local=LiveIbiza.bounds(box);
        if(local.ids.length){box.local=local;box.id+='/ibiza';}
      }
      return box;
    }
    return null;
  }

  function decode(rgba,side=size){
    if(rgba.length!==side*side*4)throw Error('Unexpected terrain size');
    const heights=new Float32Array(side*side);
    for(let i=0,k=0;i<heights.length;i++,k+=4){
      const h=256*rgba[k]+rgba[k+1]+rgba[k+2]/256-32768;
      if(rgba[k+3]!==255 || !(h>=-12000 && h<=10000))throw Error('Invalid terrain sample');
      heights[i]=h;
    }
    return heights;
  }

  async function load(key,signal,regional=false){
    const side=regional?512:size;
    const url=regional?'https://tiles.mapterhorn.com/'+key+'.webp'
      :'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key+'.png';
    const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!res.ok || res.headers.get('content-type')?.split(';')[0]!== (regional?'image/webp':'image/png'))
      throw Error('Terrain unavailable');
    const bitmap=await createImageBitmap(await res.blob(),{colorSpaceConversion:'none'});
    try{
      if(bitmap.width!==side || bitmap.height!==side)throw Error('Unexpected terrain dimensions');
      const surface=document.createElement('canvas');
      surface.width=surface.height=side;
      const ctx=surface.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(bitmap,0,0);
      const heights=decode(ctx.getImageData(0,0,side,side).data,side);
      surface.width=surface.height=0;
      return heights;
    }finally{bitmap.close();}
  }

  // The pinned Natural Earth topology has one MultiPolygon, with only
  // forward arcs. Reset the delta accumulator at the start of each arc.
  function traceLand({objects,arcs,transform:{scale,translate}},path){
    let west=0,east=1;
    for(const polygon of objects.land.geometries[0].arcs)for(const ring of polygon){
      // XYZ columns wrap, Canvas lines do not. Keep adjacent points in
      // the nearest world copy, then centre the whole ring in one world.
      const points=[];
      let last,lo=Infinity,hi=-Infinity;
      for(const index of ring){
        let x=0,y=0;
        for(const [dx,dy] of arcs[index]){
          x+=dx;y+=dy;
          let u=.5+(x*scale[0]+translate[0])/360;
          if(last!==undefined)u+=Math.round(last-u);
          last=u;
          lo=Math.min(lo,u);hi=Math.max(hi,u);
          points.push(u,mercator(Math.sin((y*scale[1]+translate[1])*rad)));
        }
      }
      const shift=Math.floor((lo+hi)/2);
      west=Math.min(west,lo-shift);east=Math.max(east,hi-shift);
      path.moveTo(points[0]-shift,points[1]);
      for(let i=2;i<points.length;i+=2)path.lineTo(points[i]-shift,points[i+1]);
      // A ring winding around a pole (Antarctica in this atlas) must
      // close outside Mercator coverage, never across the coastline.
      if(Math.abs(last-points[0])>.5){
        const pole=points[1]>.5?2:-1;
        path.lineTo(last-shift,pole);path.lineTo(points[0]-shift,pole);
      }
      path.closePath();
    }
    return {path,west,east};
  }

  async function coast(){
    const request=new AbortController(), timer=setTimeout(()=>request.abort(),15000);
    try{
      const response=await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-10m.json',{
        signal:request.signal,credentials:'omit',referrerPolicy:'no-referrer',
        integrity:'sha256-m59YRwnBGdY/ut9ITOQlJgSXaXtxZr56L+Ng6MCxcag='
      });
      if(!response.ok)throw Error('Land outlines unavailable');
      return traceLand(await response.json(),new Path2D());
    }finally{clearTimeout(timer);}
  }

  function tint(box,{path,west,east}){
    const {w,h,sx,sy,u,v}=box, surface=document.createElement('canvas');
    surface.width=w;surface.height=h;
    const ctx=surface.getContext('2d',{willReadFrequently:true});
    for(let wrap=Math.ceil(u-.5/sx-east);wrap<=Math.floor(u+.5/sx-west);wrap++){
      ctx.setTransform(w*sx,0,0,h*sy,w*(.5+(wrap-u)*sx),h*(.5-v*sy));
      ctx.fill(path,'evenodd');
    }
    const mask=ctx.getImageData(0,0,w,h).data;
    surface.width=surface.height=0;
    for(let k=0;k<mask.length;k+=4)if(!box.survey?.[k/4])box.bytes[k+1]=255-mask[k+3];
    return {...box,coast:true,outline:true};
  }

  // Join heights before calculating gradients so a ridge crossing a tile
  // boundary has the same neighbours on either side. Gaps retain the base.
  function shade(box,tiles,parts){
    const {w,h,z}=box, grid=new Float32Array(w*h).fill(NaN);
    let count=0;
    const levels=new Map();
    for(const {key,x,y} of box.tiles){
      const tile=tiles.get(key);
      if(!tile)continue;
      if(tile.mapterhorn)levels.set(x+y*w,tile.mapterhorn);
      count++;
      for(let j=0;j<size;j++)grid.set(tile.subarray(j*size,(j+1)*size),(j+y)*w+x);
    }
    if(!count && !parts)return null;
    const survey=parts && LiveIbiza.insert(box,grid,parts);
    const bytes=new Uint8ClampedArray(4*w*h);
    let low=Infinity, high=-Infinity;
    for(let j=1;j<h-1;j++){
      const v=box.v+((j+.5)/h-.5)/box.sy;
      const metres=spacing(z,0)/Math.cosh(tau*(.5-v));
      for(let i=1;i<w-1;i++){
        const k=j*w+i, m=grid[k];
        const dx=grid[k+1]-grid[k-1], dy=grid[k+w]-grid[k-w];
        if(!Number.isFinite(m+dx+dy))continue;
        // A northwest cartographic light, independent of solar illumination.
        // The zero contour controls relief contrast only. Low elevations
        // on land must not be interpreted as a flooded coastal plain.
        low=Math.min(low,m);high=Math.max(high,m);
        // The surrounding EU-DEM tiles can encode the open Mediterranean
        // as a flat zero. Before the regional coast vector arrives, match
        // this water to the inset. The four OSM masks always take priority.
        const local=survey?.[k], flatSea=!!parts && !local && m===0;
        const sea=local ? Number(local>1) : flatSea?1:clamp((1-m)/2);
        const level=clamp(m/(local?700:3600)), depth=clamp(-m/5800);
        const soften=local ? 2 : levels.size ? 5 : 36;
        const slope=(dx+dy)/Math.sqrt((.36*metres+soften)**2+2*(dx*dx+dy*dy));
        const gain=(.91+.25*level+sea*(.25-.48*depth))*(1+(.53-.13*sea)*slope);
        const edge=local>2 ? (local-3)/250 : 1;
        bytes[4*k]=255*edge*edge*(3-2*edge)*clamp(Math.min(i,j,w-1-i,h-1-j)/4);
        bytes[4*k+1]=(local?local>1:flatSea || m<0)?255:0;
        bytes[4*k+2]=99+20*level-46*sea;
        bytes[4*k+3]=128*gain;
      }
    }
    const complete=!!parts && box.local.full;
    return {...box,bytes,grid,levels,survey,parts,partial:!complete && (count!==box.tiles.length || !!box.local && !parts),
      coast:!!parts || low>50 || high< -300,
      needLand:!complete && count>0 && low<=50 && high>=-300};
  }

  function create(redraw,fetchTile=load,fetchCoast=coast,index=null,ocean=null){
    const cache=new Map();
    let pending, current, timer, target, retryAt=0, land;
    function cancel(){
      clearTimeout(timer);
      // A settled land preview may still be awaiting its sea layer. After
      // an interrupted gesture, the same view must be allowed to finish.
      if(pending && current?.id===target)current.partial=true;
      pending?.abort();
      pending=null;
      target=null;
    }
    function show(box,parts,field){
      const base=shade(box,cache,parts);
      current=field?LiveOcean.paint(box,base,field):base;
      if(!base && current && !field.deep)current.partial=true;
      if(current?.needLand){
        // One independent download per visit, only near sea level. Keep
        // the bundled ocean tint until the checked outlines are available.
        land??=fetchCoast().catch(()=>null);
        const patch=current;
        land.then(path=>{
          if(path && current===patch){
            const coast=tint(base,path);
            current=field?LiveOcean.paint(box,coast,field):coast;
            redraw();
          }
        });
      }
      redraw();
    }
    async function acquire(box,view,radius,w,h){
      const request=pending=new AbortController();
      if(index && box.z>=8){
        await index.prepare();
        if(pending!==request)return;
        // The archive list is immediately available. Check the detailed
        // coverage once before paying for the first deep tile window.
        if(box.z===14 && !box.local){
          box=plan(view,radius,w,h,index);
          target=box.id;
        }
      }
      const mode=ocean && box.z>=6 ? ocean.probe(box) : 'land';
      const sea=()=>ocean.read(box,request.signal).catch(()=>null);
      let bathy=mode==='land'?null:sea(),parts;
      if(mode==='deep'){
        const data=await bathy;
        if(pending!==request)return;
        if(data?.deep){
          current=LiveOcean.paint(box,null,data);
          pending=null;redraw();return;
        }
      }
      // Ibiza's survey has its own coast. Its land stays usable while
      // bathymetry loads and when the depth services are offline.
      if(box.local){
        try{parts=await LiveIbiza.acquire(box);}catch{/* Fall back to global relief. */}
        if(pending!==request)return;
        if(parts){
          show(box,parts);
          if(box.local.full){
            const data=await bathy;
            if(pending!==request)return;
            pending=null;
            if(data)current=LiveOcean.paint(box,current,data);
            redraw();return;
          }
        }
      }
      // Land tiles and the depth export have independent deadlines.
      // Moving the camera still cancels both as one viewport.
      const tiles=new AbortController(),cancelTiles=()=>tiles.abort();
      request.signal.addEventListener('abort',cancelTiles,{once:true});
      const fetchWindow=index && box.z>=8 ? LiveTiles.loader(index,load,fetchTile,tiles.signal) : fetchTile;
      const timeout=setTimeout(cancelTiles,20000);
      // On a slow connection expose the centre before waiting for the
      // outer tiles. Avoid repeated shading as each tile arrives.
      const preview=setTimeout(()=>{
        if(pending===request && !current && cache.has(box.tiles[0].key))show(box,parts);
      },1800);
      const queue=box.tiles.slice();
      async function worker(){
        while(queue.length && !tiles.signal.aborted){
          const {key}=queue.shift();
          let tile=cache.get(key);
          if(!tile){
            try{tile=await fetchWindow(key,tiles.signal);}
            catch{continue;}
            if(tiles.signal.aborted)return;
          }
          cache.delete(key);
          cache.set(key,tile);
          if(cache.size>48)cache.delete(cache.keys().next().value);
        }
      }
      await Promise.all(Array.from({length:5},worker));
      clearTimeout(timeout);
      request.signal.removeEventListener('abort',cancelTiles);
      clearTimeout(preview);
      if(pending!==request)return;
      show(box,parts);
      // A small coastal feature can be absent from the scheduling grid.
      if(ocean && box.z>=6 && !bathy && (!current || current.needLand))bathy=sea();
      if(bathy){
        const data=await bathy;
        if(pending!==request)return;
        if(data)show(box,parts,data);
      }
      pending=null;
      if(ocean)redraw();
      if(!current || current.partial)retryAt=Date.now()+60000;
    }
    function update(view,radius,w,h,moving){
      if(view.zoom<4){cancel();current=null;return null;}
      if(moving){cancel();return current;}
      const box=plan(view,radius,w,h,index);
      if(!box){cancel();current=null;return null;}
      if(target===box.id && (!retryAt || Date.now()<retryAt))return current;
      cancel();
      target=box.id;
      retryAt=0;
      if(current?.id!==box.id || current.partial)timer=setTimeout(()=>acquire(box,{...view},radius,w,h),180);
      return current;
    }
    return {update,cancel,loading:()=>!!target && !retryAt && (!!pending || target!==current?.id || current.partial)};
  }

  // Inverse mapping shared by the Canvas path and the centre readout.
  function locate(box,u,s,out){
    const du=u-box.u;
    out[0]=.5+(du-Math.round(du))*box.sx;
    out[1]=.5+(mercator(s)-box.v)*box.sy;
    return out[0]>=0 && out[0]<1 && out[1]>=0 && out[1]<1;
  }
  function inspect(box,view,index){
    const p=[],u=.5+view.lon/360,s=Math.sin(view.lat*rad);
    if(!box || !locate(box,u,s,p))return null;
    const x=Math.floor(p[0]*box.w),y=Math.floor(p[1]*box.h),k=x+y*box.w;
    if(!box.bytes[4*k])return null;
    if(box.wet?.[k]){
      const {source,w}=box.ocean,cos=Math.cos(view.lat*rad);
      const step=source==='emodnet'?111320*cos/960:40075016.686*cos/(box.sx*w);
      return {source,step,height:box.grid[k]};
    }
    const local=box.parts && LiveIbiza.sample(box.parts,view);
    const step=spacing(box.z,view.lat);
    if(local!==undefined)return {source:local===null?'osm':'ign',height:local,step:Math.max(step,10)};
    const level=box.levels.get((x&~255)+(y&~255)*box.w);
    // The land product flattens water. A sea pixel is not a sounding.
    const water=box.coast?box.bytes[4*k+1]>=128:box.grid[k]===0;
    return level?{source:'mapterhorn',height:water?null:box.grid[k],step:spacing(level+1,view.lat),level,
      category:index?.at(u,mercator(s))}:{source:'mapzen',height:box.grid[k],step,level:box.z};
  }
  const centre=(box,view)=>inspect(box,view)?.source||false;
  const atCentre=(box,view)=>!!centre(box,view);
  globalThis.LiveTerrain={create,locate,inspect,centre,atCentre,spacing};
  if(typeof module!=='undefined')module.exports={...globalThis.LiveTerrain,plan,decode,shade,traceLand};
})();
