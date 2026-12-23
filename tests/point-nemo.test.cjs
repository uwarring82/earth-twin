'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/places/point-nemo.json'),'utf8'));

// Vincenty's inverse on WGS 84. These six short, non-antipodal paths converge.
function distance(p,q){
  const rad=Math.PI/180,a=6378137,f=1/298.257223563,b=a*(1-f);
  const u1=Math.atan((1-f)*Math.tan(p.lat*rad)),u2=Math.atan((1-f)*Math.tan(q.lat*rad));
  const s1=Math.sin(u1),c1=Math.cos(u1),s2=Math.sin(u2),c2=Math.cos(u2);
  const L=(q.lon-p.lon)*rad;
  let lambda=L,sinSigma,cosSigma,sigma,cosSqAlpha,cos2SigmaM,converged=false;
  for(let i=0;i<200;i++){
    sinSigma=Math.hypot(c2*Math.sin(lambda),c1*s2-s1*c2*Math.cos(lambda));
    cosSigma=s1*s2+c1*c2*Math.cos(lambda);
    sigma=Math.atan2(sinSigma,cosSigma);
    const sinAlpha=c1*c2*Math.sin(lambda)/sinSigma;
    cosSqAlpha=1-sinAlpha*sinAlpha;
    cos2SigmaM=cosSqAlpha?cosSigma-2*s1*s2/cosSqAlpha:0;
    const C=f/16*cosSqAlpha*(4+f*(4-3*cosSqAlpha));
    const next=L+(1-C)*f*sinAlpha*(sigma+C*sinSigma*(cos2SigmaM+C*cosSigma*(-1+2*cos2SigmaM**2)));
    if(Math.abs(next-lambda)<1e-13){converged=true;break;}
    lambda=next;
  }
  assert.ok(converged,'inverse geodesic converges');
  const uSq=cosSqAlpha*(a*a-b*b)/(b*b);
  const A=1+uSq/16384*(4096+uSq*(-768+uSq*(320-175*uSq)));
  const B=uSq/1024*(256+uSq*(-128+uSq*(74-47*uSq)));
  const delta=B*sinSigma*(cos2SigmaM+B/4*(cosSigma*(-1+2*cos2SigmaM**2)-B/6*cos2SigmaM*(-3+4*sinSigma**2)*(-3+4*cos2SigmaM**2)));
  return b*A*(sigma-delta)/1000;
}

test('all six WGS 84 distances agree within 0.05 km; only 2022 is equidistant',()=>{
  for(const p of data.positions){
    const distances=data.coasts.points.map(q=>{
      const km=distance(p,q);
      assert.ok(Math.abs(km-data.coasts.distance_km[p.id][q.id])<=.05,p.id+' / '+q.id+': '+km);
      return km;
    });
    assert.equal(Math.max(...distances)-Math.min(...distances)<=.05,p.id==='osm-2022');
  }
});

test('coordinates and distances retain the supplied precision and values',()=>{
  assert.deepEqual(data.positions.map(p=>[p.id,p.lat,p.lon,p.published_distance_km]),[
    ['osm-2022',-49.0025795,-123.3918598,2701.066],['dcw-2002',-48.8754854,-123.3925193,2688.221]
  ]);
  assert.deepEqual(data.coasts.points.map(p=>[p.id,p.lat,p.lon]),[
    ['ducie',-24.68895,-124.78681],['motu-nui',-27.20221,-109.45354],['maher',-73.19049,-127.03948]
  ]);
  assert.deepEqual(data.coasts.distance_km,{
    'osm-2022':{'ducie':2701.07,'motu-nui':2701.07,'maher':2701.07},
    'dcw-2002':{'ducie':2686.95,'motu-nui':2689.04,'maher':2715.18}
  });
});

test('every evidence section has a known kind and every source reference resolves',()=>{
  const kinds=['computed','modelled','published','drawn'];
  assert.deepEqual(Object.keys(data.kinds).sort(),kinds.slice().sort());
  for(const k of kinds)assert.ok(data.kinds[k].length);
  const metadata=new Set(['id','name','definition','accessed_utc_date','kinds','sources','review_status']);
  for(const [key,value] of Object.entries(data)){
    if(metadata.has(key))continue;
    for(const section of Array.isArray(value)?value:[value])assert.ok(kinds.includes(section.kind),key);
  }
  function walk(value){
    if(!value||typeof value!=='object')return;
    if('kind' in value)assert.ok(kinds.includes(value.kind));
    if('source' in value){
      assert.ok(Object.hasOwn(data.sources,value.source),value.source);
      const s=data.sources[value.source];
      assert.ok(s.title&&s.rights);assert.equal(new URL(s.url).protocol,'https:');
    }
    Object.values(value).forEach(walk);
  }
  walk(data);
});

test('place routing restores selection and layer, keeps UTC controls, and hides station readings',()=>{
  const vm=require('node:vm');
  const nodes=new Map();
  function node(id){
    if(!nodes.has(id))nodes.set(id,{
      hidden:false,value:'',dataset:{},style:{setProperty(){}},classList:{toggle(){},add(){},remove(){}},
      attributes:{},setAttribute(k,v){this.attributes[k]=v;},append(){},focus(){this.focused=true;},
      close(){},showModal(){},querySelector(){return {outerHTML:''};}
    });
    return nodes.get(id);
  }
  const radios=data.positions.map(p=>Object.assign(node(p.id),{value:p.id}));
  const layers=['solar','relief','water','clouds'].map(key=>Object.assign(node(key),{dataset:{layer:key}}));
  const location={hash:'#relief',protocol:'file:'};
  let picked,last,guidePoints;
  const focused=[];
  const globe={focus(p,overview){if(p.name==='Point Nemo')focused.push(!!overview);},changeZoom(){},layers(){},guides(p){guidePoints=p;},update(p,s,mode){last={point:p,mode};}};
  const context={
    document:{getElementById:node,createElement:()=>node('created'),addEventListener(){},
      querySelectorAll(selector){return selector==='[data-layer]'?layers:selector==='[name=nemoPosition]'?radios:[];}},
    location,history:{replaceState(a,b,hash){location.hash=hash;}},window:{scrollTo(){}},
    matchMedia:()=>({matches:true,addEventListener(){}}),cancelAnimationFrame(){},
    Intl,Date,console,URL,Blob,setTimeout,
    twinReview:status=>'Review state '+status.state,
    EVIDENCE:{pointNemo:data,observations:{station:{name:'Station',lat:37,lon:-105},date:'2016-01-01',rows:[0]}},
    Model:{record:()=>({}),stats:()=>({n:1,mean:0,rms:0}),matches:()=>false,
      geometry:(date,minute)=>({t:Date.parse(date+'T00:00Z')+minute*60000,alt:10,az:20,sun:{lat:1,lon:2}}),
      series:()=>[1,2],dateOK:()=>true,stationMinute:()=>null},
    globeView:(el,pick)=>{picked=pick;return globe;},atlasPanel:()=>()=>{},
    fieldView:()=>({show(){},stop(){}}),plot:()=>({refresh(){},move(){}})
  };
  vm.createContext(context);
  for(const name of ['point-nemo','links','app'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/'+name+'.js'),'utf8'),context);
  context.env={gauge:{name:'Gauge',lat:1,lon:2,date:'2016-01-01'},isGauge:()=>false};
  const app=vm.runInContext('observatory(env)',context);
  app.open();picked({lat:12.345,lon:67.89});
  const previous=last.point;
  function open(){location.hash='#place/point-nemo';app.open();}
  open();
  assert.equal(last.point.id,'osm-2022');assert.equal(last.mode,'solar');
  assert.ok(node('nemoMoon').href.includes('time='+new Date().toISOString().slice(0,10)),'opens in the present');
  assert.equal(guidePoints.length,3);assert.equal(node('nemoTitle').focused,true);
  assert.equal(node('readings').hidden,true);assert.equal(node('elsewhere').hidden,true);
  assert.ok(focused.length&&focused.every(overview=>!overview),'the globe centres on the point, not the overview');
  assert.ok(node('nemoCard').innerHTML.includes('Review state '+data.review_status.position.state));
  assert.match(node('nemoCard').innerHTML,/2002 follows Lukatela.*Guinness World Records.*1992/);
  radios[1].onchange();assert.equal(last.point.id,'dcw-2002');
  assert.match(node('nemoCard').innerHTML,/3524 m/);assert.match(node('nemoCard').innerHTML,/2686.95 km/);
  node('time').onchange({target:{value:'12:34'}});
  node('date').value='2026-12-22';node('changeDate').onsubmit({preventDefault(){}});
  assert.equal(last.point.id,'dcw-2002');
  assert.match(node('nemoMoon').href,/time=2026-12-22T12:34Z&target=Earth$/);
  assert.equal(node('nemoMoon').href,node('moonLink').href);
  location.hash='#relief';app.open(); // browser Back
  assert.equal(last.point,previous);assert.equal(last.mode,'relief');assert.equal(guidePoints.length,0);
  open();assert.equal(last.point.id,'osm-2022'); // browser Forward defaults to 2022
  node('leaveNemo').onclick();assert.equal(last.point,previous);assert.equal(last.mode,'relief');
  open();location.hash='#live';app.pause();assert.equal(last.point,previous);assert.equal(last.mode,'relief');
  open();location.hash='#sun/2026-12-22T11:00Z';app.open();
  assert.equal(last.point.name,'Station');assert.equal(last.mode,'solar');assert.equal(node('time').value,'11:00');
  assert.equal(location.hash,'#sun/2026-12-22T11:00Z');assert.equal(node('nemoView').hidden,true);
  node('scrub').oninput({target:{value:'661'}});
  assert.equal(location.hash,'#solar');
});
