import {displayScale} from './display-scale.mjs';

// Printed values stay scene-linear. CSS expects an encoded sRGB channel.
export function swatchCode(linear) {
  const x=Math.min(1,Math.max(0,linear));
  return Math.round(255*(x<=0.0031308 ? 12.92*x : 1.055*Math.pow(x,1/2.4)-0.055));
}

export function twinReview(status) {
  if(status?.state==='human-review-pending')
    return 'Language models drafted this text. Independent human review is pending.';
  if(status?.state==='human-reviewed' && status.reviewer?.trim() && status.date)
    return 'Human review by '+status.reviewer+' on '+status.date+'.';
  return 'Human review status was not recorded.';
}

// Shared by the two static builds. No remote content is requested here.
export function twinLayers(data, side, site, record, visit) {
  const box=document.createElement('details');
  box.className='twin-layers';
  function add(tag,copy,parent=box) {
    const node=document.createElement(tag);
    node.textContent=copy;
    parent.append(node);
    return node;
  }
  function link(parent,copy,url) {
    const a=add('a',copy+' ↗',parent);
    a.href=url;
    a.target='_blank';
    a.rel='noopener noreferrer';
    return a;
  }
  const lunar=side==='moon';
  const matches=p=>lunar ? p.moon.site===site && p.moon.artifact===record : p.earth.record===record;
  const preferred=data.pairs.find(matches) || data.pairs.find(p=>lunar ? p.moon.site===site :
    (record==='deck' ? p.earth.record==='float' : ['approach','orbit'].includes(record) ? p.earth.record==='atv' : p.earth.record==='reflections'));
  add('summary',lunar?'Compare with Point Nemo · Earth Twin':'Compare with a landing site · Moon Twin');
  const select=add('select','');
  select.setAttribute('aria-label','Earth and Moon comparisons');
  for(const [id,title] of Object.entries(data.themes)) {
    const group=add('optgroup','',select);
    group.label=title;
    for(const pair of data.pairs.filter(p=>p.theme===id)) {
      const option=add('option',pair.question,group);
      option.value=pair.id;
      option.selected=pair===preferred;
    }
  }
  const panel=add('div','');
  panel.setAttribute('aria-live','polite');
  function compare() {
    const pair=data.pairs.find(p=>p.id===select.value);
    const {moon,earth}=pair;
    panel.replaceChildren();
    add('strong',data.themes[pair.theme],panel);
    add('p',pair.body,panel);
    add('p',twinReview(pair.review_status),panel).className='twin-review';
    if(pair.theme==='perception') {
      const demo=add('div','',panel);
      demo.className='twin-scale';
      const slider=add('input','',demo);
      slider.type='range';
      slider.min='0';
      slider.max='100';
      slider.value='5';
      slider.setAttribute('aria-label','Relative brightness as a percent of reference white');
      const output=add('output','',demo);
      const samples=['linear','logarithmic'].map(scale=>[scale,add('span','',demo)]);
      slider.oninput=()=>{
        const x=Number(slider.value)/100;
        output.textContent='Input '+slider.value+'% of reference white';
        for(const [scale,node] of samples) {
          const value=displayScale(x,scale);
          const code=swatchCode(value);
          node.style.borderColor='rgb('+code+' '+code+' '+code+')';
          node.textContent=(scale==='linear'?'Linear':'Logarithmic')+' '+value.toFixed(3);
        }
      };
      slider.oninput();
      add('p','The numbers show relative light after each curve. The swatches use sRGB display encoding. Only these samples change. This exercise cannot predict how your eyes adapt.',demo);
    }
    if(!matches(pair)) {
      const local=add('button','Open '+(lunar?moon.label:earth.label)+' here',panel);
      local.type='button';
      local.onclick=()=>visit(lunar?moon:earth);
    }
    const target=lunar ? 'https://uwarring82.github.io/earth-twin/#place/point-nemo/'+earth.record :
      'https://uwarring82.github.io/moon-twin/surface.html?site='+moon.site+'&artifact='+moon.artifact;
    link(panel,lunar?'Earth Twin · '+earth.label:'Moon Twin · '+moon.label,target).className='twin-cross';
    const sources=add('div','',panel);
    for(const source of pair.sources)link(sources,source.label,source.url);
  }
  select.onchange=compare;
  compare();
  return box;
}
