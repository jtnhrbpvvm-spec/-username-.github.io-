// 畫面提示與系統訊息。
function toast(s, kind = "system"){$('#toast').textContent=s;$('#toast').style.opacity=1;clearTimeout(timer);timer=setTimeout(()=>$('#toast').style.opacity=0,2000);logMessage(s,kind)}
// 只寫進系統對話框，不在畫面中央跳提示（戰鬥中頻繁發動的訊息用這個）
function logMessage(s, kind = "system"){$('#log').textContent=kind==='journal'?'[日誌] '+s:s}

const BossNotices=(()=>{
 const nearRadius=8,rearmRadius=12,duration=6000;
 const nearby=new Set();
 let scope=null,banner=null,active=null,queue=[],nextCheck=0;
 const alive=mob=>mob.hp>0&&!mob.spawn.resident&&!mob.spawn.ally&&!mob.spawn.bot;
 const boss=mob=>mob.spawn.boss||/BOSS/i.test(mob.spawn.npc?.name||'');
 function hide(){
  active=null;
  if(banner){banner.hidden=true;banner.replaceChildren();}
 }
 function show(notice,now){
  if(!banner){
   banner=document.createElement('aside');
   banner.className='boss-notice';
   banner.setAttribute('role','status');
   document.querySelector('.game').append(banner);
  }
  const names=[...new Set(notice.mobs.map(mob=>mob.spawn.npc.name.replace(/^\s*(?:\[BOSS\]|【BOSS】)\s*/i,'')))];
  const line=document.createElement('span');
  line.textContent='BOSS 提示｜'+names.slice(0,2).join('、')+(names.length>2?'等 '+names.length+' 種 BOSS':'')+notice.text;
  banner.hidden=false;
  banner.replaceChildren(line);
  active={...notice,until:now+duration};
 }
 function update(mobs,now,ready){
  const map=window.activeMapId||0;
  const current=window.gameFlowState==='playing'&&window.activeCharacterId
   ?window.activeCharacterId+'/'+map:null;
  const arrived=current!==scope;
  if(current&&!ready){
   if(arrived){queue=[];nearby.clear();hide();}
   return;
  }
  if(arrived){scope=current;queue=[];nearby.clear();nextCheck=0;hide();}
  if(!current||now<nextCheck)return;
  nextCheck=now+250;
  const bosses=mobs.filter(mob=>alive(mob)&&boss(mob)&&(mob.spawn.mapId||0)===map);
  if(arrived&&bosses.length)queue.push({mobs:bosses,text:'仍在此地圖。'});
  const distance=mob=>Math.max(Math.abs(worldX-mob.x),Math.abs(worldY-mob.y));
  const present=new Set(bosses);
  for(const mob of nearby)if(!present.has(mob)||distance(mob)>rearmRadius)nearby.delete(mob);
  const approaching=bosses.filter(mob=>distance(mob)<=nearRadius&&!nearby.has(mob));
  for(const mob of approaching)nearby.add(mob);
  if(approaching.length)queue.push({mobs:approaching,text:'就在你附近！',near:true});
  const relevant=(mob,notice)=>present.has(mob)&&(!notice.near||distance(mob)<=rearmRadius);
  if(active&&(now>=active.until||!active.mobs.some(mob=>relevant(mob,active))))hide();
  if(active)return;
  while(queue.length){
   const notice=queue.shift();
   notice.mobs=notice.mobs.filter(mob=>relevant(mob,notice));
   if(notice.mobs.length){show(notice,now);break;}
  }
 }
 return {update};
})();
