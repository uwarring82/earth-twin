// Fixed global maps and one local gauge. View settings never enter model.js.
(function(){
  'use strict';
  function create(evidence){
    const terrain=Terrain.create(evidence.terrain),clouds=Clouds.create(evidence.clouds);
    const gauge=evidence.water.stations[0];
    const isGauge=p=>p.lat===gauge.lat&&p.lon===gauge.lon;
    const staticMode=mode=>mode==='clouds'||mode==='relief';
    const levelAt=(p,date,minute)=>isGauge(p)?Water.at(gauge,date,minute):null;
    function inspect(p,date,minute){
      return {
        relief:{source:evidence.terrain.id,epoch:null,units:'metres above nominal sea level',cell:terrain.cell(p.lat,p.lon)},
        clouds:{source:evidence.clouds.id,period:evidence.clouds.period,units:'fraction',cell:clouds.cell(p.lat,p.lon)},
        water:isGauge(p)&&gauge.date===date?{source:evidence.water.id,datum:gauge.datum,date,
          units:'m',station:gauge.code,sample:levelAt(p,date,minute)}:null
      };
    }
    function transect(mode,lat){
      if(!staticMode(mode)||Math.abs(lat)>=90||!Number.isFinite(lat))return [];
      const grid=mode==='relief'?terrain:clouds,n=mode==='relief'?720:360;
      return Array.from({length:n},(_,i)=>grid.cell(lat,(i+.5)*360/n-180));
    }
    function exportProfile(mode,lat){
      const relief=mode==='relief';
      const rows=transect(mode,lat).map(cell=>[cell.lat,cell.lon,relief?cell.height:cell.fraction,
        relief?evidence.terrain.id:evidence.clouds.id,relief?'':evidence.clouds.period].join(','));
      return ['latitude_deg,longitude_deg,'+(relief?'elevation_m_nominal_sea_level':'cloud_fraction')+',source_id,month_utc',...rows].join('\r\n')+'\r\n';
    }
    return {terrain,clouds,gauge,isGauge,staticMode,levelAt,inspect,transect,exportProfile};
  }
  // Colour ramps interpolate linearly in display RGB. The numerical lookup
  // always uses the grid cell, independently of these display calculations.
  const reliefRamp=[[-10500,7,12,43],[-6500,12,36,82],[-4000,15,74,128],[-2000,22,121,161],
    [-400,50,164,188],[-1,108,205,208],[0,59,124,94],[300,100,154,103],[900,180,185,111],
    [1750,209,161,96],[3000,174,108,78],[4400,217,185,153],[6200,254,249,242]];
  const cloudRamp=[[0,21,36,72],[.25,28,92,139],[.5,61,163,187],[.75,171,221,231],[1,252,252,255]];
  function color(stops,val){
    let i=1;
    while(i<stops.length-1&&stops[i][0]<val)i++;
    const a=stops[i-1],b=stops[i],t=Math.min(1,Math.max(0,(val-a[0])/(b[0]-a[0])));
    return [1,2,3].map(k=>Math.round(a[k]+(b[k]-a[k])*t));
  }
  const reliefLUT=Array.from({length:16701},(_,i)=>color(reliefRamp,i-10500));
  const cloudLUT=Array.from({length:1001},(_,i)=>color(cloudRamp,i/1000));
  function paint(mode,env,lat,lon,pixels,p,x,y,shade=true){
    let rgb;
    if(mode==='clouds'){
      const v=env.clouds.smooth(lat,lon);
      if(v===null){
        rgb=(x+y)%10<4?[232,149,189]:[117,68,124];
      }else{
        rgb=cloudLUT[Math.round(v*1000)];
      }
    }else{
      const h=env.terrain.smooth(lat,lon);
      if(h===null)return;
      const tint=reliefLUT[Math.round(h)+10500];
      // Fixed cartographic illumination from the north-west. Gradient is
      // in grid units. It is not a metric slope or an irradiance estimate.
      const west=env.terrain.smooth(lat,lon< -179.5?lon+359.5:lon-.5);
      const north=env.terrain.smooth(Math.min(89.75,lat+.5),lon);
      const gain=shade?1+.39*Math.tanh((2*h-west-north)/1100):1;
      rgb=[tint[0]*gain,tint[1]*gain,tint[2]*gain];
    }
    for(let i=0;i<3;i++)pixels[p+i]=Math.min(255,Math.round(rgb[i]));
  }
  globalThis.Environment={create,paint,reliefRamp,cloudRamp,color};
  if(typeof module!=='undefined')module.exports=globalThis.Environment;
})();
