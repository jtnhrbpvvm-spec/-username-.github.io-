const NativeNpcDialogs=(()=>{
 const overlay=document.querySelector('#panel'),content=document.querySelector('#panelContent'),data=NATIVE_NPC_DIALOGS;let npcId=0;
 // Shop prices, routes and NPC profiles are available immediately. Dialogue
 // text is fetched only when needed; concurrent requests share one download.
 const pageIndex=typeof NATIVE_NPC_DIALOG_PAGE_INDEX==='undefined'?null:NATIVE_NPC_DIALOG_PAGE_INDEX;
 const pageCache=new Map(),pageFlights=new Map();
 function hasDialog(key){return Object.hasOwn(data.html,key)||!!pageIndex&&Object.hasOwn(pageIndex.index,key);}
 function cachedDialog(key){
  if(Object.hasOwn(data.html,key))return data.html[key];
  const id=pageIndex?.index[key],page=pageCache.get(id);if(!page)return undefined;
  pageCache.delete(id);pageCache.set(id,page);return page[key];
 }
 async function loadDialog(key){
  const cached=cachedDialog(key);if(cached!==undefined)return cached;
  if(!hasDialog(key))throw Error('Unknown NPC dialog');
  const id=pageIndex.index[key];let flight=pageFlights.get(id);
  if(!flight){flight=fetch('data/npc-dialog-pages/'+id+'.json?v='+pageIndex.versions[id]).then(async response=>{
   if(!response.ok)throw Error('NPC dialog download failed');const page=await response.json();
   if(!page||typeof page!=='object'||Array.isArray(page))throw Error('NPC dialog format');
   pageCache.set(id,page);while(pageCache.size>4)pageCache.delete(pageCache.keys().next().value);return page;
  }).finally(()=>pageFlights.delete(id));pageFlights.set(id,flight);}
  const page=await flight;if(typeof page[key]!=='string')throw Error('NPC dialog missing');return Object.hasOwn(data.html,key)?data.html[key]:page[key];
 }
 const npc=id=>islandMonsterTemplates[id]||islandMonsterSpawns.find(s=>s.npcId===id)?.npc;
 const title=id=>(npc(id)?.name||'NPC '+id).replace(/\^/g,' · ');
 const style=document.createElement('style');style.textContent='.native-dialog-panel .native-dialog{font-size:16px;line-height:1.8;max-width:720px}.native-dialog button{display:inline-block;min-height:44px;margin:5px 8px 5px 0;padding:8px 16px;background:#24342a;border:1px solid #a28b55;color:#f0dfb7;font:inherit}.native-dialog-message{color:#ebcc8b}.native-dialog p{margin:7px 0}';document.head.append(style);
 for(const r of data.routes||[])if(!TELEPORTER_DATA.routes.some(v=>v.npcId===r.npcId&&v.action===r.action))TELEPORTER_DATA.routes.push(r);
 const labels={buy:'購買',sell:'出售',deposit:'存入道具',retrieve:'領取道具',history:'使用紀錄','deposit-pledge':'存入血盟倉庫','retrieve-pledge':'領取血盟倉庫','deposit-char':'存入角色倉庫','retrieve-char':'領取角色倉庫'};
 function message(text){let node=content.querySelector('.native-dialog-message');if(!node){node=uiElement('p','native-dialog-message');content.append(node)}node.textContent=text;return false}
 function frame(id){npcId=id;cancelPointerGesture({preserveNavigation:true});overlay.classList.remove('classic-panel','reference-menu-panel','game-catalog-panel','npc-shop-panel','map-overview-panel');overlay.classList.add('native-dialog-panel');overlay.setAttribute('aria-label',title(id));overlay.querySelector('#close').hidden=false;overlay.hidden=false;content.replaceChildren(uiElement('h2','',title(id)));overlay.scrollTop=0}
 async function dispatch(id,action){if(window.InnServices?.actions.includes(action)&&String(data.actions[id]?.normal).toLowerCase()==='inn')return InnServices.handle(id,action); /* 2026-11-20 旅館（inn.js） */if(action==='buy'||action==='sell')return IslandNpcServices.open(id,action);if(action==='deposit'||action==='retrieve')return IslandNpcServices.open(id,action);if(action==='teleportURL'||action==='teleportURLA'){const a=data.actions[id],key=action==='teleportURL'?a?.teleport:a?.teleportA;return key&&hasDialog(String(key).toLowerCase())?show(id,key):TeleporterServices.open(id)}if(hasDialog(String(action).toLowerCase()))return show(id,action);if(action.startsWith('teleport ')){const result=await TeleporterServices.travel(id,action);if(!result.ok)message(result.message);return result.ok}if(action==='craft'||action==='make'||action==='request craft')return CraftingWindow.open();return message('這項服務目前尚未接入。')}
 function clean(node,id){if(node.nodeType===3)return document.createTextNode(node.textContent);if(node.nodeType!==1)return null;const tag=node.tagName.toLowerCase();if(['script','style','iframe','object','embed','link','meta'].includes(tag))return null;const action=node.getAttribute('action')||node.getAttribute('link');if(action){const b=document.createElement('button');b.type='button';b.dataset.action=action;b.textContent=(node.textContent||'').trim()||node.getAttribute('tooltip')||labels[action]||(action==='teleportURL'?'傳送地區':action==='teleportURLA'?'其他傳送地區':'查看');const route=TELEPORTER_DATA.routes.find(r=>r.npcId===id&&r.action===action);if(route)b.textContent+='　'+route.price.toLocaleString()+' 天幣';b.onclick=()=>dispatch(id,action);return b}if(tag==='img')return null;if(tag==='var')return document.createTextNode('');const allowed=['p','br','b','strong','i','em','u','span','div','center','table','tr','td','tbody'];const out=document.createElement(allowed.includes(tag)?tag:'span');const fg=node.getAttribute('fg');if(fg&&/^[0-9a-f]{6}$/i.test(fg))out.style.color='#'+fg;const align=node.getAttribute('align');if(['left','center','right'].includes(align))out.style.textAlign=align;for(const child of node.childNodes){const v=clean(child,id);if(v)out.append(v)}return out}
 function show(id,key){key=String(key).toLowerCase();frame(id);const host=uiElement('div','native-dialog');host.dataset.dialog=key;content.append(host);
  const current=()=>!overlay.hidden&&npcId===id&&host.parentNode===content&&overlay.classList.contains('native-dialog-panel')&&window.gameFlowState==='playing';
  const render=html=>{if(!current())return;const template=document.createElement('template');template.innerHTML=html;host.replaceChildren();for(const node of template.content.childNodes){const v=clean(node,id);if(v)host.append(v)}if(key==='inn')window.InnServices?.trim(host);};
  const html=cachedDialog(key);if(html!==undefined)render(html);else{
   host.textContent='讀取 NPC 對話…';loadDialog(key).then(render,()=>{if(!current())return;host.textContent='對話暫時無法讀取。';const retry=uiElement('button','','重試');retry.onclick=()=>show(id,key);host.append(retry);});
  }return true;
 }
 function open(id){if(window.gameFlowState!=='playing'||CharacterActions.dead)return false;if(window.ChristmasEvent?.npc.id===id)return ChristmasEvent.open();if(window.MemoryReset?.npcId===id)return MemoryReset.open();if(npc(id)?.kind==='L1Dwarf')return IslandNpcServices.open(id,'deposit');const profile=data.actions[id],key=(window.activeCharacterLawful<0?profile?.chaotic:profile?.normal)||profile?.normal;if(String(key).toLowerCase()==='shoppurchase'&&data.shops[id]?.length)return IslandNpcServices.open(id,'buy'); /* 2026-11-17 使用者：商人不要私服歡迎詞，點了直接進購買選單 */if(key&&hasDialog(String(key).toLowerCase()))return show(id,key);frame(id);const host=uiElement('div','native-dialog');host.append(uiElement('p','', '這位 NPC 尚未提供可用的對話資料。'));content.append(host);if(data.shops[id]?.length){const b=uiElement('button','','查看商品');b.onclick=()=>IslandNpcServices.open(id,'buy');host.append(b)}return true}
 return {open,show,dispatch,message,profile:id=>data.actions[id]||null,shop:id=>id===70089?[]:data.shops[id]||[],title};
})();window.NativeNpcDialogs=NativeNpcDialogs;
