'use strict';
// The mount path determines the active record. Only a position, never a
// measurement date or a reentry location, is inherited from the globe.
const NemoData=(()=>{
  const pages=['horizon','float','profile','relief','atv','archive'];
  const photos=['deck','approach','orbit','flight','breakup','reflections'];
  function route(hash){
    const parts=hash.split('/');
    if(parts.length<3||parts.length>4||parts[0]!=='#place'||parts[1]!=='point-nemo'||
       (parts.length===4&&parts[3]!=='2002'))return null;
    const id=parts[2];
    if(!pages.includes(id)&&!photos.includes(id))return null;
    return {id,position:parts[3]?'dcw-2002':'osm-2022'};
  }
  const link=(id,pos)=>'#place/point-nemo/'+id+(pos==='dcw-2002'?'/2002':'');
  function nearest(g,p){
    const n=3600/g.step_arcsec;
    const x=Math.floor((180+p.lon)*n)-g.first_col,y=Math.floor((90-p.lat)*n)-g.first_row;
    if(!Number.isFinite(x+y)||x<0||y<0||x>=g.width||y>=g.height)throw new RangeError('Outside the relief grid');
    return y*g.width+x;
  }
  function cell(g,index){
    const y=Math.floor(index/g.width),x=index%g.width;
    if(index<0||index>=g.width*g.height||!Number.isInteger(index))throw new RangeError('Invalid grid cell');
    return {lat:90-(g.first_row+y+.5)*g.step_arcsec/3600,lon:(g.first_col+x+.5)*g.step_arcsec/3600-180,depth:g.depth[y][x]};
  }
  // Spherical initial direction, consistent with the guide arcs on the globe.
  // Distances are independently computed on WGS 84 in point-nemo.json.
  function bearing(p,q){
    const r=Math.PI/180,a=p.lat*r,b=q.lat*r,d=(q.lon-p.lon)*r;
    return (Math.atan2(Math.sin(d)*Math.cos(b),Math.cos(a)*Math.sin(b)-Math.sin(a)*Math.cos(b)*Math.cos(d))/r+360)%360;
  }
  // Find the Sun descending through 4 degrees, using the existing ephemeris.
  // At this longitude one such crossing occurs in each UTC day.
  function evening(t,p){
    const start=Math.floor(t/86400000)*86400000;
    let best=null,delta=Infinity;
    for(let i=0;i<1440;i++){
      const ms=start+60000*i,local=Solar.local(Solar.at(ms),p.lat,p.lon);
      if(local.az>180&&Math.abs(local.alt-4)<delta){delta=Math.abs(local.alt-4);best=ms;}
    }
    return best??t;
  }
  return {pages,photos,route,link,cell,nearest,bearing,evening};
})();
