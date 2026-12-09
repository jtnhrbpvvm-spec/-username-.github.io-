'use strict';

if('serviceWorker' in navigator&&window.isSecureContext){
 const script=new URL('../asset-storage-sw.js?v=1',document.currentScript.src);
 const controlled=!!navigator.serviceWorker.controller;
 const startedAt=performance.now();
 navigator.serviceWorker.register(script).then(()=>{
  if(controlled)return;
  // On a first visit, subsequent requests use Storage after the worker takes control.
  // Refresh early only if necessary, before a player can interact with the login screen.
  const refresh=()=>{
   if(performance.now()-startedAt<1500&&document.readyState==='loading')location.reload();
  };
  if(navigator.serviceWorker.controller)refresh();
  else navigator.serviceWorker.addEventListener('controllerchange',refresh,{once:true});
 }).catch(error=>console.warn('素材 CDN 暫時無法啟動。',error.message));
}
