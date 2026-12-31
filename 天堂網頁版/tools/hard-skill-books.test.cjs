const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f,'utf8');
test('攻擊被動技能書：不分怪物一律 0.05%，千磯無雙只由四大龍掉落 0.05%',()=>{
 const drops={9:[{id:49104,chance:10000}]},window={},spawns=[[9,'狼人',50],...[45681,45682,45683,45684].map(id=>[id,'[BOSS] 龍',150])].map(([npcId,name,level])=>({npcId,mapId:4,npc:{kind:'L1Monster',name,level}}));
 const data={skills:{183:{circle:23},980051:{circle:31}},books:{49104:{skill:183,min:{龍騎士:15}},980054:{skill:980051,min:{油傘女:50}}}};
 new Function('window','playerSkillData','killRewardData','islandMonsterSpawns','islandMonsterTemplates',read('class-skill-drops.js'))(window,data,{drops},spawns,{});
 for(const id of [40241,40242,49104,49109,49114,49133])for(const chance of [333,2000,150000])assert.equal(window.SkillBookDrops.chance({id,chance}),500);
 assert.equal(window.SkillBookDrops.chance({id:40235,chance:150000}),150000);
 assert.deepEqual(Object.entries(drops).filter(([,l])=>l.some(d=>d.id===980054)).map(([id])=>+id),[45681,45682,45683,45684]);
 for(const id of [45681,45682,45683,45684])assert.deepEqual(drops[id].filter(d=>d.id===980054),[{id:980054,min:1,max:1,chance:500,fixedRate:true}]);
 assert.match(read('player-progression.js'),/SkillBookDrops\?\.chance\(drop\)/);
});
