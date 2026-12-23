import {displayScale} from './display-scale.mjs';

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
  for(const [id,title] of Object.entries(data.layers)) {
    const group=add('optgroup','',select);
    group.label=title;
    for(const pair of data.pairs.filter(p=>p.layer===id)) {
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
    add('strong',data.layers[pair.layer],panel);
    add('p',pair.body,panel);
    if(pair.layer==='human-vision') {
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
          node.style.borderColor='rgb('+Math.round(255*value)+' '+Math.round(255*value)+' '+Math.round(255*value)+')';
          node.textContent=(scale==='linear'?'Linear':'Logarithmic')+' '+value.toFixed(3);
        }
      };
      slider.oninput();
      add('p','Move the slider to compare two mappings of the same signal. Only the swatches change. These display values do not predict how your eyes adapt.',demo);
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
