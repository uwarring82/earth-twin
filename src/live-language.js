// The entrance follows browser preferences. The independent research archive
// and its original citations retain their own language.
(function(){
  'use strict';
  function choose(preferences){
    for(const tag of preferences){
      if(typeof tag!=='string')continue;
      const base=tag.trim().toLowerCase().split(/[-_]/)[0];
      if(base==='zh')return 'zh-Hans';
      if(['en','de','fr','es'].includes(base))return base;
    }
    return 'en';
  }

  function apply(root,lang,strings){
    root.lang=lang;
    for(const el of [root,...root.querySelectorAll('[data-label]')]){
      const label=strings[el.dataset.label];
      el.setAttribute('aria-label',label);
      if(el.hasAttribute('title'))el.title=label;
    }
    // Place named references in the order each language needs. Translations
    // are plain text. Only existing, reviewed links can be reinserted.
    for(const el of root.querySelectorAll('[data-copy]')){
      const text=strings[el.dataset.copy];
      const parts=text.split(/\{([a-z]+)\}/);
      el.replaceChildren(...parts.map((part,i)=>i%2 ? el.querySelector('[data-link="'+part+'"]') : part));
    }
  }

  function coordinates(lang,digits=2){
    const number=new Intl.NumberFormat(lang,{minimumFractionDigits:digits,maximumFractionDigits:digits});
    const west=['fr','es'].includes(lang)?'O':'W',east=lang==='de'?'O':'E';
    return p=>{
      const lat=number.format(Math.abs(p.lat))+'°',lon=number.format(Math.abs(p.lon))+'°';
      if(lang==='zh-Hans')return (p.lat<0?'南纬':'北纬')+lat+' · '+(p.lon<0?'西经':'东经')+lon;
      return lat+(p.lat<0?'S':'N')+' · '+lon+(p.lon<0?west:east);
    };
  }

  globalThis.LiveLanguage={choose,apply,coordinates};
  if(typeof module!=='undefined')module.exports=globalThis.LiveLanguage;
})();
