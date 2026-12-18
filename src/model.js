// One clock, two conventions. The instantaneous view uses the timestamp.
// The irradiance diagnostic uses the preceding minute's midpoint.
(function(){
  'use strict';
  const dateOK = d => typeof d === 'string' && /^20(0\d|1\d|2\d|30)-\d\d-\d\d$/.test(d)
    && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d;
  function geometry(date, minute, point){
    if (!dateOK(date) || !Number.isInteger(minute) || minute<0 || minute>=1440) throw RangeError('Bad UTC');
    const t = Date.parse(date) + minute*60000, sun = Solar.at(t);
    return {t, sun, ...Solar.local(sun,point.lat,point.lon)};
  }
  function series(date,point){
    return Array.from({length:1440},(_,i)=>geometry(date,i,point).alt);
  }
  function matches(archive,date,point){
    return date===archive.date && point.lat===archive.station.lat && point.lon===archive.station.lon;
  }
  function record(archive,i){
    const row=archive.rows[i];
    if (!row || row[0]!==i) throw RangeError('Invalid record index');
    const mid=Closure.midpoint(Date.parse(archive.date)+i*60000);
    const alt=Solar.local(Solar.at(mid),archive.station.lat,archive.station.lon).alt;
    const [,ghi,dni,dhi,...rest]=row;
    const result=Closure.sample(row,alt),zenith=row[7];
    const archivedResidual=result.eligible && Number.isFinite(zenith) && zenith>=0 && zenith<=180
      ?ghi-(dhi+dni*Math.cos(zenith*Math.PI/180)):null;
    return {i,mid,alt,ghi,dni,dhi,flags:rest.slice(0,3),zenith,archivedResidual,station:archive.station.code,...result};
  }
  function stats(day){
    const r=day.filter(s=>s.eligible).map(s=>s.residual), n=r.length;
    return {n,mean:n?r.reduce((a,b)=>a+b,0)/n:null,
      rms:n?Math.sqrt(r.reduce((a,b)=>a+b*b,0)/n):null};
  }
  function csv(day){
    return ['station_code,end_utc,minute_of_day_utc,midpoint_utc,ghi_W_m-2,dni_W_m-2,dhi_W_m-2,ghi_qc,dni_qc,dhi_qc,alt_mid_deg,component_sum_W_m-2,residual_W_m-2,archive_zenith_deg,residual_archive_angle_W_m-2,eligible',
      ...day.map(s=>[s.station,new Date(s.mid+30000).toISOString(),s.i,new Date(s.mid).toISOString(),s.ghi,s.dni,s.dhi,...s.flags,s.alt.toFixed(7),
        s.sum?.toFixed(5)??'',s.residual?.toFixed(5)??'',s.zenith,s.archivedResidual?.toFixed(5)??'',+s.eligible].join(','))].join('\r\n')+'\r\n';
  }
  function stationMinute(hash){
    const m=/^#station\/([01]\d|2[0-3]):([0-5]\d)$/.exec(hash);
    return m?Number(m[1])*60+Number(m[2]):null;
  }
  const api=Object.freeze({dateOK,geometry,series,matches,record,stats,csv,stationMinute});
  globalThis.Model=api;
  if (typeof module!=='undefined') module.exports=api;
})();
