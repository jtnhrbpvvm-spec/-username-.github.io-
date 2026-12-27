const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const g={islandMonsterFrames:{},islandMonsterTemplates:{},islandMonsterSpawns:[],nativeMonsterFiles:new Set(),NPC_EFFECT_DATA:{},combatSoundData:{10573:{1:[]},2495:{1:[]}}};
g.window=g;vm.createContext(g);for(const f of ['data/duel-bosses-frames.js','data/duel-bosses.js','data/world-boss-list.js'])vm.runInContext(read(f),g);
const bosses=[[990940,'蒼瞳白龍','duel-dragon.webp',{idle:8,walk:4,attack:6,special:14,death:6}],[990941,'紫晶魔導士','duel-mage.webp',{idle:12,walk:8,attack:7,cast:13,death:11}]];
test('八方向動作影格齊全，格數照巨大飛龍與新版巫妖',()=>{
 for(const [id,,sheet,plan] of bosses){assert.ok(g.nativeMonsterFiles.has(sheet));
  for(let d=0;d<8;d++)for(const [clip,count] of Object.entries(plan)){const list=g.islandMonsterFrames[id]['d'+d+'/'+clip];assert.equal(list?.length,count,id+' d'+d+clip);
   for(const f of list){assert.equal(f.length,10);assert.equal(f[0],sheet);assert.ok(f.slice(1,8).every(Number.isFinite)&&f[3]>10&&f[4]>10&&f[5]>0);assert.ok((f[6]+f[3])*f[9][0]<=4097);assert.ok(f[9][0]>1,'高解析繪製要大於 1 倍');}}}
});
test('魔導士畫反的兩個方向用鏡射，其餘直接用原圖',()=>{
 const f=g.islandMonsterFrames;assert.deepEqual([0,1,2,3,4,5,6,7].filter(d=>f[990941]['d'+d+'/idle'][0][9][1]),[0,4]);
 assert.ok([0,1,2,3,4,5,6,7].every(d=>!f[990940]['d'+d+'/idle'][0][9][1]));
 const a=f[990941]['d4/idle'][3],b=f[990941]['d6/idle'][3];assert.equal(a[1],-b[1]-b[3]);assert.equal(a[6],b[6]);
});
test('範本、技能動作、特效與 GM 選單一致',()=>{
 for(const [id,name] of bosses){const n=g.islandMonsterTemplates[id],menu=g.WORLD_BOSS_LIST.boss.find(r=>r[0]===id);
  assert.ok(n.name==='[BOSS] '+name&&menu[1]===name);assert.deepEqual([menu[2],menu[3]],[n.level,n.hp]);assert.ok(g.combatSoundData[id]);
  for(const k of n.skills){if(k.clip)assert.ok(g.islandMonsterFrames[id]['d0/'+k.clip],k.clip);if(k.spell?.gfx>990000)assert.equal(g.NPC_EFFECT_DATA[k.spell.gfx].directions['d0/idle'].length,16);if(k.spell)assert.ok(k.spell.mp<=n.mp);}
  assert.equal(g.islandMonsterSpawns.length,0,'世界 BOSS 專用，沒有野外生怪點');}
});
test('載入順序：在怪物、掉落、特效與音效資料之後',()=>{
 const html=read('index.html'),at=f=>{const i=html.indexOf('src="data/'+f);assert.ok(i>0,f);return i;};
 assert.ok(at('duel-bosses-frames.js')<at('duel-bosses.js?'));for(const f of ['dungeon-monster-data.js','npc-effect-data.js','combat-sound-data.js'])assert.ok(at(f)<at('duel-bosses-frames.js'),f);
});
