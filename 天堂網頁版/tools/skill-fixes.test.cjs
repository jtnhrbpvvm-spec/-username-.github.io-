const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f),'utf8');
// 真的 ClassBuffs、PlayerAbilityRules；近戰加成照 player-class-stats 的寫法，已含 ClassBuffs.damageBonus(false)
function setup(){
 let time=1000;const ticks=[],hits=[];
 const node=()=>({style:{},dataset:{},append(){},replaceChildren(){},classList:{toggle(){},remove(){}},setAttribute(){}});
 const mob={x:11,y:10,hp:100000,spawn:{mapId:0,npc:{hp:100000,level:50,mr:0}}};
 const c={document:{createElement:node,head:node(),querySelector:node},interfaceCatalog:{skills:[]},activeCharacterId:'hero',activeCharacterLevel:50,activeMapId:0,gameFlowState:'playing',
  worldX:10,worldY:10,hp:400,maxHp:1000,mp:1000,maxMp:1000,movementTime:()=>time,setInterval:f=>ticks.push(f),
  CharacterActions:{dead:false,skillBlocked:()=>false,play:()=>true},TransformCards:{canCast:true},IslandCombat:{clearShot:()=>true},
  IslandMonsters:{target:mob,around:()=>[mob],playEffect(){},damage:(m,n)=>{hits.push(n);m.hp-=n;}},PlayerRangedRules:{meleeHits:()=>true},
  PlayerClassStats:{read:()=>({level:50,attributes:{int:11},weapon:{damage:[10]},meleeBonus:7+c.ClassBuffs.damageBonus(false)})},
  DBGameRules:{syncVitals(){}},OwnedInventory:{owner:'hero',skills:{ids:[]},items:[],castCost:()=>true},Math:Object.create(Math)};
 c.window=c;c.OilParasolRules=require('../data/oil-parasol-rules.js');vm.createContext(c);
 for(const f of ['player-skill-data.js','extra-class-skills.js','player-ability-data.js','player-ability-rules.js'])vm.runInContext(read(f),c);
 c.OwnedInventory.skills.ids=vm.runInContext('Object.keys(playerSkillData.skills).map(Number)',c);
 vm.runInContext(read('class-buffs.js'),c);
 ticks[ticks.length-1]();
 return {c,mob,hits,wait(ms){for(let i=0;i<ms;i+=250){time+=250;for(const f of ticks)f();}}};
}
test('附加劇毒 9 秒跳滿 3 次，共 15 點，之後不再扣血',()=>{
 const {c,mob,hits,wait}=setup();assert(c.ClassBuffs.cast(98));
 c.Math.random=()=>0;c.ClassBuffs.onHit(mob,false);c.Math.random=()=>.99;
 wait(8750);assert.deepEqual(hits,[5,5]);wait(250);assert.deepEqual(hits,[5,5,5]);wait(20000);assert.equal(hits.length,3);
});
test('怪物死亡後不再跳毒',()=>{
 const {c,mob,hits,wait}=setup();c.ClassBuffs.cast(98);c.Math.random=()=>0;c.ClassBuffs.onHit(mob,false);
 wait(3000);mob.hp=0;wait(9000);assert.deepEqual(hits,[5]);
});
test('毒咒與持續時間相符：每 3 秒一次，跳滿整段時間',()=>{
 const {c,hits,wait}=setup();c.Math.random=()=>0;assert(c.ClassBuffs.cast(11));
 const dur=vm.runInContext('playerSkillData.skills[11].duration',c);wait(dur*1000+9000);assert.equal(hits.length,Math.floor(dur/3));
});
test('屠宰者三段，幻覺：化身每段只加 10',()=>{
 const run=buff=>{const {c,hits}=setup();if(buff)assert(c.ClassBuffs.cast(219));c.Math.random=()=>0;assert(c.ClassBuffs.cast(187));return hits;};
 assert.deepEqual(run(false),[8,8,8]);assert.deepEqual(run(true),[18,18,18]);
});
test('破壞盔甲不受魔防影響、隨等級差增減；混亂、幻想、恐慌維持原算法',()=>{
 const {c}=setup(),p={level:50,attributes:{int:11}},rate=(id,level,mr,status)=>c.PlayerAbilityRules.statusChance({...vm.runInContext('playerSkillData.skills['+id+']',c),id},{spawn:{npc:{level,mr,status}}},{profile:p});
 assert.equal(rate(112,50,0),70);assert.equal(rate(112,50,200),70);assert.equal(rate(112,60,100),60);assert.equal(rate(112,99,300),21);
 assert.equal(rate(112,1,0),95);assert.equal(rate(112,200,0),5);
 for(const id of [202,212,217]){assert.equal(rate(id,50,0),50);assert.equal(rate(id,50,80),10);}
});
