const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const ids=[20039,20048,20093,20225,20226],npcIds=[148338,148339,148340,148341,148345];
function setup(){const c={window:{}};vm.createContext(c);vm.runInContext(read('data/sword-palace-skill-effects.js'),c);return c;}
test('the five original spell gfx IDs match every affected Sword Palace NPC',()=>{
 const c=setup();vm.runInContext(read('data/island-monster-data.js'),c);
 const actual=vm.runInContext('JSON.stringify('+JSON.stringify(npcIds)+'.map(id=>islandMonsterTemplates[id].skills.filter(s=>'+JSON.stringify(ids)+'.includes(s.spell?.gfx)).map(s=>s.spell.gfx)))',c);
 assert.deepEqual(JSON.parse(actual),[ids.slice(0,4),ids.slice(0,4),ids.slice(0,4),ids.slice(0,4),ids.slice(2)]);
 for(const id of ids)assert.ok(c.window.SwordPalaceSkillEffects.duration(id)>800);
 assert.equal(c.window.SwordPalaceSkillEffects.duration(0),0);
});
test('every animation draws finite, changing geometry, and expires or culls without drawing',()=>{
 const {window:{SwordPalaceSkillEffects:fx}}=setup();
 const signatures=[];
 for(const gfx of ids){
  const duration=fx.duration(gfx),out=[];
  const render=(elapsed,x=180,y=210)=>{
   const log=[];let depth=0;
   const p=new Proxy({},{
    get(_,key){return (...args)=>{
     assert.ok(args.filter(v=>typeof v==='number').every(Number.isFinite),String(key));
     if(key==='save')depth++;if(key==='restore')depth--;
     log.push([key,...args]);if(key==='createRadialGradient')return {addColorStop(){}};};},
    set(_,key,value){if(typeof value==='number')assert.ok(Number.isFinite(value));log.push([key,typeof value==='object'?'gradient':value]);return true;}
   });
   const shown=fx.draw(p,{gfx},elapsed,x,y,1,{width:360,height:420},.4);
   assert.equal(depth,0);return {shown,log};
  };
  for(const fraction of [.04,.25,.5,.75,.93]){const {shown,log}=render(duration*fraction);assert.equal(shown,true);assert.ok(log.length>30);assert.ok(log.length<1200);out.push(JSON.stringify(log));}
  assert.equal(new Set(out).size,5);signatures.push(out[2]);
  assert.equal(render(duration).shown,false);assert.equal(render(-1).shown,false);
  assert.deepEqual(render(duration/2,-999).log,[]);
 }
 assert.equal(new Set(signatures).size,5);
});
test('normal/arena skill playback shares the effect route; native frames keep priority',()=>{
 const html=read('index.html'),m=read('data/island-monsters.js');
 assert.ok(html.indexOf('data/sword-palace-skill-effects.js')<html.indexOf('data/island-monsters.js'));
 assert.match(m,/const swordDuration=!played&&window\.SwordPalaceSkillEffects\?\.duration\(gfx\)/);
 assert.match(m,/if\(effect\.swordPalace\)[\s\S]*?const fallback=window\.SwordPalaceSkillEffects;\s*fallback\?\.draw/);
 assert.match(m,/current\.length>=12/);
 assert.match(read('data/arena-battle.js'),/IslandMonsters\.playEffect\(skill\?skill\.gfx\|\|skill\.spell\?\.gfx/);
 assert.match(read('data/island-npc-ai.js'),/IslandMonsters\.playEffect\(skill\.gfx \|\| skill\.spell\?\.gfx/);
});
test('all five supplied atlases map to six cells with the original GIF timing and cache versions',()=>{
 const c=setup();c.NPC_EFFECT_DATA={};c.self={};
 vm.runInContext(read('data/sword-palace-skill-art.js'),c);vm.runInContext(read('asset-versions.js'),c);
 const hash=require('node:crypto').createHash;
 for(const [i,id] of ids.entries()){
  const v=c.NPC_EFFECT_DATA[id],frames=v.directions['d0/idle'];
  assert.equal(v.palaceSource,true);assert.equal(v.attribute,0);assert.equal(frames.length,6);
  assert.deepEqual(Array.from(frames,f=>[f[3],f[4],f[5],f[6],f[7]]),Array.from({length:6},(_,j)=>[384,384,i<2?180:450,j%3*384,Math.floor(j/3)*384]));
  const file='assets/skill-effects/sword-palace-skill-'+id+'-v1.webp',buf=fs.readFileSync(path.join(root,file));
  assert.equal(buf.toString('ascii',8,12),'WEBP');
  assert.equal(c.self.TM_ASSET_VERSIONS[file],hash('sha256').update(buf).digest('hex').slice(0,24));
 }
 const html=read('index.html');
 assert.ok(html.indexOf('data/skill-effect-data.js')<html.indexOf('data/sword-palace-skill-art.js'));
 assert.ok(html.indexOf('data/sword-palace-skill-art.js')<html.indexOf('data/arena-battle.js'));
});
