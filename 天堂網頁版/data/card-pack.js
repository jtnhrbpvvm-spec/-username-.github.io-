// A card pack's animation is presentation-only. The server atomically consumes
// the pack and grants exactly one card, before the result is revealed.
window.CardPack=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 let busy=false,overlay=null,readyOwner=null,ready=false,saleEnabled=false,checking=null;
 const eligible=()=>!!window.TmCloud?.cardPackEnabled&&!!window.MonsterCards?.ready;
 const available=()=>eligible()&&readyOwner===window.activeCharacterId&&ready;
 const canBuy=()=>available()&&saleEnabled;
 function check(){
  if(!eligible())return Promise.resolve(false);
  const who=window.activeCharacterId;
  if(checking?.who===who)return checking.promise;
  readyOwner=who;ready=false;saleEnabled=false;
  const promise=Promise.all([window.TmCloud.cardPackStatus(),window.TmCloud.cardPackSaleStatus().catch(()=>false)]).then(([ok,sale])=>{
   if(window.activeCharacterId===who&&readyOwner===who){ready=ok===true;saleEnabled=sale===true;}
   return available();
  }).catch(()=>false).finally(()=>{if(checking?.promise===promise)checking=null;});
  checking={who,promise};return promise;
 }
 const close=()=>{if(!overlay)return;const video=overlay.querySelector('video');video?.pause();overlay.remove();overlay=null;};
 function animate(){
  close();
  const box=el('div','dc-summon card-pack-overlay'),stage=el('div','card-pack-stage'),skip=el('button','dc-summon-skip','跳過動畫 ▶');
  box.setAttribute('role','dialog');box.setAttribute('aria-label','卡片抽卡包');skip.type='button';box.append(stage,skip);document.body.append(box);overlay=box;
  let finished=false,resolveDone,timer;
  const done=new Promise(resolve=>{resolveDone=resolve;});
  const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);stage.querySelector('video')?.pause();skip.remove();resolveDone();};
  const fallback=()=>{if(finished)return;clearTimeout(timer);stage.replaceChildren(el('div','card-pack-mystery','?'));timer=setTimeout(finish,900);};
  if(window.CARD_PACK.media.video){
   const video=el('video');video.src=window.CARD_PACK.media.video;video.playsInline=true;video.preload='auto';video.onended=finish;video.onerror=fallback;stage.append(video);
   timer=setTimeout(finish,20000);video.play().catch(()=>{if(finished)return;video.muted=true;video.play().catch(fallback);});
  }else fallback();
  skip.onclick=finish;return {box,stage,done,finish};
 }
 function reveal(film,id){
  if(overlay!==film.box)return;
  const content=el('div','card-pack-result'),card=el('div','card-pack-reveal-card'),ok=el('button','dc-summon-ok','確定');
  card.append(MonsterCardsUI.face(id));ok.type='button';ok.onclick=close;
  content.append(el('h2','','獲得卡片！'),card,el('strong','',MonsterCards.name(id)),el('p','','已收入怪物卡片冊'),ok);
  film.stage.replaceChildren(content);ok.focus();
 }
 const OPEN_BATCH=10;
 const packs=()=>(window.OwnedInventory?.items||[]).filter(r=>r.key===CARD_PACK.key&&!r.slot&&r.count>0);
 const batchSize=()=>Math.min(OPEN_BATCH,packs().reduce((n,r)=>n+r.count,0));
 // 一次開多包：全部卡片一起亮出；error＝中途停止的原因。
 function revealMany(film,ids,error){
  if(overlay!==film.box)return;
  const content=el('div','card-pack-result card-pack-many'),grid=el('div','card-pack-grid'),ok=el('button','dc-summon-ok','確定');
  for(const id of ids){const item=el('div','card-pack-grid-item');item.append(MonsterCardsUI.face(id),el('span','',MonsterCards.name(id)));grid.append(item);}
  ok.type='button';ok.onclick=close;
  content.append(el('h2','','獲得 '+ids.length+' 張卡片！'),grid,el('p','','已收入怪物卡片冊'));
  if(error)content.append(el('p','card-pack-error','已開 '+ids.length+' 包後停止：'+error));
  content.append(ok);film.stage.replaceChildren(content);ok.focus();
 }
 async function open(uid,count=1){
  if(busy||window.gameFlowState!=='playing'||window.CharacterActions?.dead)return false;
  const character=window.activeCharacterId,pending=window.TmCloud?.pendingCardPackOpen?.();
  if(!pending&&!window.OwnedInventory?.items.some(r=>r.uid===uid&&r.key===CARD_PACK.key&&!r.slot&&r.count>0))return false;
  busy=true;
  if(!available()&&!await check()){busy=false;window.toast?.('卡片抽卡包後台尚未開放，未消耗道具。');return false;}
  if(character!==window.activeCharacterId||window.gameFlowState!=='playing'){busy=false;return false;}
  const film=animate(),ids=[];
  let failed=null;
  const progress=count>1?el('div','card-pack-progress','開啟中 1／'+count):null;
  if(progress)film.box.append(progress);
  try{
   // 伺服器一次開一包、一張單據發一張卡：前一包確認後才開下一包，中途失敗就停，已開出的照樣顯示。
   while(ids.length<count){
    const next=ids.length?(packs().find(r=>r.uid===uid)||packs()[0])?.uid:pending?.uid||uid;
    if(!next||character!==window.activeCharacterId||window.gameFlowState!=='playing')break;
    if(progress)progress.textContent='開啟中 '+(ids.length+1)+'／'+count;
    try{
     const result=await TmCloud.openCardPack(next);
     if(!MonsterCards.parse(result.cardId))throw Error('抽卡結果尚未確認，請重新同步。');
     ids.push(result.cardId);
    }catch(error){
     if(!ids.length)throw error;
     failed=error.message||'開包失敗，請稍後再試。';break;
    }
   }
   if(progress)progress.textContent='已開啟 '+ids.length+' 包';
   await MonsterCards.reload();await film.done;progress?.remove();
   if(character!==window.activeCharacterId||window.gameFlowState!=='playing'){close();return true;}
   if(count===1){reveal(film,ids[0]);window.toast?.('獲得「'+MonsterCards.name(ids[0])+'」！');}
   else{
    revealMany(film,ids,failed);
    window.logMessage?.('開啟卡片抽卡包 × '+ids.length+'，獲得 '+ids.map(id=>MonsterCards.name(id)).join('、')+(failed?'。其餘未開：'+failed:''));
   }
   return true;
  }catch(error){film.finish();close();window.toast?.(error.message||'開包失敗，請稍後再試。');return false;}
  finally{busy=false;}
 }
 function use(uid){if(busy)return false;void open(uid);return true;}
 function openBatch(uid){const count=batchSize();if(busy||count<1)return false;void open(uid,count);return true;}
 return {use,open,openBatch,batchSize,available,canBuy,check,get busy(){return busy;}};
})();
