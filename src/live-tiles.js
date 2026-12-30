// Mapterhorn publishes 512² Terrarium rasters. One z tile spans the same
// four cells as the corresponding 256² XYZ tiles at z+1 in LiveTerrain.
// Keep a single coordinate system for hillshade, contours and the inset.
(function(){
  'use strict';
  function coverage(data){
    let cells,promise;
    const prepare=()=>promise??=(async()=>{
      try{
        const raw=Uint8Array.from(atob(data.cells),c=>c.charCodeAt(0));
        const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'));
        const buf=await new Response(stream).arrayBuffer();
        if(buf.byteLength===4194304)cells=new Uint8Array(buf);
      }catch{/* An absent index only disables the request optimization. */}
    })();
    function lookup(x,y){
      if(!cells)return null;
      const i=y*4096+x;
      return (cells[i>>2]>>((i&3)*2))&3;
    }
    function region(x,y){
      return data.regions[(y>>6)*64+(x>>6)]==='1';
    }
    function at(u,v){
      return lookup(Math.floor((u-Math.floor(u))*4096),Math.max(0,Math.min(4095,Math.floor(v*4096))));
    }
    // A one-cell border lets a viewer cross into finer coverage. Mixed
    // cells are only hints, never evidence of a particular pixel's origin.
    function fine(u,v){
      const x=Math.floor(u*4096),y=Math.floor(v*4096);
      for(let j=Math.max(0,y-1);j<=Math.min(4095,y+1);j++){
        for(let i=x-1;i<=x+1;i++){
          const a=i&4095;
          if(region(a,j) && (!cells || lookup(a,j)>=2))return true;
        }
      }
      return false;
    }
    return {prepare,lookup,at,region,fine};
  }

  function crop(data,x,y){
    const block=new Float32Array(256*256);
    for(let j=0;j<256;j++){
      const i=(j+(y&1)*256)*512+(x&1)*256;
      block.set(data.subarray(i,i+256),j*256);
    }
    return block;
  }

  // At a regional archive boundary, a missing z13 section can still
  // use the z12 planet tile. Interpolate around the parent pixel centres.
  function parent(data,x,y){
    const block=new Float32Array(256*256);
    for(let j=0;j<256;j++){
      const v=Math.max(0,(y&3)*128+j/2-.25),b=Math.floor(v),t=v-b;
      for(let i=0;i<256;i++){
        const u=Math.max(0,(x&3)*128+i/2-.25),a=Math.floor(u),s=u-a;
        const k=b*512+a,r=k+(a<511?1:0),d=b<511?512:0;
        block[j*256+i]=(data[k]*(1-s)+data[r]*s)*(1-t)+(data[k+d]*(1-s)+data[r+d]*s)*t;
      }
    }
    return block;
  }

  // Share each 512² download between all interested workers in a view.
  // Only 256² windows enter the bounded cross-view LRU. A cancelled
  // request must never poison the next view's copy of the same tile.
  function loader(index,fetchRaster,fallback,signal){
    const pending=new Map();
    function read(z,x,y){
      const key=z+'/'+x+'/'+y;
      if(!pending.has(key)){
        pending.set(key,fetchRaster(key,signal,true).catch(()=>null));
      }
      return pending.get(key);
    }
    return async key=>{
      const [z,x,y]=key.split('/').map(Number);
      let tile,level=z-1;
      const cx=x>>2,cy=y>>2;
      if(z===14){
        const hint=index.lookup(cx,cy);
        if(index.region(cx,cy) && (hint===null || hint>=2))tile=await read(13,x>>1,y>>1);
        if(!tile && !signal.aborted){
          level=12;
          tile=await read(12,cx,cy);
        }
      }else{
        tile=await read(level,x>>1,y>>1);
      }
      if(signal.aborted)throw Error('Cancelled terrain');
      // Some offshore tiles exist but have no bathymetry. Keep the
      // previous ocean layer for wholly empty marine tiles.
      if(!tile || (tile[0]===0 && tile.every(m=>m===0)))return fallback(key,signal);
      const block=level===z-1?crop(tile,x,y):parent(tile,x,y);
      block.mapterhorn=level;
      return block;
    };
  }
  globalThis.LiveTiles={coverage,loader};
  if(typeof module!=='undefined')module.exports={coverage,loader,crop,parent};
})();
