// Entry of the published telescope module. scripts/build.py places the
// surface layers above this text and fills in the release and checksums.
const files=__FILES__;
const folder=new URL('./',import.meta.url);

// Every file is pinned by the module that asks for it.
async function read(name){
  const response=await fetch(new URL(name,folder),{integrity:files[name],credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Earth Twin '+name+' is unavailable');
  return response;
}
async function pixels(name){
  const url=URL.createObjectURL(await (await read(name)).blob());
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const back=document.createElement('canvas'), w=back.width=img.width, h=back.height=img.height;
    const c=back.getContext('2d');
    c.drawImage(img,0,0);
    const bytes=c.getImageData(0,0,w,h).data;
    back.width=back.height=0;
    return {w,h,bytes};
  }finally{URL.revokeObjectURL(url);}
}
const load={
  maps:()=>Promise.all(['map-day.webp','map-night.webp','map-relief.webp'].map(pixels)),
  coverage:async()=>(await read('terrain-coverage.json')).json(),
  coarse:async()=>(await read('terrain.json')).json()
};

// A host checks api before use. It changes when a host must change.
export const version=__VERSION__, api=1;
export const credits=LiveScope.credits, maxZoom=LiveScope.maxZoom;
export function create(host,options={}){
  return LiveScope.create(host,{...options,load});
}
