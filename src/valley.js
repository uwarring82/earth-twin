'use strict';
// Single static, point-registered SRTM crop. A missing post must never
// participate in a slope or a profile, so reject grids with new gaps.
function valleyGrid(d) {
  const {width:w,height:h}=d;
  if (d.id!=='srtmgl1-n37w106-6s'||w!==397||h!==265||d.stepArcsec!==6||
      d.north!==37.9||d.west!==-105.98||d.units!=='m'||d.vertical!=='EGM96'||
      d.horizontal!=='WGS 84'||d.missing!==0||d.encoding!=='base64 int16 little-endian, row-major from northwest')
    throw new RangeError('Unexpected San Luis Valley grid');
  const bytes=atob(d.values);
  if(bytes.length!==w*h*2)throw new RangeError('Unexpected sample count');
  const z=new Int16Array(w*h);
  let high=0;
  for(let k=0;k<z.length;k++){
    z[k]=bytes.charCodeAt(2*k)|(bytes.charCodeAt(2*k+1)<<8);
    if(z[k]<2276||z[k]>4269)throw new RangeError('Invalid SRTM post');
    if(z[k]>z[high])high=k;
  }
  function point(r,c){
    if(!Number.isInteger(r)||!Number.isInteger(c)||r<0||r>=h||c<0||c>=w)return null;
    return {row:r,column:c,lat:(d.north*3600-r*6)/3600,lon:(d.west*3600+c*6)/3600,height_m:z[r*w+c]};
  }
  function csv(r){
    const rows=['source,row,column,latitude_deg_north,longitude_deg_east,height_m_egm96'];
    for(let i=0;i<w;i++){
      const p=point(r,i);
      rows.push([d.id,r,i,p.lat,p.lon,p.height_m].join(','));
    }
    return rows.join('\r\n')+'\r\n';
  }
  return {point,csv,z,w,h,high:point(Math.floor(high/w),high%w)};
}

function valleyView(EVIDENCE,save){
  const grid=valleyGrid(EVIDENCE.dem),{w,h,z}=grid;
  const $=id=>document.getElementById(id);
  const map=$('vMap'),plot=$('vPlot'),shade=$('vShade');
  const marks={vHome:grid.point(120,36),vShared:grid.point(90,138),vHighest:grid.high};
  let selected=marks.vHome,painted=null;
  const format=m=>m.toLocaleString('en-US')+' m';
  const position=p=>p.lat.toFixed(5)+'°N · '+Math.abs(p.lon).toFixed(5)+'°W';
  const clamp=(n,max)=>Math.max(0,Math.min(max,n));
  // Green through ochre to pale peaks. Non-uniform stops resolve the valley floor.
  const stops=[[2200,15,37,59],[2276,22,63,76],[2310,47,114,113],[2380,93,155,126],[2650,172,184,122],
    [3090,219,176,107],[3580,176,113,77],[3890,203,166,143],[4400,255,255,250]];
  function paint(){
    if(painted===shade.checked)return;
    const ctx=map.getContext('2d');
    if(!ctx)return;
    const image=ctx.createImageData(w,h);
    for(let k=0;k<z.length;k++){
      const v=z[k],j=Math.min(stops.length-2,stops.findLastIndex(s=>v>=s[0]));
      const a=stops[j],b=stops[j+1],f=Math.min(1,(v-a[0])/(b[0]-a[0]));
      let gain=1;
      if(shade.checked){
        // Illustrative NW light. Exaggerate gradients only for the visual layer.
        const x=k%w,y=Math.floor(k/w);
        const dx=(z[x===w-1?k:k+1]-z[x===0?k:k-1])/(x===0||x===w-1?147:294);
        const dy=(z[y===h-1?k:k+w]-z[y===0?k:k-w])/(y===0||y===h-1?185:370);
        gain=.45+.55*clamp((1+2.6*(dx+dy))/Math.hypot(1,2.6*dx,2.6*dy),1.65);
      }
      for(let t=0;t<3;t++)image.data[4*k+t]=gain*(a[t+1]+f*(b[t+1]-a[t+1]));
      image.data[4*k+3]=255;
    }
    ctx.putImageData(image,0,0);
    painted=shade.checked;
  }
  const left=44,right=9;
  function profile(){
    const W=plot.clientWidth,H=plot.clientHeight;
    if(W<=left+right||!H)return;
    const X=c=>left+(W-left-right)*c/(w-1),Y=m=>10+(H-38)*(4400-m)/2200;
    let s='<svg aria-hidden="true" font-family="var(--mono)" font-size="12" fill="#b5c5d5">';
    for(const a of [2300,3000,3700,4300]){
      s+='<path d="M'+left+' '+Y(a)+' H'+(W-right)+'" stroke="#314153"/><text x="'+(left-7)+'" y="'+(Y(a)+4)+'" text-anchor="end">'+a+'</text>';
    }
    for(const i of [0,198,396]){
      const label=Math.abs(grid.point(selected.row,i).lon).toFixed(2)+'°W';
      s+='<text x="'+X(i)+'" y="'+(H-5)+'" text-anchor="'+(i===0?'start':i===396?'end':'middle')+'">'+label+'</text>';
    }
    let curve='';
    for(let c=0;c<w;c++)curve+=(c?'L':'M')+X(c).toFixed(2)+' '+Y(z[selected.row*w+c]).toFixed(2);
    const x=X(selected.column),y=Y(selected.height_m);
    s+='<path d="'+curve+'V'+Y(2200)+'H'+left+'Z" fill="#78d3e61c"/><path d="'+curve+'" stroke="#8adce3" stroke-width="1.7" fill="none"/>';
    s+='<path d="M'+x+' 7V'+Y(2200)+'" stroke="#ffc369" stroke-dasharray="3 3"/><circle cx="'+x+'" cy="'+y+'" r="5" fill="#ffc369" stroke="#101c2b" stroke-width="1.5"/>';
    plot.innerHTML=s+'</svg>';
  }
  function update(){
    paint();
    const p=selected,x=(p.column+.5)/w,y=(p.row+.5)/h;
    $('vHeight').textContent=format(p.height_m);
    $('vCoords').textContent=position(p);
    $('vLine').style.top=$('vPoint').style.top=y*100+'%';
    $('vPoint').style.left=x*100+'%';
    $('vStation').hidden=y<.45&&y>.45-39/Math.max(1,map.clientHeight)&&x<.1+90/Math.max(1,map.clientWidth);
    plot.setAttribute('aria-valuenow',p.column);
    plot.setAttribute('aria-valuetext',position(p)+', '+format(p.height_m));
    for(const [id,q] of Object.entries(marks))$(id).setAttribute('aria-pressed',String(p.row===q.row&&p.column===q.column));
    profile();
  }
  function choose(r,c){
    selected=grid.point(clamp(r,h-1),clamp(c,w-1));
    update();
  }
  function pick(e){
    const b=e.currentTarget.getBoundingClientRect();
    if(e.currentTarget===map)choose(Math.floor(h*(e.clientY-b.top)/b.height),Math.floor(w*(e.clientX-b.left)/b.width));
    else choose(selected.row,Math.round((w-1)*(e.clientX-b.left-left)/(b.width-left-right)));
  }
  for(const area of [map,plot]){
    area.onclick=pick;
    area.onpointermove=e=>{if(e.pointerType==='mouse'&&e.buttons===1)pick(e);};
    area.onkeydown=e=>{
      const {row:r,column:c}=selected,n=e.shiftKey?10:1;
      const moves={ArrowLeft:[r,c-n],ArrowRight:[r,c+n],ArrowUp:[r-n,c],ArrowDown:[r+n,c],Home:[120,36]};
      if(area===plot)Object.assign(moves,{ArrowUp:[r,c+n],ArrowDown:[r,c-n],Home:[r,0],End:[r,w-1]});
      if(Object.hasOwn(moves,e.key)){e.preventDefault();choose(...moves[e.key]);}
    };
  }
  for(const [id,p] of Object.entries(marks))$(id).onclick=()=>choose(p.row,p.column);
  $('vRamp').style.background='linear-gradient(90deg,'+stops.map(([m,r,g,b])=>'rgb('+[r,g,b].join(',')+') '+(m-2200)/22+'%').join(',')+')';
  shade.onchange=paint;
  $('vCSV').onclick=()=>save('San-Luis-Valley-'+selected.lat.toFixed(5)+'N.csv',grid.csv(selected.row),'text/csv;charset=utf-8');
  new ResizeObserver(profile).observe(plot);
  return {update,snapshot:()=>({source:EVIDENCE.dem.id,...selected,datum:'EGM96',shading:shade.checked})};
}
if(typeof module!=='undefined')module.exports={valleyGrid};
