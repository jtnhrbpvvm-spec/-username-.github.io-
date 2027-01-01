// 需要 @electric-sql/pglite
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8').replaceAll('\r\n','\n'),sql=read('supabase/tianmo-gear-guard.sql'),id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const base={npc:45583,hp:1000000,power:1,minionNpc:45161,minionCount:0,minionHp:50,minutes:10,daily:5,points:0,startsAt:'',endsAt:''};
async function start(){
 const db=new (require('@electric-sql/pglite').PGlite)(),seq={};
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create table auth.sessions(id uuid,user_id uuid,ip inet);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 create function tm_require_gm() returns uuid language plpgsql as $$begin if auth.uid()<>'${id(99)}' then raise exception 'TM_GM_REQUIRED'; end if;return auth.uid();end$$;
 create table tm_player_rosters(user_id uuid primary key,revision bigint default 1,characters jsonb,updated_at timestamptz);create table tm_staff_roles(user_id uuid,role text);
 create function tm_economy_actor(p text) returns uuid language plpgsql as $$begin if not exists(select 1 from public.tm_player_rosters r,jsonb_array_elements(r.characters) c where r.user_id=auth.uid() and c->>'id'=p) then raise exception 'TM_CHARACTER';end if;return auth.uid();end$$;
 create table tm_character_progress(user_id uuid,character_id text,experience bigint,revision bigint,updated_at timestamptz,checkpoint jsonb,primary key(user_id,character_id));create table tm_merc_listings(user_id uuid,character_id text);
 create table tm_merc_points(user_id uuid,character_id text,points bigint not null default 0,primary key(user_id,character_id));insert into auth.users values('${id(99)}');insert into tm_staff_roles values('${id(99)}','gm');
 create table tm_gm_actions(request_id uuid primary key,operator_id uuid not null,kind text not null,payload jsonb not null,result jsonb,created_at timestamptz not null default now());
 create table tm_gm_warehouse_deliveries(request_id uuid not null references tm_gm_actions(request_id),user_id uuid not null references auth.users(id) on delete cascade,item_key text not null,quantity integer not null check(quantity>0),delivered boolean not null default false,primary key(request_id,user_id));
 create table tm_beta_account_assets(user_id uuid primary key,snapshot jsonb,revision bigint not null default 1,updated_at timestamptz);`);
 await db.exec(read('supabase/tianmo-gm-items.sql'));await db.exec(read('supabase/tianmo-gm-inbox.sql'));await db.exec(read('supabase/tianmo-arena.sql'));await db.exec(read('supabase/tianmo-world-boss.sql'));
 const bag=(...g)=>g.map(([key,enchant],i)=>({uid:key+i,key,count:1,slot:null,...(enchant?{enchant}:{})}));
 const add=async(n,a,b=[],warehouse=[])=>{const chars=[{id:'c'+n,name:'甲'+n,role:'騎士',gender:1},null,{id:'d'+n,name:'乙'+n,role:'法師',gender:0},null];
  await db.query('insert into auth.users values($1) on conflict do nothing',[id(n)]);await db.query('insert into tm_player_rosters(user_id,characters) values($1,$2)',[id(n),JSON.stringify(chars)]);
  await db.query('insert into tm_beta_account_assets(user_id,snapshot) values($1,$2)',[id(n),JSON.stringify({characters:{['c'+n]:{inventory:bag(...a),diamonds:7},['d'+n]:{inventory:bag(...b),diamonds:0}},warehouse:bag(...warehouse)})]);
  await db.query("insert into tm_character_progress values($1,$2,5000,3,now(),'{\"x\":1}')",[id(n),'c'+n]);};
 await db.exec(sql);const last=(await db.exec(sql)).at(-1).rows[0];
 const as=(n,ip)=>db.query("select set_config('test.uid',$1,false),set_config('request.headers',$2,false)",[id(n),ip?JSON.stringify({'cf-connecting-ip':ip,'x-forwarded-for':'9.9.9.9'}):'']);
 const one=async(q,a)=>(await db.query(q,a)).rows[0].r;
 const world=async(n,a,ip)=>{await as(n,ip);return one('select tm_world_boss($1,$2) r',['c'+n,a]);};
 const hit=async(n,dmg=100)=>{await as(n);return one('select tm_world_sync($1,$2) r',['c'+n,JSON.stringify({n:seq[n]=(seq[n]||0)+1,s:1,p:{x:33500,y:32738,look:{},pets:[],hp:5,max:9},h:[[1,dmg]]})]);};
 const names=async n=>(await one('select characters r from tm_player_rosters where user_id=$1',[id(n)])).map(c=>c?.name??null);
 await as(99);await one('select tm_gm_world_boss($1,$2,$3) r',['open',await one('select revision r from tm_world_boss'),JSON.stringify(base)]);
 return {db,last,add,as,one,world,hit,names};
}
test('三種異常各自觸發；只刪持有的角色，正常裝備、GM 發送、倉庫、GM 帳號不受影響',async()=>{
 const s=await start(),{db,add,world,hit,names,one}=s;try{
 assert.equal(s.last.status,'TM_GEAR_GUARD_V1');assert.ok(Number(s.last.no_enchant)>900&&Number(s.last.no_source)>1000);
 const maxViolation=await one('select tm_gear_violations($1,$2) r',[JSON.stringify([{uid:'huge',key:'weapon:41',enchant:2147483647}]),id(3)]);
 assert.equal(maxViolation[0].enchant,2147483647);assert.ok(maxViolation[0].rules.includes(3));
 await add(1,[['weapon:7',0],['armor:340000',9]]);          // 六芒星護身符：不能強化
 await add(2,[['weapon:41',9]],[['weapon:954',0]]);           // 潘朵拉魔杖(31天)：沒有取得方式，在另一角色
 await add(3,[['weapon:41',16]]);
 await add(4,[['weapon:41',15],['armor:21230',9],['weapon:115',0],['weapon:903',0],['weapon:269',0],['armor:20028',0],['weapon:410213',10],['armor:404179',0],['armor:404196',0],['armor:404189',0],['armor:404200',0],['armor:70223',0],['armor:70237',0],['armor:70238',0]],[['weapon:999999',12]],[['armor:340000',9]]);
 await add(6,[['armor:70238',1]]);await add(5,[['weapon:193',0],['armor:20374',9]]);await add(99,[['armor:340000',9]]);
 await db.exec(`insert into tm_gm_actions values('${id(700)}','${id(99)}','gift','{}');insert into tm_gm_warehouse_deliveries(request_id,user_id,item_key,quantity,enchant) values('${id(700)}','${id(4)}','weapon:193',1,0),('${id(700)}','${id(5)}','armor:20374',1,9)`);
 for(const n of [1,2,3,4,5,6,99]){await world(n,'enter');await hit(n);}
 assert.deepEqual(await names(1),[null,null,'乙1',null]);assert.deepEqual(await names(2),['甲2',null,null,null]);assert.deepEqual(await names(3),[null,null,'乙3',null]);
 assert.deepEqual(await names(6),[null,null,'乙6',null]);for(const n of [4,5,99])assert.deepEqual(await names(n),['甲'+n,null,'乙'+n,null]);
 const rows=(await db.query('select character_id c,violations v from tm_removed_characters order by 1')).rows;
 assert.deepEqual(rows.map(r=>[r.c,r.v[0].rules.at(-1)]),[['c1',2],['c3',3],['c6',1],['d2',2]]);assert.deepEqual(rows[0].v[0].rules,[1,2]);
 const snap=await one('select snapshot r from tm_beta_account_assets where user_id=$1',[id(1)]);assert.deepEqual(Object.keys(snap.characters),['d1']);
 assert.equal((await db.query('select count(*)::int n from tm_character_progress where user_id=$1',[id(1)])).rows[0].n,0);
 await assert.rejects(hit(1),/TM_ARENA_GONE/);await assert.rejects(world(1,'status'),/TM_CHARACTER/);assert.equal((await hit(4)).phase,'fight');
 await s.as(1);assert.deepEqual(await one('select tm_my_removed_characters() r'),[{id:'c1',name:'甲1'}]);
 }finally{await db.close();}
});
test('個別排除只對該帳號的該裝備有效',async()=>{
 const s=await start(),{db,add,world,hit,names}=s;try{
 await add(1,[['armor:402021',0]]);await add(2,[['armor:402021',0]]);await add(3,[['armor:402021',0]],[['armor:340000',9]]);
 await db.query("insert into tm_gear_exemptions(user_id,item_key) values($1,'armor:402021'),($2,'armor:402021')",[id(1),id(3)]);
 for(const n of [1,2,3]){await world(n,'enter');await hit(n);}
 assert.equal((await names(1))[0],'甲1');assert.equal((await names(2))[0],null);assert.deepEqual(await names(3),['甲3',null,null,null]);
 }finally{await db.close();}
});
test('沒打 BOSS 不檢查；60 秒內不重查；舊存檔不能把角色登記回來',async()=>{
 const s=await start(),{db,add,world,hit,names}=s;try{
 await add(1,[['weapon:7',0]]);await world(1,'enter');await hit(1);assert.equal((await names(1))[0],'甲1');
 await db.query(`update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,c1,inventory}','[{"uid":"x","key":"weapon:7","enchant":99}]') where user_id=$1`,[id(1)]);
 await hit(1);assert.equal((await names(1))[0],'甲1');await db.exec("update tm_gear_checks set checked_at=now()-interval '61 seconds'");await hit(1);assert.equal((await names(1))[0],null);
 await assert.rejects(db.query(`update tm_player_rosters set characters='[{"id":"c1","name":"甲1"},null,null,null]' where user_id=$1`,[id(1)]),/TM_CONFLICT/);
 await db.query(`update tm_player_rosters set characters='[{"id":"new","name":"新"},null,null,null]' where user_id=$1`,[id(1)]);
 }finally{await db.close();}
});
test('GM 恢復：放回空欄、去掉異常裝備、限 GM、不能重複',async()=>{
 const s=await start(),{db,add,world,hit,names,one,as}=s;try{
 await add(1,[['weapon:41',5],['armor:340000',9]]);await world(1,'enter');await hit(1);
 await as(1);await assert.rejects(one('select tm_gm_removed_characters() r'),/TM_GM_REQUIRED/);await as(99);
 const list=await one('select tm_gm_removed_characters() r');assert.equal(list.length,1);assert.equal(list[0].damage,100);assert.deepEqual(list[0].violations,[{key:'armor:340000',enchant:9,rules:[1,2]}]);
 await assert.rejects(one('select tm_gm_restore_character($1) r',[id(5)]),/TM_RESTORE_GONE/);
 const r=await one('select tm_gm_restore_character($1) r',[list[0].id]);assert.deepEqual(r,{name:'甲1',removedItems:1});
 assert.deepEqual(await names(1),['甲1',null,'乙1',null]);
 const c=(await one('select snapshot r from tm_beta_account_assets where user_id=$1',[id(1)])).characters.c1;assert.deepEqual(c.inventory.map(i=>[i.key,i.enchant]),[['weapon:41',5]]);assert.equal(c.diamonds,7);
 assert.deepEqual((await db.query('select experience::int e,checkpoint c from tm_character_progress where character_id=$1',['c1'])).rows[0],{e:5000,c:{x:1}});
 await assert.rejects(one('select tm_gm_restore_character($1) r',[list[0].id]),/TM_RESTORE_GONE/);
 await db.exec("update tm_gear_checks set checked_at='2020-01-01'");await world(1,'enter');await hit(1);assert.equal((await names(1))[0],'甲1');
 await db.exec('set role authenticated');for(const q of ['select * from tm_removed_characters','select * from tm_gear_rules',`select tm_remove_illegal_characters('${id(1)}',1)`])await assert.rejects(db.query(q),/permission denied/);await db.exec('reset role');
 }finally{await db.close();}
});
test('同 IP 同時最多 2 個帳號；離場或斷線後可遞補；查不到 IP 不擋，偽造標頭無效',async()=>{
 const s=await start(),{db,add,world}=s;try{
 for(let n=1;n<=8;n++)await add(n,[]);
 await world(1,'enter','1.2.3.4');await world(2,'enter','1.2.3.4');await world(2,'enter','1.2.3.4');await assert.rejects(world(3,'enter','1.2.3.4'),/TM_WORLD_IP/);
 assert.equal((await world(3,'enter','1.2.3.5')).room.seat,2);await world(1,'leave','1.2.3.4');assert.ok((await world(4,'enter','1.2.3.4')).room);await assert.rejects(world(1,'enter','1.2.3.4'),/TM_WORLD_IP/);
 await db.exec(`update tm_world_fighters set seen=now()-interval '61 seconds' where user_id='${id(4)}'`);assert.ok((await world(1,'enter','1.2.3.4')).room);
 for(const n of [5,6,7])assert.ok((await world(n,'enter')).room);
 }finally{await db.close();}
});
test('清單不含目前掉落、商店、任務與新手裝備；玩家端與 GM 頁已接上',()=>{
 const c={panel(){},document:{addEventListener(){}},console};c.window=c;vm.createContext(c);
 for(const f of ['native-npc-dialog-data','kill-reward-data','level-quest-data'])vm.runInContext(read('../data/'+f+'.js'),c);
 const listed=new Map([...sql.match(/\$list\$([^$]*)\$list\$/)[1].matchAll(/([wa])(\d+)([!?]?)/g)].map(m=>[(m[1]==='w'?'weapon:':'armor:')+m[2],m[3]]));
 const none=[...listed].filter(([,f])=>f).map(([k])=>Number(k.split(':')[1])),live=new Set();
 for(const l of Object.values(vm.runInContext('NATIVE_NPC_DIALOGS.shops',c)))for(const r of l)live.add(r[0]);for(const q of vm.runInContext('LEVEL_QUESTS',c)){for(const [n]of q.reward||[])live.add(n);for(const t of q.targets||[])live.add(t.item);}
 const removed=new Set(read('../data/removed-items.js').match(/REMOVED_ITEM_IDS=new Set\(\[([\d,]+)\]/)[1].split(',').map(Number));for(const n of removed)live.delete(n);
 assert.ok(live.size>500);assert.deepEqual(none.filter(n=>live.has(n)),[]);assert.equal(listed.has('armor:21230'),false);
 assert.match(read('../data/colosseum.js'),/TM_WORLD_IP:'同一個網路/);assert.match(read('../data/cloud-account.js'),/error\?\.message==='TM_CHARACTER'\)await dropRemoved/);
});
