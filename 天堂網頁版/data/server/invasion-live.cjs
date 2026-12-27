'use strict';
// The hosted game worker, never browser code, owns this coordinator. Do not instantiate
// it with the client-reported nearby-player coordinates as a presence provider.
const crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {makeEngine,validateSettings,chooseDifficulty,validateProfile}=require('./invasion-engine.cjs');
const L=require('../invasion-map-layout.js');
const {timeSlot}=require('./invasion-playtest.cjs');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const copy=x=>JSON.parse(JSON.stringify(x));
const active=s=>s&&['prep','battle'].includes(s.phase);
function createSettlementJournal(file){
 const db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS invasion_outbox(round_id TEXT PRIMARY KEY,payload TEXT NOT NULL);');
 return {save(row){const b=JSON.stringify(row);db.prepare('INSERT OR IGNORE INTO invasion_outbox VALUES(?,?)').run(row.id,b);if(db.prepare('SELECT payload FROM invasion_outbox WHERE round_id=?').get(row.id).payload!==b)throw Error('結算快照衝突');},pending(){return db.prepare('SELECT payload FROM invasion_outbox ORDER BY rowid').all().map(r=>JSON.parse(r.payload));},done(id){db.prepare('DELETE FROM invasion_outbox WHERE round_id=?').run(id);},close(){db.close();}};
}
// Private server-only REST client. Environment credential is never returned to UI or logs.
function createCloudWorker({url,serviceKey,fetchImpl=fetch}){
 const base=new URL(url);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash||!serviceKey)throw Error('缺少安全的雲端工作服務設定');
 const allowed=new Set(['tm_invasion_worker_config','tm_invasion_worker_open','tm_invasion_worker_join','tm_invasion_worker_finish']);
 async function rpc(name,body={}){if(!allowed.has(name))throw Error('不允許的 RPC');const r=await fetchImpl(new URL('/rest/v1/rpc/'+name,base),{method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('異界活動資料庫 RPC '+r.status);return r.json();}
 return {config:()=>rpc('tm_invasion_worker_config'),open:body=>rpc('tm_invasion_worker_open',body),join:body=>rpc('tm_invasion_worker_join',body),finish:body=>rpc('tm_invasion_worker_finish',body)};
}
// Verify player access token against the Auth server; the join RPC separately resolves roster ownership.
function createActorVerifier({url,publicKey,fetchImpl=fetch,clock=Date.now}){
 const base=new URL(url);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash||!publicKey)throw Error('缺少 Auth 設定');
 const cache=new Map();return async(token,characterId)=>{if(typeof token!=='string'||token.length<20||token.length>8192||typeof characterId!=='string'||characterId.length<1||characterId.length>100)return null;const key=crypto.createHash('sha256').update(token).digest('hex'),now=clock();let u=cache.get(key);if(!u||u.until<=now){const r=await fetchImpl(new URL('/auth/v1/user',base),{headers:{apikey:publicKey,Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(5000)});if(!r.ok)return null;const result=await r.json();if(!UUID.test(result.id))return null;u={id:result.id,until:now+5000};if(cache.size>=1000)cache.delete(cache.keys().next().value);cache.set(key,u);}return {userId:u.id,characterId};};
}
// Sequential mutation: concurrent join, action, tick and close cannot race one another.
function createCoordinator({cloud,journal,readiness,verifyActor,worldAuthority,clock=Date.now,random=Math.random,engineFactory=makeEngine,layout=L}){
 if(!cloud||!journal||typeof readiness!=='function'||typeof verifyActor!=='function'||!worldAuthority||!['observe','reserve','releaseRound','ready'].every(k=>typeof worldAuthority[k]==='function'))throw Error('缺少可信任的正式服務介接');
 let engine=null,round=null,lastTick=0,completed=null,tail=Promise.resolve(),lastSlot=null;
 const members=new Map(),channel=new Map();
 const serial=fn=>{const run=tail.then(fn);tail=run.catch(()=>{});return run;};
 async function actor(credential,characterId){const a=await verifyActor(credential,characterId);if(!a||!UUID.test(a.userId)||a.characterId!==characterId)throw Error('角色登入驗證失敗');return {userId:a.userId,characterId};}
 function snapshot(member){const s=engine?.snapshot(member?.id)||{phase:'idle',mapId:layout.map.id};return {...s,settings:undefined,rift:round?.rift||null,settlement:completed};}
 function assertSite(site){return site&&Number.isSafeInteger(site.mapId)&&site.mapId>0&&site.mapId!==layout.map.id&&Number.isSafeInteger(site.x)&&Number.isSafeInteger(site.y)&&site.x>=0&&site.y>=0&&typeof site.name==='string'&&site.name.length>0&&site.name.length<=64;}
 async function flush(){for(const pending of journal.pending()){const result=await cloud.finish({p_round:pending.id,p_result:pending.result,p_stats:pending.stats});if(!result||result.id!==pending.id||result.result!==pending.result)throw Error('結算回覆不一致');await worldAuthority.releaseRound(pending.id);journal.done(pending.id);if(round?.id===pending.id)completed=result;}return completed;}
 async function finalize(){const s=engine?.snapshot();if(s?.phase!=='ended')return;const stats=s.players.map(p=>{const m=[...members.values()].find(v=>v.id===p.id);if(!m)throw Error('未知參戰者');return {userId:m.userId,score:p.score,kills:p.kills,captures:p.captures,damage:p.damage};});const result=s.result==='defeat'&&s.remaining===0?'timeout':s.result;journal.save({id:s.id,result,stats});if(!completed)await flush();}
 async function open(config,slot=null){
  if(active(engine?.snapshot()))throw Error('活動進行中');await flush();
  const release=await readiness();if(layout.map.releaseReady!==true||layout.map.geometryStatus!=='validated'||!release||release.verified!==true||!config?.enabled||!release.assetSha||release.assetSha!==config.assetSha||!config.operator)throw Error('正式地圖、Storage、碰撞或後端尚未驗收');
  if(await worldAuthority.ready()!==true)throw Error('World authority unavailable');
  if(config.active)throw Error('資料庫已有場次，禁止重複開啟');if(!Array.isArray(config.sites)||!config.sites.length||!config.sites.every(assertSite))throw Error('尚未核准野外裂縫座標');
  const settings=validateSettings(config.settings),difficulty=chooseDifficulty(settings.weights,random),rift=copy(config.sites[Math.floor(random()*config.sites.length)]);const id=crypto.randomUUID();
  const confirmed=await cloud.open({p_id:id,p_revision:config.revision,p_slot:slot,p_difficulty:difficulty,p_asset_sha:release.assetSha,p_rift:rift});
  if(confirmed?.id!==id||confirmed.difficulty!==difficulty||!confirmed.rift||Object.keys(rift).some(key=>confirmed.rift[key]!==rift[key]))throw Error('場次建立回覆有誤');
  engine=engineFactory(validateSettings(confirmed.settings),{id:()=>id,random,layout});engine.begin({difficulty,start:clock()});round={id,rift,endsAt:confirmed.endsAt};lastTick=clock();members.clear();channel.clear();completed=null;return snapshot();
 }
 async function enter(credential,characterId){
  const a=await actor(credential,characterId),s=engine?.snapshot(),now=clock();if(!active(s))throw Error('活動未開放');const prior=members.get(a.userId);if(prior){if(prior.characterId!==a.characterId)throw Error('本場已綁定其他角色');prior.lastSeen=now;engine.setOnline(prior.id,true);return snapshot(prior);}
  // Accumulate only distinct, fresh position samples from the authoritative world server.
  const p=await worldAuthority.observe(a.userId,a.characterId),r=round.rift;const key=a.userId+':'+a.characterId,observedNow=clock();
  if(!p||p.mapId!==r.mapId||!Number.isInteger(p.x)||!Number.isInteger(p.y)||!Number.isFinite(p.observedAt)||p.observedAt>observedNow||observedNow-p.observedAt>1500||p.alive!==true||p.inCombat!==false||Math.max(Math.abs(p.x-r.x),Math.abs(p.y-r.y))>2){channel.delete(key);return {phase:'rift',seconds:0,required:5};}
  for(const [k,value] of channel)if(observedNow-value.last>2000)channel.delete(k);
  let c=channel.get(key);if(!c||p.observedAt-c.last>2000||p.observedAt<c.last)c={start:p.observedAt,last:p.observedAt,x:p.x,y:p.y};
  else if(p.x!==c.x||p.y!==c.y)c={start:p.observedAt,last:p.observedAt,x:p.x,y:p.y};else c.last=p.observedAt;
  if(!channel.has(key)&&channel.size>=1000)channel.delete(channel.keys().next().value);channel.set(key,c);const seconds=Math.floor((c.last-c.start)/1000);if(seconds<5)return {phase:'rift',seconds,required:5};
  if(s.players.length>=200)throw Error('Battlefield full');
  // Reserve the character in the authoritative overworld before creating the roster.
  // A failed/ambiguous reservation or roster write cancels the round rather than risk dual play.
  try{
  const reservation=await worldAuthority.reserve({roundId:round.id,...a,rift:copy(r),channelStartedAt:c.start,observedAt:p.observedAt,x:p.x,y:p.y});
  if(reservation?.denied===true){channel.delete(key);return {phase:'rift',seconds:0,required:5};}
  if(!reservation||reservation.userId!==a.userId||reservation.characterId!==a.characterId||reservation.roundId!==round.id||typeof reservation.leaseId!=='string'||!reservation.leaseId||!reservation.profile||!['maxHP','maxMP','attack','attackInterval','attackRange','damageTakenPermille','skills'].every(k=>Object.hasOwn(reservation.profile,k)))throw Error('Invalid world reservation');
  const profile=validateProfile(reservation.profile);
  if(!profile.appearance)throw Error('缺少權威角色職業與武器外觀');
  const joined=await cloud.join({p_round:round.id,p_user:a.userId,p_character:a.characterId});if(joined?.characterId!==a.characterId||typeof joined.name!=='string')throw Error('參戰名冊驗證失敗');
  if(joined.role!==profile.appearance.role||joined.gender!==profile.appearance.gender)throw Error('權威角色職業與名冊不一致');
  const m={...a,id:crypto.randomUUID(),lastSeen:now,lastAction:-Infinity};engine.join(m.id,joined.name,profile);members.set(a.userId,m);channel.delete(key);return snapshot(m);
  }catch(error){engine.stop();await finalize();throw error;}
 }
 async function personal(credential,characterId,command){const a=await actor(credential,characterId),m=members.get(a.userId),now=clock();if(!m||m.characterId!==a.characterId)throw Error('請先通過異界裂縫');if(!active(engine?.snapshot()))return snapshot(m);m.lastSeen=now;engine.setOnline(m.id,true);if(command!==undefined){if(now-m.lastAction<150)throw Error('指令過快');engine.issue(m.id,command);m.lastAction=now;}return snapshot(m);}
 async function tick(){
  if(!active(engine?.snapshot())){if(engine?.snapshot().phase==='ended'&&!completed)await finalize();return snapshot();}
  const now=clock();for(const m of members.values())if(now-m.lastSeen>15000)engine.setOnline(m.id,false);
  const seconds=Math.floor((now-lastTick)/1000);if(seconds>0){if(seconds>30){engine.stop();}else{engine.tick(seconds);lastTick+=seconds*1000;}if(engine.snapshot().phase==='ended')await finalize();}return snapshot();
 }
 async function gmStatus(){
  const c=await cloud.config(),s=engine?.snapshot(),release=await readiness();
  const mapReady=layout.map.releaseReady===true&&layout.map.geometryStatus==='validated'&&release?.verified===true&&!!release.assetSha&&release.assetSha===c.assetSha;
  let worldReady=false;if(mapReady&&c.enabled)try{worldReady=await worldAuthority.ready()===true;}catch{}
  const pending=journal.pending().length,sites=Array.isArray(c.sites)&&c.sites.length>0&&c.sites.every(assertSite);
  return {phase:s?.phase||'idle',id:s?.id||null,remaining:s?.remaining||0,players:s?.players?.length||0,ready:!!(mapReady&&worldReady&&c.enabled&&c.operator&&sites&&!pending&&!c.active&&!active(s)),mapReady,worldReady,gateEnabled:c.enabled===true,sitesReady:!!sites,pending,orphaned:!!(c.active&&!active(s)),settlement:completed};
 }
 return {
  // Do not expose these privileged operations to the browser; invoke only from the hosted scheduler or authenticated GM adapter.
  open:()=>serial(async()=>open(await cloud.config())),
  scheduled:()=>serial(async()=>{if(active(engine?.snapshot()))return snapshot();const config=await cloud.config(),slot=timeSlot(new Date(clock()));if(slot.key===lastSlot||!config.enabled||!config.settings?.schedule?.some(v=>v.day===slot.day&&v.time===slot.time))return snapshot();const s=await open(config,slot.key);lastSlot=slot.key;return s;}),
  tick:()=>serial(tick),enter:(credential,id)=>serial(()=>enter(credential,id)),state:(credential,id)=>serial(()=>personal(credential,id)),action:(credential,id,command)=>serial(()=>personal(credential,id,command)),
  session:(credential,id)=>serial(async()=>{
   const a=await actor(credential,id),m=members.get(a.userId),s=engine?.snapshot();
   if(!m){
    if(journal.pending().length||(s?.phase==='ended'&&!completed)||(!round&&(await cloud.config()).active))return {phase:'unconfirmed'};
    return {phase:'outside',released:true};
   }
   if(m.characterId!==a.characterId)return active(s)||!completed?{phase:'held',id:round.id}:{phase:'outside',released:true};
   return personal(credential,id);
  }),
  disconnect:(credential,id)=>serial(async()=>{const a=await actor(credential,id),m=members.get(a.userId);if(m?.characterId===a.characterId)engine.setOnline(m.id,false);}),
  close:(expectedId)=>serial(async()=>{if(!active(engine?.snapshot())||(expectedId&&engine.snapshot().id!==expectedId))throw Error('活動未開放或場次已切換');engine.stop();await finalize();return snapshot();}),
  gmStatus:()=>serial(gmStatus),
  // Recovery is intentionally fail-closed: if a worker crashed mid-battle without a final durable snapshot,
  // a trusted operator must cancel the orphaned DB round (no items) before opening anything else.
  recover:()=>serial(flush),announcement:()=>{const s=engine?.snapshot();return active(s)?{phase:s.phase,id:s.id,mapId:layout.map.id,remaining:s.remaining,difficulty:s.difficulty,rift:copy(round.rift)}:{phase:'closed',mapId:layout.map.id};}
 };
}
// Mount only behind the existing HTTPS game host. No browser request can open, tick or settle a round.
function validCommand(c){
 if(!c||typeof c!=='object'||Array.isArray(c)||!Object.hasOwn(c,'type'))return false;
 const keys={move:['type','x','y'],objective:['type','id'],attack:['type','id'],channel:['type','id'],cast:['type','id','skillId'],stop:['type']};
 if(!Object.hasOwn(keys,c.type)||Object.keys(c).length!==keys[c.type].length||!keys[c.type].every(k=>Object.hasOwn(c,k)))return false;
 const id=v=>typeof v==='string'&&v.length>0&&v.length<=100;
 return c.type==='move'?Number.isSafeInteger(c.x)&&Number.isSafeInteger(c.y):c.type==='stop'||id(c.id)&&(c.type!=='cast'||id(c.skillId));
}
function createPlayerHandler(worker,{origins=[]}={}){
 const allowed=new Set(origins);return async(req,res)=>{
  const origin=req.headers.origin;function respond(code,payload){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(origin&&allowed.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{})});res.end(JSON.stringify(payload));}
  try{if(origin&&!allowed.has(origin))return respond(403,{error:'不允許的來源'});const url=new URL(req.url,'http://localhost');if(req.method==='OPTIONS'&&origin&&allowed.has(origin)){res.writeHead(204,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin'});return res.end();}
   if(req.method==='GET'&&url.pathname==='/api/invasion/announcement')return respond(200,worker.announcement());
   const operation={'/api/invasion/enter':'enter','/api/invasion/state':'state','/api/invasion/session':'session','/api/invasion/action':'action','/api/invasion/leave':'disconnect'}[url.pathname];if(req.method!=='POST'||!operation)return respond(404,{error:'不存在'});
   const token=String(req.headers.authorization||'').match(/^Bearer ([^\s]+)$/i)?.[1];if(!token)return respond(401,{error:'請先登入'});
   let size=0;const parts=[];for await(const p of req){size+=p.length;if(size>8192)return respond(413,{error:'請求過大'});parts.push(p);}let payload;try{payload=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return respond(400,{error:'請求格式錯誤'});}
   if(!payload||typeof payload.characterId!=='string'||Object.keys(payload).some(k=>k!=='characterId'&&(operation!=='action'||k!=='command')))return respond(400,{error:'請求格式錯誤'});
   if(operation==='action'&&!validCommand(payload.command))return respond(400,{error:'未知指令'});
   const result=await worker[operation](token,payload.characterId,payload.command);return respond(200,result??{ok:true});
  }catch{return respond(409,{error:'活動目前無法執行此操作'});}
 };
}
// Use the existing database GM permission check with the caller's own JWT,
// never a browser-provided role, service key, or locally stored GM flag.
function createGMVerifier({url,publicKey,fetchImpl=fetch}){
 const base=new URL(url);if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash||!publicKey)throw Error('缺少 GM Auth 設定');
 return async token=>{if(typeof token!=='string'||token.length<20||token.length>8192)return false;try{
  const r=await fetchImpl(new URL('/rest/v1/rpc/tm_gm_invasion_settings',base),{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{apikey:publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({p_action:'read'})});
  if(!r.ok)return false;const result=await r.json();return result?.mapId===9900&&Number.isSafeInteger(result.revision)&&!!result.settings;
 }catch{return false;}};
}
function createGMHandler(worker,{verifyGM,origins=[]}={}){
 if(typeof verifyGM!=='function')throw Error('缺少 GM 驗證');
 const allowed=new Set(origins);
 return async(req,res)=>{
  const origin=req.headers.origin,headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(origin&&allowed.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{})};
  const send=(code,body)=>{res.writeHead(code,headers);res.end(JSON.stringify(body));};
  if(origin&&!allowed.has(origin))return send(403,{error:'來源不允許'});
  if(req.method==='OPTIONS'&&origin){res.writeHead(204,{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'});return res.end();}
  if(req.method!=='POST'||new URL(req.url,'http://localhost').pathname!=='/api/invasion/gm')return send(404,{error:'不存在'});
  const token=String(req.headers.authorization||'').match(/^Bearer ([^\s]+)$/i)?.[1];
  let authorized=false;try{authorized=!!token&&await verifyGM(token)===true;}catch{}if(!authorized)return send(403,{error:'GM 權限驗證失敗'});
  try{
   const parts=[];let size=0;for await(const p of req){size+=p.length;if(size>2048)return send(413,{error:'請求過大'});parts.push(p);}
   const b=JSON.parse(Buffer.concat(parts).toString('utf8'));
   if(!b||!['status','open','close','retry'].includes(b.action)||Object.keys(b).some(k=>k!=='action'&&(b.action!=='close'||k!=='roundId'))||(b.action==='close'&&!UUID.test(b.roundId||'')))return send(400,{error:'指令格式錯誤'});
   if(b.action==='open')await worker.open();else if(b.action==='close')await worker.close(b.roundId);else if(b.action==='retry')await worker.recover();
   return send(200,await worker.gmStatus());
  }catch{return send(409,{error:'操作未確認；請重新讀取場次狀態（未驗收不得開場）'});}
 };
}
module.exports={createSettlementJournal,createCloudWorker,createActorVerifier,createCoordinator,createPlayerHandler,createGMVerifier,createGMHandler};
