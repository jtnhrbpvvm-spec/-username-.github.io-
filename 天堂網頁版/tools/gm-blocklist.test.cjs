const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/../data/gm-admin.js','utf8').replaceAll('\r\n','\n');
const node=()=>({textContent:'',value:'',disabled:false,style:{},children:[],addEventListener(k,f){this['on_'+k]=f},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x}});
function setup(rpc){
 const nodes={},fields={value:''},drawer={open:false};
 const c={document:{querySelector:k=>nodes[k]??=node(),createElement:node},token:'t',rpc,
  search:{elements:{namedItem:()=>fields},closest:()=>drawer,requestSubmit(){c.submitted=true}}};
 vm.createContext(c);
 vm.runInContext(src.slice(src.indexOf('const blockedDrawer='),src.indexOf('function showError(')),c);
 nodes['#blocked-players'].open=true;
 return {c,fields,drawer,n:k=>nodes['#'+k],load:()=>nodes['#refresh-blocked-players'].onclick()};
}
const sample={accounts:[{characterId:'a1',reason:'強化值超過 +15',at:'2026-12-01T00:00:00Z',auto:true,characters:[{id:'a0',name:'分身',role:'騎士'},{id:'a1',name:'甲',role:'法師'}]}],
 characters:[{characterId:'b1',reason:'外掛',at:'2026-12-02T00:00:00Z',name:'乙',role:'妖精'},{characterId:'z',reason:'測試',at:'2026-11-01T00:00:00Z',name:null,role:null}]};
test('兩種封鎖合併、新到舊、可搜尋並帶入查詢',async()=>{
 const {c,n,fields,drawer,load}=setup(async name=>name==='tm_gm_removed_characters'?[]:structuredClone(sample));await load();
 const rows=n('blocked-player-list').children;assert.equal(rows.length,3);
 assert.match(rows[0].children[0].textContent,/角色停用/);assert.match(rows[1].children[0].textContent,/帳號封鎖（系統自動）/);
 assert.match(rows[1].children[2].textContent,/甲.*觸發封鎖/);assert.match(rows[2].children[1].textContent,/角色已刪除/);
 assert.equal(rows[2].children.length,3);
 assert.equal(n('blocked-player-count').textContent,'（3）');
 n('blocked-player-filter').value='分身';n('blocked-player-filter').oninput();
 const hit=n('blocked-player-list').children;assert.equal(hit.length,1);assert.match(n('blocked-player-status').textContent,/符合搜尋 1 筆/);
 hit[0].children.at(-1).children[0].onclick();assert.equal(fields.value,'甲');assert(drawer.open&&c.submitted);
});
test('空名單、後台未部署與登出後的遲到回應',async()=>{
 let s=setup(async name=>name==='tm_gm_removed_characters'?[]:{accounts:[],characters:[]});await s.load();assert.match(s.n('blocked-player-status').textContent,/沒有封鎖/);
 s=setup(async()=>{throw Error('Could not find the function public.tm_gm_blocked_players');});await s.load();
 assert.match(s.n('blocked-player-status').textContent,/尚未部署/);assert.equal(s.n('refresh-blocked-players').disabled,false);
 let done;s=setup(()=>new Promise(r=>done=r));const p=s.load();vm.runInContext('resetBlocked()',s.c);done(sample);await p;
 assert.equal(s.n('blocked-player-list').children.length,0);assert.equal(s.n('blocked-player-count').textContent,'');
});
test('系統刪除的角色列在名單並可恢復；後台未部署時其他名單照常',async()=>{
 const calls=[],row={id:'r1',characterId:'q1',name:'丁',role:'戰士',violations:[{key:'armor:340000',enchant:9,rules:[1,2]}],damage:1234567,at:'2026-12-03T00:00:00Z',restoredAt:null};
 let s=setup(async(name,args)=>{calls.push([name,args]);return name==='tm_gm_removed_characters'?[row]:name==='tm_gm_restore_character'?{name:'丁',removedItems:1}:structuredClone(sample);});
 s.c.window={confirm:()=>true};s.c.gearCatalog=new Map([['armor:340000',{name:'六芒星護身符'}]]);await s.load();
 const line=s.n('blocked-player-list').children[0];assert.match(line.children[0].textContent,/角色刪除（系統自動）/);assert.match(line.children[1].textContent,/丁/);assert.match(line.children[2].textContent,/1,234,567/);
 assert.match(line.children[3].textContent,/\+9 六芒星護身符（不能強化卻有強化值、沒有取得方式的裝備）/);assert.match(s.n('blocked-player-status').textContent,/角色刪除 1 筆/);
 await line.children[4].children[0].onclick();assert.equal(JSON.stringify(calls.find(c=>c[0]==='tm_gm_restore_character')[1]),'{"p_id":"r1"}');assert.match(s.n('blocked-player-status').textContent,/已恢復角色「丁」/);
 s=setup(async name=>{if(name==='tm_gm_removed_characters')throw Error('Could not find the function public.tm_gm_removed_characters');return structuredClone(sample);});await s.load();
 assert.equal(s.n('blocked-player-list').children.length,3);
});
test('後台只回傳封鎖中的資料，且需 GM 權限',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite(),u=crypto.randomUUID(),v=crypto.randomUUID();
 try{
  await db.exec(`create role anon;create role authenticated;create table tm_player_rosters(user_id uuid,characters jsonb);
  create table tm_account_trade_restrictions(user_id uuid,character_id text,reason text,operator_id uuid,created_at timestamptz default now());
  create table tm_character_safety(user_id uuid,character_id text,disabled boolean,reason text,updated_at timestamptz default now());
  insert into tm_player_rosters values('${u}','[{"id":"a","name":"甲","role":"法師"},null,{"id":"b","name":"乙","role":"騎士"},null]'),('${v}','[{"id":"c","name":"丙","role":"妖精"},null,null,null]');
  insert into tm_account_trade_restrictions values('${u}','b','超過上限',null);
  insert into tm_character_safety values('${v}','c',true,'外掛'),('${v}','gone',true,'已刪角'),('${u}','a',false,'已解鎖');
  create function tm_require_gm() returns uuid language plpgsql as $$begin raise exception 'TM_GM_REQUIRED';end;$$;`);
  const sql=fs.readFileSync(__dirname+'/supabase/tianmo-gm-blocked-players.sql','utf8');await db.exec(sql);await db.exec(sql);
  const read=async()=>(await db.query('select tm_gm_blocked_players() d')).rows[0].d;
  await assert.rejects(read(),/TM_GM_REQUIRED/);
  await db.exec('create or replace function tm_require_gm() returns uuid language plpgsql as $$begin return null;end;$$;');
  const d=await read();
  assert.equal(d.accounts.length,1);assert.equal(d.accounts[0].auto,true);assert.deepEqual(d.accounts[0].characters.map(c=>c.name),['甲','乙']);
  assert.deepEqual(d.characters.map(c=>[c.characterId,c.name]).sort(),[['c','丙'],['gone',null]]);
  assert(!JSON.stringify(d).includes(u));
  await db.exec('set role anon');await assert.rejects(read(),/permission denied/);await db.exec('reset role');
 }finally{await db.close()}
});
