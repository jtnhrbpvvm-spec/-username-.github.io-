// Dedicated authoritative instance view. No writes to overworld coordinates or real inventory.
window.InvasionBattle=(()=>{
 'use strict';
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const faction={players:'我方',enemy:'異界',neutral:'中立'},roles={assault:'攻城',capture:'占領',hunter:'牽制',guard:'守衛',healer:'支援',commander:'指揮'};
 const names={normal:'普通',rare:'稀有',heroic:'英雄',legendary:'傳說'};
 const sprites={red:[70,8,982,1377],purple:[18,22,908,1593],blue:[69,25,984,1338],green:[24,51,901,1508],core:[61,27,1000,1325]};
 function poseAt(timeline,now){const t=(Math.max(0,now)%Math.max(1,timeline.durationMs))/Math.max(1,timeline.durationMs)*timeline.sourceTicks;let sum=0;for(const p of timeline.frames){sum+=p.ticks;if(t<sum)return p;}return timeline.frames.at(-1);}
 const pct=(a,b)=>Math.max(0,Math.min(1,b>0?a/b:0)),fmt=s=>[Math.floor(Math.max(0,s)/3600),Math.floor(Math.max(0,s)/60)%60,Math.max(0,s)%60].map(x=>String(Math.floor(x)).padStart(2,'0')).join(':');
 let layout=null,loadPromise=null,view=null;
 function loadScript(file){return new Promise((resolve,reject)=>{const s=el('script');s.src='data/'+file+'?v=1';s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('戰場座標資料載入失敗'));};document.head.append(s);});}
 async function prepare(){
  if(layout)return layout;
  if(!loadPromise)loadPromise=(async()=>{if(!window.InvasionMapLayout)await loadScript('invasion-map-layout.js');if(!window.InvasionRegionLayout)await loadScript('invasion-region-layout.js');if(!window.InvasionRegionNavigation)await loadScript('invasion-region-navigation.js');layout=window.InvasionRegionNavigation;if(!layout?.fingerprint)throw Error('戰場資料不完整');return layout;})().catch(e=>{loadPromise=null;throw e;});
  return loadPromise;
 }
 const isActive=s=>s&&['prep','battle','ended'].includes(s.phase)&&s.me&&typeof s.id==='string';
 function start(initial,request,exit){
  if(view){view.accept(initial);return view;}
  if(!layout||!isActive(initial))throw Error('尚未確認參戰');
  const L=layout,assetRoot='assets/invasion-map/',scale=L.map.pixelWidth/L.map.referenceWidth;
  let state=initial,previous=null,selected=null,selectedSkill=null,zoom=4,frame=null,flight=false,closed=false,connected=true,fx=[],lastEffect=0,positions=new Map(),lastRender=0,frameId=0,timer=null,terrainError=false,lastStatus='',generation=0,paused=false;
  const owner=window.activeCharacterId,originalFlow=window.gameFlowState;
  const box=el('dialog','invasion-battle'),head=el('header','ib-head'),heading=el('strong','','永恆水晶戰場'),phase=el('span','ib-phase'),close=el('button','ib-control','返回原世界');
  close.type='button';close.disabled=true;head.append(heading,phase,close);
  const stats=el('div','ib-stats'),hp=el('span'),mp=el('span'),wave=el('span'),boss=el('span');stats.append(hp,mp,wave,boss);
  const stage=el('div','ib-stage'),canvas=el('canvas','ib-map'),notice=el('div','ib-notice'),summary=el('div','ib-summary');canvas.width=960;canvas.height=540;stage.append(canvas,notice,summary);
  const control=el('div','ib-controls'),zoomButton=el('button','ib-control','戰場總覽'),stop=el('button','ib-control','停止'),resume=el('button','ib-control','重新連線'),objectiveBar=el('div','ib-objectives'),skillBar=el('div','ib-skills'),status=el('p','ib-status',''),rank=el('details','ib-rank'),rankTitle=el('summary','','即時貢獻排行'),rankRows=el('ol'),logs=el('div','ib-logs');
  for(const b of [zoomButton,stop,resume])b.type='button';control.append(zoomButton,stop,resume);rank.append(rankTitle,rankRows);box.append(head,stats,stage,objectiveBar,skillBar,control,status,rank,logs);
  const ctx=canvas.getContext('2d'),pages=new Map(),art=new Map(),avatarImages=new Map(),objectives=new Map(),skills=new Map();
  function image(cache,path,limit=32){if(cache.has(path)){const v=cache.get(path);cache.delete(path);cache.set(path,v);return v;}if(cache.size>=limit){const k=cache.keys().next().value;cache.delete(k);}const im=new Image(),v={im,ready:false,failed:false};cache.set(path,v);im.decoding='async';im.onload=()=>{v.ready=true;};im.onerror=()=>{v.failed=true;if(cache===pages||cache===art)terrainError=true;};im.src=path;return v;}
  function point(u){return L.worldToReference(u.x,u.y);}
  function text(value,x,y,color='#fff',size=11){ctx.font='bold '+size+'px system-ui';ctx.textAlign='center';ctx.lineWidth=2.5;ctx.strokeStyle='#090a11';ctx.strokeText(value,x,y);ctx.fillStyle=color;ctx.fillText(value,x,y);}
  function ring(x,y,r,c,w=2){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.ellipse(x,y,r,r*.52,0,0,Math.PI*2);ctx.stroke();}
  function bar(x,y,w,v,c){ctx.fillStyle='#10111a';ctx.fillRect(x-w/2,y,w,4);ctx.fillStyle=c;ctx.fillRect(x-w/2,y,w*pct(v,1),4);}
  function color(c){return c?.owner==='players'?'#79eab0':c?.owner==='enemy'?'#ff7468':'#dfccaf';}
  function changed(next){
   const now=performance.now();
   if(previous&&previous.id===next.id){
    for(const n of L.objectives){const a=previous.crystals?.[n.id],b=next.crystals?.[n.id];if(!a||!b)continue;if(b.hp<a.hp)fx.push({x:n.refX,y:n.refY,kind:'damage',at:now});if(a.owner!==b.owner)fx.push({x:n.refX,y:n.refY,kind:'capture',color:color(b),at:now});}
    const before=new Map([...(previous.players||[]),...(previous.monsters||[])].map(u=>[u.id,u]));
    for(const u of [...(next.players||[]),...(next.monsters||[])]){const a=before.get(u.id);if(a&&u.hp<a.hp){const p=point(u);fx.push({...p,kind:'hit',at:now});}if(a&&u.hp>a.hp&&u.hp>0){const p=point(u);fx.push({...p,kind:'heal',at:now});}}
   }
   for(const event of next.effects||[]){if(event.id<=lastEffect)continue;lastEffect=event.id;if(previous&&next.elapsed-event.elapsed<=2){const a=point(event.source),b=point(event.target);fx.push({...b,from:a,kind:event.kind,at:now});}}
   const old=positions;positions=new Map();for(const u of [...(next.players||[]),...(next.monsters||[])]){const p=point(u),a=old.get(u.id),jump=!a||Math.max(Math.abs(p.x-a.x),Math.abs(p.y-a.y))>50;positions.set(u.id,{x:p.x,y:p.y,from:jump?p:{x:a.x,y:a.y},at:now,moved:!!a&&!jump&&(a.x!==p.x||a.y!==p.y)});}
   if(fx.length>64)fx=fx.slice(-64);previous=next;
  }
  function update(next){if(!isActive(next)||next.id!==state.id)return false;
   // Coordinates cannot be interpreted using another map version.
   if(next.mapId!==L.map.id||next.geometryFingerprint!==L.fingerprint){if(next.phase==='ended'&&next.settlement?.id===next.id){state=next;renderHUD();return true;}connected=false;lastStatus='戰場座標版本不一致，停止操作，等待服務恢復。';renderHUD();return false;}
   if(next.elapsed<state.elapsed)return false;
   changed(next);state=next;connected=true;lastStatus='';renderHUD();return true;
  }
  function bindButton(label,command){const b=el('button','ib-control',label);b.type='button';b.onclick=()=>send(command);return b;}
  for(const n of L.objectives){const b=bindButton(n.name,{type:'objective',id:n.id}),label=el('span','ib-crystal-label'),life=el('progress','ib-life'),cap=el('progress','ib-cap');life.max=100;cap.max=100;b.append(label,life,cap);objectiveBar.append(b);objectives.set(n.id,{b,label,life,cap,n});}
  function renderHUD(){
   const me=state.me,ended=state.phase==='ended',usable=connected&&!flight&&!ended&&me.hp>0;
   phase.textContent=(names[state.difficulty]||'')+'｜'+(ended?'結算':state.phase==='prep'?'集結 '+fmt(state.prepRemaining):'討伐')+'｜'+fmt(state.remaining);
   hp.textContent='HP '+me.hp+'/'+me.maxHP;mp.textContent='MP '+me.mp+'/'+me.maxMP;wave.textContent='第 '+state.wave+' 波・軍團 '+state.monsters.length;boss.textContent=state.boss?'異界領主已降臨':'討伐 '+state.kills+' 隻';
   for(const [id,v] of objectives){const c=state.crystals[id];if(!c)continue;v.label.textContent=(faction[c.owner]||'')+' '+(c.contested?'爭奪中':c.disabled?'已破壞':Math.round(pct(c.hp,c.maxHP)*100)+'% HP');v.life.value=100*pct(c.hp,c.maxHP);v.life.style.accentColor=color(c);v.cap.value=id==='core'?0:Math.abs(c.capture)*100;v.cap.style.accentColor=c.capture>=0?'#75dbad':'#eb7268';v.cap.hidden=id==='core';v.b.disabled=!usable;}
   const known=new Set();for(const skill of me.skills||[]){known.add(skill.id);let b=skills.get(skill.id);if(!b){b=el('button','ib-control');b.type='button';b.onclick=()=>{selectedSkill=selectedSkill===skill.id?null:skill.id;renderHUD();};skills.set(skill.id,b);skillBar.append(b);}b.textContent=skill.name+' · '+(skill.readyIn?skill.readyIn+'秒':skill.mp+' MP');b.disabled=!usable||state.phase!=='battle'||skill.readyIn>0||me.mp<skill.mp;b.setAttribute('aria-pressed',String(selectedSkill===skill.id));}
   for(const [id,b] of skills)if(!known.has(id)){b.remove();skills.delete(id);}
   stop.disabled=!usable;resume.hidden=connected&&!paused;close.disabled=!(ended&&state.settlement?.id===state.id);close.textContent=close.disabled?'戰場結算後返回':'返回原世界';
   notice.textContent=me.hp<=0&&!ended?'等待營區復活 '+Math.max(0,me.respawn-state.elapsed)+' 秒':!connected?'連線中斷・等待伺服器恢復':selectedSkill?'請選擇技能目標':'';
   status.textContent=lastStatus|| (terrainError?'部分地圖或水晶素材載入失敗，仍以伺服器座標為準。':'貢獻 '+me.score+'｜占領 '+me.captures);
   summary.hidden=!ended;if(ended){const result=state.settlement?.result||state.result;summary.textContent=({victory:'守護成功',defeat:'守護失敗',timeout:'時間結束',cancelled:'GM 已取消'}[result]||'活動結束')+'｜'+(state.settlement?.id===state.id?(result==='victory'&&me.score>0&&state.settlement.rewardRecipients>0?'結算完成，請到原世界信件確認獎勵。':'結算完成，可返回原世界。'):'等待伺服器完成結算與角色解鎖…');}
   if(rank.open)rankRows.replaceChildren(...state.rank.slice(0,15).map(r=>el('li','',r.name+'｜'+r.score+' 分・'+r.captures+' 占領')));
   const last=state.logs.slice(-3).map(l=>l.message).join('　');if(logs.textContent!==last)logs.textContent=last;
  }
  function terrain(){
   const z=canvas.width/frame.w;ctx.setTransform(z,0,0,z,-frame.x*z,-frame.y*z);ctx.fillStyle='#111019';ctx.fillRect(frame.x,frame.y,frame.w,frame.h);
   const visible=L.visiblePages({x:frame.x*scale,y:frame.y*scale,w:frame.w*scale,h:frame.h*scale},0);
   if(zoom===1){for(const n of L.objectives){ctx.fillStyle=n.color+'30';ctx.beginPath();ctx.ellipse(n.refX,n.refY,n.rx*1.5,n.ry*1.5,0,0,Math.PI*2);ctx.fill();}return;}
   for(const p of visible){const v=image(pages,assetRoot+'region-draft/'+L.fingerprint+'/'+p.file,12);if(v.ready)ctx.drawImage(v.im,p.x/scale,p.y/scale,p.w/scale,p.h/scale);}
  }
  function crystal(n){
   const c=state.crystals[n.id],v=image(art,assetRoot+'crystals/'+n.id+'.png',5),b=sprites[n.id],w=n.footX*(n.kind==='core'?2.45:2.25),h=w*b[3]/b[2];
   ring(n.refX,n.refY,n.rx,color(c),2);ctx.save();if(!c.hp||c.disabled)ctx.globalAlpha=.35;
   if(v.ready)ctx.drawImage(v.im,...b,n.refX-w/2,n.refY-h+n.footY*.6,w,h);else{ctx.fillStyle=n.color;ctx.beginPath();ctx.moveTo(n.refX,n.refY-40);ctx.lineTo(n.refX+14,n.refY-5);ctx.lineTo(n.refX,n.refY+5);ctx.lineTo(n.refX-14,n.refY-5);ctx.closePath();ctx.fill();}
   ctx.restore();bar(n.refX,n.refY+8,56,pct(c.hp,c.maxHP),color(c));if(n.kind!=='core')bar(n.refX,n.refY+14,56,Math.abs(c.capture),c.capture>=0?'#78f2a9':'#ff635f');text(n.name,n.refX,n.refY+27,color(c),12);
  }
  function unit(u,player,now){
   const p=positions.get(u.id)||point(u),f=p.from?Math.min(1,(now-p.at)/650):1,x=p.from?p.from.x+(p.x-p.from.x)*f:p.x,y=p.from?p.from.y+(p.y-p.from.y)*f:p.y,mine=state.me.id===u.id;
   if(x<frame.x-45||y<frame.y-45||x>frame.x+frame.w+45||y>frame.y+frame.h+45)return;
   ring(x,y,u.boss?14:mine?8:5,selected===u.id?'#fff2a0':player?'#6ad6ae':'#e67368',selected===u.id?2:1);
   let painted=false;
   if(player&&u.appearance)try{
    const a=u.appearance,avatar=window.CHARACTER_ASSETS?.jobs[a.role]?.[a.gender],data=window.CHARACTER_ACTION_ASSETS?.avatars[avatar];
    if(data){const weapon=data.weapons.includes(a.weapon)?a.weapon:'unarmed',action=u.hp<=0?'death':p.moved&&f<1?weapon+'_walk':weapon+'_idle',timeline=data.timelines[action]||data.timelines.unarmed_idle,dx=p.x-(p.from?.x??p.x),dy=p.y-(p.from?.y??p.y),dir=Math.abs(dx)>Math.abs(dy)?(dx>0?'E':'W'):(dy<0?'N':'S'),pose=poseAt(timeline,now),url='assets/character-actions/'+avatar+'/'+(data.mirror?.[dir]||dir)+'/'+pose.clip+'_'+pose.frame+'.png',v=image(avatarImages,url,96);
     if(v.ready){const h=32,w=h*data.size[0]/data.size[1];ctx.save();ctx.translate(x,y);if(data.mirror?.[dir])ctx.scale(-1,1);ctx.drawImage(v.im,-w/2,-h*data.footY/data.size[1],w,h);ctx.restore();painted=true;}
    }
   }catch{}
   if(!painted){ctx.fillStyle=u.hp<=0?'#67636b':player?(mine?'#fff3bc':'#78cbb6'):u.boss?'#ffbb60':'#b7636a';ctx.beginPath();ctx.moveTo(x,y-(u.boss?18:11));ctx.lineTo(x+6,y);ctx.lineTo(x,y+3);ctx.lineTo(x-6,y);ctx.closePath();ctx.fill();}
   if(mine||u.boss||selected===u.id){bar(x,y-35,36,pct(u.hp,u.maxHP),player?'#69dca7':'#ff766e');text(player?u.name:u.boss?'異界領主':roles[u.role]||'軍團',x,y-39,player?'#e7fced':'#ffb2a6',10);}
  }
  function draw(now){
   if(closed)return;frameId=requestAnimationFrame(draw);if(document.hidden||now-lastRender<50)return;lastRender=now;
   const p=point(state.me),w=L.map.referenceWidth/zoom,h=w*canvas.height/canvas.width;frame={x:Math.max(0,Math.min(2048-w,p.x-w/2)),y:Math.max(0,Math.min(1024-h,p.y-h/2)),w,h};
   terrain();
   for(const g of L.portals)for(const a of [g.a,g.b]){const p=point(a);ring(p.x,p.y,9,'#c79eff',2);}
   const layers=[...L.objectives.map(n=>({y:n.refY,draw:()=>crystal(n)})),...state.monsters.map(u=>({y:point(u).y,draw:()=>unit(u,false,now)})),...state.players.map(u=>({y:point(u).y,draw:()=>unit(u,true,now)}))];
   layers.sort((a,b)=>a.y-b.y);for(const l of layers)l.draw();
   fx=fx.filter(f=>now-f.at<800);for(const f of fx){const t=(now-f.at)/800,c=f.color||(f.kind==='heal'?'#66efac':f.kind==='skill'?'#c9a0ff':'#ff8564');ctx.save();ctx.globalAlpha=1-t;ring(f.x,f.y,4+t*(f.kind==='capture'?42:18),c,2.5);if(f.from){ctx.strokeStyle=c;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(f.from.x,f.from.y);ctx.lineTo(f.x,f.y);ctx.stroke();}ctx.restore();}
  }
  async function send(command){
   if(closed||flight||!connected||state.phase==='ended'||!state.me.hp)return;
   flight=true;renderHUD();const g=generation;
   try{const r=await request('action',command);if(!closed&&g===generation)update(r);}
   catch{if(!closed&&g===generation){lastStatus='指令未確認，請確認距離、技能冷卻或連線。';}}
   finally{flight=false;if(!closed)renderHUD();}
  }
  async function poll(){if(closed||flight||document.hidden||paused||state.phase==='ended'&&state.settlement?.id===state.id)return;flight=true;const g=generation;try{
   const r=await request(connected?'state':'session');if(!closed&&g===generation){
    if(r?.phase==='outside'&&r.released===true){state={...state,phase:'ended',result:'released',settlement:{id:state.id,result:'released',rewardRecipients:0}};connected=true;lastStatus='工作服務已確認解除參戰鎖定；獎勵請查看原世界信件。';renderHUD();}
    else if(!update(r)){connected=false;lastStatus='仍在確認角色鎖定與場次狀態。';}
   }
  }catch{if(!closed&&g===generation){connected=false;lastStatus='尚未收到伺服器狀態，自動重試中。';}}finally{flight=false;if(!closed)renderHUD();}}
  canvas.addEventListener('click',event=>{
   if(!frame||!connected)return;const r=canvas.getBoundingClientRect(),x=frame.x+(event.clientX-r.left)*frame.w/r.width,y=frame.y+(event.clientY-r.top)*frame.h/r.height,near=(rows)=>rows.map(u=>({u,p:point(u)})).sort((a,b)=>Math.hypot(a.p.x-x,a.p.y-y)-Math.hypot(b.p.x-x,b.p.y-y)).find(a=>Math.hypot(a.p.x-x,a.p.y-y)<Math.max(9,frame.w/r.width*18))?.u;
   if(selectedSkill){const skill=state.me.skills.find(s=>s.id===selectedSkill),target=near(skill?.kind==='heal'?state.players:state.monsters);if(target&&skill){selected=target.id;send({type:'cast',id:target.id,skillId:skill.id});selectedSkill=null;}return;}
   const enemy=near(state.monsters);if(enemy){selected=enemy.id;send({type:'attack',id:enemy.id});return;}
   for(const g of L.portals)for(const [id,p] of [[g.from,point(g.a)],[g.to,point(g.b)]])if(Math.hypot(p.x-x,p.y-y)<12){send({type:'channel',id});return;}
   const n=L.objectives.find(n=>Math.hypot(n.refX-x,n.refY-y)<Math.max(13,n.footX));if(n){send({type:'objective',id:n.id});return;}
   const p=L.referenceToWorld(x,y);send({type:'move',x:Math.round(p.x),y:Math.round(p.y)});
  });
  stop.onclick=()=>send({type:'stop'});zoomButton.onclick=()=>{zoom=zoom===1?4:1;zoomButton.textContent=zoom===1?'返回局部':'戰場總覽';};resume.onclick=()=>{paused=false;poll();};rank.ontoggle=renderHUD;
  function destroy(restore){
   if(closed)return;closed=true;generation++;clearInterval(timer);cancelAnimationFrame(frameId);box.remove();view=null;
   if(restore&&window.activeCharacterId===owner&&window.gameFlowState==='invasion')window.gameFlowState=originalFlow==='invasion'?'playing':originalFlow;
   exit?.(state,restore);
  }
  close.onclick=()=>{if(state.phase==='ended'&&state.settlement?.id===state.id)destroy(true);};
  box.addEventListener('cancel',event=>event.preventDefault());
  window.FloatingWindows?.closeAll?.();window.AutoSell?.close?.();window.AutoPotion?.close?.();try{stopMovement();cancelNavigation();}catch{}
  window.gameFlowState='invasion';document.querySelector('.game').append(box);box.showModal();
  view={accept:update,destroy,owner,roundId:state.id,get state(){return state;}};
  if(initial.mapId!==L.map.id||initial.geometryFingerprint!==L.fingerprint){connected=false;lastStatus='戰場版本不符，停止操作。';}
  changed(initial);renderHUD();timer=setInterval(()=>{if(window.activeCharacterId!==owner||!window.TmCloud?.signedIn||window.gameFlowState!=='invasion'){destroy(false);return;}poll();},1200);frameId=requestAnimationFrame(draw);return view;
 }
 return {prepare,start,get active(){return !!view;},get current(){return view;},accept:state=>view?.accept(state)};
})();
