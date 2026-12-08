'use strict';

const {randomUUID} = require('node:crypto');
const {DatabaseSync} = require('node:sqlite');
const {createServer} = require('node:http');
const {missionDay} = require('../mercenary-data.js');

// A server-owned encounter for a dedicated test character. The browser supplies no combat facts.
function createBossTrial({wallet, actor, boss, goals, database, clock = Date.now}) {
 if (!actor?.userId||!actor.characterId||!Array.isArray(goals)||goals.length!==10||
  ![boss?.hp,boss?.damage,boss?.attackIntervalMs].every(value=>Number.isSafeInteger(value)&&value>0)||
  !Number.isSafeInteger(boss.npcId)||!Number.isSafeInteger(boss.mapId)||
  typeof boss.dungeon!=='boolean'||typeof boss.stronger!=='boolean') {
  throw new Error('Invalid BOSS trial configuration.');
 }
 const db = new DatabaseSync(database);
 db.exec(`create table if not exists boss_trial (
  user_id text not null, character_id text not null, day text not null, npc_id integer not null,
  hp integer not null, next_attack integer not null, event_id text not null, settled integer not null,
  primary key(user_id,character_id,day,npc_id)
 )`);
 const identity = [actor.userId, actor.characterId];
 const initialize = db.prepare(`insert or ignore into boss_trial
  values(?,?,?,?,?,0,?,0)`);
 const read = db.prepare(`select * from boss_trial
  where user_id=? and character_id=? and day=? and npc_id=?`);
 const hit = db.prepare(`update boss_trial set hp=max(0,hp-?),next_attack=?
  where user_id=? and character_id=? and day=? and npc_id=? and hp>0 and next_attack<=?`);
 const markSettled = db.prepare('update boss_trial set settled=1 where event_id=?');
 const deliveries = new Map();

 function state(now) {
  const key = [...identity, missionDay(now), boss.npcId];
  initialize.run(...key,boss.hp,randomUUID());
  return {key,row:read.get(...key)};
 }

 function view(row, now) {
  return {name:boss.name,hp:row.hp,maxHp:boss.hp,settled:!!row.settled,
   cooldownMs:row.hp>0?Math.max(0,row.next_attack-now):0};
 }

 async function deliver(row) {
  const day = await wallet.assignDailyGoals({...actor,goals});
  if (day!==row.day) throw new Error('BOSS trial settlement crossed the daily reset.');
  await wallet.recordEvent({...actor,eventId:row.event_id,type:'kill',facts:{
   npc_id:boss.npcId,map_id:boss.mapId,boss:true,dungeon:boss.dungeon,stronger:boss.stronger
  }});
  markSettled.run(row.event_id);
 }

 async function attack() {
  const now = clock();
  const {key} = state(now);
  hit.run(boss.damage,now+boss.attackIntervalMs,...key,now);
  const row = read.get(...key);
  if (row.hp===0&&!row.settled) {
   if (!deliveries.has(row.event_id)) {
    deliveries.set(row.event_id,deliver(row).finally(()=>deliveries.delete(row.event_id)));
   }
   await deliveries.get(row.event_id);
  }
  return view(read.get(...key),clock());
 }

 return {attack,status:()=>{const now=clock();return view(state(now).row,now);},close:()=>db.close()};
}

const page = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BOSS 入帳測試</title>
<style>
body{background:#171612;color:#f2e2b9;font:18px system-ui;max-width:36rem;margin:3rem auto;padding:1rem}
button,progress{display:block;margin:1rem 0}button{font:inherit;padding:.6rem 1rem}
</style>
<h1>BOSS 入帳測試</h1><p id="status" role="status"></p><progress id="hp"></progress>
<button id="attack" disabled>攻擊</button>
<script>
const statusText=document.getElementById('status'),bar=document.getElementById('hp'),button=document.getElementById('attack');
async function update(attack){
 button.disabled=true;
 try{
  const response=await fetch('/encounter',{method:attack?'POST':'GET',
   headers:attack?{'X-Boss-Trial':'attack'}:{}});
  if(!response.ok)throw Error('暫時無法結算，請重試。');
  const boss=await response.json();
  bar.max=boss.maxHp;bar.value=boss.hp;
  statusText.textContent=boss.name+'　生命 '+boss.hp+' / '+boss.maxHp+(boss.settled?'　已送出擊殺結算':'');
  button.textContent=boss.hp===0?'重試結算':'攻擊';
  if(!boss.settled)setTimeout(()=>{button.disabled=false;},boss.cooldownMs);
 }catch(error){
  statusText.textContent=error.message;
  button.disabled=false;
 }
}
button.onclick=()=>update(true);
update(false);
</script></html>`;

function createBossTrialServer(trial) {
 return createServer(async (req,res)=>{
  const reply = (status,contentType,body) => {
   res.writeHead(status,{'Content-Type':contentType,'Cache-Control':'no-store'});
   res.end(body);
  };
  if (!/^127\.0\.0\.1:\d+$/.test(req.headers.host||'')) return reply(403,'text/plain','Forbidden');
  if (req.method==='GET'&&req.url==='/') return reply(200,'text/html; charset=utf-8',page);
  if (req.url!=='/encounter') return reply(404,'text/plain','Not found');
  if (req.method==='POST'&&req.headers['x-boss-trial']!=='attack') return reply(403,'text/plain','Forbidden');
  if (!['GET','POST'].includes(req.method)) return reply(405,'text/plain','Method not allowed');
  try {
   const state = req.method==='POST' ? await trial.attack() : trial.status();
   reply(200,'application/json',JSON.stringify(state));
  } catch (error) {
   console.error(error.message);
   reply(503,'text/plain','Settlement unavailable');
  }
 });
}

module.exports = {createBossTrial,createBossTrialServer};

if (require.main===module) {
 const {readFileSync} = require('node:fs');
 const {createGameplayWallet} = require('./gameplay-wallet.cjs');
 const config = JSON.parse(readFileSync(process.argv[2],'utf8'));
 const wallet = createGameplayWallet({
  supabaseUrl:config.supabaseUrl,serviceRoleKey:process.env.TIANMO_TEST_SERVICE_ROLE_KEY
 });
 const trial = createBossTrial({...config,wallet});
 createBossTrialServer(trial).listen(config.port??54870,'127.0.0.1',function(){
  console.log('http://127.0.0.1:'+this.address().port);
 });
}
