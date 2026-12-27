'use strict';
// Private server-to-server contract. This is not a provider: the overworld must
// implement all four endpoints using authoritative movement and character state.
// Never point this at nearby-player snapshots or browser-supplied save data.
function createWorldAuthorityClient({url,serviceKey,fetchImpl=fetch}){
 const base=new URL(url);
 if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash||typeof serviceKey!=='string'||serviceKey.length<16)throw Error('缺少可信任世界伺服器設定');
 async function call(endpoint,body={}){
  const response=await fetchImpl(new URL('/internal/invasion/'+endpoint,base),{method:'POST',headers:{Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('世界伺服器無法確認活動狀態');
  return response.json();
 }
 return {
  async ready(){const r=await call('ready');return r?.authoritativeMovement===true&&r?.authoritativeCombat===true&&r?.exclusiveRoundLease===true;},
  observe:(userId,characterId)=>call('observe',{userId,characterId}),
  // The provider must revalidate fresh coordinates, life/combat, identity and
  // lock the character atomically, returning the server-calculated full profile.
  reserve:request=>call('reserve',request),
  // Idempotent even after a crash/retry. Never unlock while settlement is uncertain.
  async releaseRound(roundId){const r=await call('release-round',{roundId});if(r?.roundId!==roundId||r.released!==true)throw Error('世界伺服器尚未確認解除角色鎖定');}
 };
}
module.exports={createWorldAuthorityClient};
