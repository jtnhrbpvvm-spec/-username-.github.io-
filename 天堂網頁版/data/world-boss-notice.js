// 世界 BOSS 開場提醒（使用者 2026-12-27）：GM 勾選「提醒玩家」並排定開始時間後，開始前 30 分鐘在遊戲畫面跳出通知。
// 後台 tm_world_notice（tools/supabase/tianmo-world-boss.sql）只在有勾選且尚未開始時回傳場次；約每 3 分鐘查一次，時間到由本機跳出。
// 按下按鈕後同一場不再顯示；競技場戰鬥中先不跳，離場後才顯示。
window.WorldBossNotice=(()=>{
 const LEAD=30*60000,EVERY=180000,key='lineage-web-world-boss-notice';
 let info=null,next=0,flight=false,owner=null,card=null,told='',seen='';
 try{seen=localStorage.getItem(key)||'';}catch{}
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const left=()=>info?info.at-Date.now():0;
 const bossName=()=>(islandMonsterTemplates[info.npc]?.name||'世界 BOSS').replace(/^[\[【]BOSS[\]】]\s*/i,'');
 const remain=()=>{const m=Math.ceil(left()/60000);return m>1?m+' 分鐘後開始':'即將開始';};
 function hide(){card?.remove();card=null;}
 function dismiss(){if(info){seen=info.round;try{localStorage.setItem(key,seen);}catch{}}hide();}
 function show(){
  const clock=new Date(info.at).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),name=bossName(),day=new Date(info.at).toDateString()===new Date().toDateString()?'今日 ':'明日 ';
  card=el('section','world-notice');card.setAttribute('role','status');card.dataset.round=info.round;
  const go=el('button','dc-button arena-main','查看活動'),ok=el('button','dc-button','知道了'),row=el('div','world-notice-actions');go.type=ok.type='button';
  go.onclick=()=>{dismiss();window.Colosseum?.openWorld();};ok.onclick=dismiss;row.append(go,ok);
  card.append(el('strong','','世界 BOSS 活動預告'),el('b','',name),el('p','',day+clock+' 開放'),el('span','world-notice-left',remain()),row);
  document.querySelector('.game').append(card);
  if(told!==info.round){told=info.round;window.GameChat?.say('世界 BOSS「'+name+'」將於'+day+clock+' 開放，可從「目錄 → 競技場 → 世界 BOSS」進場。','system');}
 }
 async function poll(who){
  flight=true;next=Date.now()+EVERY+Math.random()*20000; // 錯開每位玩家的查詢時間
  try{const r=await window.TmCloud.worldNotice();if(who===owner)info=r?.round&&r.startsIn>0?{round:r.round,npc:r.npc,at:Date.now()+r.startsIn}:null;}
  catch(e){if(e?.code==='PGRST202')next=Date.now()+1800000;} // 後台尚未更新
  finally{flight=false;}
 }
 function tick(){
  const c=window.TmCloud,who=window.gameFlowState==='playing'&&c?.signedIn&&!c.offlineOnly&&c.worldNotice?window.activeCharacterId||null:null;
  if(who!==owner){owner=who;info=null;next=0;hide();}
  if(!who)return;
  if(!flight&&!document.hidden&&Date.now()>=next)poll(who);
  const due=info&&left()>0&&left()<=LEAD&&seen!==info.round&&!window.Colosseum?.battle;
  if(!due||card&&card.dataset.round!==info.round)hide();
  if(due){if(!card)show();else card.querySelector('.world-notice-left').textContent=remain();}
 }
 setInterval(tick,1000);
 return {tick,refresh:()=>{next=0;}};
})();
