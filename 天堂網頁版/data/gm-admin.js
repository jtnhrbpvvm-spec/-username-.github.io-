'use strict';

const config = window.TIANMO_CLOUD_CONFIG;
const login = document.querySelector('#sign-in');
const statusLine = document.querySelector('#status');
const panel = document.querySelector('main');
const catalog = new Map(INTERFACE_CATALOG.items.map(item => [item.kind+':'+item.id,item.name]));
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
function showError(error) {
 statusLine.textContent = error.message==='TM_GM_REQUIRED'?'此帳號沒有 GM 權限。':error.message;
}
function logout() {
 token='';
 selected=null;
 document.querySelector('#target').textContent='尚未選取玩家';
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
   const equipment=document.createElement('pre');
   const pick=document.createElement('button');
   title.textContent=player.name+'｜'+player.role;
   const labels={str:'力量',dex:'敏捷',con:'體質',wis:'精神',cha:'魅力',int:'智力'};
   const attrs=Object.entries(labels).map(([key,label])=>label+' '+(player.attributes?.[key]??'—')).join('｜');
   vitals.textContent=[
    attrs,
    '基礎 HP 上限 '+(player.baseMaxHp??'—')+'｜基礎 MP 上限 '+(player.baseMaxMp??'—'),
    '存檔 HP '+(player.hp??'—')+' / '+(player.maxHp??'—')+'｜存檔 MP '+(player.mp??'—')+' / '+(player.maxMp??'—')
   ].join('\n');
   equipment.textContent=player.equipment.map(item=>item.slot+' '+(catalog.get(item.key)||item.key)+' +'+(item.enchant||0)).join('\n')||'目前無已同步的穿戴裝備。';
   pick.type='button';
   pick.textContent='選為贈禮對象';
   pick.onclick=()=>{selected=player;document.querySelector('#target').textContent=player.name;};
   row.append(title,vitals,equipment,pick);
   results.append(row);
  }
  statusLine.textContent='找到 '+players.length+' 名角色。';
 } catch(error) {showError(error);}
};
for (const form of document.querySelectorAll('form[data-kind]')) form.onsubmit=async event=>{
 event.preventDefault();
 const action=form.dataset.kind,payload=Object.fromEntries(new FormData(form));
 if (action==='gift'&&payload.scope==='one') {
  if (!selected) {statusLine.textContent='請先查詢並選取角色。';return;}
  payload.userId=selected.userId;
  payload.characterId=selected.characterId;
 }
 const signature=JSON.stringify(payload);
 const pending=retries.get(form);
 const id=pending?.signature===signature?pending.id:crypto.randomUUID();
 if (action==='gift'&&payload.scope==='all'&&!confirm('確定發放給全體玩家？'))return;
 const button=form.querySelector('button');
 button.disabled=true;
 retries.set(form,{signature,id});
 try {
  const result=await rpc('tm_gm_action',{p_request_id:id,p_kind:action,p_payload:payload});
  retries.delete(form);
  statusLine.textContent=action==='gift'?'已處理 '+result.recipients+' 位玩家，待進倉 '+result.pendingWarehouse+' 位。':
   action==='boss'?'召喚指令已加入佇列。':'廣播已寫入後端。';
 } catch(error) {showError(error);}
 finally {button.disabled=false;}
};
