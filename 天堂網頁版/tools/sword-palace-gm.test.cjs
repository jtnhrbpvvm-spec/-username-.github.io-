const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const expected=[
 [148338,110,3000000,6000,-150,145],
 [148339,110,3000000,5000,-150,130],
 [148340,120,5000000,5000,-170,120],
 [148341,115,3000000,8000,-170,150],
 [148345,150,10000000,8000,-180,155],
 [990943,180,20000000,8000,-200,160]
];
test('all six GM world-boss entries selectable, exclusive to boss list, and no formal art release',()=>{
 const g={};g.window=g;vm.createContext(g);
 for(const f of ['sword-emperor-release','sword-palace-arena','world-boss-list'])vm.runInContext(read('data/'+f+'.js'),g);
 for(const [id,level,hp,mp,ac,mr]of expected){
  const rows=g.WORLD_BOSS_LIST.boss.filter(row=>row[0]===id);
  assert.equal(rows.length,1);assert.equal(rows[0][2],level);assert.equal(rows[0][3],hp);
  assert.equal(g.WORLD_BOSS_LIST.minion.some(row=>row[0]===id),false);
  const p=g.SwordPalaceArena.profiles[id];assert.deepEqual([p.mp,p.ac,p.mr],[mp,ac,mr]);
  assert.equal(g.SwordPalaceArena.enabled(id),true);assert.equal(g.SwordPalaceArena.verified(id),false);
 }
 assert.equal(g.SwordPalaceArena.pending().length,0);
 const gm=read('gm.html');assert.ok(gm.indexOf('data/sword-emperor-release.js')<gm.indexOf('data/sword-palace-arena.js'));
 assert.ok(gm.indexOf('data/sword-palace-arena.js')<gm.indexOf('data/world-boss-list.js'));
 assert.ok(gm.indexOf('data/world-boss-list.js')<gm.indexOf('data/gm-admin.js'));
 assert.ok(!read('data/gm-admin.js').includes('｜測試素材'),'GM selects canonical NPCs, not test copies');
});
test('all six real templates have actual renderable local body frames for every direction and action',()=>{
 const g={combatSoundData:{}};g.window=g;vm.createContext(g);
 for(const f of ['monster-action-index','island-monster-data','dungeon-monster-data','sword-palace-arena-art','sword-palace-arena','sword-emperor-art','sword-emperor'])vm.runInContext(read('data/'+f+'.js'),g);
 const templates=vm.runInContext('islandMonsterTemplates',g),frames=vm.runInContext('islandMonsterFrames',g),files=vm.runInContext('nativeMonsterFiles',g),dimensions=new Map();
 for(const [id,level,hp,mp,ac,mr]of expected){
  const original=templates[id],npc=g.SwordPalaceArena.apply(id,original),seen=new Set();
  assert.equal(npc.gfx,id);assert.equal(npc.bodyScale,id===148338?1:1.4);assert.deepEqual([npc.level,npc.hp,npc.mp,npc.ac,npc.mr],[level,hp,mp,ac,mr]);
  assert.equal(npc.skills,original.skills);
  for(let d=0;d<8;d++)for(const action of ['idle','walk','attack','cast','hit','death']){
   const list=frames[npc.gfx]['d'+d+'/'+action];assert.ok(list?.length>=4,id+' '+d+' '+action);
   for(const [file,x,y,w,h,ms,sx,sy,atlasWidth]of list){
    assert.ok(files.has(file));assert.ok(x<0&&y<0&&ms>0);
    if(!dimensions.has(file)){
     const png=fs.readFileSync(path.join(root,'assets/native-monsters',file));
     assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
     dimensions.set(file,[png.readUInt32BE(16),png.readUInt32BE(20)]);
    }
    const [width,height]=dimensions.get(file);assert.equal(atlasWidth,width);assert.ok(sx>=0&&sy>=0&&sx+w<=width&&sy+h<=height);
    seen.add([file,sx,sy].join(':'));
   }
  }
  assert.equal(seen.size,id===148338?368:192);
  if(id!==990943)assert.notEqual(original.gfx,id,'original map NPC uses original art');
 }
 const html=read('index.html');
 assert.ok(html.indexOf('data/dungeon-monster-data.js')<html.indexOf('data/sword-palace-arena-art.js'));
 assert.ok(html.indexOf('data/sword-palace-arena-art.js')<html.indexOf('data/arena-battle.js'));
 // The same actual NPC template is now available to all game systems before
 // any map spawner is registered. No separate GM-only dummy template.
 const originals=expected.map(([id])=>templates[id]);
 vm.runInContext(read('data/sword-palace-npcs.js'),g);
 assert.deepEqual(Array.from(g.SwordPalaceNpcIds),expected.map(([id])=>id));
 for(const [i,[id,level,hp,mp,ac,mr]]of expected.entries()){
  const npc=templates[id];
  assert.equal(npc.bodyScale,id===148338?1:1.4);
  assert.deepEqual([npc.gfx,npc.level,npc.hp,npc.mp,npc.ac,npc.mr],[id,level,hp,mp,ac,mr]);
  assert.deepEqual([npc.raw.npcid,npc.raw.gfxid,npc.raw.lvl,npc.raw.hp,npc.raw.mp,npc.raw.ac,npc.raw.mr,npc.raw.tamable],[id,id,level,hp,mp,ac,mr,0]);
  assert.ok(npc.name.startsWith('[BOSS]'));
  assert.equal(npc.skills,originals[i].skills);
 }
 assert.ok(html.indexOf('data/sword-emperor.js')<html.indexOf('data/sword-palace-npcs.js'));
 assert.ok(html.indexOf('data/sword-palace-npcs.js')<html.indexOf('data/sword-palace-maps.js'));
});
