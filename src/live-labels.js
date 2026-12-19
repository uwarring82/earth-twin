// Representative positions for broad structures, not boundaries or point
// measurements. The cartographic anchors and sources are in docs/entrance.md.
(function(){
  'use strict';
  const features=[
    ['Zagros Mountains',30,52,19],
    ['Himalaya',28.5,84,7],
    ['Afar Depression',13,41,-14],
    ['East African Rift',0,36,-24],
    ['Alps',46.5,10,-7],
    ['Andes',-20,-68,-25],
    ['Basin and Range',39,-116,-17],
    ['Mid-Atlantic Ridge',36.23,-33.90,-20,true],
    ['Mariana Trench',11.35,142.25,12,true],
    ['Great Dividing Range',-30,151.5,-21],
    ['Transantarctic Mountains',-80,157,8]
  ].map(([name,lat,lon,angle,sea=false])=>({name,lat,lon,angle,sea}));
  const smooth=t=>{
    t=Math.min(1,Math.max(0,t));
    return t*t*(3-2*t);
  };
  function layout(view,radius,width,height,labels){
    const blend=smooth((view.zoom-2.1)/1.05);
    if(!blend)return [];
    const camera=Projection.basis(view.lat,view.lon), R=radius*view.zoom;
    const candidates=[];
    for(const label of labels){
      const {x,y,z}=camera.project(label);
      if(z<=.45)continue;
      const dx=x*R, dy=-y*R;
      const inset=Math.min(width/2-Math.abs(dx)-label.halfWidth-14,
        height/2-Math.abs(dy)-label.halfHeight-70);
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

  function create(container){
    const labels=features.map(feature=>{
      const el=document.createElement('span');
      el.textContent=feature.name;
      container.append(el);
      return {...feature,el};
    });
    let measuredAt=0;
    return function update(view,radius,sun){
      const w=container.clientWidth,h=container.clientHeight;
      if(w && w!==measuredAt){
        measuredAt=w;
        for(const label of labels){
          const a=Math.abs(label.angle)*Math.PI/180, b=label.el.offsetWidth/2,c=label.el.offsetHeight/2;
          label.halfWidth=b*Math.cos(a)+c*Math.sin(a);
          label.halfHeight=c*Math.cos(a)+b*Math.sin(a);
        }
      }
      const selected=sun ? layout(view,radius,w,h,labels) : [];
      for(const label of labels){
        const {el,angle,lat,lon,sea}=label;
        const p=selected.find(item=>item.label===label);
        // A dismissed label must not linger over a different patch of
        // terrain during a fast pan or after returning to the whole globe.
        el.style.visibility=p?'visible':'hidden';
        if(!p){el.style.opacity='0';continue;}
        // The labels follow the projection without lag. Only opacity fades.
        const pale=sea||Solar.local(sun,lat,lon).alt<10;
        el.classList.toggle('pale',pale);
        el.style.transform='translate('+(w/2+p.dx)+'px,'+(h/2+p.dy)+'px) translate(-50%,-50%) rotate('+angle+'deg)';
        el.style.opacity=String(p.opacity*(pale ? .43 : .53));
      }
    };
  }
  globalThis.LiveLabels={create};
  if(typeof module!=='undefined')module.exports={layout,features};
})();
