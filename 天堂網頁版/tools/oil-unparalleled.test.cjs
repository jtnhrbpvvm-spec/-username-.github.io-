const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f,'utf8'),R=require('../data/oil-parasol-rules.js'),oil=R.skillIds;
function setup(ids=[oil.shield,oil.unparalleled]){
 let time=1000;const ticks=[],hits=[],nodes=[];
 const node=()=>({style:{},dataset:{},children:[],append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},classList:{toggle(){},remove(){}},setAttribute(){}});
 const make=()=>{const n=node();nodes.push(n);return n;};
 const mob={x:11,y:10,hp:1e6,spawn:{mapId:0,npc:{hp:1e6,level:50,kind:'L1Monster'}}};
 const c={document:{createElement:make,head:node(),querySelector:node},interfaceCatalog:{skills:[]},activeCharacterId:'hero',activeCharacterLevel:50,activeMapId:0,gameFlowState:'playing',job:'油傘女',
  worldX:10,worldY:10,hp:1000,maxHp:1000,mp:500,maxMp:500,movementTime:()=>time,setInterval:f=>ticks.push(f),logMessage(){},toast(){},
  CharacterActions:{dead:false,skillBlocked:()=>false,play:()=>true},TransformCards:{canCast:true},IslandCombat:{clearShot:()=>true},
  IslandMonsters:{target:mob,around:()=>[mob],playEffect(){},playParasol(){},damage:(m,n)=>{hits.push(n);m.hp-=n;}},PlayerRangedRules:{meleeHits:()=>true},PlayerAbilityRules:{manaCost:s=>s.mp},
  PlayerClassStats:{read:()=>({level:50,attributes:{wis:20},weapon:R.weapon,meleeBonus:0})},DBGameRules:{syncVitals(){}},
  OwnedInventory:{owner:'hero',equippedWeaponType:'parasol',skills:{ids},items:[],castCost:()=>{throw Error('不該扣資源');}},OilParasolRules:R,Math:Object.create(Math)};
 c.window=c;vm.createContext(c);for(const f of ['player-skill-data.js','extra-class-skills.js','class-buffs.js'])vm.runInContext(read(f),c);
 let rolls=[];c.Math.random=()=>rolls.length?rolls.shift():.99;
 const tick=(ms=0)=>{time+=ms;ticks.at(-1)();};tick();
 return {c,mob,hits,tick,b:c.ClassBuffs,status:()=>c.ClassBuffs.oilShieldStatus(),icons:()=>nodes[0].children.map(i=>i.title),roll:(...r)=>{rolls=r;c.ClassBuffs.unparalleled();rolls=[];},set rolls(v){rolls=v;}};
}
const cap=R.shieldCapacity(50,20,R.weapon);
test('5% 免費開啟張傘護身，已開啟時只刷新時間、不補滿護盾',()=>{
 const f=setup();f.roll(.05);assert.equal(f.status().current,0);
 f.roll(.0499);assert.equal(f.status().current,cap);
 assert.equal(f.b.absorbOilParasolDamage(30),0);f.tick(7000);f.roll(.01);f.tick(7000);
 assert.equal(f.status().current,cap-30);f.tick(1001);assert.equal(f.status().current,0);
});
test('鎮國無雙：護盾 80% 以上才判定，加倍 10 秒且不重複疊倍，結束回到上限',()=>{
 const f=setup();f.roll(.01);f.b.absorbOilParasolDamage(Math.ceil(cap*.21));f.roll(.99,0);assert.equal(f.b.active(oil.ward),false);
 const g=setup();g.roll(.01,.0299);assert.deepEqual({...g.status()},{current:cap*2,max:cap*2});
 g.roll(.99,0,0);assert.equal(g.status().current,cap*2);g.tick();assert.deepEqual(g.icons(),['千磯無雙','張傘護身','鎮國無雙']);
 g.tick(9000);g.roll(.01);g.tick(1001);assert.deepEqual({...g.status()},{current:cap,max:cap});
 const h=setup();h.roll(.01,.0299);assert.equal(h.b.absorbOilParasolDamage(cap*2+7),7);assert.equal(h.b.active(oil.ward),false);
});
test('軍神無雙：HP 低於 70% 觸發，護盾全滿、5 秒不受傷、攻擊追加護盾值，可與鎮國並存',()=>{
 const f=setup();f.c.hp=701;f.roll(.99,0,0);assert.equal(f.b.active(oil.warGod),false);
 f.c.hp=700;f.roll(.99,0,0);assert.equal(f.b.active(oil.warGod),false);
 f.c.hp=699;f.roll(.99,.03);assert.equal(f.b.active(oil.warGod),false);
 f.roll(.99,.0299);assert.equal(f.status().current,cap);
 assert.equal(f.b.absorbOilParasolDamage(99999),0);assert.equal(f.status().current,cap);assert.equal(f.b.onHit(f.mob,false),cap);
 f.tick(5001);f.roll(.99,.99,0);f.roll(.99,.99,0,0,0);assert.equal(f.b.active(oil.warGod),false);f.b.absorbOilParasolDamage(0);
 assert.equal(f.b.onHit(f.mob,false),0);assert.equal(f.b.absorbOilParasolDamage(10),0);assert.equal(f.status().current,cap-10);
 f.tick(14000);f.roll(0,.99,0);assert.equal(f.b.active(oil.warGod),false);f.tick(1000);f.roll(0,.99,0);assert(f.b.active(oil.warGod)); // 觸發後滿 20 秒才能再觸發
 const g=setup();g.c.hp=1;g.roll(.01,.01,.01);assert.equal(g.status().current,cap*2);assert.equal(g.b.onHit(g.mob,false),cap*2);g.tick();assert.deepEqual(g.icons(),['千磯無雙','張傘護身','鎮國無雙','軍神無雙']);
});
test('受傷也會判定並擋下當次傷害；沒學張傘、沒拿傘或其他職業無效',()=>{
 const f=setup();f.c.hp=650;f.rolls=[.99,0];assert.equal(f.b.absorbOilParasolDamage(500),0);assert(f.b.active(oil.warGod));
 for(const change of [c=>{c.OwnedInventory.skills.ids=[];},c=>{c.OwnedInventory.skills.ids=[oil.shield];},c=>{c.OwnedInventory.skills.ids=[oil.unparalleled];},c=>{c.OwnedInventory.equippedWeaponType='sword';},c=>{c.job='騎士';}]){const g=setup();change(g.c);g.c.hp=100;g.roll(0,0,0);assert.equal(g.b.active(oil.shield),false);assert.equal(g.b.active(oil.warGod),false);}
 assert(f.b.isPassive(oil.unparalleled));assert.equal(f.b.cast(oil.unparalleled,{automatic:true}),false);
});
test('千磯無雙圖示常駐，換掉傘或沒學會就消失',()=>{
 const f=setup();f.tick();assert.deepEqual(f.icons(),['千磯無雙']);
 f.c.OwnedInventory.equippedWeaponType='sword';f.tick();assert.deepEqual(f.icons(),[]);
 const g=setup([oil.shield]);g.tick();assert.deepEqual(g.icons(),[]);
 const icons=[R.skills[oil.unparalleled].icon,R.buffs[oil.ward].icon,R.buffs[oil.warGod].icon,R.bookItems.find(b=>b.id===980054).icon];
 assert.equal(new Set(icons).size,4);assert(icons.every(i=>i.startsWith('data:image/webp')));
});
test('秘笈需 50 級並先學會張傘護身，其他職業不能讀',()=>{
 const learn=(ids,level,job='油傘女')=>{
  const {c}=setup(ids);c.job=job;c.activeCharacterLevel=level;let got=null;
  Object.assign(c,{renderMagicPane(){},panel(){},QuickSlots:{render(){}},characterMovementBlocked:()=>false,movementAnimating:()=>false});
  c.OwnedInventory.items=[{uid:'b',key:'etcitem:980054',item:{id:980054}}];c.OwnedInventory.learnSkill=(uid,id)=>{got=id;return true;};
  vm.runInContext(read('player-skill-descriptions.js')+read('player-skills.js'),c);c.PlayerSkills.learn('b');return got;
 };
 assert.equal(learn([oil.shield],50),oil.unparalleled);
 assert.equal(learn([oil.shield],49),null);assert.equal(learn([],50),null);assert.equal(learn([oil.shield],50,'騎士'),null);assert.equal(learn([oil.shield,oil.unparalleled],50),null);
});
