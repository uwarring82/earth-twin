// Representative positions for broad structures, not boundaries or point
// measurements. The cartographic anchors and sources are in data/live-names.json.
(function(){
  'use strict';
  const smooth=t=>{
    t=Math.min(1,Math.max(0,t));
    return t*t*(3-2*t);
  };
  function layout(view,radius,width,height,labels,margin=70){
    const blend=smooth((view.zoom-2.1)/1.05);
    if(!blend)return [];
    const camera=Projection.basis(view.lat,view.lon), R=radius*view.zoom;
    const candidates=[];
    for(const label of labels){
      const {x,y,z}=camera.project(label);
      if(z<=.45)continue;
      const dx=x*R, dy=-y*R;
      const inset=Math.min(width/2-Math.abs(dx)-label.halfWidth-14,
        height/2-Math.abs(dy)-label.halfHeight-margin);
      if(inset<=0)continue;
      const opacity=blend*smooth((z-.45)/.3)*smooth(inset/42);
      candidates.push({label,dx,dy,opacity,score:opacity*z});
    }
    const selected=[];
    for(const p of candidates.sort((a,b)=>b.score-a.score)){
      if(selected.some(q=>Math.abs(p.dx-q.dx)<p.label.halfWidth+q.label.halfWidth+34 &&
        Math.abs(p.dy-q.dy)<p.label.halfHeight+q.label.halfHeight+45))continue;
      selected.push(p);
      if(selected.length===2)break;
    }
    return selected;
  }

  function create(container,features){
    const labels=features.map(feature=>{
      const el=document.createElement('span');
      el.style.visibility='hidden';
      container.append(el);
      return {...feature,el};
    });
    let lastWidth=0, lastHeight=0, margin, locale, active=[];
    return function update(view,radius,sun,lang){
      const w=container.clientWidth,h=container.clientHeight;
      if(locale!==lang){
        locale=lang;
        lastWidth=0;
        for(const label of labels)label.el.textContent=label.names[lang];
      }
      if(w && (w!==lastWidth||h!==lastHeight)){
        lastWidth=w;
        lastHeight=h;
        // Even while hidden, the controls reserve space for safe-area
        // insets. Keep all labels stable when visitors reveal them.
        const top=container.parentElement.querySelector('.liveTop').getBoundingClientRect();
        const bottom=container.parentElement.querySelector('.liveBottom').getBoundingClientRect();
        margin=Math.max(70,top.bottom+12,h-bottom.top+12);
        for(const label of labels){
          const a=Math.abs(label.angle)*Math.PI/180, b=label.el.offsetWidth/2,c=label.el.offsetHeight/2;
          label.halfWidth=b*Math.cos(a)+c*Math.sin(a);
          label.halfHeight=c*Math.cos(a)+b*Math.sin(a);
        }
      }
      const selected=sun ? layout(view,radius,w,h,labels,margin) : [];
      // Touch only the visible elements during rotation. A dismissed
      // name must never linger over a different patch of terrain.
      for(const {label} of active){
        if(!selected.some(p=>p.label===label)){
          label.el.style.visibility='hidden';
          label.el.style.opacity='0';
        }
      }
      active=selected;
      for(const p of selected){
        const {el,angle,lat,lon,sea}=p.label;
        el.style.visibility='visible';
        // The labels follow the projection without lag. Only opacity fades.
        const pale=sea||Solar.local(sun,lat,lon).alt<10;
        el.classList.toggle('pale',pale);
        el.style.transform='translate('+(w/2+p.dx)+'px,'+(h/2+p.dy)+'px) translate(-50%,-50%) rotate('+angle+'deg)';
        el.style.opacity=String(p.opacity*(pale ? .43 : .53));
      }
    };
  }
  globalThis.LiveLabels={create};
  if(typeof module!=='undefined')module.exports={layout};
})();
