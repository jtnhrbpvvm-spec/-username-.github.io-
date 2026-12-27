// Local proximity is only a request-throttling hint. The worker verifies the
// complete five-second authoritative history and locks the original character.
window.InvasionEntry=(()=>{
 const active=()=>['playing','invasion'].includes(window.gameFlowState)&&window.TmCloud?.signedIn&&!window.TmCloud.offlineOnly&&window.TmCloud.invasionWorkerReady?window.activeCharacterId||null:null;
 let who=null,epoch=0,busy=false,next=0,checked=false,channeling=false,held=false,note=null,pending=null,completedRound=null;
 function hide(){note?.remove();note=null;}
 function say(text){if(!note){note=document.createElement('div');note.className='invasion-channel-note';note.setAttribute('role','status');document.querySelector('.game').append(note);}note.textContent=text;}
 function nearby(info){try{return window.gameFlowState==='playing'&&Number(window.activeMapId)===info.rift.mapId&&Math.max(Math.abs(Math.round(worldX)-info.rift.x),Math.abs(Math.round(worldY)-info.rift.y))<=2&&!window.Colosseum?.inside&&!window.Colosseum?.battle;}catch{return false;}}
 const valid=s=>s&&['prep','battle','ended'].includes(s.phase)&&s.me&&typeof s.id==='string';
 async function joinView(s,g){
  if(!valid(s)||g!==epoch||active()!==who)return;
  pending=s;window.InvasionLiveUI?.close();
  // Once the server acknowledges membership, pause the original world's local
  // simulation, even if rendering assets temporarily fail.
  if(window.gameFlowState==='playing'){try{stopMovement();cancelNavigation();}catch{}window.gameFlowState='invasion';}
  say('已確認參戰，載入永恆水晶戰場…');await window.InvasionBattle.prepare();
  if(g!==epoch||active()!==who)return;
  window.InvasionBattle.start(s,(op,command)=>window.TmCloud.invasionRequest(op,command),(last,restored)=>{
   if(restored){completedRound=last.id;checked=true;pending=null;next=Date.now()+15000;hide();}
  });pending=null;hide();
 }
 async function tick(){
  const current=active();if(current!==who){who=current;epoch++;busy=false;checked=false;channeling=false;held=false;pending=null;completedRound=null;hide();next=0;}
  if(!who||document.hidden||busy||window.InvasionBattle?.active||Date.now()<next)return;
  const info=window.InvasionLiveUI?.rift,g=epoch;
  if(held){held=false;checked=false;}
  if(!pending&&checked&&(!info||info.id===completedRound||!nearby(info))){if(channeling){channeling=false;hide();}return;}
  busy=true;next=Date.now()+1000;
  try{
   if(pending){await joinView(pending,g);return;}
   if(!checked){const s=await window.TmCloud.invasionRequest('session');if(g!==epoch||active()!==who)return;checked=true;
    if(valid(s)){if(s.phase==='ended'&&s.settlement?.id===s.id){completedRound=s.id;return;}await joinView(s,g);return;}
    if(s?.phase==='held'){held=true;next=Date.now()+15000;say('本場已綁定其他角色，請使用原參戰角色。');return;}
    if(s?.phase!=='outside'||s.released!==true){checked=false;next=Date.now()+3000;say('正在確認上一場角色鎖定狀態。');return;}
   }
   if(!info||!nearby(info)||info.id===completedRound)return;
   // Load the matching navigation before reserving a real character.
   await window.InvasionBattle.prepare();if(g!==epoch||active()!==who||!nearby(info))return;
   channeling=true;const s=await window.TmCloud.invasionRequest('enter');if(g!==epoch||active()!==who)return;
   if(valid(s)){await joinView(s,g);return;}
   if(s?.phase==='rift')say('異界引導 '+Math.max(0,Math.min(5,Number(s.seconds)||0))+'/5 秒｜請保持位置與非戰鬥狀態');
  }catch{
   if(g!==epoch||active()!==who)return;
   // A network error at admission may hide a successful reserve. Check session
   // before ever attempting another admission, including after the player moves.
   if(!pending)checked=false;next=Date.now()+3000;say(pending?'戰場畫面載入失敗，角色仍受活動鎖定，正在重試。':'異界連線未確認，正在重新確認參戰狀態。');
  }finally{if(g===epoch)busy=false;}
 }
 setInterval(tick,1000);
 return {tick};
})();
