// Read-only live event discovery. Entry and rewards remain server-authoritative.
window.InvasionLiveUI=(()=>{
 const names={normal:'普通',rare:'稀有',heroic:'英雄',legendary:'傳說'};
 const el=(tag,cls,label)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(label!=null)n.textContent=label;return n;};
 const game=()=>document.querySelector('.game');
 const owner=()=>window.gameFlowState==='playing'&&window.TmCloud?.signedIn&&!window.TmCloud.offlineOnly?window.activeCharacterId||null:null;
 let who=null,epoch=0,info=null,next=0,busy=false,status='checking',told='',dialog=null,marker=null,rankBusy=false,rankEpoch=0;
 const remaining=()=>info?Math.max(0,Math.ceil((info.endsAt-Date.now())/1000)):0;
 const fmt=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
 const mapName=r=>{try{return window.WorldMaps?.name?.(r.mapId)||r.name||'地圖 '+r.mapId;}catch{return r.name||'地圖 '+r.mapId;}};
 function parse(r){
  if(!r||!['prep','battle'].includes(r.phase)||typeof r.id!=='string'||!Object.hasOwn(names,r.difficulty))return null;
  const end=Date.parse(r.endsAt),rift=r.rift;
  if(!Number.isFinite(end)||end<=Date.now()||!rift||![rift.mapId,rift.x,rift.y].every(Number.isSafeInteger)||rift.mapId<=0||rift.x<0||rift.y<0||typeof rift.name!=='string')return null;
  return {id:r.id,phase:r.phase,difficulty:r.difficulty,rift,endsAt:end};
 }
 function clearMarker(){marker?.remove();marker=null;}
 function syncOwner(){
  const current=owner();
  if(current!==who){who=current;epoch++;rankEpoch++;rankBusy=false;info=null;next=0;status='checking';told='';clearMarker();dialog?.close();}
  return current;
 }
 function refreshStatus(){
  if(!dialog?.open)return;const box=dialog.querySelector('.invasion-status'),count=dialog.querySelector('.invasion-time');
  if(info&&remaining()>0){box.textContent=names[info.difficulty]+'・'+(info.phase==='prep'?'集結中':'討伐中')+'｜'+mapName(info.rift)+'（'+info.rift.x+', '+info.rift.y+'）';count.textContent='剩餘 '+fmt(remaining());}
  else{box.textContent=!who?'請登入雲端帳號':status==='checking'?'查詢活動狀態中…':status==='unavailable'?'正式活動服務尚未部署或暫時無法連線':'目前沒有開放場次';count.textContent='';}
 }
 async function poll(){
  if(busy||!who||document.hidden)return;
  busy=true;const generation=epoch;next=Date.now()+120000+Math.random()*20000;
  try{
   const r=await window.TmCloud.invasionStatus();if(generation!==epoch||owner()!==who)return;
   info=parse(r);status='closed';
   if(info){next=Date.now()+15000+Math.random()*5000;if(told!==info.id){told=info.id;window.GameChat?.say('異界入侵：'+names[info.difficulty]+'裂縫出現在'+mapName(info.rift)+'（'+info.rift.x+', '+info.rift.y+'）。請前往調查。','system');}}
  }catch(e){if(generation===epoch&&owner()===who){info=null;status='unavailable';if(e?.code==='PGRST202')next=Date.now()+1800000;}}
  finally{busy=false;refreshStatus();}
 }
 function drawMarker(){
  if(!who||!info||!remaining()||document.hidden||window.Colosseum?.battle||Number(window.activeMapId)!==info.rift.mapId){clearMarker();return;}
  try{
   const [x,y]=project(info.rift.x,info.rift.y),v=getRenderedSceneView(),px=x*v.zoom+v.ox,py=y*v.zoom+v.oy;
   if(!Number.isFinite(px)||!Number.isFinite(py)||px<0||py<0||px>v.width||py>v.height){clearMarker();return;}
   if(!marker){marker=el('div','invasion-rift-marker');marker.setAttribute('aria-hidden','true');marker.append(el('i',''),el('span','','異界裂縫'));game().append(marker);}
   marker.style.transform='translate3d('+Math.round(px)+'px,'+Math.round(py)+'px,0)';
  }catch{clearMarker();}
 }
 async function loadRank(box,button){
  if(!syncOwner()||rankBusy||box!==dialog)return;
  rankBusy=true;const generation=++rankEpoch;button.disabled=true;const target=box.querySelector('.invasion-rank');target.replaceChildren(el('p','','讀取排行榜…'));
  try{
   const result=await window.TmCloud.invasionWeekRank();if(generation!==rankEpoch||box!==dialog||owner()!==who)return;
   if(!result||!Array.isArray(result.rank)||typeof result.week!=='string')throw Error('Invalid rank');
   target.replaceChildren(el('p','','台灣時間｜週起始日 '+result.week));
   if(!result.rank.length){target.append(el('p','','本週尚無有效參戰紀錄'));return;}
   const table=el('table','invasion-rank-table'),head=el('thead'),row=el('tr');for(const c of ['名次','角色','貢獻','場次','勝利'])row.append(el('th','',c));head.append(row);table.append(head);const tbody=el('tbody');
   for(const r of result.rank.slice(0,100)){const tr=el('tr');for(const value of [r.rank,r.name,r.score,r.battles,r.victories])tr.append(el('td','',String(value??'—')));tbody.append(tr);}table.append(tbody);target.append(table);
  }catch{if(generation===rankEpoch&&dialog===box)target.replaceChildren(el('p','','排行榜服務尚未部署或暫時無法讀取。'));}
  finally{if(generation===rankEpoch){rankBusy=false;button.disabled=false;}}
 }
 function open(){
  syncOwner();if(window.gameFlowState!=='playing'||dialog?.open)return;
  const box=dialog=el('dialog','diamond-commerce invasion-window');box.setAttribute('aria-label','異界入侵・永恆水晶戰場');
  const title=el('div','dc-heading'),close=el('button','dc-close','✕');close.type='button';close.setAttribute('aria-label','關閉');close.onclick=()=>box.close();title.append(el('strong','','異界入侵・永恆水晶戰場'),close);
  const body=el('div','dc-body invasion-body'),state=el('section','invasion-state');state.append(el('strong','invasion-status','查詢活動狀態中…'),el('p','invasion-time'));
  const guide=el('ul','invasion-guide');for(const t of ['守護玩家陣營核心，攻占四座區域水晶。','異界軍團會分兵攻擊玩家、爭奪水晶、支援隊友和突襲核心。','開放後須抵達野外裂縫，在裂縫旁安全停留 5 秒進場，不能由目錄直接傳送。','勝利後符合貢獻條件的玩家由系統信件領取獎勵。'])guide.append(el('li','',t));
  const rank=el('button','dc-button','讀取本週排行榜');rank.type='button';rank.disabled=!who;rank.onclick=()=>loadRank(box,rank);
  body.append(state,el('p','invasion-dev',window.TmCloud?.invasionWorkerReady?'請自行前往已公布的野外裂縫。':'正式戰場入口仍在驗收，現階段僅提供活動公告與排名查詢。'),guide,rank,el('div','invasion-rank'));box.append(title,body);
  box.addEventListener('close',()=>{if(dialog===box){dialog=null;rankEpoch++;rankBusy=false;}box.remove();});
  game().append(box);box.showModal();refreshStatus();if(who&&status!=='unavailable')next=0;
 }
 function tick(){syncOwner();if(who&&info&&!remaining()){info=null;status='closed';clearMarker();next=0;}if(who&&Date.now()>=next&&!busy)poll();refreshStatus();}
 setInterval(tick,1000);
 // No animation loop on inactive maps: only inexpensive checks while a rift exists.
 setInterval(drawMarker,150);
 return {open,tick,get rift(){return info&&remaining()>0?{...info,rift:{...info.rift}}:null;},close(){dialog?.close();}};
})();
