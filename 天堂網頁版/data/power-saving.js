// Share the capped render clock across scene, actors, monsters and visual effects.
// Gameplay timers and elapsed-time movement keep their existing clocks.
window.PowerSaving=(()=>{
 const key='lineage-power-saving-v1',adaptiveKey='lineage-mobile-render-quality-v1',raf=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window),queue=new Map();
 let enabled=false,nextId=-1,pending=0,last=-Infinity,adaptive=true,coarse=false,crowded=false,crowdSince=null,quietSince=null,repaintPending=false;
 try{enabled=localStorage.getItem(key)==='20fps';}catch{}
 try{adaptive=localStorage.getItem(adaptiveKey)!=='off';}catch{}
 const detectMobile=()=>{try{return !!window.matchMedia?.('(pointer:coarse)').matches;}catch{return false;}};
 const deviceDpr=()=>Number(window.devicePixelRatio)>0?Number(window.devicePixelRatio):1;
 coarse=detectMobile();
 // 2026-11-19 參考奇岩天堂：開著 AUTO 掛機、30 秒沒碰畫面（觸控／滑鼠／鍵盤）→ 每秒最多畫約 30 格（手機省一半耗電發熱），一碰馬上回到全速。
 //  省電模式（20 格）優先。只影響畫面幀數，戰鬥、走路照實際時間算。
 const IDLE_MS=30000;let lastInput=performance.now();
 function idle(){try{return typeof IslandCombat!=='undefined'&&IslandCombat.mode==='auto'&&performance.now()-lastInput>IDLE_MS;}catch{return false;}}
 // Only change raster scale, not camera coordinates, hitboxes or game time.
 // Keep normal quality during active, uncrowded mobile play. Idle AUTO,
 // manual power-saving or a persistently crowded screen use native 1x pixels.
 function updateQuality(){
  const reduced=coarse&&adaptive&&(enabled||idle()||crowded),dpr=Math.min(deviceDpr(),coarse?(reduced?1:1.5):2);
  if(window.renderDpr===dpr)return;
  window.renderDpr=dpr;
  if(window.gameFlowState==='playing'&&!repaintPending&&typeof window.schedule==='function'){
   repaintPending=true;setTimeout(()=>{repaintPending=false;window.schedule?.();},0);
  }
 }
 function reportSceneLoad(count){
  if(!coarse||!adaptive)return;
  const now=performance.now();
  if(count>=28){quietSince=null;crowdSince??=now;if(now-crowdSince>=1500&&!crowded){crowded=true;updateQuality();}}
  else if(count<=18){crowdSince=null;quietSince??=now;if(now-quietSince>=5000&&crowded){crowded=false;updateQuality();}}
  else{crowdSince=null;quietSince=null;}
 }
 for(const t of ['pointerdown','pointermove','touchstart','wheel','keydown'])window.addEventListener?.(t,()=>{lastInput=performance.now();updateQuality();},{capture:true,passive:true});
 window.addEventListener?.('resize',()=>{coarse=detectMobile();if(!coarse){crowded=false;crowdSince=quietSince=null;}updateQuality();});
 function cap(){updateQuality();if(enabled)return 50;return idle()?31:0;}
 // 2026-11-19 省電模式原本先 setTimeout 等 50ms 再等下一次螢幕刷新，常變成 66ms，間隔 50／66 忽快忽慢看起來一頓一頓。
 //  改成每次螢幕刷新都檢查、滿 50ms（容許 4ms 誤差）才畫：60Hz 螢幕固定每 3 次刷新畫一格，節奏穩定。
 function schedule(){
  if(!queue.size||pending)return;
  pending=raf(flush);
 }
 function flush(now){
  pending=0;
  const c=cap();if(c&&now-last<c-4){schedule();return;}
  last=now;
  for(const id of [...queue.keys()]){const callback=queue.get(id);queue.delete(id);if(!callback)continue;try{callback(now);}catch(error){setTimeout(()=>{throw error;},0);}}
  schedule();
 }
 window.requestAnimationFrame=function(callback){if(!cap()&&!queue.size)return raf(callback);const id=nextId--;queue.set(id,callback);schedule();return id;};
 window.cancelAnimationFrame=function(id){if(id>=0){cancel(id);return;}queue.delete(id);if(!queue.size&&pending){cancel(pending);pending=0;}};
 function setEnabled(value){enabled=!!value;try{localStorage.setItem(key,enabled?'20fps':'off');}catch{}if(pending){cancel(pending);pending=0;}last=-Infinity;updateQuality();schedule();}
 function setAdaptive(value){adaptive=!!value;crowded=false;crowdSince=quietSince=null;try{localStorage.setItem(adaptiveKey,adaptive?'on':'off');}catch{}updateQuality();}
 updateQuality();
 return {setEnabled,setAdaptive,reportSceneLoad,get mobile(){return coarse;},get adaptive(){return adaptive;},get reduced(){return coarse&&adaptive&&(enabled||idle()||crowded);},get idleCapped(){return !enabled&&idle();},get enabled(){return enabled;},get fps(){return enabled?20:null;}};
})();
