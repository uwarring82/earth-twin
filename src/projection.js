// Orthographic projection on the unit sphere. x east, y up, z toward observer.
(function(){
  'use strict';
  const rad=Math.PI/180;
  const wrap=lon=>((lon+180)%360+360)%360-180;
  function basis(lat,lon){
    const c=Math.cos(lat*rad),s=Math.sin(lat*rad);
    function project(p){
      const lat=p.lat*rad,h=(p.lon-lon)*rad, cp=Math.cos(lat),sp=Math.sin(lat),k=cp*Math.cos(h);
      return {x:cp*Math.sin(h), y:c*sp-s*k, z:s*sp+c*k};
    }
    function invert(x,y){
      const z2=1-x*x-y*y;
      if(z2 < -1e-12)return null;
      const z=Math.sqrt(Math.max(0,z2));
      return {lat:Math.asin(Math.max(-1,Math.min(1,c*y+s*z)))/rad,
        lon:wrap(lon+Math.atan2(x,c*z-s*y)/rad)};
    }
    return {project,invert,c,s,lon};
  }
  globalThis.Projection={basis,wrap};
  if(typeof module!=='undefined')module.exports=globalThis.Projection;
})();
