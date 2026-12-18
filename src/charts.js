'use strict';
// Plot coordinates stay in physical units until the final linear transform.
function plot(element, options, jump){
  let x,y,lo,hi,width,marker,point,latest,curve,opts,base,limit;
  function refresh(config){
    opts=config;
    if(!element.clientWidth)return;
    const {series,min,max,ticks,range,solar=false,step}=config;
    [lo,hi]=range;
    const W=element.clientWidth,H=element.clientHeight,L=solar?5:35,R=solar?5:12,T=11,B=24;
    base=L;width=W-L-R;limit=H-B;
    x=i=>L+width*(i-lo)/(hi-lo);
    y=v=>T+(limit-T)*(max-v)/(max-min);
    let s='<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" font-size="12" font-family="var(--mono)" fill="#a2afbf">';
    for(const v of ticks){
      const a=y(v);
      s+='<path d="M'+L+' '+a+' H'+(W-R)+'" stroke="'+(v===0?'#687b91':'#2d3849')+'" stroke-dasharray="'+(solar?'3 4':'none')+'"/>';
      if(!solar)s+='<text x="'+(L-8)+'" y="'+(a+4)+'" text-anchor="end">'+v+'</text>';
    }
    for(let i=lo;i<=hi;i+=step){
      const label=String(Math.floor(i/60)).padStart(2,'0');
      const anchor=i===lo?'start':i===hi?'end':'middle';
      s+='<text x="'+x(i)+'" y="'+(H-4)+'" text-anchor="'+anchor+'">'+label+(solar?'h':'')+'</text>';
    }
    for(const [values,color,dashed] of series){
      let d='',pen=false;
      for(let i=lo;i<=Math.min(hi,1439);i++){
        const v=values[i];
        if(!Number.isFinite(v)){pen=false;continue;}
        d+=(pen?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2);pen=true;
      }
      if(solar){
        s+='<defs><linearGradient id="arcTone" x1="0" x2="0" y1="0" y2="100%"><stop stop-color="#f8b457" stop-opacity=".36"/><stop offset="1" stop-color="#f8b457" stop-opacity=".02"/></linearGradient><clipPath id="positive"><rect x="0" y="0" width="'+W+'" height="'+y(0)+'"/></clipPath></defs>';
        s+='<path d="'+d+'" stroke="#74869e" fill="none" stroke-width="1.5"/>';
        s+='<path d="'+d+'L'+x(1439)+' '+limit+'L'+L+' '+limit+'Z" fill="url(#arcTone)" clip-path="url(#positive)"/>';
      }
      s+='<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+(solar?2:1.75)+'" '+(dashed?'stroke-dasharray="5 4" ':'')+(solar?'clip-path="url(#positive)"':'')+'/>';
    }
    s+='<line y1="2" y2="'+limit+'" stroke="#e0e7f2" stroke-opacity=".6" stroke-dasharray="3 3"/><circle r="'+(solar?4.8:4)+'" stroke="#101824" stroke-width="1.6"/></svg>';
    element.innerHTML=s;
    marker=element.querySelector('line');point=element.querySelector('circle');curve=series[0][0];move(latest);
  }
  function move(i){
    latest=i;if(!marker||i===undefined)return;
    marker.setAttribute('visibility',i>=lo&&i<=hi?'visible':'hidden');
    marker.setAttribute('x1',x(i));marker.setAttribute('x2',x(i));
    const show=i>=lo&&i<=hi&&Number.isFinite(curve[i]);
    point.setAttribute('visibility',show?'visible':'hidden');
    if(show){
      point.setAttribute('cx',x(i));point.setAttribute('cy',y(curve[i]));
      point.setAttribute('fill',opts.solar&&curve[i]<0?'#a0b7d2':opts.series[0][1]);
    }
  }
  function select(e){
    const t=(e.clientX-element.getBoundingClientRect().left-base)/width;
    jump(Math.min(1439,Math.max(lo,Math.min(hi,Math.round(lo+(hi-lo)*t)))));
  }
  element.onpointerdown=e=>{if(e.isPrimary){element.setPointerCapture(e.pointerId);select(e);}};
  element.onpointermove=e=>{if(element.hasPointerCapture(e.pointerId))select(e);};
  new ResizeObserver(()=>{if(opts)refresh(opts);}).observe(element);
  return {refresh,move};
}
