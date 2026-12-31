// Display-only NOAA NCEI bathymetry. Export a north-up window directly
// in the Web Mercator frame used by LiveTerrain, including its border.
(function(){
  'use strict';
  const endpoint='https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage';
  const halfWorld=Math.PI*6378137;

  function windows(box){
    const n=2**box.z;
    // Snap to integer tile boundaries before splitting. A single scale
    // on both sides keeps the pixel centres one step apart at ±180°.
    const left=Math.round((box.u-.5/box.sx)*n),top=Math.round((box.v-.5/box.sy)*n);
    const cols=box.w/256,rows=box.h/256;
    const longest=Math.max(box.w,box.h);
    const side=longest<=768?256:longest<=1536?128:64;
    if(!(Number.isInteger(n) && n>=16 && Number.isInteger(left) && Number.isInteger(top)
      && Number.isInteger(cols) && Number.isInteger(rows) && cols>0 && rows>0
      && longest<=2048 && top>=0 && top+rows<=n))throw Error('Invalid NOAA extent');
    const parts=[];
    for(let i=0;i<cols;){
      const x=((left+i)%n+n)%n,count=Math.min(n-x,cols-i);
      const metres=t=>(2*t/n-1)*halfWorld;
      const bbox=[metres(x),-metres(top+rows),metres(x+count),-metres(top)]
        .map(m=>m.toFixed(4)).join(',');
      const w=count*side,h=rows*side;
      const url=endpoint+'?bbox='+bbox+'&bboxSR=3857&imageSR=3857&size='+w+','+h+
        '&format=bip&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image';
      parts.push({x:i*side,w,h,url});
      i+=count;
    }
    return {w:cols*side,h:rows*side,parts};
  }

  // This single-band BIP export has little-endian Float32 metres followed
  // by a validity bitmap, most significant bit first. Rows are byte-aligned.
  // Masked water must not silently turn into a zero-elevation shoreline.
  function unpack(buffer,part,grid,stride){
    const {w,h,x}=part,size=w*h;
    if(buffer.byteLength!==4*size+size/8)throw Error('Unexpected NOAA raster size');
    const values=new DataView(buffer,0,4*size),mask=new Uint8Array(buffer,4*size);
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
      const m=values.getFloat32(4*k,true);
      grid[j*stride+x+i]=(mask[k>>3]&(128>>(k&7))) && m>=-12000 && m<=10000 ? m : NaN;
    }
  }

  async function readRaster(response,{w,h}){
    const reader=response.body.getReader(),bytes=new Uint8Array(4*w*h+w*h/8);
    let offset=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(offset+value.length>bytes.length){
        await reader.cancel();
        throw Error('Unexpected NOAA raster size');
      }
      bytes.set(value,offset);offset+=value.length;
    }
    if(offset!==bytes.length)throw Error('Unexpected NOAA raster size');
    return bytes.buffer;
  }

  async function fetchGrid(box,signal,read=fetch){
    const {w,h,parts}=windows(box),grid=new Float32Array(w*h);
    await Promise.all(parts.map(async part=>{
      const response=await read(part.url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok || response.headers.get('content-type')?.split(';')[0]!=='application/octet-stream')
        throw Error('NOAA terrain unavailable');
      const buffer=await readRaster(response,part);
      if(signal?.aborted)throw Error('Cancelled NOAA terrain');
      unpack(buffer,part,grid,w);
    }));
    if(!grid.some(Number.isFinite))throw Error('Empty NOAA terrain');
    return {w,h,grid};
  }

  globalThis.LiveNoaa={fetchGrid};
  if(typeof module!=='undefined')module.exports={fetchGrid,windows,unpack};
})();
