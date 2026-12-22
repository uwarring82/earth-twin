'use strict';
(()=>{
  const from=Date.UTC(2000,0,1),before=Date.UTC(2031,0,1);
  const inRange=ms=>typeof ms==='number'&&Number.isFinite(ms)&&ms>=from&&ms<before;
  const instant=ms=>new Date(ms).toISOString().slice(0,16)+'Z';
  const isSun=hash=>typeof hash==='string'&&(hash==='#sun'||hash.startsWith('#sun/'));
  function parse(hash){
    if(typeof hash!=='string'||!/^#sun\/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(hash))return null;
    const value=hash.slice(5),ms=Date.parse(value);
    return inRange(ms)&&instant(ms)===value?ms:null;
  }
  const moon=ms=>inRange(ms)?'https://uwarring82.github.io/moon-twin/surface.html?site=apollo11&mode=replay&time='+instant(ms)+'&target=Earth':null;
  const api=Object.freeze({parse,isSun,moon});
  globalThis.Links=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
