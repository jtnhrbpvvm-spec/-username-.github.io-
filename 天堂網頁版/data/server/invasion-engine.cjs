'use strict';
// Authoritative, isolated PvE event engine. Draft map: production entry is gated elsewhere.
const DefaultLayout=require('../invasion-map-layout.js');
const ROLES=['assault','capture','hunter','guard','healer','commander'];
const REGIONS=['red','purple','blue','green'];
const DIFFICULTIES=['normal','rare','heroic','legendary'];
const SCALE={normal:1,rare:1.25,heroic:1.6,legendary:2};
const DEFAULTS=Object.freeze({minutes:60,prepMinutes:3,waveSeconds:60,baseWave:6,maxMonsters:100,crystalHP:2400,coreHP:12000,captureSeconds:18,bossAfterMinutes:20,bossKills:35,weights:{normal:55,rare:30,heroic:12,legendary:3},rewards:[],schedule:[]});
const clone=x=>JSON.parse(JSON.stringify(x));
const gridNear=(a,b,r)=>a&&b&&Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))<=r;
const integer=(v,min,max,name)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(`${name} 設定超出範圍`);return v;};
function validateSettings(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('設定格式錯誤');
 const c={...clone(DEFAULTS),...clone(input)};const out={};
 for(const [key,min,max] of [['minutes',30,180],['prepMinutes',1,10],['waveSeconds',15,300],['baseWave',3,30],['maxMonsters',15,200],['crystalHP',100,1000000],['coreHP',1000,10000000],['captureSeconds',5,120],['bossAfterMinutes',1,170],['bossKills',1,10000]])out[key]=integer(c[key],min,max,key);
 if(out.prepMinutes>=out.minutes||out.bossAfterMinutes>=out.minutes-out.prepMinutes||out.maxMonsters<out.baseWave)throw Error('時間或怪物上限設定衝突');
 if(!c.weights||typeof c.weights!=='object'||Array.isArray(c.weights)||Object.keys(c.weights).length!==4)throw Error('難度機率格式錯誤');
 out.weights=Object.fromEntries(DIFFICULTIES.map(k=>[k,integer(c.weights[k],0,100,k)]));
 if(Object.values(out.weights).reduce((a,b)=>a+b,0)!==100)throw Error('四個難度機率合計須為100');
 if(!Array.isArray(c.rewards)||c.rewards.length>10)throw Error('獎勵格式錯誤');
 const seen=new Set();out.rewards=c.rewards.map(r=>{if(!r||typeof r.key!=='string'||!/^etcitem:[1-9]\d{0,9}$/.test(r.key)||seen.has(r.key))throw Error('獎勵道具編號有誤或重複');seen.add(r.key);return {key:r.key,count:integer(r.count,1,10000,'獎勵數量')};});
 if(!Array.isArray(c.schedule)||c.schedule.length>28)throw Error('活動排程格式錯誤');
 const slots=new Set();out.schedule=c.schedule.map(s=>{if(!s||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time))throw Error('排程請使用 HH:MM（臺灣時間）');const day=integer(s.day,0,6,'星期'),key=day+':'+s.time;if(slots.has(key))throw Error('排程重複');slots.add(key);return {day,time:s.time};});
 return out;
}
function chooseDifficulty(weights,random=Math.random){const r=random();if(!Number.isFinite(r)||r<0||r>=1)throw Error('亂數錯誤');let n=r*100;for(const k of DIFFICULTIES){n-=weights[k];if(n<0)return k;}return 'legendary';}
function makeCrystal(id,settings){const maxHP=id==='core'?settings.coreHP:settings.crystalHP;return {id,owner:id==='core'?'players':'neutral',hp:maxHP,maxHP,capture:0,contested:false,disabled:false};}
function buffs(crystals,side){return {attack:crystals.red.owner===side?1.18:1,defense:crystals.blue.owner===side?0.84:1,regen:crystals.green.owner===side?1:0,cooldown:crystals.purple.owner===side?1:2};}
// Profiles are accepted only from a trusted server, not from client commands.
function validateProfile(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid combat profile');
 const p={...{maxHP:1000,maxMP:100,attack:85,attackInterval:2,attackRange:4,damageTakenPermille:1000,skills:[]},...input},out={};
 for(const [k,lo,hi] of [['maxHP',10,1000000],['maxMP',0,1000000],['attack',1,10000],['attackInterval',1,30],['attackRange',1,8],['damageTakenPermille',100,3000]])out[k]=integer(p[k],lo,hi,k);
 if(!Array.isArray(p.skills)||p.skills.length>24)throw Error('Invalid skills');
 const seen=new Set();out.skills=p.skills.map(v=>{
  if(!v||typeof v.id!=='string'||!/^[-_a-zA-Z0-9]{1,50}$/.test(v.id)||seen.has(v.id)||typeof v.name!=='string'||!v.name.trim()||v.name.length>40||!['damage','heal'].includes(v.kind))throw Error('Invalid skill');
  seen.add(v.id);return {id:v.id,name:v.name,kind:v.kind,power:integer(v.power,1,100000,'power'),mp:integer(v.mp,0,out.maxMP,'mp'),cooldown:integer(v.cooldown,1,120,'cooldown'),range:integer(v.range,1,8,'range')};
 });
 // Appearance is cosmetic, never a source of attack/defense. The provider may
 // supply the equipped weapon animation category, not arbitrary asset URLs.
 if(p.appearance&&typeof p.appearance==='object'){
  const a=p.appearance;
  if(typeof a.role==='string'&&/^[\p{L}\p{N}_-]{1,32}$/u.test(a.role)&&[0,1].includes(a.gender)&&typeof a.weapon==='string'&&/^[a-zA-Z0-9_-]{1,32}$/.test(a.weapon))out.appearance={role:a.role,gender:a.gender,weapon:a.weapon};
 }
 return out;
}
function makeEngine(settings={},options={}){
 const config=validateSettings(settings),random=options.random||Math.random;
 // Only a trusted caller may inject a map; live callers retain the gated concept layout.
 const L=options.layout||DefaultLayout,approach=Object.fromEntries(Object.keys(L.nodes).map(id=>[id,L.approach(id)]));
 const near=L.canInteract||gridNear,canTraverse=L.canTraverse||L.canStep;
 const gridDist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
 const dist=L.distance||gridDist,crystalPosition=id=>approach[id];
 // Local targets first; use cheap proximity for moving units, exact route distance for objectives.
 const proximity=(a,b)=>gridDist(a,b)+(L.regionAt&&L.regionAt(a.x,a.y)!==L.regionAt(b.x,b.y)?200:0);
 const closest=(position,rows)=>{let best=null,score=Infinity;for(const r of rows){const d=proximity(position,r);if(d<score){score=d;best=r;}}return best;};
 let round=null,serial=0,effectSerial=0;const players=new Map(),monsters=new Map(),pathCache=new Map();
 const log=(message)=>{round.logs.push({elapsed:round.elapsed,message});if(round.logs.length>40)round.logs.shift();};
 const effect=(kind,source,target)=>{round.effects.push({id:++effectSerial,elapsed:round.elapsed,kind,source:{x:source.x,y:source.y},target:{x:target.x,y:target.y}});if(round.effects.length>64)round.effects.shift();};
 function requireRound(){if(!round)throw Error('尚未開場');return round;}
 function begin({difficulty,start=Date.now()}={}){
  if(round&&['prep','battle'].includes(round.phase))throw Error('活動已開放');
  if(difficulty!==undefined&&!DIFFICULTIES.includes(difficulty))throw Error('難度錯誤');
  if(!Number.isFinite(start))throw Error('開始時間有誤');
  players.clear();monsters.clear();pathCache.clear();serial=0;effectSerial=0;
  round={id:options.id?.()||`${start}-${Math.floor(random()*1e9)}`,phase:'prep',difficulty:difficulty||chooseDifficulty(config.weights,random),startedAt:start,elapsed:0,
   crystals:Object.fromEntries([...REGIONS,'core'].map(id=>[id,makeCrystal(id,config)])),kills:0,wave:0,nextWave:config.prepMinutes*60,boss:null,logs:[],effects:[],result:null};
  log('異界裂縫開啟，全軍集結。');return snapshot();
 }
 function stop(){requireRound();if(['prep','battle'].includes(round.phase))finish('cancelled','GM 關閉活動');return snapshot();}
 function join(id,name,profile){requireRound();if(!['prep','battle'].includes(round.phase))throw Error('活動已結束');if(typeof id!=='string'||id.length<1||id.length>100||typeof name!=='string'||!name.trim()||name.length>24)throw Error('玩家資料錯誤');
  if(!players.has(id)){if(players.size>=200)throw Error('測試戰場已滿');const combat=validateProfile(profile);players.set(id,{id,name:name.trim(),...approach.entry,hp:combat.maxHP,maxHP:combat.maxHP,mp:combat.maxMP,maxMP:combat.maxMP,combat,skillAt:new Map(),score:0,kills:0,damage:0,captures:0,respawn:0,target:null,route:[],attackAt:0,online:true});log(`${name.trim()} 進入戰場`);}else players.get(id).online=true;return snapshot(id);
 }
 function setOnline(id,online){const p=players.get(id);if(!p)return;if(online===false){p.online=false;p.target=null;p.route=[];}else p.online=true;}
 function issue(id,command){const p=players.get(id);requireRound();if(!p||p.online===false||!['prep','battle'].includes(round.phase)||p.hp<=0)throw Error('玩家目前無法操作');
  if(!command||typeof command!=='object')throw Error('指令錯誤');
  if(command.type==='move'){const {x,y}=command;if(!L.canStand(x,y))throw Error('無法通行');const route=L.findPath(p,{x,y});if(!route)throw Error('無法抵達');p.route=route.slice(1);p.target=null;}
  else if(command.type==='objective'){if(!Object.hasOwn(approach,command.id)||!approach[command.id])throw Error('不存在的據點');const route=L.findPath(p,approach[command.id]);if(!route)throw Error('無法抵達');p.route=route.slice(1);p.target=null;}
  else if(command.type==='channel'){const gate=L.portals?.find(g=>g.from===command.id||g.to===command.id);if(!gate)throw Error('不存在的異界通道');const [entrance,exit]=gate.from===command.id?[gate.a,gate.b]:[gate.b,gate.a];const route=L.findPath(p,entrance);if(!route||!canTraverse(entrance.x,entrance.y,exit.x,exit.y))throw Error('無法抵達通道');p.route=[...route.slice(1),exit];p.target=null;}
  else if(command.type==='attack'){if(!monsters.has(command.id)||round.phase!=='battle')throw Error('目標不存在');p.target=command.id;p.route=[];}
  else if(command.type==='cast'){
   if(round.phase!=='battle')throw Error('Battle has not begun');
   const skill=p.combat.skills.find(v=>v.id===command.skillId),pb=buffs(round.crystals,'players');
   if(!skill||p.mp<skill.mp||(p.skillAt.get(skill.id)||0)>round.elapsed)throw Error('Skill unavailable');
   const target=skill.kind==='damage'?monsters.get(command.id):players.get(command.id);
   if(!target||target.hp<=0||target.online===false||!near(p,target,skill.range))throw Error('Invalid skill target');
   p.mp-=skill.mp;p.skillAt.set(skill.id,round.elapsed+Math.max(1,Math.ceil(skill.cooldown*pb.cooldown/2)));
   effect(skill.kind==='damage'?'skill':'heal',p,target);
   if(skill.kind==='damage')damageMonster(p,target,Math.round(skill.power*pb.attack));else target.hp=Math.min(target.maxHP,target.hp+skill.power);
  }
  else if(command.type==='stop'){p.target=null;p.route=[];}
  else throw Error('指令錯誤');return snapshot(id);
 }
 function routeTo(unit,target){if(!target||!L.canStand(target.x,target.y))return;const key=`${unit.x},${unit.y}:${target.x},${target.y}`;let route=pathCache.get(key);if(!route){route=L.findPath(unit,target);if(!route)return;if(pathCache.size>=512)pathCache.delete(pathCache.keys().next().value);pathCache.set(key,route);}unit.route=route.slice(1);unit.destination={x:target.x,y:target.y};}
 function move(unit,steps=1){while(steps-->0&&unit.route?.length){const next=unit.route.shift();if(!canTraverse(unit.x,unit.y,next.x,next.y)){unit.route=[];break;}unit.x=next.x;unit.y=next.y;}}
 function makeMonster(role,boss=false){if(monsters.size>=config.maxMonsters)return;const scale=SCALE[round.difficulty];const hp=Math.round((boss?4500:role==='guard'?300:role==='commander'?420:role==='healer'?160:220)*scale);
  const id=`m${++serial}`;monsters.set(id,{id,role,boss,...approach.enemyGate,hp,maxHP:hp,attack:Math.round((boss?65:role==='assault'?24:role==='hunter'?21:12)*scale),route:[],target:null,destination:null,nextPlan:0,nextAttack:0});if(boss)round.boss=id;
 }
 function wave(){const alive=Array.from(players.values()).filter(p=>p.hp>0).length;if(!players.size)return;
  const count=Math.min(config.maxMonsters-monsters.size,config.baseWave+Math.ceil(alive/4)*2+Math.min(8,Math.floor(round.wave/3)));
  if(count<=0)return;round.wave++;for(let i=0;i<count;i++)makeMonster(ROLES[i%ROLES.length]);log(`異界軍團第 ${round.wave} 波增援（${count} 隻）`);
 }
 function activePlayers(){return [...players.values()].filter(p=>p.hp>0&&p.online!==false);}
 function contestedPoint(id,side){const p=crystalPosition(id);return side==='players'?activePlayers().filter(u=>near(u,p,5)): [...monsters.values()].filter(u=>u.hp>0&&['capture','assault','commander','guard'].includes(u.role)&&near(u,p,5));}
 // Attack the least defended unowned point; commanders and capture squads distribute by current assignments.
 function captureTarget(unit){const candidates=REGIONS.filter(id=>round.crystals[id].owner!=='enemy');if(!candidates.length)return 'core';
  return candidates.map(id=>({id,score:dist(unit,crystalPosition(id))+contestedPoint(id,'players').length*12+[...monsters.values()].filter(m=>m.target===id&&m.id!==unit.id).length*9+(round.crystals[id].owner==='players'?10:0)})).sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id))[0].id;}
 function plan(m){const live=activePlayers(),p=closest(m,live),enemyOwned=REGIONS.filter(id=>round.crystals[id].owner==='enemy');let target=null,goal=null;
  if(m.boss||m.role==='assault'){target=enemyOwned.length>=2||m.boss?'core':captureTarget(m);goal=crystalPosition(target);}
  else if(m.role==='hunter'&&p){target=p.id;goal=p;}
  else if(m.role==='healer'){const ally=closest(m,[...monsters.values()].filter(u=>u!==m&&u.hp>0&&u.hp<u.maxHP*.8));if(ally){target=ally.id;goal=ally;}else{target=enemyOwned[0]||captureTarget(m);goal=crystalPosition(target);}}
  else if(m.role==='guard'&&enemyOwned.length){target=enemyOwned.sort((a,b)=>contestedPoint(b,'players').length-contestedPoint(a,'players').length||dist(m,crystalPosition(a))-dist(m,crystalPosition(b)))[0];goal=crystalPosition(target);}
  else{target=captureTarget(m);goal=crystalPosition(target);}
  m.target=target;m.nextPlan=round.elapsed+4+(Number(m.id.slice(1))%3);if(goal&&(!m.destination||!near(m.destination,goal,2)||!m.route.length))routeTo(m,goal);
 }
 function hurtPlayer(p,damage){p.hp=Math.max(0,p.hp-Math.max(1,Math.round(damage*p.combat.damageTakenPermille/1000)));if(!p.hp){p.respawn=round.elapsed+15;p.target=null;p.route=[];log(`${p.name} 倒下，15 秒後在營區復活。`);}}
 function finish(result,message){round.phase='ended';round.result=result;log(message);}
 function damageMonster(p,m,damage){const dealt=Math.min(m.hp,damage);m.hp-=dealt;p.damage+=dealt;p.score+=dealt;if(m.hp<=0){monsters.delete(m.id);p.kills++;p.score+=50+(m.boss?1000:0);round.kills++;if(m.boss){round.boss=null;finish('victory','異界領主已被擊退，守衛成功！');}}}
 function runPlayers(pb){for(const p of players.values()){
  if(p.online===false)continue;
  if(!p.hp){if(round.elapsed>=p.respawn){Object.assign(p,approach.entry,{hp:p.maxHP,mp:p.maxMP,respawn:0});}continue;}
  if(pb.regen){p.hp=Math.min(p.maxHP,p.hp+5);p.mp=Math.min(p.maxMP,p.mp+2);}const m=monsters.get(p.target);if(m){if(near(p,m,p.combat.attackRange)&&round.elapsed>=p.attackAt){damageMonster(p,m,Math.round(p.combat.attack*pb.attack));p.attackAt=round.elapsed+Math.max(1,Math.ceil(p.combat.attackInterval*pb.cooldown/2));p.route=[];}else if(!near(p,m,p.combat.attackRange)&&(!p.destination||!near(p.destination,m,2)||!p.route.length))routeTo(p,m);}else p.target=null;
  move(p,2);if(round.phase!=='battle')break;
 }}
 function runMonsters(pb,mb){for(const m of monsters.values()){
  if(m.hp<=0)continue;if(mb.regen)m.hp=Math.min(m.maxHP,m.hp+3);
  if(round.elapsed>=m.nextPlan)plan(m);move(m,1);
  if(round.elapsed<m.nextAttack)continue;m.nextAttack=round.elapsed+mb.cooldown;
  if(m.role==='healer'){const ally=monsters.get(m.target);if(ally&&near(m,ally,5)){ally.hp=Math.min(ally.maxHP,ally.hp+18);continue;}}
  const targetPlayer=players.get(m.target);
  if(targetPlayer?.hp&&targetPlayer.online!==false&&near(m,targetPlayer,3)){hurtPlayer(targetPlayer,Math.max(1,Math.round(m.attack*mb.attack*pb.defense)));continue;}
  if(m.role==='hunter'||m.role==='guard'){const local=closest(m,activePlayers());if(local&&near(m,local,3)){hurtPlayer(local,Math.max(1,Math.round(m.attack*mb.attack*pb.defense)));continue;}}
  const c=round.crystals[m.target];if(c&&c.owner!=='enemy'&&near(m,crystalPosition(c.id),5)&&c.owner==='players'&&c.hp>0){effect('siege',m,crystalPosition(c.id));c.hp=Math.max(0,c.hp-Math.max(1,Math.round(m.attack*mb.attack*pb.defense)));if(!c.hp){if(c.id==='core'){finish('defeat','玩家陣營核心被摧毀。');return;}c.owner='neutral';c.capture=0;c.disabled=true;log(`${L.nodes[c.id].name} 遭破壞，可重新占領。`);}}
 }}
 function capture(){for(const id of REGIONS){const c=round.crystals[id],p=contestedPoint(id,'players'),e=contestedPoint(id,'enemy');c.contested=p.length>0&&e.length>0;
  if(c.contested)continue;const side=p.length?'players':e.length?'enemy':null;if(!side)continue;
  const sign=side==='players'?1:-1,amount=Math.min(3,side==='players'?p.length:e.length)/config.captureSeconds;
  if(c.owner===side){c.capture=sign;c.hp=Math.min(c.maxHP,c.hp+Math.max(1,Math.round(c.maxHP*.002)));continue;}
  c.capture=Math.max(-1,Math.min(1,c.capture+sign*amount));if(c.capture*sign>=1-1e-8){c.owner=side;c.capture=sign;c.hp=c.maxHP;c.disabled=false;log(`${side==='players'?'玩家':'異界軍團'}占領了${L.nodes[id].name}！`);if(side==='players')for(const u of p){u.captures++;u.score+=300;}}
 }}
 function step(){if(!round||!['prep','battle'].includes(round.phase))return;round.elapsed++;
  if(round.phase==='prep'){for(const p of players.values())move(p,2);if(round.elapsed>=config.prepMinutes*60){round.phase='battle';log('入侵開始！');}else return;}
  if(round.elapsed>=config.minutes*60){finish('defeat','活動時間結束，未能擊敗異界領主。');return;}
  if(round.elapsed>=round.nextWave){wave();round.nextWave=round.elapsed+config.waveSeconds;}
  const pb=buffs(round.crystals,'players'),mb=buffs(round.crystals,'enemy');runPlayers(pb);if(round.phase!=='battle')return;runMonsters(pb,mb);if(round.phase!=='battle')return;capture();
  if(round.boss===null&&round.kills>=config.bossKills&&round.elapsed>=(config.prepMinutes+config.bossAfterMinutes)*60&&REGIONS.filter(id=>round.crystals[id].owner==='players').length>=2&&monsters.size<config.maxMonsters){makeMonster('commander',true);log('異界領主降臨！');}
 }
 function tick(seconds=1){integer(seconds,1,3600,'模擬秒數');for(let i=0;i<seconds;i++){step();if(round?.phase==='ended')break;}return snapshot();}
 function snapshot(me){if(!round)return {phase:'idle',mapId:L.map.id,geometry:L.map.geometryStatus,settings:clone(config)};
  const rank=[...players.values()].sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).map((p,i)=>({rank:i+1,name:p.name,score:p.score,kills:p.kills,captures:p.captures,damage:p.damage}));
  const publicPlayer=p=>({id:p.id,name:p.name,x:p.x,y:p.y,hp:p.hp,maxHP:p.maxHP,mp:p.mp,maxMP:p.maxMP,score:p.score,kills:p.kills,captures:p.captures,respawn:p.respawn,appearance:p.combat.appearance||null,online:p.online!==false});
  return {id:round.id,mapId:L.map.id,geometry:L.map.geometryStatus,geometryFingerprint:L.fingerprint||null,phase:round.phase,result:round.result,difficulty:round.difficulty,elapsed:round.elapsed,remaining:Math.max(0,config.minutes*60-round.elapsed),prepRemaining:Math.max(0,config.prepMinutes*60-round.elapsed),wave:round.wave,kills:round.kills,boss:round.boss,crystals:clone(round.crystals),buffs:{players:buffs(round.crystals,'players'),enemy:buffs(round.crystals,'enemy')},players:[...players.values()].map(publicPlayer),monsters:[...monsters.values()].map(({id,role,boss,x,y,hp,maxHP,target})=>({id,role,boss,x,y,hp,maxHP,target})),rank,logs:clone(round.logs),effects:clone(round.effects),me:players.has(me)?{...publicPlayer(players.get(me)),skills:players.get(me).combat.skills.map(v=>({id:v.id,name:v.name,kind:v.kind,mp:v.mp,range:v.range,readyIn:Math.max(0,(players.get(me).skillAt.get(v.id)||0)-round.elapsed)}))}:null,settings:clone(config)};
 }
 return {begin,stop,join,issue,tick,snapshot,setOnline};
}
module.exports={DEFAULTS,ROLES,REGIONS,DIFFICULTIES,validateSettings,chooseDifficulty,validateProfile,makeEngine};
