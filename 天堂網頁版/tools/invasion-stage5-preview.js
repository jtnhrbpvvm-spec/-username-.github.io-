'use strict';
// Only runs against the localhost isolated playtest server.
window.gameFlowState='playing';window.activeCharacterId='test-character';window.TmCloud={signedIn:true};
let token='';
const status=document.querySelector('#status'),button=document.querySelector('#join');
async function call(path,data){const r=await fetch('/api/'+path,{method:data===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data!==undefined?{'Content-Type':'application/json'}:{})},...(data!==undefined?{body:JSON.stringify(data)}:{})}),j=await r.json();if(!r.ok)throw Error(j.error);return j;}
function testSettlement(s){if(s.phase==='ended')return {...s,settlement:{id:s.id,result:s.result,rewardRecipients:0}};return s;}
button.onclick=async()=>{button.disabled=true;status.textContent='載入五區地圖…';try{await window.InvasionBattle.prepare();const r=await call('join',{name:document.querySelector('#name').value,mode:'stage5'});token=r.token||token;if(!r.state.me)throw Error('未成功加入');window.InvasionBattle.start(testSettlement(r.state),async(op,c)=>{const s=op==='action'?await call('action',c):await call('state');if(!s.me)return {phase:'outside',released:true};return testSettlement(s);},()=>{token='';button.disabled=false;status.textContent='本機測試已結束，不發放正式道具。';});status.textContent='';}catch(e){status.textContent=e.message;button.disabled=false;}};
