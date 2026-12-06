const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../data',name),'utf8');
function fixture(record,{random=[],real=false}={}){
 const now=Date.parse('2026-12-06T12:00:00+08:00'),storage=new Map(),timers=[],claims=[],rolled=[],granted=[];
 const node=()=>({append(){},replaceChildren(){},setAttribute(){},classList:{add(){},remove(){}},querySelector:()=>node()});
 const c={activeCharacterId:'hero',activeCharacterLevel:72,activeMapId:record?.mapId??303,gameFlowState:'playing',worldX:0,worldY:0,
  CharacterActions:{dead:false},IslandCombat:{mode:'auto'},WorldMaps:{name:()=> '夢幻之島'},performance:{now:()=>0},
  IslandMonsters:{dreamIslandLevelRange:(map,boss)=>map===303?(boss?[70,70]:[6,70]):undefined},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  document:{addEventListener(){},querySelector:()=>node()},uiElement:()=>node(),cancelPointerGesture(){},updateReferenceHud(){},toast(){},
  setInterval:fn=>{timers.push(fn);return 1;},setTimeout:(fn,ms)=>{if(ms===1500)claims.push(fn);return 1;},clearTimeout(){},addEventListener(){},AbortController,
  fetch:async()=>({ok:true,headers:{get:()=>new Date(now).toUTCString()}}),
  OwnedInventory:{reward:(experience,loot)=>{granted.push({experience,loot});return true;}},ITEM_USE_RULES:{definitions:{}},Math:Object.create(Math)};
 c.window=c;c.Math.random=()=>random.length?random.shift():0;vm.createContext(c);
 if(real){
  c.nativeMonsterFiles=new Set();c.panel=()=>{};
  for(const name of ['monster-action-index.js','island-monster-data.js','dungeon-monster-data.js','interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','db-active-settings.js','weapon-blessing.js','db-game-rules.js','kill-reward-data.js','player-progression.js'])vm.runInContext(read(name),c,{filename:name});
 }else{
  c.islandMonsterSpawns=[{npcId:45549,mapId:303,npc:{name:'閃電球',kind:'L1Monster',level:7,exp:1}},{npcId:45642,mapId:303,boss:true,npc:{name:'[BOSS] 土精靈王',kind:'L1Monster',level:60,exp:1}}];
  c.PlayerProgression={roll:()=>({experience:1,loot:[]})};
 }
 const original=c.PlayerProgression.roll;c.PlayerProgression.roll=mob=>{rolled.push(mob);return original(mob);};
 vm.runInContext(read('offline-idle.js'),c,{filename:'offline-idle.js'});
 if(record)storage.set('offlineIdle:hero',JSON.stringify({...record,serverTime:now-60000}));
 timers[0]();return {c,rolled,granted,tick:timers[0],claim:()=>claims[0]()};
}
const record=(levels,extra={})=>({mapId:303,name:'夢幻之島',kills:1,ms:60000,npcs:{45549:{count:1,exp:1,...(levels?{levels}:{})}},...extra});

test('夢幻之島擊殺紀錄保留每種怪物的實際等級次數',()=>{
 const f=fixture();f.tick();for(const level of [6,6,60])f.c.OfflineIdle.onKill({spawn:{npcId:45549,npc:{level,exp:1}}});
 assert.equal(JSON.stringify(f.c.OfflineIdle.streak.npcs[45549].levels),JSON.stringify({6:2,60:1}));
 assert.equal(f.c.OfflineIdle.streak.kills,3);
});

test('新紀錄按實際等級比例結算，不使用角色72等或怪物原始7等',async()=>{
 const f=fixture(record({6:3,60:1},{kills:4}),{random:[0,0,0,.24,0,.74,0,.9]});await f.claim();
 assert.deepEqual(f.rolled.map(m=>m.spawn.npc.level),[6,6,6,60]);
 assert(f.rolled.every(m=>m.spawn.npc.name==='閃電球'&&m.spawn.mapId===303));
 assert.equal(f.granted.length,1);
});

test('舊紀錄缺少等級時，小怪依6～70等生成，首領固定70等並保留旗標',async()=>{
 for(const [roll,level]of [[0,6],[.999999,70]]){const f=fixture(record(),{random:[0,roll]});await f.claim();assert.equal(f.rolled[0].spawn.npc.level,level);}
 const f=fixture(record(null,{npcs:{45642:{count:1,exp:1}}}));await f.claim();assert.equal(f.rolled[0].spawn.npc.level,70);assert.equal(f.rolled[0].spawn.boss,true);
});

test('其他地圖保持原有離線發獎流程',async()=>{
 const f=fixture(record({60:1},{mapId:4}));await f.claim();
 assert.equal(JSON.stringify(f.rolled[0]),JSON.stringify({spawn:{npcId:45549,npc:{exp:1},mapId:4}}));
 assert.equal(f.granted[0].experience,1);
});

test('正式掉落規則：離線60等怪命中時可發放賦予祝福卷軸，59等不發放',async()=>{
 for(const level of [59,60]){
  const f=fixture(record({[level]:1}),{real:true});await f.claim();
  const scroll=f.granted[0].loot.find(e=>e.key==='etcitem:990201');assert.equal(scroll?.count||0,level===60?1:0);
 }
});

test('正式掉落規則：舊夢幻之島紀錄仍可掉祝福卷軸，原生祝福武卷不受影響',async()=>{
 const f=fixture(record(),{real:true,random:[0,.999999]});await f.claim();
 assert.equal(f.granted[0].loot.find(e=>e.key==='etcitem:990201')?.count,1);
 const baseline=f.c.PlayerProgression.roll({spawn:{npcId:45549,mapId:303,npc:{exp:1}}}).loot.filter(e=>e.key!=='etcitem:990201');
 const actual=f.granted[0].loot.filter(e=>e.key!=='etcitem:990201');
 const totals=loot=>{const rows=new Map();for(const e of loot)rows.set(e.key,(rows.get(e.key)||0)+e.count);return [...rows].sort(([a],[b])=>a.localeCompare(b));};
 assert.deepEqual(totals(actual),totals(baseline));
 assert.equal(actual.find(e=>e.key==='etcitem:140087')?.count,1);
});
