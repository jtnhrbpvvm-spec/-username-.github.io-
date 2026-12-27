// No token is sent unless an explicitly approved HTTPS worker has been configured.
(function(root){'use strict';
 function origin(config){
  if(config?.invasionWorkerEnabled!==true||typeof config.invasionWorkerUrl!=='string'||!config.invasionWorkerUrl)return null;
  try{const u=new URL(config.invasionWorkerUrl);return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null;}catch{return null;}
 }
 async function request(config,token,operation,data,fetchImpl=fetch){
  const base=origin(config);
  if(!base||typeof token!=='string'||token.length<20||!['enter','session','state','action','leave','gm'].includes(operation))throw Error('正式異界活動服務未開放');
  const r=await fetchImpl(base+'/api/invasion/'+operation,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),body:JSON.stringify(data)});
  const body=await r.json();if(!r.ok)throw Error(body?.error||'活動操作未確認');return body;
 }
 const api={origin,request};if(typeof module==='object'&&module.exports)module.exports=api;else root.InvasionTransport=api;
})(typeof globalThis!=='undefined'?globalThis:this);
