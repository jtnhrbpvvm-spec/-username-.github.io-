const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(__dirname+'/../'+p,'utf8').replaceAll('\r','');
const base={str:18,dex:12,con:15,int:10,wis:10,cha:10};
function game(){
 const c={gameFlowState:'playing',activeCharacterId:'a',activeCharacterLevel:90,GameEntry:{saveActive:()=>true},initialPlayerAttributes:{...base},playerAttributes:{...base},activeStatAllocations:[],activeElixirStats:[]};
 c.window=c;vm.createContext(c);vm.runInContext(read('data/'+fs.readdirSync(__dirname+'/../data').find(f=>f.endsWith('.js')&&/playerGrowthData ?=/.test(read('data/'+f)))),c);
 vm.runInContext(read('data/player-growth.js'),c);return c;
}
const drink=(c,key,n)=>{for(let i=0;i<n;i++){c.activeElixirStats.push({key,level:60});c.playerAttributes[key]++;}};
const points=(key,n,level=60)=>Array.from({length:n},()=>({key,level}));
test('配點到 35 為止，先喝或後喝萬能藥都能到 45',()=>{
 for(const first of [true,false]){
  const c=game(),G=c.PlayerGrowth;
  if(first)drink(c,'str',10);
  let n=0;while(G.allocate('str'))n++;
  assert.equal(n,17);assert.equal(G.canAllocate('str'),false);assert.equal(G.canAllocate('dex'),true);
  if(!first){assert.equal(c.playerAttributes.str,35);drink(c,'str',10);}
  assert.equal(c.playerAttributes.str,45);assert.equal(c.playerAttributes.str>=G.statLimit,true);
  assert.equal(G.allocations(c.activeStatAllocations,90,base).length,17);
 }
});
test('伺服器與遊戲的配點、萬能藥及 HP／MP 規則一致',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)(),c=game(),G=c.PlayerGrowth;
 try{
  const fn=(file,name)=>{const s=read('tools/supabase/'+file),a=s.indexOf('create or replace function public.'+name+'('),b=s.indexOf('$$;',a);return s.slice(a,b+3);};
  await db.exec('create function tm_level_for_experience(bigint) returns integer language sql immutable as $$select $1::int$$;');
  await db.exec(fn('tianmo-character-vitals.sql','tm_base_growth_rules'));
  await db.exec(fn('tianmo-character-vitals.sql','tm_growth_roll'));
  const rule=fn('tianmo-online-vitals.sql','tm_character_vital_rules');
  const old=rule.replace("-(select count(*) from jsonb_array_elements(elixirs) e where e->>'key'=k)>=35",'>=35');assert.notEqual(old,rule);
  const run=async(level,state)=>(await db.query('select tm_character_vital_rules($1,$2,$3) x',[JSON.stringify({id:'hero-1',role:'騎士',stats:base}),level,JSON.stringify(state)])).rows[0].x;
  const full={vitalGrowth:null,statAllocations:points('str',17),elixirStats:points('str',10)};
  await db.exec(old);assert.equal((await run(90,full)).attributes.str,35);
  const patch=read('tools/supabase/tianmo-stat-cap45.sql');await db.exec(patch);await db.exec(patch);
  const result=await run(90,full);assert.equal(result.attributes.str,45);assert.equal(result.statAllocations.length,17);
  let seed=7;const rand=n=>(seed=(seed*1103515245+12345)%2147483648)%n,keys=Object.keys(base);
  for(const definition of [null,rule]){
   if(definition)await db.exec(definition);
   for(let i=0;i<150;i++){
    const level=51+rand(50),focus=keys[rand(6)],pick=()=>rand(3)?focus:keys[rand(6)];
    const state={vitalGrowth:null,statAllocations:Array.from({length:rand(51)},()=>({key:pick(),level:50+rand(level-49)})),elixirStats:Array.from({length:rand(13)},()=>({key:pick(),level:5+rand(level-4)}))};
    const server=await run(level,state),elixirs=G.elixirs(state.elixirStats,level),allocations=G.allocations(state.statAllocations.map(p=>({...p})),level,base);
    assert.deepEqual(server.statAllocations.map(p=>[p.key,p.level]),Array.from(allocations,p=>[p.key,p.level]));
    assert.deepEqual(server.attributes,{...G.attributesWithPoints(base,[...allocations,...elixirs])});
    assert.ok(Object.values(server.attributes).every(v=>v<=45));
    const config=await db.query("select tm_base_growth_rules('騎士') x"),r=config.rows[0].x;
    const grown=G.fromCharacter({id:'hero-1',role:'騎士',stats:base,...state,vitalGrowth:null},{hp:r.hp,mp:r.initialMp[base.wis]},level);
    assert.deepEqual([server.vitalGrowth.maxHp,server.vitalGrowth.maxMp],[grown.maxHp,grown.maxMp]);
    assert.ok(server.legalMaxHp>=grown.maxHp&&server.legalMaxMp>=grown.maxMp);
   }
  }
 }finally{await db.close();}
});
