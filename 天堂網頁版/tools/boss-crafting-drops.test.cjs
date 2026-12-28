const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const expected=new Map([
 [231010,[[84076,66666]]],
 [45652,[[84074,66666],[84075,66666]]],[231005,[[84074,66666],[84075,66666]]],
 [45650,[[84073,66666]]],[231004,[[84073,66666]]],
 [91123,[[41352,100000]]],
 [45649,[[49014,66666]]],[45583,[[49014,66666]]],
 [45456,[[81001,66666]]],[45464,[[81001,66666]]]
]);
const materials=new Set([...expected.values()].flat().map(([id])=>id));
const advanced=new Map();
const advancedNormal=new Set();
function advancedDrops(npcs,id,chance,min=1,max=min,normal=false){
 for(const npc of npcs){if(normal)advancedNormal.add(npc);const list=advanced.get(npc)||[];list.push([id,chance,min,max]);advanced.set(npc,list);}
}
const kings=[45844,45863,45676,45648];
advancedDrops(kings,40965,50000);advancedDrops(kings,40966,50000);
advancedDrops([55428,56235,56239,56241,45521,45831,45864,45865,45866,45867,45869,45870,45871,45872,45518],40967,10000,1,1,true);
advancedDrops(kings,40967,1000000,1,3);
[45577,45607,45602,45612,45608,45615,45574,45585].forEach((npc,i)=>advancedDrops([npc],41019+i,100000));
advancedDrops([56372,55084,55091],86011,1000000,3,8,true);
advancedDrops([231009,231010,55119],86011,1000000,30,60);
advancedDrops([56301],350057,100000);advancedDrops([56303],350058,100000);
advancedDrops([55435],350059,100000);advancedDrops([55422],350060,100000);
advancedDrops([45682],350057,300000,1,2);advancedDrops([45682],350060,300000,1,2);
advancedDrops([45681],350058,300000,1,2);advancedDrops([45681],350059,300000,1,2);
advancedDrops([45642],40917,100000);advancedDrops([45643],40918,100000);
advancedDrops([45645],40919,100000);advancedDrops([45644],40920,100000);
const advancedMaterials=new Set([...advanced.values()].flat().map(([id])=>id));

function verifyDrops(expected,normalIds=new Set()){
 const c={console,activeCharacterLevel:80,Math:Object.create(Math),document:{addEventListener(){},head:{append(){}},createElement(){return {style:{},append(){},setAttribute(){}};}},panel(){},setInterval(){},setTimeout(){}};
 c.window=c;c.Math.random=()=>0;vm.createContext(c);
 const get=code=>vm.runInContext(code,c);
 for(const file of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','extra-doll-items.js','daily-items.js','card-pack-data.js','blessed-item-names.js','db-active-settings.js','level10-potion-data.js','awakening.js','weapon-blessing.js','oil-parasol-rules.js','monster-pet-collars.js','transform-cards-data.js','monster-action-index.js','morph-weapon-data.js','death-knight-layer-data.js','death-knight-original-data.js','original-polymorph-extra-data.js','island-monster-data.js','removed-npcs.js','dungeon-monster-data.js','custom-monster-frames.js','extra-transform-cards-data.js','aden-castle-bosses.js','native-npc-dialog-index.js','island-npc-service-data.js','player-skill-data.js','extra-class-skills.js','darkelf-skills.js','elf-skills-6.js','kill-reward-data.js','class-skill-drops.js','removed-items.js','player-progression.js','db-game-rules.js','item-effects.js','native-dungeon-maps.js','christmas-event.js'])vm.runInContext(fs.readFileSync(path.join(root,'data',file),'utf8'),c,{filename:file});
 const spawns=get('islandMonsterSpawns'),frames=get('islandMonsterFrames'),drops=get('killRewardData.drops'),groups=get('islandMonsterGroups'),templates=get('islandMonsterTemplates');
 // Match IslandMonsters.spawnPack: 西瑪 is a member of the 卡士伯 BOSS group.
 const spawned=spawns.flatMap(s=>[s,...(groups[s.group]?.members||[]).filter(([id,count])=>count>0&&templates[id]&&frames[templates[id].gfx]).map(([id])=>({...s,npcId:id,npc:templates[id]}))]);
 for(const [npcId,items] of expected){
  const spawn=spawned.find(s=>s.npcId===npcId&&Boolean(s.boss)!==normalIds.has(npcId)&&s.count>0&&!s.resident&&!s.ally&&!s.bot&&!s.quest&&!s.decoration&&s.npc?.kind==='L1Monster'&&frames[s.npc.gfx]&&([0,4].includes(s.mapId||0)||c.NATIVE_DUNGEON_MAPS[s.mapId]));
  assert.ok(spawn,`monster ${npcId} must appear on an active map`);
  c.activeMapId=spawn.mapId;const mob={spawn,killedAt:Date.parse('2026-12-28T12:00:00+08:00')};
  const info=c.PlayerProgression.dropInfo(mob);
  const loot=c.PlayerProgression.roll(mob,{potionRate:1}).loot;
  for(const [id,chance,min=1,max=min] of items){
   assert.equal(drops[npcId].filter(d=>d.id===id).length,1,`duplicate native drop: ${npcId}/${id}`);
   const entries=info.filter(d=>d.id===id);
   assert.equal(entries.length,1,`missing or duplicate effective drop: ${npcId}/${id}`);
   assert.equal(entries[0].baseChance,chance);
   assert.equal(entries[0].min,min);assert.equal(entries[0].max,max);
   assert.ok(loot.some(d=>d.key===entries[0].key&&d.count===min),`missing rolled material: ${npcId}/${id}`);
  }
 }
}
test('七種製作材料在現役 BOSS 掉落清單及實際擊殺抽取中生效',()=>verifyDrops(expected));
test('20種高階製作材料的怪物來源、機率、數量及抽取生效',()=>{
 assert.equal(advancedMaterials.size,20);
 verifyDrops(advanced,advancedNormal);
});

test('工匠武器卷軸碎片停用：沒有怪物掉落，三種卷軸不在製作清單',()=>{
 const c={console,document:{addEventListener(){},head:{append(){}},createElement(){return {style:{},append(){},setAttribute(){}};}},panel(){},setInterval(){},setTimeout(){}};
 c.window=c;vm.createContext(c);
 for(const file of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','db-active-settings.js','kill-reward-data.js','removed-items.js','db-game-rules.js'])vm.runInContext(fs.readFileSync(path.join(root,'data',file),'utf8'),c);
 const get=code=>vm.runInContext(code,c);
 assert.equal(Object.values(get('killRewardData.drops')).some(list=>list.some(d=>d.id===350125)),false);
 const recipes=get('DBGameRules.craftRecipes()');
 assert(recipes.length>400);
 assert.equal(recipes.some(r=>String(r.materials).split(',').includes('350125')||[44060,44061,44062].includes(r.new_item)),false);
 assert(get("INTERFACE_CATALOG.items.some(i=>i.id===350125)"),'已持有的碎片仍可讀取');
 const horn=get("DBGameRules.rows('etcitem_box').filter(r=>r.box_item_id===41352)");
 assert.equal(horn.some(r=>[44060,44061,44062].includes(r.get_item_id)),false);
 assert.equal(horn.length,15);
 assert(horn.every(r=>r.randomint===980000));
 assert.equal(horn.reduce((sum,r)=>sum+r.random,0),980000,'每次開啟都會有獎勵');
});

test('製作稽核確認七種指定材料都有可取得來源',()=>{
 const report=JSON.parse(execFileSync(process.execPath,[path.join(root,'tools/crafting-material-audit.cjs'),'--json'],{encoding:'utf8'}));
 assert.deepEqual(report.blockedMaterials.filter(m=>materials.has(m.id)),[]);
 const repaired=new Set([168,169,170,215,217,480,853,854,861,862,863,914,916]);
 assert.deepEqual(report.failed.filter(r=>repaired.has(r.recipeId)),[]);
 assert.deepEqual(report.blockedMaterials.filter(m=>advancedMaterials.has(m.id)),[]);
 const advancedRepaired=new Set([...Array.from({length:10},(_,i)=>236+i),247,255,...Array.from({length:10},(_,i)=>283+i),...Array.from({length:7},(_,i)=>954+i)]);
 assert.deepEqual(report.failed.filter(r=>advancedRepaired.has(r.recipeId)),[]);
});
