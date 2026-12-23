'use strict';
// The offline copy has no pending files and always takes the synchronous path.
// On Pages the same views are initialized only after their inputs are complete.
const records=(()=>{
  const dialog=document.getElementById('recordDialog');
  const message=document.getElementById('recordMessage');
  const retry=document.getElementById('recordRetry');
  let active;
  function stop(){
    active?.abort();
    active=null;
    if(dialog.open)dialog.close();
  }
  async function load(groups,ready,cancel){
    const missing=groups.filter(key=>Object.hasOwn(recordFiles,key));
    if(!missing.length)return ready();
    stop();
    const controller=active=new AbortController();
    message.textContent='Loading records…';
    retry.hidden=true;
    const dismiss=()=>{stop();cancel?.();};
    document.getElementById('recordCancel').onclick=dismiss;
    dialog.oncancel=event=>{event.preventDefault();dismiss();};
    dialog.showModal();
    try{
      await Promise.all(missing.map(async key=>{
        const {url,integrity}=recordFiles[key];
        const response=await fetch(url,{integrity,signal:controller.signal});
        if(!response.ok)throw Error('HTTP '+response.status);
        const data=await response.json();
        if(active!==controller)return;
        Object.assign(EVIDENCE,data);
        delete recordFiles[key];
      }));
    }catch(error){
      if(active!==controller)return;
      controller.abort();
      active=null;
      message.textContent='These records could not be loaded. Check your connection and try again. If the site has changed, reload this page.';
      retry.hidden=false;
      retry.onclick=()=>load(groups,ready,cancel);
      retry.focus();
      return;
    }
    if(active!==controller)return;
    stop();
    ready();
  }
  return {load,stop};
})();
