// EMODnet Bathymetry Consortium, DTM 2024 (CC BY 4.0).
// https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1
// Signed metres, referenced to Lowest Astronomical Tide. Display only.
(function(){
  'use strict';
  const cells=960; // 1/16 arc minute
  const endpoint='https://ows.emodnet-bathymetry.eu/wcs?SERVICE=WCS&VERSION=2.0.1'+
    '&REQUEST=GetCoverage&COVERAGEID=emodnet__mean';
  const extent={west:-36,south:15,east:43,north:90};

  function eligible({west,south,east,north}={}){
    return [west,south,east,north].every(Number.isFinite) &&
      west>=extent.west && south>=extent.south && east<=extent.east && north<=extent.north &&
      west<east && south<north && east-west<=.55+1e-12 && north-south<=.55+1e-12;
  }

  // Request the native grid with a two-cell interpolation margin. Clip
  // only this margin at the edge of the European coverage.
  function windowFor(bounds){
    if(!eligible(bounds))throw Error('Outside EMODnet window');
    const window={};
    for(const key of Object.keys(extent)){
      const n=bounds[key]*cells;
      window[key]=key==='west'||key==='south'?
        Math.max(extent[key],(Math.floor(n)-2)/cells):
        Math.min(extent[key],(Math.ceil(n)+2)/cells);
    }
    return window;
  }

  async function readText(response){
    // Cap the decompressed message even for a missing Content-Length.
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let result='',size=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)return result+decoder.decode();
      size+=value.byteLength;
      if(size>6000000){
        await reader.cancel();
        throw Error('Oversize EMODnet grid');
      }
      result+=decoder.decode(value,{stream:true});
    }
  }

  function parse(text,requested){
    // GeoServer's GridEnvelope indices can start at one. Use the actual
    // pixel-edge bounds, not the affine origin at the nominal index zero.
    const header=text.slice(0,4096);
    const match=/^Grid bounds: GeneralBounds\[\(([^,]+), ([^)]+)\), \(([^,]+), ([^)]+)\)\]/.exec(header);
    const range=/^Grid range: GridEnvelope2D\[(\d+)\.\.(\d+), (\d+)\.\.(\d+)\]/m.exec(header);
    const band=/^Band 0:\r?\n/m.exec(header);
    if(!match||!range||!band||!header.includes('AUTHORITY["EPSG","4326"]'))
      throw Error('Invalid EMODnet header');
    const [west,south,east,north]=match.slice(1).map(Number);
    const w=range[2]-range[1]+1,h=range[4]-range[3]+1;
    const bounds={west,south,east,north};
    if(!(w>0 && w<=536 && h>0 && h<=536) ||
      !Object.keys(bounds).every(k=>Math.abs(bounds[k]-requested[k])<1.01/cells) ||
      Math.abs((east-west)*cells-w)>1e-5 || Math.abs((north-south)*cells-h)>1e-5)
      throw Error('Invalid EMODnet geometry');
    const rows=text.slice(band.index+band[0].length).trim().split(/\r?\n/);
    if(rows.length!==h)throw Error('Invalid EMODnet row count');
    const grid=new Float32Array(w*h);
    for(let j=0;j<h;j++){
      const values=rows[j].trim().split(/\s+/);
      if(values.length!==w)throw Error('Invalid EMODnet column count');
      for(let i=0;i<w;i++){
        const s=values[i],z=Number(s);
        if(!s || (s!=='NaN' && !Number.isFinite(z)))throw Error('Invalid EMODnet sample');
        grid[j*w+i]=z>=-12000 && z<=10000 ? z : NaN;
      }
    }
    return {...bounds,w,h,grid};
  }

  async function fetchGrid(bounds,signal){
    const box=windowFor(bounds);
    const url=endpoint+'&SUBSET=Lat('+box.south+','+box.north+')'+
      '&SUBSET=Long('+box.west+','+box.east+')&FORMAT=text/plain';
    const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok || response.headers.get('content-type')?.split(';')[0]!=='text/plain')
      throw Error('EMODnet unavailable');
    return parse(await readText(response),box);
  }

  globalThis.LiveEmodnet={eligible,fetchGrid};
  if(typeof module!=='undefined')module.exports={eligible,fetchGrid,windowFor,parse};
})();
