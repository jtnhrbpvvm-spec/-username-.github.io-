/* GM-only configuration editor; no activation while battle service/art are unreleased. */
(function(root){'use strict';
 const keys=['minutes','prepMinutes','waveSeconds','baseWave','maxMonsters','crystalHP','coreHP','captureSeconds','bossAfterMinutes','bossKills'],weights=['normal','rare','heroic','legendary'];
 const list=(value,kind)=>value.trim()?value.trim().split(/\r?\n/).map(line=>{const parts=line.split(',').map(v=>v.trim());if(parts.length!==2||!parts[0]||!parts[1])throw Error('排程或獎勵格式錯誤');return kind==='schedule'?{day:Number(parts[0]),time:parts[1]}:{key:parts[0],count:Number(parts[1])};}):[];
 function parseForm(field){const s=Object.fromEntries(keys.map(k=>[k,Number(field(k).value)]));s.weights=Object.fromEntries(weights.map(k=>[k,Number(field(k).value)]));if(Object.values(s.weights).reduce((a,b)=>a+b,0)!==100)throw Error('四種難度機率合計須為 100%。');s.schedule=list(field('schedule').value,'schedule');s.rewards=list(field('rewards').value,'rewards');return s;}
 function attach({rpc,loggedIn,document:doc=root.document}){
  const drawer=doc.querySelector('#invasion-settings');if(!drawer)return {reset(){}};const form=doc.querySelector('#invasion-settings-form'),fields=form.querySelector('fieldset'),reload=doc.querySelector('#invasion-settings-reload'),status=doc.querySelector('#invasion-settings-status');let rev=null,request=0,busy=false;
  const field=k=>form.elements.namedItem(k);
  function reset(){request++;rev=null;busy=false;fields.disabled=true;reload.disabled=false;form.reset();status.textContent='';}
  function fill(s){for(const k of keys)field(k).value=s[k];for(const k of weights)field(k).value=s.weights[k];field('schedule').value=s.schedule.map(v=>`${v.day},${v.time}`).join('\n');field('rewards').value=s.rewards.map(v=>`${v.key},${v.count}`).join('\n');}
  async function load(save=false){if(!loggedIn()||busy)return;let data={p_action:'read'};
   if(save){if(rev===null)return;try{data={p_action:'save',p_revision:rev,p_settings:parseForm(field)};}catch(e){status.textContent=e.message;return;}}
   const current=++request;busy=true;fields.disabled=true;reload.disabled=true;status.textContent=save?'儲存中…':'讀取中…';
   try{const r=await rpc('tm_gm_invasion_settings',data);if(current!==request)return;if(!r||!Number.isSafeInteger(r.revision)||r.mapId!==9900||!r.settings||r.ready!==false)throw Error('後台回覆格式錯誤，停止更新。');rev=r.revision;fill(r.settings);fields.disabled=false;status.textContent=(save?'已儲存雲端設定。':'已讀取雲端設定。')+' 活動仍未開放。';}
   catch(e){if(current!==request)return;rev=null;status.textContent=/TM_INVASION_CONFLICT/.test(e.message)?'設定已被其他 GM 修改，請重新讀取。':/PGRST202|tm_gm_invasion_settings/.test(e.message)?'異界入侵設定資料庫尚未部署，請先執行 tianmo-invasion-settings.sql。':/TM_INVASION_REWARD/.test(e.message)?'獎勵道具不存在、重複或數量不正確。':e.message;}
   finally{if(current===request){busy=false;reload.disabled=false;}}
  }
  reload.onclick=()=>load();drawer.addEventListener('toggle',()=>{if(drawer.open)load();});form.addEventListener('submit',e=>{e.preventDefault();load(true);});reset();return {reset};
 }
 const api={attach,parseForm};if(typeof module==='object'&&module.exports)module.exports=api;else root.GMInvasionSettings=api;
})(typeof globalThis!=='undefined'?globalThis:this);
