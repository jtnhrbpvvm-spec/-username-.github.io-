const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'../data',file),'utf8');
function fixture(){
 let now=0;const calls=[],timers=[];
 const c={gameFlowState:'playing',activeCharacterId:'hero',activeMapId:4,worldX:10,worldY:10,
  hp:50,maxHp:100,mp:20,maxMp:100,stats(){},Math:Object.create(Math),movementTime:()=>now,
  setTimeout(fn,delay){timers.push({fn,at:now+delay});},CharacterActions:{dead:false},
  IslandMonsters:{playEffect(gfx){calls.push(gfx);return gfx!==7025;},playWeaponMagic(){calls.push('fallback')},damage(mob,amount){mob.hp-=amount;}},
  ClassBuffs:{mark(mob,id,duration){mob.status={id,duration};}}};
 c.window=c;vm.createContext(c);
 vm.runInContext(read('db-active-settings.js')+`
 const DBGameRules={rows(name){const {columns,rows}=dbActiveSettings[name];return rows.map(row=>Object.fromEntries(columns.map((col,i)=>[col.name,row[i]])));}};
 window.bindings=DBGameRules.rows('weapon_skill_in');
 `,c);
 vm.runInContext(read('player-ability-rules.js'),c);vm.runInContext(read('weapon-magic.js'),c);
 c.Math.random=()=>0;
 const mob={x:11,y:10,hp:1000,mp:100,spawn:{npc:{name:'測試怪',mr:0,ac:-10,undead:0}}},profile={attributes:{str:18,dex:14,int:12,wis:9,cha:8,con:12}};
 const weapon=(id,enchant=0)=>({item:{id},enchant});
 function advance(end){for(;;){timers.sort((a,b)=>a.at-b.at);const next=timers[0];if(!next||next.at>end)break;timers.shift();now=next.at;next.fn();}now=end;}
 return {c,mob,weapon,profile,calls,advance};
}
test('原武器對照表中可用的怪物戰鬥技能都有入口，底比斯每把觸發率依原表與精煉值',()=>{
 const {c,weapon}=fixture();
 const missing=c.bindings.filter(({item_id:id})=>!c.WeaponMagic.descriptions(weapon(id)).length).map(r=>r.item_id).sort((a,b)=>a-b);
 assert.deepEqual(Array.from(missing),[2,58,200002]);
 for(const [id,base] of [[265,4],[266,4],[267,4],[268,1]]){
  assert.equal(c.WeaponMagic.descriptions(weapon(id))[0].chance,base);
  assert.equal(c.WeaponMagic.descriptions(weapon(id,6))[0].chance,base+6);
 }
});
test('惡魔之吻分三段發動，沒有圖格會畫替代特效，換圖後取消剩餘效果',()=>{
 const {c,mob,weapon,profile,calls,advance}=fixture();
 const w=weapon(266,6);
 c.Math.random=()=>.1;assert.equal(c.WeaponMagic.onHit(mob,w,100,profile),0);advance(100);assert.equal(mob.hp,1000);
 c.Math.random=()=>.099;assert.equal(c.WeaponMagic.onHit(mob,w,100,profile),0);
 c.WeaponMagic.onHit(mob,w,100,profile);
 advance(2200);
 assert.equal(mob.hp,820);
 assert.deepEqual(calls,[7025,'fallback',7025,'fallback',7025,'fallback']);
 advance(4000);c.WeaponMagic.onHit(mob,w,100,profile);advance(4100);
 c.activeMapId=70;advance(7000);assert.equal(mob.hp,760);
});
test('原設定的直接魔法、吸血、吸魔與封印各自結算',()=>{
 const {c,mob,weapon,profile}=fixture();
 const cast=id=>c.WeaponMagic.onHit(mob,weapon(id),100,profile);
 assert.equal(cast(263),55);
 assert.equal(cast(12),0);assert.equal(c.hp,51);
 assert.equal(cast(126),0);assert.equal(c.mp,22);assert.equal(mob.mp,98);
 cast(47);assert.deepEqual({...mob.status},{id:64,duration:16000});
 assert.equal(cast(410131),0);mob.spawn.npc.undead=1;assert.equal(cast(410131),mob.hp);
});
