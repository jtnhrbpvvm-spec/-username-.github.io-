// 回憶蠟燭任務「重新來過」（使用者 2026-12-31）：
//  1. 使用回憶蠟燭接任務（不消耗），露露隨機出現在大陸某處並公布區域與座標範圍，限時 5 分鐘；時間到任務失敗、露露消失，可再用蠟燭重接。
//  2. 找到露露重新配點：等級點數全部退回，配完後再分配萬能藥的點數（已服用瓶數不變）。確認時才收走 1 個回憶蠟燭。
//  3. 重配後的點數從 51 級起依序計入成長，體質、精神優先，所以 HP／MP 不受原本在幾級配點影響（PlayerGrowth.plan）。
// 任務只存在這次連線；重新整理或換角色就取消，蠟燭仍在。
// 載入順序：native-npc-dialogs.js、map-region-labels.js、portable-teleport-data.js、navigation-connectivity.js 之後。
const MemoryReset=(()=>{
 const npcId=71264,LIMIT=5*60000,MAP=4,NAME='重新來過',CANDLES=['etcitem:49142','etcitem:49144'];
 let quest=null,plan=null,lastTick=0;
 const overlay=document.querySelector('#panel'),content=document.querySelector('#panelContent');
 const playing=()=>window.gameFlowState==='playing'&&!!window.activeCharacterId;
 const isCandle=key=>CANDLES.includes(key);
 const levelPoints=()=>PlayerGrowth.earned(window.activeCharacterLevel||1);
 const elixirPoints=()=>window.activeElixirStats?.length||0;
 const say=text=>{toast(text);window.GameChat?.say?.('【任務】'+text,'sys');};
 const fmt=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
 // 只給區域與 500 格見方的座標範圍，不透露露露的確切位置（使用者 2026-12-31）
 const RANGE=500,low=n=>Math.floor(n/RANGE)*RANGE;
 const range=()=>'大約在座標（'+low(quest.x)+', '+low(quest.y)+'）～（'+(low(quest.x)+RANGE)+', '+(low(quest.y)+RANGE)+'）之間';
 const where=()=>quest.area+'一帶，'+range();
 // 整個大陸完全隨機挑一格（使用者 2026-12-31：不限傳送點周邊），只排除不能站或走不到的地方。
 function pickSpot(random=Math.random){
  const m=NAVIGATION_CONNECTIVITY_DATA,main=NavigationConnectivity.component(33442,32797); // 奇岩村，與大陸各村相通
  for(let i=0;i<4000;i++){
   const x=m.startX+Math.floor(random()*m.width),y=m.startY+Math.floor(random()*m.height);
   if(NavigationConnectivity.component(x,y)!==main)continue;
   const cell=WorldMaps.cell(MAP,x,y);
   if(cell&&!(cell&128))return {x,y,area:areaName(x,y)};
  }
  return null;
 }
 // 區域名稱取最近的地名（地圖標示與大陸傳送點）
 function areaName(x,y){
  const places=[...MAP_REGION_LABELS[MAP],...(window.PORTABLE_TELEPORT_ROUTES||[]).filter(r=>r.mapId===MAP)],far=p=>Math.hypot(p.x-x,p.y-y);
  return places.reduce((best,p)=>far(p)<far(best)?p:best).name.replace(/附近$/,'');
 }
 function despawn(){if(quest?.mob)IslandMonsters.removeAlly(quest.mob);if(quest)quest.mob=null;}
 function end(message){despawn();quest=null;if(plan&&panelOpen())overlay.hidden=true;plan=null;if(message)say(message);window.QuestTracker?.refresh();}
 function use(key){
  if(!isCandle(key))return null;
  if(!playing()||CharacterActions.dead)return false;
  if(quest){toast('任務「'+NAME+'」進行中：露露在'+where()+'，剩餘 '+fmt(quest.until-Date.now())+'。');return false;}
  if(!levelPoints()&&!elixirPoints()){toast('沒有可以重新分配的能力點數，回憶蠟燭未使用。');return false;}
  const spot=pickSpot();
  if(!spot){toast('目前找不到露露的位置，請稍後再試。');return false;}
  quest={...spot,owner:window.activeCharacterId,until:Date.now()+LIMIT,mob:null};lastTick=Date.now();
  say('「'+NAME+'」開始！露露出現在大陸「'+quest.area+'」一帶，'+range()+'，請在 5 分鐘內找到她。');
  if(window.QuestTracker&&!QuestTracker.expanded)QuestTracker.toggle();
  tick();window.QuestTracker?.refresh();
  return true;
 }
 function spawn(){
  const {x,y}=quest;
  quest.mob=IslandMonsters.addArena({spawnId:950000000+npcId,zone:'露露',count:1,npcId,mapId:MAP,resident:true,group:0,point:[x,y],random:[0,0],bounds:[x,y,x,y],heading:4,respawn:[0,0],movement:0,npc:islandMonsterTemplates[npcId]},x,y);
 }
 const panelOpen=()=>!!plan?.host.isConnected&&!overlay.hidden;
 function tick(){
  if(!quest)return;
  const now=Date.now(),passed=now-lastTick;lastTick=now;
  if(!playing()||quest.owner!==window.activeCharacterId){end();return;}
  if(panelOpen())quest.until+=passed; // 找到露露、正在配點時暫停倒數
  else if(now>=quest.until){end('任務「'+NAME+'」失敗，露露已經離開。回憶蠟燭還在，可以再使用一次。');return;}
  if((window.activeMapId||0)===MAP&&!IslandMonsters.all.includes(quest.mob))spawn();
 }
 const nearby=()=>!!quest&&IslandMonsters.serviceNearby(npcId,6);

 // ---- 重新配點 ----
 const button=(label,fn,disabled)=>{const b=uiElement('button','',label);b.type='button';b.onclick=fn;b.disabled=!!disabled;return b;};
 const total=counts=>Object.values(counts).reduce((n,v)=>n+v,0);
 const blank=()=>Object.fromEntries(Object.keys(PlayerGrowth.statNames).map(key=>[key,0]));
 function open(){
  if(!nearby()){toast('請靠近露露。');return false;}
  if(!OwnedInventory.items.some(e=>isCandle(e.key)&&!e.slot)){toast('露露需要 1 個回憶蠟燭。');return false;}
  plan={level:blank(),elixir:blank(),step:levelPoints()?1:2,armed:false,notice:'',host:uiElement('div','native-dialog memory-reset')};
  cancelPointerGesture({preserveNavigation:true});
  overlay.classList.remove('classic-panel','reference-menu-panel','game-catalog-panel','npc-shop-panel','map-overview-panel');overlay.classList.add('native-dialog-panel');
  overlay.setAttribute('aria-label','重新配點');overlay.querySelector('#close').hidden=false;overlay.hidden=false;
  content.replaceChildren(uiElement('h2','','露露 · 重新來過'),plan.host);overlay.scrollTop=0;
  render();return true;
 }
 function change(key,delta){
  const counts=plan.step===1?plan.level:plan.elixir,left=(plan.step===1?levelPoints():elixirPoints())-total(counts);
  const room=plan.step===1?PlayerGrowth.allocationLimit-window.initialPlayerAttributes[key]-counts[key]:Infinity;
  counts[key]+=Math.max(-counts[key],Math.min(delta,left,room));plan.armed=false;plan.notice='';render();
 }
 function render(){
  const {host,step}=plan,counts=step===1?plan.level:plan.elixir,all=step===1?levelPoints():elixirPoints(),left=all-total(counts);
  const last=step===2||!elixirPoints(),nodes=[];
  nodes.push(uiElement('p','',step===1?'原本配的點數已全部退回，請重新分配。每項最高 '+PlayerGrowth.allocationLimit+'。':'最後分配萬能藥給的點數，已服用的瓶數不變。每項最高 '+PlayerGrowth.statLimit+'。'));
  nodes.push(uiElement('p','memory-left',(step===1?'等級點數':'萬能藥點數')+'剩餘 '+left+'／'+all));
  for(const [key,name] of Object.entries(PlayerGrowth.statNames)){
   const row=uiElement('div','memory-row'),value=window.initialPlayerAttributes[key]+plan.level[key]+(step===2?plan.elixir[key]:0);
   const full=!left||step===1&&value>=PlayerGrowth.allocationLimit;
   const minus=button('−',()=>change(key,-1),!counts[key]),plus=button('＋',()=>change(key,1),full),ten=button('＋10',()=>change(key,10),full);
   minus.setAttribute('aria-label',name+' 減 1');plus.setAttribute('aria-label',name+' 加 1');ten.setAttribute('aria-label',name+' 加 10');
   row.append(uiElement('span','',name),uiElement('b','',value+(counts[key]?'（+'+counts[key]+'）':'')),minus,plus,ten);nodes.push(row);
  }
  if(step===2&&levelPoints())nodes.push(button('上一步',()=>{plan.step=1;plan.armed=false;render();}));
  if(!last)nodes.push(button('下一步：萬能藥點數',()=>{plan.step=2;render();},left));
  else{
   if(!left){const g=preview();if(g)nodes.push(uiElement('p','','重配後基礎 HP '+window.activeVitalGrowth.maxHp+' → '+g.maxHp+'，MP '+window.activeVitalGrowth.maxMp+' → '+g.maxMp));}
   nodes.push(button(plan.armed?'再按一次確定，交出 1 個回憶蠟燭':'確認重新配點',()=>{if(!plan.armed){plan.armed=true;render();return;}commit();},left));
  }
  if(plan.notice)nodes.push(uiElement('p','native-dialog-message',plan.notice));
  host.replaceChildren(...nodes);
 }
 const preview=()=>{const points=PlayerGrowth.plan(plan.level,plan.elixir);return points&&PlayerGrowth.rebuild(points);};
 function commit(){
  const points=PlayerGrowth.plan(plan.level,plan.elixir),rows=OwnedInventory.snapshot,candle=rows.find(e=>isCandle(e.key)&&!e.slot);
  const fail=text=>{plan.armed=false;plan.notice=text;render();return false;};
  if(!nearby()||CharacterActions.dead)return fail('請靠近露露再確認。');
  if(!candle)return fail('背包沒有回憶蠟燭。');
  if(!points)return fail('點數有變動，請重新確認分配。');
  if(--candle.count<=0)rows.splice(rows.indexOf(candle),1);
  if(!OwnedInventory.applyChange(rows,{...points,vitalGrowth:PlayerGrowth.rebuild(points),skipAutoSell:true}))return fail('儲存失敗，能力點數與回憶蠟燭都沒有變動。');
  end('任務「'+NAME+'」完成！能力點數已重新分配。');window.stats?.();
  return true;
 }
 const style=document.createElement('style');
 style.textContent='.memory-reset .memory-left{color:#ebcc8b;font-weight:600}.memory-row{display:grid;grid-template-columns:3em 1fr repeat(3,auto);align-items:center;gap:6px}.memory-row button{min-width:44px;margin:3px 0;padding:6px 10px}.memory-reset button:disabled{opacity:.4}';
 document.head.append(style);
 setInterval(tick,1000);
 return {npcId,use,open,pickSpot,get quest(){return quest&&{name:NAME,where:where(),left:Math.max(0,quest.until-Date.now()),text:fmt(quest.until-Date.now())};}};
})();window.MemoryReset=MemoryReset;
