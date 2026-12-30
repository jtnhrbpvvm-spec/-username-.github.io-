const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
function setup(){
 const c={islandMonsterFrames:{},islandMonsterTemplates:{},nativeMonsterFiles:new Set(),combatSoundData:{},
  worldX:1,worldY:0,activeCharacterId:'test',gameFlowState:'playing',activeMapId:4,
  movementTime:()=>1000,movementAnimating:()=>true,setInterval(){},stats(){},mp:1000,
  game:{append(){}},document:{createElement:()=>({style:{}})},WorldMaps:{monsterSafe:()=>false},
  CharacterActions:{damage(n){c.damage+=n;}},CombatSound:{monsterAttack(){}},IslandCombat:{clearShot:()=>true},
  PlayerClassStats:{read:()=>({attributes:{},equipmentSets:{},level:1})},job:'騎士',DBGameRules:{rows:()=>[],reduction:()=>0},OwnedInventory:{items:[]},
  NativePotions:{sync(){},cancelHaste:()=>false},ClassBuffs:{silenced:()=>false,slowed:()=>false,invisible:()=>false,active:()=>false,ac:()=>0,mr:()=>0,dodge:()=>0,oilDodgeBonus:()=>0,onHurt:(m,d)=>d},
  IslandMonsters:{playEffect(){},playKi(kind,m,x,y,now,ms){c.calls.push([kind,ms]);}},calls:[],damage:0,
  performance:{now:()=>1000},Image:class{constructor(){this.complete=true;this.naturalWidth=1448;}}};
 c.window=c;vm.createContext(c);
 for(const f of ['sword-palace-arena','sword-emperor-art','sword-emperor','sword-emperor-release','world-boss-list','native-combat-rules','boss-combat','island-npc-ai'])vm.runInContext(read('data/'+f+'.js'),c);
 vm.runInContext('Math.random=()=>0',c);
 return c;
}
test('192 distinct body cells, exact file bounds and 24 original effect cells',()=>{
 const c=setup(),frames=c.islandMonsterFrames[990943],unique=new Set();
 for(let d=0;d<8;d++)for(const action of ['idle','walk','attack','cast','hit','death']){
  const list=frames['d'+d+'/'+action];assert.equal(list.length,4);
  for(const f of list){const [file,x,y,w,h,ms,sx,sy]=f; const img=fs.readFileSync(path.join(root,'assets/native-monsters',file));assert.ok(sx+w<=img.readUInt32BE(16)&&sy+h<=img.readUInt32BE(20));assert.ok(x<0&&y<0&&ms>0&&!f[9]);unique.add([file,sx,sy].join(':'));}
 }
 assert.equal(unique.size,192);
 const cells=new Set(),pen={save(){},restore(){},drawImage(image,x,y,w,h,...dst){assert.ok(dst.every(Number.isFinite));cells.add([image.src,x,y,w,h].join(':'));}};
 for(const s of c.islandMonsterTemplates[990943].skills){
  for(let d=0;d<8;d++)assert.equal(frames['d'+d+'/'+s.clip].reduce((v,f)=>v+f[5],0),s.ms);
  for(let n=0;n<12;n++)c.SwordEmperorSkills.draw(pen,{ki:s.ki,cast:s.ms},s.ms*(n+.5)/12,300,300,400,400,1);
 }
 assert.equal(cells.size,24);
 for(const spec of Object.values(c.SWORD_EMPEROR_ART.effects)){const img=fs.readFileSync(path.join(root,'assets/skill-effects',spec.file));assert.equal(img.readUInt32BE(16),spec.cell*4);assert.equal(img.readUInt32BE(20),spec.cell*3);}
});
test('real NPC AI: health gates, range, exact impact timing, damage, MP and cooldown',()=>{
 const c=setup(),AI=c.IslandNpcAi,B=c.BossCombat,npc=c.islandMonsterTemplates[990943],m={x:0,y:0,homeX:0,homeY:0,hp:npc.hp,heading:4,spawn:{npc,boss:true,arena:{power:1}}};
 AI.playerActive(); AI.reset(m);m.alert=true;
 const steps=[[1,0],[0,1],[-1,0],[0,-1]],update=now=>AI.update(m,now,[m],steps,()=>false);
 const [ultimate,array]=npc.skills;
 assert.equal(AI.pickSkill(m,9,1000,3),undefined);assert.equal(AI.pickSkill(m,8,1000,3),array);
 update(1000);assert.equal(m.windup.skill,array);assert.equal(m.windup.at,2200);assert.equal(m.mp,7960);
 update(2199);assert.equal(c.damage,0);update(2200);assert.ok(c.damage>0);const first=c.damage;
 assert.equal(m.skillUse.get(array.order).ready,9000);assert.equal(AI.pickSkill(m,1,8999,3),undefined);
 m.hp=npc.hp*.6;m.ready=0;assert.equal(AI.pickSkill(m,10,10000,3),ultimate);assert.equal(AI.pickSkill(m,11,10000,3),undefined);
 update(10000);assert.equal(m.windup.skill,ultimate);assert.equal(m.windup.at,12100);update(12099);assert.equal(c.damage,first);update(12100);assert.ok(c.damage>first);
 assert.equal(m.skillUse.get(ultimate.order).ready,28000);assert.equal(m.mp,7870);assert.equal(B.radius(array,m),8);assert.equal(B.radius(ultimate,m),10);
 assert.deepEqual(c.calls,[['emperor-array',2400],['emperor-ultimate',3600]]);
});
test('release protection, data load order and GM entry metadata',()=>{
 const c=setup();assert.ok(!c.WORLD_BOSS_LIST.boss.some(r=>r[0]===990943));
 c.SWORD_EMPEROR_RELEASE.enabled=true;vm.runInContext(read('data/world-boss-list.js'),c);
 assert.deepEqual(Array.from(c.WORLD_BOSS_LIST.boss.find(r=>r[0]===990943)),[990943,'劍帝・軒轅無敵',180,20000000]);
 assert.equal(c.SwordPalaceArena.pending().length,5);
 c.SWORD_EMPEROR_RELEASE.arenaReadyIds=[148338];vm.runInContext(read('data/world-boss-list.js'),c);
 assert.deepEqual(Array.from(c.WORLD_BOSS_LIST.boss.find(r=>r[0]===148338)),[148338,'劍尊・劍寧兒',110,3000000]);
 assert.equal(c.WORLD_BOSS_LIST.boss.some(r=>r[0]===148339),false);
 const html=read('index.html'),gm=read('gm.html');
 assert.ok(html.indexOf('data/duel-bosses.js')<html.indexOf('data/sword-emperor-art.js')&&html.indexOf('data/sword-emperor-art.js')<html.indexOf('data/sword-emperor.js'));
 assert.ok(gm.indexOf('data/sword-emperor-release.js')<gm.indexOf('data/world-boss-list.js'));
});
