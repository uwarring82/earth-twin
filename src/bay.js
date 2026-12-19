// The hour labels link two observation windows. They do not imply simultaneity.
(function(){
  'use strict';
  function create({sky,gauges}){
    if(sky.date!==gauges.date)throw Error('Different dates for the comparison');
    const {north,south,east,west,width,height}=sky;
    const project=(lat,lon)=>({x:(lon-west)/(east-west),y:(north-lat)/(north-south)});
    function gridCell(row,col){
      if(!Number.isInteger(row)||!Number.isInteger(col)||row<0||row>=height||col<0||col>=width)return null;
      return {row,col,lat:north-(row+.5)*(north-south)/height,lon:west+(col+.5)*(east-west)/width};
    }
    function locate({lat,lon}){
      const {x,y}=project(lat,lon);
      return gridCell(Math.floor(y*height),Math.floor(x*width));
    }
    const frame=h=>sky.frames.find(f=>f.hour===h)??null;
    function inspect(hour,cell){
      const f=frame(hour);
      if(!f||!cell||!gridCell(cell.row,cell.col))return null;
      const code=f.mask[cell.row*width+cell.col];
      return {code:code==='9'?null:Number(code),start:f.start,end:f.end};
    }
    const getSample=(s,h)=>s.samples.find(a=>a.hour===h&&a.valid===true&&Number.isFinite(a.level))??null;
    function snapshot(hour,index,cell){
      const station=gauges.stations[index];
      if(!station||!Number.isInteger(hour)||hour<0||hour>=24)throw RangeError('Outside the gauge record');
      return {view:'chesapeake',gauge:{source:gauges.id,station:station.id,lat:station.lat,lon:station.lon,
        datum:gauges.datum,units:gauges.units,utc:gauges.date+'T'+String(hour).padStart(2,'0')+':00:00Z',
        sample:getSample(station,hour)},cloud:{source:sky.id,gridCell:cell,scan:inspect(hour,cell),
        codes:sky.codes,limits:'Binary classification includes probable estimates. Scan times apply to the scene.'}};
    }
    function csv(){
      const rows=['station_id,latitude_deg,longitude_deg,gauge_utc,level_m_NAVD88,sigma_m,inferred,limit_flag,valid,cloud_cell_N,cloud_cell_E,scan_start_utc,scan_end_utc,cloud_or_probably_cloudy'];
      for(const s of gauges.stations){
        const c=locate(s);
        for(const a of s.samples){
          const f=inspect(a.hour,c),v=getSample(s,a.hour);
          rows.push([s.id,s.lat,s.lon,gauges.date+'T'+String(a.hour).padStart(2,'0')+':00:00Z',
            v?.level,v?.sigma,a.flags?.[0],a.flags?.[1],!!v,c?.lat,c?.lon,f?.start,f?.end,f?.code].join(','));
        }
      }
      return rows.join('\r\n')+'\r\n';
    }
    return {project,gridCell,locate,frame,inspect,getSample,snapshot,csv};
  }
  globalThis.Bay={create};
  if(typeof module!=='undefined')module.exports=globalThis.Bay;
})();
