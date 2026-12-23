'use strict';
// Each stop is an observed triplet. Pressure, not sample index or the
// standard-ocean depth estimate, sets the common vertical coordinate.
function nemoProfile(stage, panel, argo) {
  const rows=argo.samples, amber='#f7c779', aqua='#8de2dc';
  let index=rows.findIndex(r=>r[0]>=750), upper=false, last=rows.length-1, axis;
  const controller=new AbortController();
  const on=(el,event,handler)=>el.addEventListener(event,handler,{signal:controller.signal});
  const section=document.createElement('div');
  section.className='nmCast';
  section.innerHTML=`
    <div class="nmCastPlot" role="slider" tabindex="0" aria-label="Argo sampling level, shallow to deep"
      aria-orientation="vertical" aria-valuemin="1">
      <svg aria-hidden="true"><g></g><g></g></svg>
    </div>
    <div class="nmCastBar">
      <span></span>
      <button type="button">Upper 200 dbar</button>
    </div>`;
  stage.append(section);
  panel.innerHTML=`
    <small>Measurement · 1 Apr 2016</small><h2>The water column</h2>
    <div class="nmCastNote">
      <dl>
        <div><dt>Pressure</dt><dd></dd></div>
        <div><dt>Est. depth</dt><dd></dd></div>
        <div><dt>Temperature</dt><dd></dd></div>
        <div><dt>Practical salinity</dt><dd></dd></div>
      </dl>
      <div class="nmCastStep">
        <button type="button" aria-label="Previous, shallower level">↑</button>
        <span aria-live="polite" aria-atomic="true"></span>
        <button type="button" aria-label="Next, deeper level">↓</button>
      </div>
      <p>Drag up or down on either trace. Use ↑ and ↓ to step through individual measurements. The float took these readings on its way up.</p>
      <button type="button" class="nmCastFind">Find the temperature inversion</button>
      <p>Does the ocean always get colder with depth? Compare 109.8 and 140.2 dbar. Both temperature and salinity rise across this layer.</p>
    </div>`;
  const plot=section.firstElementChild, [traces,cursor]=plot.querySelectorAll('g');
  const zoom=section.querySelector('button'), readout=section.querySelector('span');
  const note=panel.querySelector('.nmCastNote'), values=note.querySelectorAll('dd');
  const count=note.querySelector('span'), [up,down,find]=note.querySelectorAll('button');

  function select(i) {
    index=Math.max(0,Math.min(last,i));
    const [p,t,s,z]=rows[index];
    const label=p.toFixed(1)+' dbar', depth='≈ '+Math.round(z)+' m';
    const temperature=t.toFixed(3)+' °C', salinity=s.toFixed(3);
    const summary=[label,depth,temperature,salinity];
    values.forEach((v,j)=>v.textContent=summary[j]);
    readout.textContent=label+' · '+depth;
    count.textContent='Level '+(index+1)+' of '+(last+1);
    plot.setAttribute('aria-valuenow',index+1);
    plot.setAttribute('aria-valuetext',`${label}, about ${Math.round(z)} metres, ${temperature}, practical salinity ${salinity}`);
    up.disabled=index===0;
    down.disabled=index===last;
    if(!axis)return;
    const {x,y,left,right,centres,head,big}=axis;
    const lineY=y(p);
    let html=`<path d="M${left} ${lineY}H${right}" stroke="#e1efff" stroke-opacity=".75" stroke-dasharray="4 3"/>`;
    [amber,aqua].forEach((colour,j)=>{
      const cx=x(j,rows[index][j+1]);
      html+=`<circle cx="${cx}" cy="${lineY}" r="9" fill="${colour}" opacity=".21"/>
        <circle cx="${cx}" cy="${lineY}" r="5" fill="#091827" stroke="${colour}" stroke-width="2.5"/>
        <text x="${centres[j]}" y="${head}" fill="${colour}" text-anchor="middle" font-size="${big}" font-weight="550">${j?salinity:temperature}</text>`;
    });
    cursor.innerHTML=html;
  }

  function draw() {
    const w=plot.clientWidth, h=plot.clientHeight;
    if(!w||!h)return;
    const compact=w<490||h<350, tiny=w<355||h<225;
    const head=tiny?32:compact?42:66, big=tiny?15:compact?19:27;
    const top=head+(tiny?25:compact?32:46), bottom=h-(compact?12:22);
    const left=compact?43:68, right=w-(tiny?19:compact?25:45), gap=tiny?38:compact?48:78;
    const width=(right-left-gap)/2, starts=[left,right-width];
    const centres=starts.map(a=>a+width/2);
    const max=upper?200:2000, divisions=h<380?4:upper?8:10;
    const ticks=upper?[[7.5,9.25,11],[34.28,34.38,34.48]]:[[2,6.5,11],[34.25,34.45,34.65]];
    const x=(j,value)=>starts[j]+width*(value-ticks[j][0])/(ticks[j][2]-ticks[j][0]);
    const y=p=>top+(bottom-top)*p/max;
    axis={x,y,left,right,centres,head,big,top,bottom,max};
    let html='';
    const label=(dx,dy,value,position='middle',fill='#acbdd0',size=compact?10.5:13)=>
      `<text x="${dx}" y="${dy}" text-anchor="${position}" fill="${fill}" font-size="${size}">${value}</text>`;
    html+=label(left-9,head,'dbar','end');
    for(let i=0;i<=divisions;i++){
      const p=i*max/divisions, pos=y(p);
      html+=label(left-9,pos+4,p,'end');
      html+=`<path d="M${left} ${pos}H${right}" stroke="#9fc6e5" stroke-opacity=".18"/>`;
    }
    const visible=rows.slice(0,last+1);
    const step=h<300?1.5:2.1;
    [amber,aqua].forEach((colour,j)=>{
      html+=label(centres[j],tiny?13:compact?17:29,j?'Salinity':'Temperature','middle',colour,tiny?11:compact?12:15);
      ticks[j].forEach((v,k)=>{
        const pos=x(j,v);
        if(k!==1||width>136)html+=label(pos,top-10,v);
        html+=`<path d="M${pos} ${top}V${bottom}" stroke="#9fc6e5" stroke-opacity=".14" stroke-dasharray="2 4"/>`;
      });
      const points=visible.map(r=>[x(j,r[j+1]),y(r[0])]);
      html+=`<polyline points="${points.join(' ')}" fill="none" stroke="${colour}" stroke-linejoin="round" stroke-width="${step}" />`;
      for(const [cx,cy] of points)html+=`<circle cx="${cx}" cy="${cy}" r="${step}" fill="${colour}"/>`;
    });
    traces.innerHTML=html;
    select(index);
  }

  function extent(detail,i) {
    upper=detail;
    last=upper?rows.filter(r=>r[0]<=200).length-1:rows.length-1;
    index=Math.min(i,last);
    plot.setAttribute('aria-valuemax',last+1);
    zoom.textContent=upper?'Full profile':'Upper 200 dbar';
    draw();
  }
  on(zoom,'click',()=>extent(!upper,index));
  on(find,'click',()=>{
    extent(true,rows.findIndex(r=>r[0]===109.8));
    plot.focus({preventScroll:true});
    section.scrollIntoView({block:'nearest'});
  });
  const move=delta=>select(index+delta);
  on(up,'click',()=>move(-1));
  on(down,'click',()=>move(1));
  on(plot,'keydown',event=>{
    const jump={ArrowUp:-1,ArrowDown:1,ArrowLeft:-1,ArrowRight:1,PageUp:-5,PageDown:5,Home:-index,End:last-index}[event.key];
    if(jump===undefined)return;
    event.preventDefault();
    event.stopPropagation();
    move(jump);
  });
  function pick(event) {
    if(!axis)return;
    const p=(event.clientY-plot.getBoundingClientRect().top-axis.top)*axis.max/(axis.bottom-axis.top);
    let target=0;
    while(target<last&&p>(rows[target][0]+rows[target+1][0])/2)target++;
    if(target!==index)select(target);
  }
  on(plot,'pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    plot.setPointerCapture(event.pointerId);
    pick(event);
  });
  on(plot,'pointermove',event=>{if(plot.hasPointerCapture(event.pointerId))pick(event);});
  extent(false,index);
  const observer=new ResizeObserver(draw);
  observer.observe(plot);
  return ()=>{observer.disconnect();controller.abort();};
}
