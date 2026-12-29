const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f+'.js'),'utf8');
const rows=[
 [80512,'火龍流星雨',4,200,762],
 [80513,'風龍爆裂颶風',4,200,990931],
 [80514,'水龍高壓水柱',4,200,990930],
 [80515,'地龍震裂術',4,200,1812],
 [39149,'寂滅劍訣',6,500,20232],
 [39150,'寂滅劍訣',6,500,20232]
];
function setup(id,r){
 let now=1000,landed=true;
 const noop=()=>{},hits=[],played=[],searched=[];
 const mob=(x,y,spawn={},hp=1000)=>({x,y,hp,spawn:{mapId:4,npc:{hp:1000},...spawn}});
 const primary=mob(1,0,{},1),edge=mob(1+r,r),near=mob(2,0),outside=mob(1+r+1,r),blocked=mob(1,-1);
 const excluded=[mob(3,0,{ally:true}),mob(3,1,{resident:true}),mob(3,2,{bot:true}),mob(2,2,{peer:true}),mob(2,3,{decoration:true}),mob(1,1,{mapId:5}),mob(0,2,{},0)];
 const mobs=[primary,edge,near,outside,blocked,...excluded];
 const g={gameFlowState:'playing',activeCharacterId:'hero',activeMapId:4,worldX:0,worldY:0,job:'騎士',
  TdjSystems:{dolls:{active:id},rollEnchantProc:()=>null},movementTime:()=>now,schedule:noop,setInterval:noop,
  CharacterActions:{dead:false,attackBlocked:()=>false,play:()=>true},characterActionState:{duration:100},
  characterHeadingForStep:()=>0,refreshCharacter:noop,navigationPath:[],movementAnimating:()=>false,
  TransformCards:{canAttack:()=>true},OwnedInventory:{items:[]},PlayerClassStats:{read:()=>({meleeBonus:0,rangedBonus:0})},
  OilParasolRules:{isWeapon:()=>false},PlayerRangedRules:{meleeHits:()=>landed},DBGameRules:{weaponProc:()=>0},
  canTraverse:(x,y,dx,dy)=>x+dx!==1||y+dy!==-1,
  IslandMonsters:{playEffect:(...args)=>played.push(args),hasMob:m=>mobs.includes(m),setTarget:noop,
   around:(x,y,radius)=>{searched.push([x,y,radius]);return mobs.filter(m=>Math.max(Math.abs(m.x-x),Math.abs(m.y-y))<=radius);},
   damage:(mob,amount)=>{hits.push([mob,amount]);mob.hp=Math.max(0,mob.hp-amount);}}
 };
 g.window=g;vm.createContext(g);
 for(const f of ['interface-catalog','game-catalog-data','doll-dedup','doll-effects','island-combat'])vm.runInContext(read(f),g,{filename:f});
 const combat=vm.runInContext('IslandCombat',g);
 const random=(...values)=>{g.randomValues=values;vm.runInContext('Math.random=()=>randomValues.shift()??0',g);};
 const data=vm.runInContext('gameCatalogData.dolls.find(d=>d.id===TdjSystems.dolls.active)',g);
 return {g,data,combat,primary,edge,near,outside,blocked,excluded,mobs,hits,played,searched,random,
  impact:()=>{now+=40;combat.tick();},miss:()=>{landed=false;}};
}
for(const [id,skill,r,max,effect] of rows)test(id+' '+skill+'：真實普攻結算，周圍'+r+'格，附傷1～'+max,()=>{
 const s=setup(id,r),p=s.g.DollEffects.parse(s.data).procs[0];
 assert.equal(p.name,skill);assert.equal(p.p,.08);assert.equal(p.radius,r);assert.deepEqual(Array.from(p.range),[1,max]);
 assert.ok(s.data.effects.includes('範圍技能：目標周圍'+r+'格，附加傷害1～'+max));
 // 普攻骰、8% 觸發骰、技能傷害骰；本次故意骰到最大傷害。
 s.random(0,0,.999999);
 assert.equal(s.combat.begin('once',s.primary),true);
 assert.equal(s.hits.length,0,'揮擊動畫未命中前不得先扣周圍怪物血量');
 assert.deepEqual(s.played,[[effect,1,0,1000]]);
 s.impact();
 assert.deepEqual(s.searched,[[1,0,r]]);
 assert.deepEqual(s.hits,[[s.primary,max+1],[s.edge,max],[s.near,max]]);
 assert.equal(s.primary.hp,0,'主目標死亡仍應正常完成同一次範圍技能');
 assert.equal(s.edge.hp,1000-max);
 assert.equal(s.near.hp,1000-max);
 assert.equal(s.outside.hp,1000);assert.equal(s.blocked.hp,1000);
 assert.deepEqual(s.excluded.map(m=>m.hp),[1000,1000,1000,1000,1000,1000,0]);
 s.impact();assert.equal(s.hits.length,3,'不得重複結算');
});
test('最小傷害為1；8%機率未觸發時仍為一般單體普攻',()=>{
 for(const fired of [true,false]){
  const s=setup(80512,4);s.random(0,fired?.079999:.08,0);
  s.combat.begin('once',s.primary);s.impact();
  assert.equal(s.hits[0][1],fired?2:1);assert.equal(s.near.hp,fired?999:1000);
  assert.equal(s.played.length,fired?1:0);
 }
});
test('普攻未命中、主目標提前死亡、傳送取消攻擊時不造成範圍傷害',()=>{
 for(const reason of ['miss','dead','teleport']){
  const s=setup(39149,6);s.random(0,0,.999999);
  if(reason==='miss')s.miss();
  s.combat.begin('once',s.primary);
  if(reason==='dead')s.primary.hp=0;
  if(reason==='teleport')s.combat.resetAfterTeleport();
  s.impact();assert.equal(s.near.hp,1000);assert.equal(s.searched.length,0);
 }
});
test('一般娃娃技能維持單體傷害',()=>{
 const s=setup(80512,4);
 const ordinary={id:999999,effects:['8%機率施放火焰衝擊']};
 // 真實資料表只補一個普通技能娃娃，檢查舊行為。
 s.g.ordinary=ordinary;vm.runInContext('gameCatalogData.dolls.push(ordinary);TdjSystems.dolls.active=ordinary.id',s.g);
 s.random(0,0,0);
 s.combat.begin('once',s.primary);s.impact();
 assert.equal(s.hits[0][1],16);assert.equal(s.near.hp,1000);assert.equal(s.searched.length,0);
});
