const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(__dirname+'/../'+p,'utf8').replaceAll('\r','');
const base={str:18,dex:12,con:15,int:10,wis:10,cha:10},keys=Object.keys(base);
function growth(level,rule){
 const c={gameFlowState:'playing',activeCharacterId:'hero-1',activeCharacterLevel:level,job:'騎士',initialPlayerAttributes:{...base},playerAttributes:{...base},activeStatAllocations:[],activeElixirStats:[],CreationRules:{vitals:()=>rule}};
 c.window=c;vm.createContext(c);vm.runInContext(read('data/'+fs.readdirSync(__dirname+'/../data').find(f=>f.endsWith('.js')&&/playerGrowthData ?=/.test(read('data/'+f)))),c);
 vm.runInContext(read('data/player-growth.js'),c);return c;
}
const counts=o=>({str:0,dex:0,con:0,int:0,wis:0,cha:0,...o});
test('重新配點必須剛好用完點數，且不超過 35／萬能藥瓶數',()=>{
 const c=growth(70,{hp:16,mp:1}),G=c.PlayerGrowth;c.activeElixirStats=[{key:'cha',level:40},{key:'str',level:20}];
 assert.equal(G.plan(counts({con:19}),counts({str:2})),null);
 assert.equal(G.plan(counts({str:18,con:2}),counts({str:2})),null);
 assert.equal(G.plan(counts({con:20}),counts({str:1})),null);
 assert.equal(G.plan(counts({con:21,str:-1}),counts({str:2})),null);
 const p=G.plan(counts({con:17,str:3}),counts({str:2}));
 assert.equal(p.statAllocations.length,20);assert.deepEqual(Array.from(p.elixirStats,e=>e.level),[20,40]);
 assert.ok(p.statAllocations.slice(0,17).every((e,i)=>e.key==='con'&&e.level===51+i));
});
test('重配結果與正式伺服器的屬性、HP／MP 規則一致',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)();
 try{
  const fn=(file,name)=>{const s=read('tools/supabase/'+file),a=s.indexOf('create or replace function public.'+name+'('),b=s.indexOf('$$;',a);return s.slice(a,b+3);};
  await db.exec('create function tm_level_for_experience(bigint) returns integer language sql immutable as $$select $1::int$$;');
  for(const [f,n] of [['tianmo-character-vitals.sql','tm_base_growth_rules'],['tianmo-character-vitals.sql','tm_growth_roll'],['tianmo-online-vitals.sql','tm_character_vital_rules']])await db.exec(fn(f,n));
  const r=(await db.query("select tm_base_growth_rules('騎士') x")).rows[0].x,rule={hp:r.hp,mp:r.initialMp[base.wis]};
  let seed=11;const rand=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
  const spread=(n,cap)=>{const o=counts(),focus=keys[rand(6)];while(n){const k=rand(3)?focus:keys[rand(6)];if(cap&&base[k]+o[k]>=35){const f=keys.find(x=>base[x]+o[x]<35);o[f]++;}else o[k]++;n--;}return o;};
  for(let i=0;i<200;i++){
   const level=51+rand(50),c=growth(level,rule),G=c.PlayerGrowth;
   c.activeElixirStats=Array.from({length:rand(11)},()=>({key:keys[rand(6)],level:5+rand(level-4)}));
   for(let pass=0;pass<2;pass++){ // 第二次以第一次的結果再重配
    const points=G.plan(spread(level-50,true),spread(c.activeElixirStats.length)),grown=G.rebuild(points);
    const state={...points,vitalGrowth:c.activeVitalGrowth??null};
    const server=(await db.query('select tm_character_vital_rules($1,$2,$3) x',[JSON.stringify({id:'hero-1',role:'騎士',stats:base}),level,JSON.stringify(state)])).rows[0].x;
    assert.deepEqual(server.statAllocations.map(p=>[p.key,p.level]),Array.from(points.statAllocations,p=>[p.key,p.level]));
    assert.deepEqual(server.elixirStats.map(p=>[p.key,p.level]),Array.from(points.elixirStats,p=>[p.key,p.level]));
    assert.deepEqual(server.attributes,{...G.attributesWithPoints(base,[...points.statAllocations,...points.elixirStats])});
    assert.deepEqual([server.vitalGrowth.maxHp,server.vitalGrowth.maxMp],[grown.maxHp,grown.maxMp]);
    assert.ok(server.legalMaxHp>=grown.maxHp&&server.legalMaxMp>=grown.maxMp);
    c.activeStatAllocations=points.statAllocations;c.activeElixirStats=points.elixirStats;c.activeVitalGrowth=grown;
   }
  }
 }finally{await db.close();}
});
test('鑽石商店販售回憶蠟燭 500 鑽，露露不再固定站在村莊',()=>{
 const p=require('../data/diamond-shop-data.js').find(x=>x.itemId===49142);
 assert.deepEqual({...p},{itemId:49142,count:1,cost:500});
 assert.match(read('data/removed-npcs.js'),/71264\]\)/);
 const html=read('index.html');assert.ok(html.indexOf('data/navigation-connectivity.js')<html.indexOf('data/memory-reset.js'));
});
