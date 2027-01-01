'use strict';

const config = window.TIANMO_CLOUD_CONFIG;
const login = document.querySelector('#sign-in');
const statusLine = document.querySelector('#status');
const panel = document.querySelector('main');
const catalog = new Map(INTERFACE_CATALOG.items.map(item => [item.kind+':'+item.id,item.name]));
const equipmentSlotLabels=new Map(Object.entries({
 weapon:'武器',weapon2:'副手武器',helm:'頭盔',armor:'盔甲',tshirt:'內衣',pants:'褲子',
 cloak:'斗篷',glove:'手套',boots:'鞋子',shield:'盾牌',necklace:'項鍊',belt:'腰帶',
 earring:'耳環',ring1:'戒指 1',ring2:'戒指 2',ring3:'戒指 3',ring4:'戒指 4',
 talisman:'護身符 1',talisman2:'護身符 2',talisman3:'護身符 3'
}));
const gearCatalog=new Map(INTERFACE_CATALOG.items.filter(i=>['weapon','armor'].includes(i.kind)).map(i=>[i.kind+':'+i.id,i]));
function gearDefense(e){
 const base=gearCatalog.get(e.key);
 if(!base)return null;
 let item=base;
 if(base.kind==='armor'){
  item=WeaponBlessing.present(base,e);
  if(e.awakening&&Awakening.tiers[e.awakening])item=Awakening.present(item,e.awakening);
 }
 return {ac:base.kind==='armor'?(item.ac||0)-Math.trunc(e.enchant||0):0,mr:Number(item.sourceRules?.m_def||0)};
}
function describeGear(e){
 const item=gearCatalog.get(e.key)||{kind:String(e.key).split(':')[0],name:'未知裝備'};
 const enchant=e.enchant??0,rank=e.awakening??0;
 const cursed=(e.bless??ITEM_USE_RULES.definitions[e.key]?.bless)===2;
 const state=[e.unid?'未鑑定':'已鑑定',cursed?'詛咒':null,
  e.weaponBlessing==='blessed'?'祝福（'+WeaponBlessing.bonusText(item)+'）':e.weaponBlessing==='damaged'?'毀損':'未祝福'];
 const lines=[
  (equipmentSlotLabels.get(e.slot)||e.slot)+'｜'+(enchant>=0?'+':'')+enchant+' '+item.name,
  e.key+' ｜ '+state.filter(Boolean).join(' · '),
  '開孔 '+(e.socketCount??0)+'/3 ｜ 覺醒 '+(Awakening.tiers[rank]?Awakening.describe({item},rank):'未知階級 '+rank)
 ];
 const def=gearDefense(e);
 if(def)lines.push('單件防禦 AC '+def.ac+' ｜ 魔防 MR '+def.mr);
 if(item.kind==='weapon'||e.attributeScroll||e.soul){
  const element=ItemEffects.elementInfo(e);
  const boss=bossEnchantData.find(b=>b.id===e.soul?.id),level=boss?.levels[e.soul?.lv-1];
  lines.push('屬性強化 '+(element?element.name+'（'+element.label+' '+element.level+' 階，傷害 +'+element.damage+'）':e.attributeScroll?e.attributeScroll+' 第 '+e.attributeRank+' 階':'無'),
   'BOSS 附魔 '+(level?level.name+' · '+boss.skill+'（發動 '+level.proc+'%）':e.soul?'編號 '+e.soul.id+' Lv.'+e.soul.lv:'無'));
 }
 return lines.join('\n');
}
function equippedPanel(player){
 const panel=document.createElement('section'),grid=document.createElement('div'),info=document.createElement('span'),refresh=document.createElement('button');
 grid.className='gm-gear';refresh.type='button';refresh.textContent='重新讀取穿戴裝備';
 const defense=document.createElement('pre');
 function render(entries,d){
  defense.textContent=Number.isFinite(d?.ac)&&Number.isFinite(d?.mr)?
   '角色總防禦 AC '+d.ac+' ｜ 魔防 MR '+d.mr+' ｜ 物理減傷 '+d.reduction+' ｜ 魔法減傷 '+d.magicReduction+'\n最後回報 '+new Date(d.at).toLocaleString('zh-TW'):
   '角色總防禦 AC／魔防 MR 尚未回報';
  if(!Array.isArray(entries)){info.textContent=' 雲端未回傳裝備資料';grid.replaceChildren();return;}
  const order=[...equipmentSlotLabels.keys()];
  const worn=entries.filter(e=>e?.slot).sort((a,b)=>order.indexOf(a.slot)-order.indexOf(b.slot));
  const parts=worn.map(gearDefense);
  defense.textContent+='\n'+(parts.every(Boolean)?'裝備小計 AC '+parts.reduce((v,p)=>v+p.ac,0)+' ｜ MR '+parts.reduce((v,p)=>v+p.mr,0)+'（不含套裝及其他效果）':'裝備資料不完整，無法計算小計');
  grid.replaceChildren(...worn.map(e=>{
   const card=document.createElement('pre');card.textContent=describeGear(e);return card;
  }));
  info.textContent=' 已穿戴 '+worn.length+' 件 · 雲端讀取時間 '+new Date().toLocaleTimeString('zh-TW');
 }
 refresh.onclick=async()=>{
  refresh.disabled=true;
  try{
   const matches=await rpc('tm_gm_find_players',{p_name:player.name});
   const current=matches.find(p=>p.userId===player.userId&&p.characterId===player.characterId);
   if(!current)throw Error('找不到原角色，請重新查詢。');
   render(current.equipment,current.defense);
  }catch(error){info.textContent=' 更新失敗，畫面保留上次資料。';showError(error);}
  finally{refresh.disabled=false;}
 };
 panel.append(refresh,info,defense,grid);render(player.equipment,player.defense);return panel;
}
const types = document.querySelector('#gift-types');
for (const [key,name] of catalog) {
 if (!/^(etcitem|weapon|armor):/.test(key)) continue;
 const option = document.createElement('option');
 option.value=key;
 option.label=name;
 types.append(option);
}
let token = '', selected = null;
const retries = new WeakMap();

async function request(path,data) {
 const response = await fetch(config.url+path,{
  method:'POST',
  headers:{apikey:config.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  body:JSON.stringify(data)
 });
 const result = await response.json();
 if (!response.ok) throw Error(result.message||result.msg||'操作失敗。');
 return result;
}
const rpc = (name,data) => request('/rest/v1/rpc/'+name,data);
const onlineDrawer=document.querySelector('#online-players');
const onlineList=document.querySelector('#online-player-list');
const onlineCount=document.querySelector('#online-player-count');
const onlineStatus=document.querySelector('#online-player-status');
const onlineRefresh=document.querySelector('#refresh-online-players');
let onlineRequest=0;
async function refreshOnlinePlayers(){
 if(!token||!onlineDrawer.open||onlineRefresh.disabled)return;
 const requestId=++onlineRequest;
 onlineRefresh.disabled=true;
 onlineStatus.textContent='讀取連線玩家…';
 try{
  const players=await rpc('tm_gm_online_players',{});
  if(requestId!==onlineRequest)return;
  onlineList.replaceChildren(...players.map(player=>{
   const line=document.createElement('li');
   line.append(player.name+'｜'+player.role+'｜ID '+player.characterId);
   if(player.gm){const badge=document.createElement('strong');badge.textContent=' GM';line.append(badge);}
   return line;
  }));
  onlineCount.textContent='（'+players.length+'）';
  onlineStatus.textContent=players.length?'':'目前沒有連線玩家。';
 }catch(error){
  if(requestId!==onlineRequest)return;
  onlineCount.textContent='';onlineList.replaceChildren();
  onlineStatus.textContent=/tm_gm_online_players/.test(error.message)?'連線玩家功能尚未部署。':error.message;
 }finally{if(requestId===onlineRequest)onlineRefresh.disabled=false;}
}
onlineDrawer.addEventListener('toggle',refreshOnlinePlayers);
onlineRefresh.onclick=refreshOnlinePlayers;
setInterval(()=>{if(!document.hidden)refreshOnlinePlayers();},30000);
// 封鎖名單（tools/supabase/tianmo-gm-blocked-players.sql，唯讀）
const blockedDrawer=document.querySelector('#blocked-players'),blockedList=document.querySelector('#blocked-player-list');
const blockedCount=document.querySelector('#blocked-player-count'),blockedStatus=document.querySelector('#blocked-player-status');
const blockedRefresh=document.querySelector('#refresh-blocked-players'),blockedFilter=document.querySelector('#blocked-player-filter');
let blockedRequest=0,blockedRows=null;
const gearRules={1:'不能強化卻有強化值',2:'沒有取得方式的裝備',3:'強化值超過上限'};
const gearViolation=v=>(v.enchant?'+'+v.enchant+' ':'')+(gearCatalog.get(v.key)?.name||v.key)+'（'+v.rules.map(n=>gearRules[n]).join('、')+'）';
function blockedEntries(data){
 const who=c=>(c.name||'（角色已刪除）')+(c.role?'｜'+c.role:'')+'｜ID '+(c.id??c.characterId);
 return [
  ...data.accounts.map(a=>({type:'帳號封鎖',by:a.auto?'系統自動':'GM',at:a.at,reason:a.reason,
   lines:a.characters.length?a.characters.map(c=>who(c)+(c.id===a.characterId?'（觸發封鎖的角色）':'')):[who({characterId:a.characterId})],
   name:(a.characters.find(c=>c.id===a.characterId)||a.characters[0])?.name})),
  ...data.characters.map(c=>({type:'角色停用',by:'GM',at:c.at,reason:c.reason,lines:[who(c)],name:c.name})),
  ...(data.removed||[]).map(c=>({type:'角色刪除',by:'系統自動',at:c.at,reason:'異常裝備 '+c.violations.length+' 件：'+c.violations.slice(0,8).map(gearViolation).join('、')+(c.violations.length>8?'…':''),
   lines:[who(c)+(c.restoredAt?'（已恢復）':''),'世界 BOSS 傷害 '+Number(c.damage||0).toLocaleString()],restore:c.restoredAt?null:c}))
 ].sort((a,b)=>new Date(b.at)-new Date(a.at));
}
function renderBlocked(){
 if(!blockedRows)return;
 const word=blockedFilter.value.normalize('NFKC').trim().toLowerCase();
 const shown=blockedRows.filter(r=>!word||[r.type,r.reason,...r.lines].join('\n').normalize('NFKC').toLowerCase().includes(word));
 blockedList.replaceChildren(...shown.map(r=>{
  const line=document.createElement('li'),type=document.createElement('b'),info=document.createElement('small');
  type.textContent=r.type+'（'+r.by+'）';
  info.textContent='原因　'+r.reason+'\n時間　'+new Date(r.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'});
  info.style.whiteSpace='pre-line';
  line.append(type,...r.lines.map(text=>{const div=document.createElement('div');div.textContent=text;return div;}),info);
  if(r.restore){
   const actions=document.createElement('div'),back=document.createElement('button');
   actions.className='blocked-actions';back.type='button';back.textContent='恢復角色';back.onclick=()=>restoreRemoved(r.restore,back);
   actions.append(back);line.append(actions);
  }
  if(r.name){
   const actions=document.createElement('div'),find=document.createElement('button');
   actions.className='blocked-actions';find.type='button';find.textContent='查詢「'+r.name+'」';
   find.onclick=()=>{search.elements.namedItem('name').value=r.name;search.closest('details').open=true;search.requestSubmit();};
   actions.append(find);line.append(actions);
  }
  return line;
 }));
 const count=type=>blockedRows.filter(r=>r.type===type).length;
 blockedCount.textContent='（'+blockedRows.length+'）';
 blockedStatus.textContent=!blockedRows.length?'目前沒有封鎖的玩家。':
  '帳號封鎖 '+count('帳號封鎖')+' 筆｜角色停用 '+count('角色停用')+' 筆｜角色刪除 '+count('角色刪除')+' 筆'+(word?'｜符合搜尋 '+shown.length+' 筆':'');
}
// 異常裝備自動刪除的角色（tools/supabase/tianmo-gear-guard.sql），保留 30 天
async function restoreRemoved(row,button){
 if(!window.confirm('確定要恢復角色「'+row.name+'」？'+row.violations.length+' 件異常裝備不會放回。'))return;
 button.disabled=true;
 try{const r=await rpc('tm_gm_restore_character',{p_id:row.id});await refreshBlocked();blockedStatus.textContent='已恢復角色「'+r.name+'」，移除異常裝備 '+r.removedItems+' 件。玩家重新登入後就能使用。';}
 catch(error){button.disabled=false;blockedStatus.textContent={TM_RESTORE_FULL:'該帳號 4 個角色欄位都滿了，請玩家先空出一格。',TM_RESTORE_NAME:'該帳號已有同名角色，無法恢復。',TM_RESTORE_GONE:'這筆備份已恢復或已過期。'}[error.message]||error.message;}
}
function resetBlocked(){
 blockedRequest++;blockedRows=null;blockedRefresh.disabled=false;blockedFilter.value='';
 blockedList.replaceChildren();blockedCount.textContent=blockedStatus.textContent='';
}
async function refreshBlocked(){
 if(!token||!blockedDrawer.open||blockedRefresh.disabled)return;
 const id=++blockedRequest;
 blockedRefresh.disabled=true;blockedStatus.textContent='讀取封鎖名單…';
 try{
  const data=await rpc('tm_gm_blocked_players',{});
  if(id!==blockedRequest)return;
  try{data.removed=await rpc('tm_gm_removed_characters',{});}catch(error){if(!/tm_gm_removed_characters/.test(error.message))throw error;} // 後台未部署時只少這一類
  if(id!==blockedRequest)return;
  blockedRows=blockedEntries(data);renderBlocked();
 }catch(error){
  if(id!==blockedRequest)return;
  blockedRows=null;blockedCount.textContent='';blockedList.replaceChildren();
  blockedStatus.textContent=/tm_gm_blocked_players/.test(error.message)?'封鎖名單後台尚未部署，請執行 tianmo-gm-blocked-players.sql。':
   error.message==='TM_GM_REQUIRED'?'此帳號沒有 GM 權限。':error.message;
 }finally{if(id===blockedRequest)blockedRefresh.disabled=false;}
}
blockedDrawer.addEventListener('toggle',refreshBlocked);
blockedRefresh.onclick=refreshBlocked;
blockedFilter.oninput=renderBlocked;
function showError(error) {
 statusLine.textContent = error.message==='TM_GM_REQUIRED'?'此帳號沒有 GM 權限。':error.message;
}
const fundingDrawer=document.querySelector('#funding');
const fundingForm=document.querySelector('#funding-form');
const fundingStatus=document.querySelector('#funding-status');
const fundingFields=fundingForm.querySelector('fieldset');
const fundingReload=document.querySelector('#funding-reload');
let fundingVersion=null,fundingRequest=0;
const fundingMoney=n=>'NT$ '+n.toLocaleString('zh-TW');
function fundingTotals(){
 const sum=id=>Array.from(document.querySelectorAll('#'+id+' input[type=number]')).reduce((n,i)=>n+Number(i.value),0);
 const income=sum('funding-income'),cost=sum('funding-cost');
 fundingForm.querySelector('output').textContent='贊助 '+fundingMoney(income)+' ｜ 開支 '+fundingMoney(cost)+' ｜ 剩餘 '+fundingMoney(Number(fundingForm.elements.opening.value)+income-cost);
}
function fundingRow(id,item={name:'',amount:0}){
 const list=document.getElementById(id);
 if(list.children.length>=500){fundingStatus.textContent='每類最多 500 筆。';return;}
 const row=document.createElement('div');
 row.innerHTML='<input required maxlength="80"><input type="number" required min="0" max="999999999" aria-label="金額（新臺幣）"><button type="button">刪除</button>';
 const [name,amount,remove]=row.children;
 name.placeholder=id==='funding-income'?'公開暱稱':'開支項目';
 name.value=item.name;amount.value=item.amount;
 remove.onclick=()=>{row.remove();fundingTotals();};
 list.append(row);
}
function resetFunding(){
 fundingRequest++;fundingVersion=null;fundingFields.disabled=true;fundingReload.disabled=false;
 fundingForm.reset();fundingStatus.textContent='';
 for(const list of fundingForm.querySelectorAll('.funding-list'))list.replaceChildren();
 fundingTotals();
}
async function fundingSync(save){
 if(!token||fundingReload.disabled)return;
 const rows=id=>Array.from(document.getElementById(id).children,r=>({name:r.children[0].value.trim(),amount:Number(r.children[1].value)}));
 const data=save?{p_revision:fundingVersion,p_opening:Number(fundingForm.elements.opening.value),p_message:fundingForm.elements.message.value.trim(),
 p_sponsors:rows('funding-income'),p_expenses:rows('funding-cost')}:{};
 if(save&&(fundingVersion===null||[...data.p_sponsors,...data.p_expenses].some(r=>!r.name))){fundingStatus.textContent='請填寫暱稱與開支項目。';return;}
 const requestId=++fundingRequest;
 fundingFields.disabled=fundingReload.disabled=true;
 fundingStatus.textContent=save?'儲存中…':'讀取中…';
 try{
  const f=await rpc(save?'tm_save_funding':'tm_gm_funding',data);
  if(requestId!==fundingRequest)return;
  fundingVersion=f.revision;
  fundingForm.elements.opening.value=f.opening;
  fundingForm.elements.message.value=f.message;
  for(const list of fundingForm.querySelectorAll('.funding-list'))list.replaceChildren();
  f.sponsors.forEach(i=>fundingRow('funding-income',i));
  f.expenses.forEach(i=>fundingRow('funding-cost',i));
  fundingTotals();
  fundingStatus.textContent=(save?'已發布至奇岩村。':'')+(f.changed_at?'更新時間 '+new Date(f.changed_at).toLocaleString('zh-TW'):'尚未發布');
 }catch(e){
  if(requestId===fundingRequest)fundingStatus.textContent=e.message==='TM_FUNDING_CONFLICT'?'其他 GM 已更新，請先保留修改內容再重新讀取。':/tm_(gm|save)_funding/.test(e.message)?'公告資料庫尚未部署。':e.message;
 }finally{if(requestId===fundingRequest){fundingReload.disabled=false;fundingFields.disabled=fundingVersion===null;}}
}
fundingForm.oninput=fundingTotals;
fundingForm.onsubmit=e=>{e.preventDefault();fundingSync(true);};
fundingDrawer.addEventListener('toggle',()=>{if(fundingDrawer.open&&fundingVersion===null)fundingSync(false);});
fundingReload.onclick=()=>{if(fundingVersion===null||confirm('重新讀取會捨棄尚未儲存的修改，確定繼續？'))fundingSync(false);};
for(const btn of fundingForm.querySelectorAll('[data-add]'))btn.onclick=()=>fundingRow(btn.dataset.add);
// 競技場世界 BOSS（tools/supabase/tianmo-world-boss.sql）
const worldDrawer=document.querySelector('#world-boss'),worldForm=document.querySelector('#world-boss-form'),worldFields=worldForm.querySelector('fieldset');
const worldLive=document.querySelector('#world-boss-live'),worldStatus=document.querySelector('#world-boss-status'),worldRank=document.querySelector('#world-boss-rank'),worldClose=document.querySelector('#world-boss-close');
const worldField=name=>worldForm.elements.namedItem(name);
const worldNames=new Map([...WORLD_BOSS_LIST.boss,...WORLD_BOSS_LIST.minion].map(row=>[row[0],row]));
let worldRevision=null,worldRequest=0,worldBusy=false,worldActive=false;
 for(const [name,rows]of [['npc',WORLD_BOSS_LIST.boss],['minionNpc',WORLD_BOSS_LIST.minion]]){
 if(name==='minionNpc')worldField(name).add(new Option('不放小怪','0'));
  for(const [id,label,level,hp]of rows)worldField(name).add(new Option(label+'（Lv.'+level+'，血量 '+hp.toLocaleString()+'）',id));
}
const swordPalacePending=window.SwordPalaceArena?.pending()||[];
if(swordPalacePending.length){
 const group=document.createElement('optgroup');group.label='劍神宮（素材及實戰待驗收）';group.disabled=true;
 for(const [id,label,level,hp]of swordPalacePending){
  const p=window.SwordPalaceArena.profiles[id],option=new Option(label+'（Lv.'+level+'，HP '+hp.toLocaleString()+'，MP '+p.mp.toLocaleString()+'，AC '+p.ac+'，MR '+p.mr+'）','pending-'+id);
  option.disabled=true;group.append(option);
 }
 worldField('npc').append(group);
}
 function worldHint(){const row=worldNames.get(Number(worldField('npc').value)),p=row&&window.SwordPalaceArena?.profiles[row[0]];document.querySelector('#world-boss-hint').textContent=row?'原本血量 '+row[3].toLocaleString()+'。這是全服一起扣的血量，建議依參加人數調高。'+(p?' NPC '+row[0]+'、MP '+p.mp.toLocaleString()+'、防禦 '+p.ac+'、魔防 '+p.mr+'。'+(!window.SwordPalaceArena.verified(row[0])?'正式伺服器素材尚待上傳驗證。':''):'')+(row[0]===990901?'攻擊 1 倍時，中等防禦的玩家大約每下：普攻 170、連環掌 520、降龍掌與陰陽旋風 240、禮物雨 280；變身後再乘：爆衣 1.5、賽亞老人1 2、賽亞老人2 2.5、賽亞老人3 3、終極 5 倍。':''):'';}
worldField('npc').onchange=()=>{const row=worldNames.get(Number(worldField('npc').value));if(row)worldField('hp').value=row[3];worldHint();};
worldField('minionNpc').onchange=()=>{const row=worldNames.get(Number(worldField('minionNpc').value));worldField('minionCount').value=row?Math.max(1,Number(worldField('minionCount').value)||10):0;if(row)worldField('minionHp').value=row[3];};
// 接續 BOSS（使用者 2026-12-27）：第 1 隻用上面的欄位，這裡是第 2 隻起，最多共 10 隻
const worldNext=document.querySelector('#world-boss-next'),worldAdd=document.querySelector('#world-boss-add');
function numberWorldNext(){
 [...worldNext.children].forEach((box,i)=>{box.querySelector('b').textContent='第 '+(i+2)+' 隻';box.querySelector('.up').disabled=!i;});
 const n=worldNext.children.length;worldAdd.hidden=n>=9;document.querySelector('#world-boss-next-hint').textContent=n?'共 '+(n+1)+' 隻，依序出場，小怪設定每隻共用。全部擊敗才發獎，傷害排行累計計算。每次可打時間與結束時間請留足夠長。':'沒有新增時，打死上面這一隻就結束。';
}
function worldNextRow(boss){
 const label=(text,input)=>worldNode('label',{textContent:text},input),pick=worldNode('select',{className:'next-npc'}),hp=worldNode('input',{className:'next-hp',type:'number',required:true,min:1,max:1000000000000,step:1}),power=worldNode('input',{className:'next-power',type:'number',required:true,min:.1,max:20,step:.1,value:boss?.power??1});
 for(const o of worldField('npc').options)if(!o.disabled)pick.add(new Option(o.textContent,o.value));
 if(boss)pick.value=boss.npc;const base=()=>worldNames.get(Number(pick.value))?.[3]||1;hp.value=boss?.hp??base();pick.onchange=()=>{hp.value=base();};
 const up=worldNode('button',{type:'button',className:'up',textContent:'往前移'}),drop=worldNode('button',{type:'button',textContent:'移除'});
 const box=worldNode('section',{className:'world-prize world-next'},worldNode('b',{}),label('BOSS',pick),worldNode('div',{className:'world-boss-pair'},label('全服共用血量',hp),label('攻擊力倍率（1＝原本）',power)),worldNode('div',{className:'world-boss-actions'},up,drop));
 up.onclick=()=>{box.previousElementSibling?.before(box);numberWorldNext();};drop.onclick=()=>{box.remove();numberWorldNext();};worldNext.append(box);numberWorldNext();
}
function fillWorldNext(list){worldNext.replaceChildren();for(const boss of list||[])worldNextRow(boss);numberWorldNext();}
const readWorldNext=()=>[...worldNext.children].map(box=>({npc:Number(box.querySelector('.next-npc').value),hp:Number(box.querySelector('.next-hp').value),power:Number(box.querySelector('.next-power').value)}));
worldAdd.onclick=()=>worldNextRow();
// 寶物與名次獎勵：沿用贈禮的道具清單，也接受唯一的道具名稱
const worldAll=document.querySelector('#world-boss-all'),worldTiers=document.querySelector('#world-boss-tiers');
function worldItemKey(value){
 const key=resolveGiftItem(value);if(typeof giftLabel(key)==='string')return key;
 const name=value.normalize('NFKC').trim(),same=[...catalog].filter(([k,v])=>v===name&&/^(etcitem|weapon|armor):/.test(k));return same.length===1?same[0][0]:'';
}
function worldNode(tag,props,...children){const node=Object.assign(document.createElement(tag),props);node.append(...children);return node;}
function worldItems(list,items=[]){
 const add=worldNode('button',{type:'button',textContent:'新增寶物'});
 const sync=()=>{add.hidden=list.querySelectorAll('.world-prize-item').length>=5;};
 const row=(key='',count=1)=>{
  const item=worldNode('input',{placeholder:'寶物名稱或編號',required:true,value:key,ariaLabel:'寶物'}),amount=worldNode('input',{type:'number',min:1,max:1000000,step:1,required:true,value:count,ariaLabel:'數量'}),name=worldNode('output',{}),drop=worldNode('button',{type:'button',textContent:'移除'});
  item.setAttribute('list','gift-types');item.oninput=()=>{const k=worldItemKey(item.value);name.textContent=!item.value.trim()?'':k?giftLabel(k)+'（'+k+'）':'查不到唯一道具，請從清單選擇。';};
  const box=worldNode('div',{className:'world-prize-item'},item,amount,drop,name);drop.onclick=()=>{box.remove();sync();};item.oninput();add.before(box);sync();
 };
 add.onclick=()=>row();list.replaceChildren(add);for(const [key,count]of items)row(key,count);
}
function worldTier(t){
 const input=(label,cls,value,min,max)=>worldNode('label',{textContent:label},worldNode('input',{className:cls,type:'number',required:true,min,max,step:1,value}));
 const list=worldNode('div',{className:'world-prize-items'}),drop=worldNode('button',{type:'button',textContent:'移除這個名次'});
 const box=worldNode('section',{className:'world-prize world-tier'},worldNode('div',{className:'world-prize-range'},input('從第幾名','from',t.from,1,1000),input('到第幾名','to',t.to,1,1000),input('傭兵點數','tier-points',t.points||0,0,100000)),list,worldNode('div',{className:'world-boss-actions'},drop));
 drop.onclick=()=>box.remove();worldItems(list,t.items);worldTiers.append(box);
}
function fillWorldPrize(prize){worldItems(worldAll,prize?.all);worldTiers.replaceChildren();for(const t of prize?.tiers||[])worldTier(t);}
function readWorldPrize(){
 const items=list=>{const used=new Set();return [...list.querySelectorAll('.world-prize-item')].map(row=>{
  const [item,amount]=row.querySelectorAll('input'),key=worldItemKey(item.value),n=Number(amount.value);
  if(!key)throw Error('查不到寶物「'+item.value+'」，請從清單選擇。');
  if(used.has(key))throw Error('同一個獎勵內重複設定「'+giftLabel(key)+'」。');used.add(key);
  return [key,n];
 });};
 const tiers=[...worldTiers.children].map(box=>{const v=c=>Number(box.querySelector('.'+c).value);return {from:v('from'),to:v('to'),points:v('tier-points'),items:items(box)};}).sort((a,b)=>a.from-b.from);
 tiers.forEach((t,i)=>{if(t.from>t.to)throw Error('名次請由小到大填寫，例如從第 4 名到第 10 名。');if(i&&t.from<=tiers[i-1].to)throw Error('第 '+t.from+' 名重複設定，請調整名次範圍。');});
 return {all:items(worldAll),tiers};
}
function worldPrizeText(s){
 const text=(points,items)=>[points?points.toLocaleString()+' 傭兵點數':'',...items.map(([k,n])=>giftLabel(k)+' × '+n.toLocaleString())].filter(Boolean).join('、')||'無';
 return ['參戰獎勵：'+text(s.points,s.prize.all),...s.prize.tiers.map(t=>'第 '+(t.from===t.to?t.from:t.from+'～'+t.to)+' 名：'+text(t.points,t.items))].join('\n');
}
document.querySelector('#world-boss-tier').onclick=()=>{if(worldTiers.children.length>=10){worldStatus.textContent='最多設定 10 組名次。';return;}const next=Math.max(0,...[...worldTiers.querySelectorAll('.to')].map(e=>Number(e.value)))+1;worldTier({from:next,to:next});};
document.querySelector('#world-boss-top10').onclick=()=>{if(worldTiers.children.length){worldStatus.textContent='已經有名次設定，請先移除再套用。';return;}for(const [from,to]of [[1,1],[2,3],[4,10]])worldTier({from,to});};
fillWorldPrize();
const worldLocal=value=>{if(!value)return '';const d=new Date(value);return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
function resetWorldBoss(){worldRequest++;worldRevision=null;worldBusy=false;worldActive=false;worldFields.disabled=true;worldForm.reset();fillWorldPrize();fillWorldNext();worldLive.textContent=worldStatus.textContent='';worldRank.replaceChildren();worldField('npc').onchange();}
function showWorldBoss(r,fill){
 worldRevision=r.revision;worldActive=['soon','open'].includes(r.state);const at=v=>new Date(v).toLocaleString('zh-TW'),wave=r.wave?.total>1?r.wave:null,name=(worldNames.get(wave&&r.state!=='soon'?wave.list[wave.no-1]:r.live?.npc)?.[1]||'')+(wave?r.state==='soon'?'等 '+wave.total+' 隻':'（第 '+wave.no+'／'+wave.total+' 隻）':'');
 worldLive.textContent=({none:'目前沒有世界 BOSS',soon:name+' 將於 '+at(r.startsAt)+' 開放',open:name+' 開放中',killed:name+' 已於 '+at(r.killedAt)+' 被擊敗',ended:name+' 已結束'})[r.state]
  +(r.state==='open'&&wave?.next!=null?'｜下一隻 '+(worldNames.get(wave.list[wave.no])?.[1]||'')+' '+Math.ceil(wave.next/1000)+' 秒後出場':'')
  +(r.state==='none'?'':'｜剩餘血量 '+r.hp.toLocaleString()+' / '+r.max.toLocaleString()+'｜場內 '+r.inside+' 人｜參戰 '+r.fighters+' 人')+(worldActive&&r.endsAt?'｜'+at(r.endsAt)+' 結束':'')+(r.state==='soon'&&r.live?.notify?'｜開始前 30 分鐘會提醒玩家':'');
 worldRank.replaceChildren(...r.rank.map(p=>{const li=document.createElement('li');li.textContent=p.name+'　傷害 '+p.damage.toLocaleString();return li;}));
 if(fill&&r.settings){const {prize,notify,next,...settings}=r.settings;fillWorldNext(next);worldField('notify').checked=notify===true;for(const [k,v]of Object.entries(settings))worldField(k).value=/At$/.test(k)?worldLocal(v):v;fillWorldPrize(prize);}
 worldHint();
}
function readWorldSettings(){
 const s={};
 for(const k of ['npc','hp','power','minionNpc','minionCount','minionHp','minutes','daily','points'])s[k]=Number(worldField(k).value);
 for(const k of ['startsAt','endsAt'])s[k]=worldField(k).value?new Date(worldField(k).value).toISOString():'';
 s.notify=worldField('notify').checked;
 if(s.notify&&!s.startsAt)throw Error('要提醒玩家，請先填寫開始時間。');
 if(!s.minionNpc)s.minionCount=0;
 const next=readWorldNext();if(next.length)s.next=next;
 s.prize=readWorldPrize();return s;
}
async function worldAction(action,fill,settings){
 if(!token||worldBusy)return;
 const data={p_action:action};
 if(action!=='read')data.p_revision=worldRevision;
 if(settings)data.p_settings=settings;
 const id=++worldRequest;worldBusy=true;worldFields.disabled=true;worldStatus.textContent=action==='read'?'讀取中…':'處理中…';
 try{
  const r=await rpc('tm_gm_world_boss',data);if(id!==worldRequest)return;
  showWorldBoss(r,fill);worldStatus.textContent={read:'',save:'設定已儲存，下次開放時使用。',open:'已開放世界 BOSS。',close:'已關閉這一場，不發放擊敗獎品。'}[action];
  if(settings&&!r.settings?.prize)worldStatus.textContent='後台還是舊版，寶物與名次獎勵沒有存進去，請重新執行 tianmo-world-boss.sql。';
  else if(settings?.next&&!r.settings.next)worldStatus.textContent='後台還是舊版，接續 BOSS 沒有存進去，只會出第 1 隻。請重新執行 tianmo-world-boss.sql。';
  else if(settings?.notify&&r.settings.notify!==true)worldStatus.textContent='其他設定已生效，但後台還是舊版，不會提醒玩家。請重新執行 tianmo-world-boss.sql。';
 }catch(e){if(id===worldRequest)worldStatus.textContent=e.message==='TM_FORMAT'&&settings?.minutes>60?'尚未儲存：後台可能還是舊版（最多 60 分鐘），請重新執行 tianmo-world-boss.sql。若已執行，請檢查其他欄位的數字範圍。':({TM_WORLD_CONFLICT:'其他 GM 已更新設定，請按「重新讀取」。',TM_WORLD_ACTIVE:'目前已有一場世界 BOSS，請先關閉再開新的一場。',TM_WORLD_IDLE:'目前沒有開放中的世界 BOSS。',TM_WORLD_TIME:'結束時間必須晚於開始時間與現在時間。',TM_FORMAT:'設定內容不正確，請檢查數字範圍。',TM_WORLD_PRIZE:'寶物獎勵不正確：每組最多 5 種，武器防具每種最多 10 件，並請確認道具清單已更新。',TM_WORLD_PRIZE_RANK:'名次範圍重疊，請調整。',TM_GM_REQUIRED:'此帳號沒有 GM 權限。'})[e.message]||(/tm_gm_world_boss/.test(e.message)?'世界 BOSS 資料庫尚未部署。':e.message);}
 finally{if(id===worldRequest){worldBusy=false;worldFields.disabled=worldRevision===null;}}
}
worldForm.onsubmit=e=>{
 e.preventDefault();const action=e.submitter?.value==='open'?'open':'save',s=worldField;let settings;
 try{settings=readWorldSettings();}catch(error){worldStatus.textContent=error.message;return;}
 if(action==='open'&&settings.notify&&new Date(settings.startsAt)<=new Date()){worldStatus.textContent='開始時間已經過了，無法提醒玩家。請改成之後的時間，或取消「提醒玩家」。';return;}
 if(action==='open'&&!confirm('確定開放世界 BOSS？\n'+s('npc').selectedOptions[0].textContent+'\n全服血量 '+Number(s('hp').value).toLocaleString()+'、攻擊 '+s('power').value+' 倍\n'+(settings.next||[]).map((b,i)=>'第 '+(i+2)+' 隻：'+(worldNames.get(b.npc)?.[1]||b.npc)+'，血量 '+b.hp.toLocaleString()+'、攻擊 '+b.power+' 倍\n').join('')+(settings.notify?'開始前 30 分鐘提醒玩家\n':'')+worldPrizeText(settings)))return;
 worldAction(action,true,settings);
};
worldClose.onclick=()=>{if(confirm('確定立即關閉？場內玩家會離場，且不會發放擊敗獎品。'))worldAction('close');};
document.querySelector('#world-boss-reload').onclick=()=>worldAction('read',true);
worldDrawer.addEventListener('toggle',()=>{if(worldDrawer.open)worldAction('read',worldRevision===null);});
resetWorldBoss();
// 開放中每 10 秒更新血量，不改動正在填寫的設定
setInterval(async()=>{
 if(document.hidden||!token||!worldDrawer.open||worldBusy||!worldActive)return;const id=worldRequest;
 try{const r=await rpc('tm_gm_world_boss',{p_action:'read'});if(id===worldRequest&&!worldBusy&&r.revision===worldRevision)showWorldBoss(r,false);}catch{}
},10000);
const packSaleDrawer=document.querySelector('#card-pack-sale');
const packSaleForm=document.querySelector('#card-pack-sale-form');
const packSaleStatus=document.querySelector('#card-pack-sale-status');
const packSaleFields=packSaleForm.querySelector('fieldset');
const packSaleReload=document.querySelector('#card-pack-sale-reload');
let packSaleRevision=null,packSaleRequest=0;
function resetPackSale(){packSaleRequest++;packSaleRevision=null;packSaleFields.disabled=true;packSaleReload.disabled=false;packSaleStatus.textContent='請先讀取後台設定。';}
async function loadPackSale(save=false){
 if(!token||save&&packSaleRevision===null)return;
 const n=++packSaleRequest;
 const data=save?{p_enabled:packSaleForm.elements.enabled.value==='true',p_revision:packSaleRevision}:{};
 packSaleFields.disabled=packSaleReload.disabled=true;packSaleStatus.textContent=save?'儲存中…':'讀取中…';
 try{
  const r=await rpc('tm_gm_card_pack_sale',data);
  if(n!==packSaleRequest||!token)return;
  if(r.itemId!==990204||r.price!==10||typeof r.enabled!=='boolean'||!Number.isSafeInteger(r.revision))throw Error('卡包後台回覆格式有誤。');
  packSaleRevision=r.revision;packSaleForm.elements.enabled.value=String(r.enabled);packSaleFields.disabled=false;
  packSaleStatus.textContent=(save?'已儲存｜':'目前狀態｜')+(r.enabled?'上架販售':'暫停販售')+'（10 鑽石）';
 }catch(e){if(n===packSaleRequest){packSaleRevision=null;packSaleStatus.textContent=/TM_PACK_SALE_CONFLICT/.test(e.message)?'其他 GM 已修改設定，請重新讀取。':/PGRST202|tm_gm_card_pack_sale/.test(e.message)?'卡包販售後台尚未部署。':e.message;}}
 finally{if(n===packSaleRequest)packSaleReload.disabled=false;}
}
packSaleReload.onclick=()=>loadPackSale();
packSaleDrawer.addEventListener('toggle',()=>{if(packSaleDrawer.open)loadPackSale();});
packSaleForm.addEventListener('submit',e=>{e.preventDefault();loadPackSale(true);});
const invasionGM=window.GMInvasionSettings?.attach({rpc,loggedIn:()=>!!token,liveRequest:window.InvasionTransport?.origin(config)?async data=>{
 const actor=token;if(!actor)throw Error('請先登入 GM');
 const result=await window.InvasionTransport.request(config,actor,'gm',data);if(token!==actor)throw Error('GM 登入已切換');return result;
}:null});
function logout() {
 resetFunding();
 resetWorldBoss();
 resetPackSale();
 resetBlocked();
 invasionGM?.reset();
 token='';
 onlineRequest++;onlineRefresh.disabled=false;
 for(const drawer of panel.querySelectorAll('.gm-drawer[open]'))drawer.open=false;
 onlineList.replaceChildren();onlineCount.textContent=onlineStatus.textContent='';
 giftScope.value='one';giftId.value='';resetGiftTarget();
 document.querySelector('#results').replaceChildren();
 panel.hidden=true;
 login.hidden=false;
}
document.querySelector('#sign-out').onclick=()=>{logout();statusLine.textContent='已登出。';};
login.onsubmit=async event=>{
 event.preventDefault();
 try {
  const session=await request('/auth/v1/token?grant_type=password',Object.fromEntries(new FormData(login)));
  token=session.access_token;
  await rpc('tm_gm_find_players',{p_name:''});
  login.reset();
  login.hidden=true;
  panel.hidden=false;
  statusLine.textContent='GM 已登入。';
 } catch(error) {logout();showError(error);}
};
function characterSafety(player,row){
 const section=document.createElement('section');
 const status=document.createElement('p');
 const logs=document.createElement('ul');
 const reason=document.createElement('input');
 const action=document.createElement('button');
 const accountStatus=document.createElement('p');
 const labels={rejected:'拒絕',corrected:'修正',disabled:'停用',unlocked:'解鎖'};
 reason.placeholder='填寫處置原因';reason.setAttribute('aria-label','處置原因');reason.maxLength=250;
 action.type='button';action.disabled=true;
 let state,loaded=false;
 async function accountRestriction(){
  try{
   const restriction=await rpc('tm_gm_account_trade_restriction',{p_user:player.userId,
    p_character:player.characterId,p_reason:null});
   accountStatus.textContent=restriction.restricted?
    '帳號永久停用網路功能｜'+restriction.reason+
    '｜'+new Date(restriction.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):
    '帳號的網路功能可使用';
  }catch(error){accountStatus.textContent=error.message;}
 }
 async function update(command){
  status.textContent='讀取角色狀態…';action.disabled=true;
  try{
   state=await rpc('tm_gm_character_safety',{p_user:player.userId,p_character:player.characterId,
    p_action:command,p_reason:command==='read'?null:reason.value.trim()});
   loaded=true;status.textContent=state.disabled?'角色已停用':'角色可使用';
   action.textContent=state.disabled?'解鎖角色':'停用角色';
   logs.replaceChildren();
   for(const log of state.logs){
    const line=document.createElement('li');
    line.textContent=new Date(log.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+'｜'+labels[log.kind]+'｜'+log.reason;
    logs.append(line);
   }
   if(!state.logs.length){const line=document.createElement('li');line.textContent='目前沒有異常或處置紀錄。';logs.append(line);}
   if(command!=='read')reason.value='';
  }catch(error){status.textContent=error.message;}
  finally{action.disabled=!state;}
 }
 action.onclick=()=>{
  const command=state.disabled?'unlock':'disable';
  if(!reason.value.trim()){status.textContent='請填寫處置原因。';reason.focus();return;}
  if(window.confirm('確定要'+(command==='disable'?'停用':'解鎖')+'角色「'+player.name+'」？'))update(command);
 };
 row.addEventListener('toggle',()=>{if(row.open&&!loaded){update('read');accountRestriction();}});
 section.append(status,reason,action,logs,accountStatus);
 return section;
 }
function accountCheckIn(player){
 const section=document.createElement('section');
 const button=document.createElement('button');
 const progress=document.createElement('p');
 const history=document.createElement('ul');
 button.type='button';button.textContent='查詢帳號簽到';
 progress.setAttribute('role','status');
 button.onclick=async()=>{
  button.disabled=true;progress.textContent='讀取帳號簽到…';history.replaceChildren();
  try{
   const result=await rpc('tm_gm_account_check_in',{p_user:player.userId});
   progress.textContent='累計 '+result.days+' / 30 天｜最後簽到 '+(result.lastDay||'尚無紀錄');
   for(const entry of result.history){
    const line=document.createElement('li');
    const item=catalog.get('etcitem:'+entry.itemId)||'道具 '+entry.itemId;
    line.textContent=entry.date+'｜第 '+entry.day+' 天｜'+item+' × '+entry.quantity+'｜角色 ID '+entry.characterId;
    history.append(line);
   }
  }catch(error){progress.textContent=error.message;}
  finally{button.disabled=false;}
 };
 section.append(button,progress,history);
 return section;
}
const giftForm=document.querySelector('#gm-gift form');
const giftScope=giftForm.elements.scope;
const giftPreview=document.querySelector('#gift-item-preview');
function resolveGiftItem(value){
 const raw=value.normalize('NFKC').trim();
 if(raw==='喚醒石'||raw==='990203'||raw==='etcitem:990203')return 'etcitem:990203';
 if(raw==='鑽石')return 'diamonds';
 if(!/^\d+$/.test(raw))return raw;
 const matches=['etcitem','weapon','armor'].map(kind=>kind+':'+raw).filter(key=>catalog.has(key));
 return matches.length===1?matches[0]:'';
}
function giftLabel(key){
 return catalog.get(key)||({'etcitem:990203':'喚醒石',diamonds:'鑽石',raffle_tickets:'鑽石抽獎卷'})[key];
}
// 一般贈品仍遵守原上限；指定 GM／admin 角色由伺服器核對資格後可超限。
const gmGiftMaxEnchant=2147483647;
function giftEnchantLimit(key){
 return !gearCatalog.has(key)||/^armor:3700[1-5]$/.test(key)?0:key==='armor:21230'?9:15;
}
if(giftPreview){
 const field=giftForm.elements.namedItem('item');
 const row=document.querySelector('#gift-enchant'),note=document.querySelector('#gift-enchant-note'),level=row.querySelector('input');
 let enchantKey='';
 field.oninput=()=>{
  const key=resolveGiftItem(field.value),label=giftLabel(key);
  if(key!==enchantKey){ // 換一件道具就回到 +0，避免沿用上一件的強化值
   enchantKey=key;const limit=giftEnchantLimit(key);
   row.hidden=level.disabled=!limit;
   level.value='0';level.max=String(gmGiftMaxEnchant);
   note.textContent=limit?'一般玩家及全服上限 +'+limit+'；指定 GM／admin 角色可輸入更高強化值，由後端驗證。'+(key!=='armor:21230'&&gearCatalog.get(key)?.sourceRules?.safenchant<0?' 此裝備不能用卷軸強化。':''):'';
  }
  giftPreview.textContent=!field.value.trim()?'':typeof label==='string'?label+'（'+key+'）':'查不到唯一道具，請選擇清單中的完整編號。';
 };
 field.oninput();
}
// 舊版後台會忽略強化值、直接寄出 +0，所以先確認支援才發放
async function requireGiftEnchant(enchant){
 try{const limit=await rpc('tm_gm_gift_enchant_limit',{});if(Number(limit)<enchant)throw Error('尚未發放：後台尚未支援 GM 超限強化，請先更新 Supabase SQL。');}
 catch(error){
  if(/tm_gm_gift_enchant_limit|PGRST202/.test(error.message))throw Error('尚未發放：後台還不支援強化值，請先在 Supabase 執行 tianmo-gm-inbox.sql。');
  throw error;
 }
}
const giftId=document.querySelector('#gift-character-id');
const giftTarget=document.querySelector('#target');
const giftCheck=document.querySelector('#gift-check');
let giftRevision=0;
function resetGiftTarget(){
 giftRevision++;
 selected=null;
 const single=giftScope.value==='one';
 document.querySelector('#gift-person').hidden=!single;
 giftId.disabled=!single;
 giftId.required=single;
 giftCheck.disabled=false;
 giftTarget.textContent=single?'請輸入完整角色 ID 並核對收件人。':'全體玩家都會收到禮物。';
}
function describeTarget(player){
 return player.name+'｜'+player.role+'｜ID '+player.characterId;
}
function selectGiftPlayer(player){
 giftScope.value='one';
 giftId.value=player.characterId;
 resetGiftTarget();
 selected=player;
 giftTarget.textContent='收件人　'+describeTarget(player);
}
giftId.oninput=resetGiftTarget;
giftScope.onchange=()=>{giftId.value='';resetGiftTarget()};
resetGiftTarget();
async function verifyGiftPlayer(){
 const id=giftId.value.trim();
 resetGiftTarget();
 if(!id||giftScope.value!=='one')return;
 const revision=giftRevision;
 giftCheck.disabled=true;
 giftTarget.textContent='正在核對角色 ID…';
 try{
  let rows;
  try{
   rows=await rpc('tm_gm_gift_recipient',{p_character_id:id});
  }catch(error){
   if(!/tm_gm_gift_recipient|PGRST202/.test(error.message))throw error;
   // Older servers expose IDs on the online roster only. Never match by name alone.
   const online=(await rpc('tm_gm_online_players',{})).filter(p=>p.characterId===id);
   if(revision!==giftRevision)return;
   if(online.length!==1)throw Error('無法核對此 ID。請確認 ID，離線角色請從「查詢玩家與裝備」選取。');
   rows=await rpc('tm_gm_find_players',{p_name:online[0].name});
  }
  if(revision!==giftRevision||giftId.value.trim()!==id)return;
  const matches=rows.filter(p=>p.characterId===id&&p.userId&&p.name);
  if(matches.length!==1)throw Error('查無唯一相符的角色，請確認完整 ID。');
  selectGiftPlayer(matches[0]);
 }catch(error){
  if(revision===giftRevision){giftTarget.textContent=error.message;showError(error);}
 }finally{if(revision===giftRevision)giftCheck.disabled=false;}
}
giftCheck.onclick=verifyGiftPlayer;
giftId.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!giftCheck.disabled)verifyGiftPlayer();}};
const search=document.querySelector('#player-search');
search.onsubmit=async event=>{
 event.preventDefault();
 try {
  const players=await rpc('tm_gm_find_players',{p_name:new FormData(search).get('name')});
  const results=document.querySelector('#results');
  results.replaceChildren();
  for (const player of players) {
   const row=document.createElement('details');
   const title=document.createElement('summary');
   const vitals=document.createElement('pre');
   const equipment=equippedPanel(player);
   const pick=document.createElement('button');
   title.textContent=describeTarget(player);
   const labels={str:'力量',dex:'敏捷',con:'體質',wis:'精神',cha:'魅力',int:'智力'};
   const attrs=Object.entries(labels).map(([key,label])=>label+' '+(player.attributes?.[key]??'—')).join('｜');
   vitals.textContent=[
    attrs,
    '基礎 HP 上限 '+(player.baseMaxHp??'—')+'｜基礎 MP 上限 '+(player.baseMaxMp??'—'),
    '存檔 HP '+(player.hp??'—')+' / '+(player.maxHp??'—')+'｜存檔 MP '+(player.mp??'—')+' / '+(player.maxMp??'—')
   ].join('\n');
   pick.type='button';
   pick.textContent='選為贈禮對象';
   pick.onclick=()=>{
    selectGiftPlayer(player);
    const gift=document.querySelector('#gm-gift');
    gift.open=true;
    gift.querySelector('summary').focus();
   };
   row.append(title,vitals,equipment,pick,characterSafety(player,row),accountCheckIn(player));
   results.append(row);
  }
  statusLine.textContent='找到 '+players.length+' 名角色。';
 } catch(error) {showError(error);}
};
for (const form of document.querySelectorAll('form[data-kind]')) form.onsubmit=async event=>{
 event.preventDefault();
 const action=form.dataset.kind,payload=Object.fromEntries(new FormData(form));
 const snapshot=JSON.stringify(payload);
 const broadcastStatus=form.querySelector('[data-broadcast-status]');
 if(broadcastStatus){
  payload.message=payload.message.trim();payload.reason=payload.reason.trim();
  if(!payload.message||!payload.reason){broadcastStatus.textContent='請填寫公告訊息與原因。';return;}
  broadcastStatus.textContent='公告傳送中…';
 }
 if(action==='gift'){
  payload.quantity=payload.quantity.trim().replace(/^0+/,'');
  if(!/^[1-9][0-9]*$/.test(payload.quantity)){statusLine.textContent='數量請填寫正整數。';return;}
  payload.reason=payload.reason.trim();
  if(!payload.reason){statusLine.textContent='請填寫發放原因。';return;}
  payload.item=resolveGiftItem(payload.item);
  if(typeof giftLabel(payload.item)!=='string'){
   statusLine.textContent='請選擇遊戲道具，或輸入完整道具編號，例如 etcitem:40011。';return;
  }
  const enchant=Number(payload.enchant||0),normalLimit=giftEnchantLimit(payload.item);
  if(!Number.isSafeInteger(enchant)||enchant<0||enchant>gmGiftMaxEnchant||(!normalLimit&&enchant>0)||(payload.scope==='all'&&enchant>normalLimit)){statusLine.textContent='強化值無效；全服贈送及消耗品仍遵守原上限。';return;}
  if(enchant)payload.enchant=String(enchant);else delete payload.enchant;
 }
 if (action==='gift'&&payload.scope==='one') {
  if(giftCheck.disabled)return;
  if(!selected||selected.characterId!==giftId.value.trim()){
   await verifyGiftPlayer();
   if(!selected||giftScope.value!=='one'||selected.characterId!==giftId.value.trim())return;
   if(JSON.stringify(Object.fromEntries(new FormData(form)))!==snapshot)return;
  }
  payload.userId=selected.userId;
  payload.characterId=selected.characterId;
 }
 const signature=JSON.stringify(payload);
 const pending=retries.get(form);
 const id=pending?.signature===signature?pending.id:crypto.randomUUID();
 const button=form.querySelector('button:not([type="button"])');
 if(button.disabled)return;
 if(action==='gift'){
  if(!['one','all'].includes(payload.scope))return;
  const recipient=payload.scope==='all'?'【全體玩家】':describeTarget(selected);
  const item=(payload.enchant?'+'+payload.enchant+' ':'')+giftLabel(payload.item);
  if(!confirm('確定發放給 '+recipient+'？\n'+item+'（'+payload.item+'） × '+payload.quantity+'\n原因　'+payload.reason))return;
 }
 button.disabled=true;
 retries.set(form,{signature,id});
 try {
  if(action==='gift'&&payload.enchant)await requireGiftEnchant(Number(payload.enchant));
  const result=await rpc('tm_gm_action',{p_request_id:id,p_kind:action,p_payload:payload});
  if(broadcastStatus&&result?.recorded!==true)throw Error('後端未確認公告已寫入。');
  retries.delete(form);
  statusLine.textContent=action==='gift'&&payload.item==='diamonds'?
   (result.pendingWarehouse>0?'已寄出鑽石信件給 '+result.pendingWarehouse+' 位玩家。':result.recipients?'舊版後端未建立鑽石信件，請核對帳本，勿重發。':'沒有符合的收件者。'):
   action==='gift'?'已建立 '+result.recipients+' 位玩家的發放紀錄，待接收 '+result.pendingWarehouse+' 位。':
   '廣播已寫入後端。';
  if(broadcastStatus)broadcastStatus.textContent='公告已送出。遊戲畫面通常會在 45 秒內顯示。';
 } catch(error) {
  if(action==='gift'&&error.message==='TM_FORMAT')statusLine.textContent=Number(payload.enchant||0)>giftEnchantLimit(payload.item)?'超限贈送只限指定 GM／admin 帳號角色，請確認收件人權限及後端更新。':'贈禮失敗，請確認伺服器支援此道具與數量。';
  else showError(error);
  if(broadcastStatus)broadcastStatus.textContent='公告送出失敗：'+statusLine.textContent;
 }
 finally {button.disabled=false;}
};
