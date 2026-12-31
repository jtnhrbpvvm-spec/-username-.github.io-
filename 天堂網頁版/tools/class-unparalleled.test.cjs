const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8'),R=require('../data/class-unparalleled-rules.js'),oil=require('../data/oil-parasol-rules.js');
function setup(job,learned=true){
 let time=1000,rolls=[];const ticks=[],hits=[],nodes=[];
 const node=()=>({style:{},dataset:{},children:[],append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},classList:{toggle(){},remove(){}},setAttribute(){}});
 const make=()=>{const n=node();nodes.push(n);return n;};
 const mob={x:11,y:10,hp:1e6,spawn:{mapId:0,npc:{hp:1e6,level:50,kind:'L1Monster'}}};
 const c={document:{createElement:make,head:node(),querySelector:node},interfaceCatalog:{skills:[]},activeCharacterId:'hero',activeCharacterLevel:50,activeMapId:0,gameFlowState:'playing',job,
  worldX:10,worldY:10,hp:1000,maxHp:1000,mp:500,maxMp:600,movementTime:()=>time,setInterval:f=>ticks.push(f),logMessage(){},toast(){},
  CharacterActions:{dead:false},IslandCombat:{clearShot:()=>true},IslandMonsters:{target:mob,around:()=>[mob],playEffect(){},playParasol(){},damage:(m,n)=>{hits.push(n);m.hp-=n;}},
  DBGameRules:{syncVitals(){}},OwnedInventory:{owner:'hero',equippedWeaponType:'sword',skills:{ids:learned?[R.roles[job]]:[]},items:[]},OilParasolRules:oil,ClassAttackBuffs:R,Math:Object.create(Math)};
 c.window=c;vm.createContext(c);for(const f of ['player-skill-data.js','extra-class-skills.js','class-buffs.js'])vm.runInContext(read('data/'+f),c);
 c.Math.random=()=>rolls.length?rolls.shift():.99;
 const f={c,mob,hits,b:c.ClassBuffs,r:R.roles[job],icons:()=>nodes[0].children.map(i=>i.title),looks:()=>nodes[0].children.map(i=>i.className),
  tick(ms=0){time+=ms;ticks.at(-1)();},attack(...r){time+=100;rolls=r;f.b.attackPassives(mob);rolls=[];},};
 f.tick();return f;
}
const names={王族:'君臨天下',騎士:'破陣',戰士:'狂戰',法師:'奧術湧動'};
const on=job=>{const f=setup(job);f.attack(0);assert(f.b.active(f.r));return f;};
test('只有四個職業，各一個 BUFF：3% 觸發，學會後圖示常駐、觸發時亮起，與 HP 高低無關',()=>{
 assert.deepEqual(Object.fromEntries(Object.entries(R.roles).map(([k,id])=>[k,R.skills[id].name])),names);
 for(const job of Object.keys(names)){
  const f=setup(job);assert.deepEqual([f.icons(),f.looks()],[[names[job]],['buff-idle']]);f.c.hp=1;f.attack(.03,0);assert(!f.b.active(f.r));
  f.attack(.0299);assert(f.b.active(f.r));f.tick();assert.deepEqual([f.icons(),f.looks()],[[names[job]],['buff-lit']]);
  f.tick(R.skills[f.r].duration*1000);assert(!f.b.active(f.r));assert.deepEqual([f.icons(),f.looks()],[[names[job]],['buff-idle']]);
  const g=setup(job,false);g.attack(0);g.tick();assert.deepEqual(g.icons(),[]);
  const d=setup(job);d.c.CharacterActions.dead=true;d.attack(0);assert(!d.b.active(d.r));
  assert(f.b.isPassive(f.r));assert.equal(f.b.selfBuff(f.r),false);
 }
 for(const job of ['妖精','黑妖','龍騎士','幻術師','油傘女']){const f=setup(job);f.attack(0);f.tick();assert.deepEqual(f.icons(),[]);}
});
test('七招減益被動也有常駐圖示，目前目標身上有效果時亮起',()=>{
 for(const id of [112,153,183,188,193,217]){
  const f=setup('黑妖');f.c.OwnedInventory.skills.ids=[id];f.tick();assert.deepEqual(f.looks(),['buff-idle']);
  f.attack(0);f.tick();assert.equal(f.icons().length,1);assert.deepEqual(f.looks(),['buff-lit']);
  f.c.IslandMonsters.target=null;f.tick();assert.deepEqual(f.looks(),['buff-idle']);
  f.c.OwnedInventory.skills.ids=[];f.tick();assert.deepEqual(f.icons(),[]);
 }
});
test('範圍攻擊同一次出手只判定一次',()=>{const f=setup('騎士');f.attack(.99);let n=0;f.c.Math.random=()=>{n++;return .99;};f.b.attackPassives(f.mob);assert.equal(n,0);});
test('四個 BUFF 的效果，結束後恢復',()=>{
 const k=on('騎士');assert.deepEqual([k.b.meleeHitBonus(),k.b.rangedHitBonus(),k.b.damageBonus(false),k.b.damageBonus(true)],[5,5,15,15]);
 const w=on('戰士');assert.deepEqual([w.b.attackBuff('attackSpeed'),w.b.damageBonus(false)],[20,20]);w.tick(8001);assert.deepEqual([w.b.attackBuff('attackSpeed'),w.b.damageBonus(false)],[0,0]);
 const m=on('法師');assert.equal(m.b.sp(),5);assert(m.b.attackBuff('halfMana'));
 const a=on('王族'),mate={hp:100,spawn:{npc:{}},fp:{partyOwner:'hero'}},other={hp:100,spawn:{npc:{}},fp:{partyOwner:'x'}};
 assert.deepEqual([a.b.attackBuff('damage'),a.b.allyOut(mate,100),a.b.allyOut(other,100),a.b.allyIn(mate,100)],[10,110,100,100]);
 assert.equal(k.b.allyOut(mate,100),100);
});
test('奧術湧動：消耗 MP 減半',()=>{
 let half=1;const c={PLAYER_ABILITY_DATA:{skills:{}},ClassBuffs:{attackBuff:()=>half}};c.window=c;vm.createContext(c);vm.runInContext(read('data/player-ability-rules.js'),c);
 const cost=s=>c.PlayerAbilityRules.manaCost(s,{attributes:{int:8}}),got=[cost({mp:40}),cost({mp:5,fixedMp:true}),cost({mp:0})];half=0;
 assert.deepEqual(got,[Math.ceil(cost({mp:40})/2),3,0]);
});
test('11 個攻擊觸發技能都有各自的狀態圖',()=>{
 const w={};new Function('window',read('data/buff-status-icons.js'))(w);
 const ids=[112,133,153,183,188,193,217,...Object.values(R.roles)];assert.deepEqual(Object.keys(w.BuffStatusIcons).map(Number).sort((a,b)=>a-b),ids.sort((a,b)=>a-b));
 assert.equal(new Set(Object.values(w.BuffStatusIcons)).size,11);assert(Object.values(w.BuffStatusIcons).every(i=>i.startsWith('data:image/webp;base64,')));
 const html=read('index.html');assert(html.indexOf('data/buff-status-icons.js')<html.indexOf('data/class-unparalleled-rules.js'));
});
test('四本技能書只由四大龍掉落，機率 0.05%',()=>{
 const drops={},dragons=[45681,45682,45683,45684],spawns=[[9,'狼人',50],...dragons.map(id=>[id,'龍',150])].map(([npcId,name,level])=>({npcId,mapId:4,npc:{kind:'L1Monster',name,level}}));
 new Function('window','playerSkillData','killRewardData','islandMonsterSpawns','islandMonsterTemplates',read('data/class-skill-drops.js'))({},{skills:R.skills,books:R.books},{drops},spawns,{});
 for(const {id} of R.bookItems)assert.deepEqual(Object.entries(drops).flatMap(([n,l])=>l.filter(d=>d.id===id).map(d=>[+n,d.chance,d.fixedRate])),dragons.map(n=>[n,500,true]));
});
test('交易與 GM 清單更新',async()=>{
 const e={};new Function('window',read('data/exchange-items.js'))(e);for(const {id} of R.bookItems)assert(e.ExchangeItems.has('etcitem:'+id));
 const db=new (require('@electric-sql/pglite').PGlite)();
 try{
  const s=read('tools/supabase/tianmo-exchange.sql').replaceAll('\r',''),a=s.indexOf('create or replace function public.tm_exchange_stackable'),end=s.indexOf('$$;',a);
  await db.exec(s.slice(a,end+3).replace('980054,980058','980054,980054'));
  const g=read('tools/supabase/tianmo-gm-items.sql').replaceAll('\r',''),b=g.indexOf('create or replace');
  await db.exec(g.slice(b,g.indexOf('$gm$;',b)+5).replace('[980054,980059)','[980054,980055)'));
  const patch=read('tools/supabase/tianmo-unparalleled-books.sql');await db.exec(patch);await db.exec(patch);
  assert.deepEqual((await db.query("select tm_exchange_stackable('etcitem:980058') a,tm_gm_item_stackable('etcitem:980058') b,tm_exchange_stackable('etcitem:40010') c")).rows[0],{a:true,b:true,c:true});
 }finally{await db.close();}
});
