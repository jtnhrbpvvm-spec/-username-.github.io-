const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,'data',f+'.js'),'utf8');
const IDS=[148338,148339,148340,148341,148345,990943];
const legacy={type:1,id:0,order:0,leverage:20,range:1,reuse:0};
const spell={type:2,id:47022,order:4,spell:{name:'寂滅劍訣',damage:[500,10,10],range:5},reuse:0};
function setup(){
 let clock=1000;const timers=[],damage=[],notices=[];let raw=100;
 const c={worldX:1,worldY:0,activeCharacterId:'A',gameFlowState:'playing',activeMapId:1,movementTime:()=>clock,
  movementAnimating:()=>false,characterMovementBlocked:()=>false,navigationPath:[],setInterval(){},setTimeout(fn,ms){timers.push({fn,at:clock+ms});},
  document:{createElement:()=>({style:{}})},game:{append(){}},WorldMaps:{monsterSafe:()=>false},IslandCombat:{clearShot:()=>true},
  IslandMonsters:{playEffect(){},hasMob:()=>true},CombatSound:{monsterAttack(){}},CharacterActions:{dead:false,damage(n,opt){damage.push([n,opt.trueDamage===true]);}},
  NativeCombatRules:{resolve(){return {hit:true,damage:20,raw}},physical(){return {hit:true,damage:0,raw}}},
  ClassBuffs:{onHurt:(m,d)=>d/2},MonsterCards:{incoming:(m,d)=>d/2},GameChat:{say:n=>notices.push(n)}};
 c.window=c;vm.createContext(c);for(const f of ['boss-combat','island-npc-ai'])vm.runInContext(read(f),c);
 const mob=id=>({spawn:{npcId:id,boss:true,npc:{name:String(id),hp:10000,level:120,mp:500,attack:600,cast:800,skills:[legacy,spell]}},hp:10000,mp:500,x:0,y:0,skillUse:new Map()});
 const rng=(...values)=>{let i=0;return ()=>values[i++]??.99;};
 const go=()=>{while(timers.length){timers.sort((a,b)=>a.at-b.at);const t=timers.shift();clock=t.at;t.fn()}};
 return {c,B:c.BossCombat,S:c.BossCombat.sword,ai:c.IslandNpcAi,mob,rng,damage,notices,timers,go};
}
test('六位限定：普通揮劍含舊資料物理普攻；每100次加一倍，獨立計數並重生歸零',()=>{
 const {S,mob,rng,notices}=setup();for(const id of IDS){const m=mob(id);for(let i=1;i<=300;i++){
  const p=S.begin(m,i%2?legacy:null,rng(.99));assert.equal(p.count,i);assert.equal(p.hits,0);assert.equal(S.damage(m,legacy,100,p),100*(1+Math.floor(i/100)));
  assert.equal(S.begin(m,spell,rng(0)),null);assert.equal(S.damage(m,spell,100,p),100);
 }assert.equal(m.swordCount,300);S.reset(m);assert.equal(S.begin(m,null,rng(.99)).count,1);}
 assert.equal(notices.filter(x=>x.includes('劍心通明')).length,18);
 for(const m of [mob(45681),{...mob(148338),spawn:{...mob(148338).spawn,ally:true}},{...mob(148338),spawn:{...mob(148338).spawn,minion:true}}])assert.equal(S.begin(m,null,rng(0)),null);
});
test('10% 觸發、3至6下等機率、連擊不遞迴累計，傷害依當下倍率',()=>{
 const {S,mob,rng,B,go,damage}=setup(),m=mob(148345);m.swordCount=99;
 for(let i=0;i<4;i++)assert.equal(S.begin(m,legacy,rng(.0999,(i+.5)/4)).hits,3+i);
 assert.equal(S.begin(m,legacy,rng(.1)).hits,0);
 const p=S.begin(m,legacy,rng(0,.9999));assert.equal(p.hits,6);const d=S.duration(600,p);assert.equal(d,1080);
 assert.equal(S.hitDelay(d,p),81);S.combo(m,legacy,p,d,n=>damage.push(n));go();assert.equal(damage.length,6);
 assert.ok(damage.every(n=>n===B.scale(m,legacy,100)*2));assert.equal(m.swordCount,p.count);
});
test('真實 AI 出招：一般普攻保留減傷、連擊繞過一般防禦階段，技能不吃被動',()=>{
 const {c,S,mob,ai,damage,go}=setup(),m=mob(148338);m.swordCount=99;vm.runInContext('Math.random=()=>.99',c);
 ai.beginAttack(m,legacy,1000);ai.strike(m,legacy,1000);assert.equal(damage.length,1);assert.deepEqual(damage[0],[15,false]); // 20 × 1.5 × 2 × 0.5 × 0.5
 ai.beginAttack(m,spell,1000);ai.strike(m,spell,1000);assert.equal(m.swordCount,100);assert.deepEqual(damage[1],[6,false]);
 vm.runInContext('Math.random=()=>0',c);ai.beginAttack(m,legacy,1000);ai.strike(m,legacy,1000);go();assert.equal(m.swordCount,101);
 assert.deepEqual(damage.slice(2),[[300,true],[300,true],[300,true]]);
});
test('連擊途中切換地圖、BOSS 重生或玩家死亡，後續劍傷停止',()=>{
 for(const cancel of ['map','life','player','boss']){const {c,S,mob,rng,damage,go}=setup(),m=mob(990943),p=S.begin(m,null,rng(0,.9));S.combo(m,null,p,S.duration(650,p),n=>damage.push(n),()=>!c.CharacterActions.dead);
  if(cancel==='map')c.activeMapId++;if(cancel==='life')S.reset(m);if(cancel==='player')c.CharacterActions.dead=true;if(cancel==='boss')m.hp=0;go();assert.equal(damage.length,1,cancel);}
});
test('多人動作封包移交時共用同一揮劍次數與連擊數，技能保留計數但不連擊',()=>{
 const {S,mob,rng}=setup(),a=mob(148341),b=mob(148341);a.swordCount=99;const p=S.begin(a,legacy,rng(0,.99));const packet=S.packet(a,{sword:p});assert.deepEqual(Array.from(packet),[100,6]);
 const remote=S.read(b,legacy,packet);assert.equal(remote.count,100);assert.equal(remote.hits,6);assert.equal(S.begin(b,legacy,rng(.99)).count,101);S.read(b,legacy,packet);assert.equal(b.swordCount,101);
 assert.equal(S.read(b,spell,[102,6]),null);assert.equal(b.swordCount,102);assert.equal(S.read(b,legacy,[103,99]).hits,0);
 assert.ok(JSON.stringify([100001,'attack',0,33504,32738,packet]).length<120);
});
test('真傷實際扣 HP：略過寵物減傷、油傘與寵物盾，保留絕對無敵和免死',()=>{
 const src=read('character-actions');const body=src.split(/\r?\n/).find(line=>line.trimStart().startsWith('damage(amount,'));
 assert.ok(body.includes('trueDamage'));let protects=0,rebirth=0,guards=0,oil=0,shields=0,immune=false;
 const c={hp:100,characterDead:false,gameFlowState:'playing',ClassBuffs:{trueDamageImmune:()=>immune,absorbOilParasolDamage:n=>{oil++;return n-5}},PetSkills:{guarded:n=>{guards++;return n-5},absorb:n=>{shields++;return n-5},protect:()=>protects++,rebirth:()=>{rebirth++;return 1}},CombatSound:{playerHit(){}},stats(){},playCharacterAction(){}};
 c.window=c;vm.createContext(c);vm.runInContext(`window.CA={${body}}`,c);
 c.CA.damage(20,{animate:false,trueDamage:true});assert.equal(c.hp,80);assert.deepEqual([guards,oil,shields],[0,0,0]);
 immune=true;c.CA.damage(20,{animate:false,trueDamage:true});assert.equal(c.hp,80);immune=false;
 c.CA.damage(20,{animate:false});assert.equal(c.hp,75);assert.deepEqual([guards,oil,shields],[1,1,1]);
 c.CA.damage(100,{animate:false,trueDamage:true});assert.equal(c.hp,1);assert.equal(rebirth,1);assert.equal(c.characterDead,false);assert.equal(protects,2);
});
