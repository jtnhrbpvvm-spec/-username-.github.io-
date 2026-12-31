// 需要 @electric-sql/pglite
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/supabase/'+f,'utf8'),id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
async function start(){
 const db=new (require('@electric-sql/pglite').PGlite)(),seq={};
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 create function tm_economy_actor(text) returns uuid language sql as $$select auth.uid()$$;
 create function tm_require_gm() returns uuid language plpgsql as $$begin if auth.uid()<>'${id(99)}' then raise exception 'TM_GM_REQUIRED'; end if;return auth.uid();end$$;
 create table tm_player_rosters(user_id uuid,characters jsonb);
 create table tm_merc_points(user_id uuid,character_id text,points bigint not null default 0,primary key(user_id,character_id));insert into auth.users values('${id(99)}');
 create table tm_gm_actions(request_id uuid primary key,operator_id uuid not null,kind text not null,payload jsonb not null,result jsonb,created_at timestamptz not null default now());
 create table tm_gm_warehouse_deliveries(request_id uuid not null references tm_gm_actions(request_id),user_id uuid not null references auth.users(id) on delete cascade,item_key text not null,quantity integer not null check(quantity>0),delivered boolean not null default false,primary key(request_id,user_id));
 create table tm_beta_account_assets(user_id uuid primary key,snapshot jsonb,revision bigint not null default 1,updated_at timestamptz);`);
 await db.exec(read('tianmo-gm-items.sql'));await db.exec(read('tianmo-gm-inbox.sql'));
 for(let i=1;i<=22;i++)await db.exec(`insert into auth.users values('${id(i)}');insert into tm_player_rosters values('${id(i)}','[{"id":"c${i}","name":"P${i}","role":"騎士","gender":1}]')`);
 await db.exec(read('tianmo-arena.sql'));await db.exec(read('tianmo-world-boss.sql'));const last=(await db.exec(read('tianmo-world-boss.sql'))).at(-1).rows[0];
 const as=n=>db.exec(`set test.uid='${id(n)}'`),one=async(q,a)=>(await db.query(q,a)).rows[0].r;
 const gm=async(action,s,rev,n=99)=>{await as(n);const cur=rev??(await one('select revision r from tm_world_boss'));return one('select tm_gm_world_boss($1,$2,$3) r',[action,cur,s?JSON.stringify(s):null]);};
 const world=async(n,a)=>{await as(n);return one('select tm_world_boss($1,$2) r',['c'+n,a]);};
 const raw=async(n,d)=>{await as(n);return one('select tm_world_sync($1,$2) r',['c'+n,JSON.stringify(d)]);};
 const sync=(n,{p,...more}={})=>raw(n,{n:seq[n]=(seq[n]||0)+1,s:1,p:{x:33500,y:32738,look:{},pets:[],hp:5,max:9,...p},...more});
 const flush=()=>db.exec("update tm_world_rooms set pool_at=now()-interval '2 seconds'");
 return {db,last,as,one,gm,world,raw,sync,flush,seq};
}
const base={npc:45583,hp:1000,power:1.5,minionNpc:45161,minionCount:3,minionHp:50,minutes:10,daily:1,points:50,startsAt:'',endsAt:''};
test('GM 設定：權限、範圍、版本衝突、開放、排程與關閉',async()=>{
 const s=await start(),{gm,world,db}=s;try{
 assert.equal(s.last.signed_in,true);assert.equal(s.last.anonymous,false);
 await assert.rejects(gm('open',base,0,1),/TM_GM_REQUIRED/);assert.equal((await world(1,'status')).state,'none');await assert.rejects(world(1,'enter'),/TM_WORLD_CLOSED/);
 for(const bad of [{hp:0},{hp:1.5},{hp:null},{power:0},{power:21},{minionCount:41},{minionNpc:0},{minutes:1441},{minutes:0},{minutes:90.5},{daily:0},{points:-1},{points:10001},{npc:'x'}])await assert.rejects(gm('save',{...base,...bad}),/TM_FORMAT/,JSON.stringify(bad));
 await assert.rejects(gm('open',{...base,endsAt:new Date(Date.now()-1e6).toISOString()}),/TM_WORLD_TIME/);
 let r=await gm('save',base);assert.equal(r.state,'none');assert.equal(r.settings.power,1.5);await assert.rejects(gm('save',base,r.revision-1),/TM_WORLD_CONFLICT/);await assert.rejects(gm('close'),/TM_WORLD_IDLE/);
 r=await gm('open',{...base,startsAt:new Date(Date.now()+36e5).toISOString()});assert.equal(r.state,'soon');r=await world(1,'status');assert.ok(r.startsIn>35e5);await assert.rejects(world(1,'enter'),/TM_WORLD_CLOSED/);
 await assert.rejects(gm('open',base),/TM_WORLD_ACTIVE/);await db.exec("update tm_world_boss set starts_at=now()-interval '1 second'");assert.equal((await world(1,'status')).state,'open');
 // 進行中改設定，不影響這一場
 r=await gm('save',{...base,hp:77777});assert.equal(r.max,1000);assert.equal(r.live.hp,1000);
 r=await gm('close');assert.equal(r.state,'ended');assert.equal((await db.query('select count(*)::int n from tm_merc_points')).rows[0].n,0);
 r=await gm('open',base);await db.exec("update tm_world_boss set ends_at=now()-interval '1 second'");assert.equal((await world(1,'status')).state,'ended');
 }finally{await db.close();}
});
test('開場提醒：有勾選且尚未開始才回傳，開始或關閉後收回',async()=>{
 const s=await start(),{gm,db,as,one}=s,note=async n=>{await as(n);return one('select tm_world_notice() r');},at=ms=>new Date(Date.now()+ms).toISOString();try{
 assert.equal(await note(1),null);await assert.rejects(gm('save',{...base,notify:'yes'}),/TM_FORMAT/);
 let r=await gm('open',{...base,startsAt:at(36e5)});assert.equal(r.settings.notify,false,'舊頁面沒有這個欄位時視為不提醒');assert.equal(await note(1),null);await gm('close');
 r=await gm('open',{...base,notify:true,startsAt:at(36e5)});assert.equal(r.settings.notify,true);
 const n=await note(1);assert.equal(n.npc,base.npc);assert.ok(n.startsIn>35e5&&n.startsIn<=36e5);assert.equal(n.round,(await db.query('select round from tm_world_boss')).rows[0].round);assert.deepEqual(Object.keys(n).sort(),['npc','round','startsIn']);
 await gm('save',{...base,notify:false});assert.ok(await note(2),'改設定不影響已排定的場次');
 await db.exec("update tm_world_boss set starts_at=now()-interval '1 second'");assert.equal(await note(1),null);await gm('close');assert.equal(await note(1),null);
 const p=(await db.query("select has_function_privilege('anon','tm_world_notice()','execute') a,has_function_privilege('authenticated','tm_world_notice()','execute') b")).rows[0];assert.deepEqual([p.a,p.b],[false,true]);
 }finally{await db.close();}
});
test('連續 BOSS：30 秒後出下一隻，傷害累計，全部擊敗才發獎一次',async()=>{
 const s=await start(),{gm,world,sync,flush,db,seq}=s,next=[{npc:990940,hp:500,power:2},{npc:990941,hp:300,power:3}],due=()=>db.exec("update tm_world_boss set next_at=now()-interval '1 second' where next_at is not null"),boss=r=>r.mobs.find(m=>m[0]===1),pts=async()=>(await db.query('select coalesce(sum(points),0)::int p from tm_merc_points')).rows[0].p;try{
 for(const bad of [{},[1],[{npc:1,hp:0,power:1}],[{npc:1,hp:1.5,power:1}],[{npc:1,hp:1,power:21}],[{npc:1,hp:1}],Array(10).fill(next[0])])await assert.rejects(gm('save',{...base,next:bad}),/TM_FORMAT/,JSON.stringify(bad));
 let r=await gm('save',{...base,next:[]});assert.equal('next'in r.settings,false,'沒有接續時不寫入，舊頁面照常讀取');
 r=await gm('open',{...base,next});assert.deepEqual(r.settings.next,next);assert.deepEqual(r.wave,{no:1,total:3,next:null,list:[45583,990940,990941]});
 for(const n of [1,2])await world(n,'enter');for(let n=3;n<=21;n++)await world(n,'enter');r=await sync(1);await sync(2);const other=21;await sync(other);assert.equal(r.power,1.5);assert.equal((await sync(other)).players.length,1,'21 號在另一個空間');
 // 第 1 隻死亡：不結束、不發獎，兩個空間都進入倒數
 await sync(2,{h:[[1,400]]});r=await sync(1,{h:[[1,700]]});assert.equal(r.phase,'fight');assert.equal(boss(r)[2],0);assert.ok(r.wave.next>29000&&r.wave.next<=30000);assert.equal(r.alive.includes(1),false);assert.equal(await pts(),0);
 await flush();r=await sync(other,{h:[[1,50]]});assert.equal(r.phase,'fight');assert.equal(r.wave.no,1);assert.equal(r.alive.includes(1),false);
 r=await world(1,'status');assert.equal(r.state,'open');assert.equal(r.wave.no,1);assert.ok(r.wave.next>0);
 // 倒數中打不到、也可以進場
 await flush();const total=(await sync(1,{h:[[1,99]]})).players.find(p=>p.me).damage;assert.equal(total,700);await world(22,'enter');r=await sync(22);assert.equal(r.alive.includes(1),false);assert.equal(r.phase,'fight');
 // 時間到：換第 2 隻，換場同一次請求的舊傷害不算
 await due();r=await sync(1,{h:[[1,200]]});assert.equal(r.wave.no,2);assert.equal(r.wave.next,null);assert.equal(r.power,2);assert.deepEqual(boss(r).slice(0,4),[1,990940,500,500]);assert.equal(r.players.find(p=>p.me).damage,700);
 r=await sync(other,{r:1});assert.deepEqual(boss(r).slice(0,4),[1,990940,500,500]);r=await sync(1,{h:[[1,200]]});assert.equal(r.players.find(p=>p.me).damage,900);await flush();await sync(1);await flush();assert.equal(boss(await sync(other))[2],300);
 // 第 2 隻死亡後沒有人在場：查詢狀態也會換下一隻
 await flush();r=await sync(other,{h:[[1,300]]});assert.ok(r.wave.next>0);await due();r=await world(5,'status');assert.equal(r.wave.no,3);assert.equal(r.npc,990941);assert.equal(r.hp,300);
 // GM 看得到目前第幾隻；最後一隻死亡才結束並發獎一次
 r=await gm('read');assert.equal(r.wave.no,3);assert.equal(r.state,'open');await sync(1);await flush();r=await sync(1,{h:[[1,300]]});assert.equal(r.phase,'end');assert.equal(r.reason,'killed');assert.equal(r.wave.no,3);assert.equal(r.paid,50);
 r=(await db.query('select user_id,damage::int d,place from tm_world_damage where damage>0 order by place')).rows;assert.deepEqual(r.map(x=>[Number(x.user_id.slice(-2)),x.d]),[[1,1200],[2,400],[21,300]]);
 const paid=await pts();assert.equal(paid,150);for(const n of [2,other]){await flush();assert.equal((await sync(n)).reason,'killed');}assert.equal(await pts(),paid);
 // 下一場從第 1 隻重新開始；倒數中關閉不再出下一隻
 r=await gm('open',{...base,daily:5,next});assert.equal(r.wave.no,1);assert.equal(r.hp,1000);await world(1,'enter');await sync(1);r=await sync(1,{h:[[1,1000]]});if(r.wave.next==null){await flush();r=await sync(1);}assert.ok(r.wave.next>0);await gm('close');await due();await flush();r=await sync(1);assert.equal(r.reason,'closed');assert.equal(r.wave.no,1);assert.equal(await pts(),paid);
 }finally{await db.close();}
});
test('單人進場、20 人一個空間、全服共用血量、只發一次獎品',async()=>{
 const s=await start(),{gm,world,sync,raw,flush,db,seq}=s;try{
 await gm('open',base);let r;const rooms=[];
 const order=[...Array(10)].map((_,i)=>i+1).concat([...Array(10)].map((_,i)=>i+13),11,12);for(const n of order){r=await world(n,'enter');rooms.push(r.room);}
 assert.equal(new Set(rooms.slice(0,20).map(x=>x.id)).size,1);assert.deepEqual(rooms.slice(0,20).map(x=>x.seat).sort((a,b)=>a-b),[...Array(20).keys()]);assert.notEqual(rooms[20].id,rooms[0].id);assert.equal(rooms[21].id,rooms[20].id);
 assert.equal(r.daily.used,0,'第一次同步才扣');
 r=await sync(1);assert.equal(r.phase,'fight');assert.equal(r.mobs.length,4);assert.equal(r.mobs[0][1],45583);assert.equal(r.mobs[0][3],1000);assert.equal(r.power,1.5);assert.equal(r.players.length,20);assert.ok(r.left>59e4);assert.equal(JSON.stringify(r).includes(id(1)),false);assert.equal(r.mobs[0][7]!=null,true);
 assert.equal((await world(1,'status')).daily.used,1);
 // 同空間立即看到；另一空間在合併後看到
 await sync(1,{h:[[1,200]]});r=await sync(2);assert.equal(r.mobs[0][2],800);await flush();await sync(1);await flush();r=await sync(11);assert.equal(r.mobs[0][2],800);
 r=await raw(1,{n:seq[1]-1,s:1,p:{x:1,y:1},h:[[1,200]]});assert.equal(r.players.find(p=>p.me).damage,200,'重送不重複');
 for(const bad of [-5,99999999])await sync(2,{h:[[1,bad]]});assert.equal((await sync(2)).players.find(p=>p.me).damage,0);
 // 玩家互動：同空間可補血與攻擊，另一空間收不到，不影響傷害排行
 {const a=(await sync(1)).seat,b=(await sync(2)).seat;await sync(1,{q:[[b,'heal',80,49],[b,'hit',30,0],[a,'heal',5,0]]});r=await sync(2);assert.deepEqual(r.mail,[[1,a,'heal',80,49],[2,a,'hit',30,0]]);assert.deepEqual((await sync(2,{k:2})).mail,[]);assert.deepEqual((await sync(11)).mail,[]);assert.equal((await sync(1)).players.find(p=>p.me).damage,200);}
 // 自動組隊：補血不限距離，攻擊仍限 20 格
 {const a=(await sync(1)).seat,far={p:{x:33519,y:32748}},b=(await sync(2,far)).seat;await sync(1,{p:{x:33491,y:32721},q:[[b,'heal',70,164],[b,'hit',30,0]]});r=await sync(2,{...far,k:2});assert.deepEqual(r.mail,[[3,a,'heal',70,164]]);await sync(2,{k:3});await sync(1);}
 // 小怪各空間分開，傷害不計入排行；30 秒後換編號補滿
 r=await sync(3,{h:[[2,50]]});assert.equal(r.alive.length,3);assert.equal(r.players.find(p=>p.me).damage,0);assert.equal((await sync(11)).alive.length,4);
 await db.exec("update tm_world_mobs set died_at=now()-interval '31 seconds' where hp=0");r=await sync(3);assert.deepEqual(r.alive.sort((a,b)=>a-b),[1,3,4,5]);
 // 最後的座位 19 也能累積仇恨
 const last=await sync(22);assert.equal(last.seat,19);await db.exec('begin');await sync(22,{h:[[1,290]]});r=await sync(22);assert.equal(r.mobs.find(m=>m[0]===1)[7],19);await db.exec('rollback');seq[22]-=2;
 const ten=(await sync(10,{h:[[1,300]]}));assert.equal(ten.seat,9);r=await sync(10);assert.equal(r.mobs.find(m=>m[0]===1)[7],9);await sync(10,{o:[[1,33505,32735,3,[7,'attack',1,33502,32738]]]});r=await sync(1);assert.deepEqual(r.mobs.find(m=>m[0]===1).slice(4,7),[33505,32735,3]);
 await flush();await sync(1);await flush();assert.equal((await sync(11)).mobs[0][2],500);
 // 離場的人也拿得到；沒打過的人沒有
 await world(1,'leave');await assert.rejects(sync(1),/TM_ARENA_GONE/);
 r=await sync(11,{h:[[1,500]]});assert.equal(r.phase,'end');assert.equal(r.reason,'killed');assert.equal(r.paid,50);assert.equal(r.mobs.find(m=>m[0]===1)[2],0);assert.equal(r.fighters,3);assert.deepEqual(r.rank.map(x=>x.damage),[500,300,200]);
 await flush();r=await sync(10);assert.equal(r.reason,'killed');assert.equal(r.paid,50);assert.equal((await sync(2)).paid,0);await sync(11,{h:[[1,500]]});await flush();await sync(11);
 const pts=(await db.query('select character_id c,points::int p from tm_merc_points order by 1')).rows;assert.deepEqual(pts,[{c:'c1',p:50},{c:'c10',p:50},{c:'c11',p:50}]);
 r=await world(1,'status');assert.equal(r.state,'killed');assert.equal(r.mine.paid,50);await assert.rejects(world(1,'enter'),/TM_WORLD_CLOSED/);
 // 新的一場：舊空間失效，次數已用完
 await gm('open',base);await assert.rejects(sync(2),/TM_ARENA_GONE/);await assert.rejects(world(1,'enter'),/TM_WORLD_DAILY/);assert.equal((await world(4,'enter')).hp,1000);
 }finally{await db.close();}
});
test('每日次數、時間到、斷線接續、無限大戰互斥與高血量',async()=>{
 const s=await start(),{gm,world,sync,as,one,flush,db}=s;try{
 await gm('open',{...base,hp:1e12,minionNpc:0,minionCount:0,daily:2});
 await as(1);await one("select tm_arena('c1','create') r");await assert.rejects(world(1,'enter'),/TM_WORLD_TEAM/);await as(1);await one("select tm_arena('c1','leave') r");
 await world(1,'enter');let r=await sync(1,{h:[[1,20000000]]});assert.equal(r.alive.length,1);assert.equal(r.mobs[0][2],1e12-2e7);
 // 離開後接續剩餘時間，不多扣次數，傷害保留
 await world(1,'leave');r=await world(1,'status');assert.equal(r.resume,true);assert.equal(r.daily.used,1);await world(1,'enter');r=await sync(1);assert.ok(r.left<6e5);assert.equal(r.players[0].damage,2e7);assert.equal((await world(1,'status')).daily.used,1);
 // 個人時間到
 await db.exec("update tm_world_fighters set until_at=now();update tm_world_days set until_at=now()");r=await sync(1,{h:[[1,500]]});assert.equal(r.phase,'end');assert.equal(r.reason,'time');assert.ok(r.left>14000&&r.left<=15000);assert.equal(r.players[0].damage,2e7);
 await world(1,'leave');await world(1,'enter');await sync(1);assert.equal((await world(1,'status')).daily.used,2);await world(1,'leave');await db.exec("update tm_world_days set until_at=now()");await assert.rejects(world(1,'enter'),/TM_WORLD_DAILY/);
 await db.exec('update tm_world_days set day=day-1');assert.ok((await world(1,'enter')).room);
 // 斷線 60 秒移除；GM 關閉後離場
 await world(2,'enter');await sync(2);await sync(1);await db.exec(`update tm_world_fighters set seen=now()-interval '61 seconds' where character_id='c1'`);r=await sync(2);assert.equal(r.players.length,1);
 await gm('close');await flush();r=await sync(2);assert.equal(r.reason,'closed');assert.equal(r.paid,0);
 await assert.rejects(world(1,'hack'),/TM_FORMAT/);
 }finally{await db.close();}
});
test('執行過 10 人版 SQL 的資料庫可重跑升級為 20 人',async()=>{
 const s=await start(),{gm,world,sync,db}=s;try{
 await gm('open',base);await world(1,'enter');await sync(1);
 await db.exec("alter table tm_world_fighters drop constraint tm_world_fighters_seat_check;alter table tm_world_fighters add constraint tm_world_fighters_seat_check check(seat between 0 and 9);alter table tm_world_mobs alter column threat set default '{0,0,0,0,0,0,0,0,0,0}';update tm_world_mobs set threat='{5,0,0,0,0,0,0,0,0,0}'");
 await db.exec(read('tianmo-world-boss.sql'));
 assert.equal((await db.query('select min(cardinality(threat)) n,max(threat[1])::int t from tm_world_mobs')).rows[0].n,20);
 const seats=[];for(let n=2;n<=21;n++)seats.push((await world(n,'enter')).room);assert.equal(new Set(seats.slice(0,19).map(r=>r.id)).size,1);assert.equal(seats[18].seat,19);assert.notEqual(seats[19].id,seats[0].id);
 }finally{await db.close();}
});
test('名次與參戰獎勵：驗證、寄信、加發點數、只發一次、可領到背包',async()=>{
 const s=await start(),{gm,world,sync,flush,db,as,one}=s;try{
 const prize={all:[['raffle_tickets',2]],tiers:[{from:2,to:3,points:30,items:[['etcitem:990203',5]]},{from:1,to:1,points:100,items:[['diamonds',500],['weapon:1',1]]}]};
 for(const bad of [{all:[['etcitem:999999999',1]]},{all:[['weapon:1',11]]},{all:[['diamonds',0]]},{all:[['diamonds',1],['diamonds',2]]},{all:Array(6).fill(['diamonds',1])},{all:{}},{tiers:[{from:3,to:1,points:0,items:[]}]},{tiers:[{from:1,to:1,points:-1,items:[]}]},[]])
  await assert.rejects(gm('save',{...base,prize:bad}),/TM_WORLD_PRIZE/,JSON.stringify(bad));
 await assert.rejects(gm('save',{...base,prize:{tiers:[{from:1,to:3,points:0,items:[]},{from:3,to:5,points:0,items:[]}]}}),/TM_WORLD_PRIZE_RANK/);
 let r=await gm('save',base);assert.deepEqual(r.settings.prize,{all:[],tiers:[]});
 r=await gm('open',{...base,prize});assert.deepEqual(r.live.prize.tiers.map(t=>t.from),[1,2]);assert.deepEqual(r.live.prize.all,[['etcitem:990105',2]]);
 for(const n of [1,2,3,4,5]){await world(n,'enter');await sync(n);}
 assert.deepEqual((await world(1,'status')).prize,r.live.prize);
 for(const [n,d]of [[1,100],[2,300],[3,200],[4,50]])await sync(n,{h:[[1,d]]});
 await flush();await sync(4,{h:[[1,400]]}); // 4 號最後一擊後共 450，拿第 1
 const rows=(await db.query('select user_id,paid,place,gifts from tm_world_damage order by place')).rows;
 assert.deepEqual(rows.map(x=>[Number(x.user_id.slice(-2)),x.paid,x.place]),[[4,150,1],[2,80,2],[3,80,3],[1,50,4]]);
 assert.deepEqual(rows[0].gifts,[['etcitem:990105',2],['diamonds',500],['weapon:1',1]]);assert.deepEqual(rows[3].gifts,[['etcitem:990105',2]]);
 const count=async()=>(await db.query('select count(*)::int n,sum(quantity)::int q from tm_gm_warehouse_deliveries')).rows[0];assert.deepEqual(await count(),{n:8,q:4*2+501+2*5});
 // 重跑發獎與後續同步都不會重複
 await db.exec("select tm_world_award(round,live,changed_by) from tm_world_boss");for(const n of [1,2,3]){await flush();await sync(n);}
 assert.equal((await count()).n,8);assert.equal(Number((await db.query('select sum(points) p from tm_merc_points')).rows[0].p),360);
 r=await world(4,'status');assert.equal(r.mine.place,1);assert.equal(r.mine.paid,150);assert.equal(r.mine.gifts.length,3);assert.equal(r.rank[0].name,'P4');
 await as(4);const mail=await one('select tm_get_gm_inbox() r');assert.equal(mail.length,3);assert.ok(mail.every(m=>m.claimable));assert.ok(mail.some(m=>m.reason==='世界 BOSS 第 1 名獎勵'));
 await db.exec(`insert into tm_beta_account_assets values('${id(4)}','{"characters":{"c4":{"inventory":[],"diamonds":7}}}',1,now())`);
 let rev=1;for(const m of mail){const got=await one('select tm_claim_gm_inbox_message($1,$2,$3) r',['c4',m.id,rev]);rev=got.assetsRevision;assert.equal(got.remaining,'0');assert.equal((await one('select tm_claim_gm_inbox_message($1,$2,$3) r',['c4',m.id,rev])).alreadyClaimed,true);}
 const bag=(await one(`select snapshot r from tm_beta_account_assets where user_id='${id(4)}'`)).characters.c4;assert.equal(bag.diamonds,507);assert.deepEqual(bag.inventory.map(i=>[i.key,i.count]).sort(),[['etcitem:990105',2],['weapon:1',1]]);
 await as(5);assert.deepEqual(await one('select tm_get_gm_inbox() r'),[]); // 沒打到 BOSS 的人沒有獎勵
 // 一般玩家不能直接呼叫發獎；關閉不發獎；沒設定 prize 的舊場次照常
 assert.equal((await db.query("select has_function_privilege('authenticated','tm_world_award(uuid,jsonb,uuid)','execute') a")).rows[0].a,false);
 }finally{await db.close();}
});
test('每次可打時間可延長到 24 小時，中途離開再進場接續剩餘時間',async()=>{
 const s=await start(),{gm,world,sync,db}=s;try{
 await gm('open',{...base,minutes:1440});await world(1,'enter');let r=await sync(1);assert.equal(r.phase,'fight');assert.ok(r.left>1439*6e4&&r.left<=1440*6e4,String(r.left));
 await db.exec("update tm_world_fighters set until_at=until_at-interval '23 hours';update tm_world_days set until_at=until_at-interval '23 hours'");
 r=await sync(1);assert.equal(r.phase,'fight');assert.ok(r.left>59*6e4&&r.left<=60*6e4);
 await world(1,'leave');await world(1,'enter');r=await sync(1);assert.ok(r.left<=60*6e4);assert.equal((await world(1,'status')).daily.used,1);
 }finally{await db.close();}
});

test('劍神宮正式六 NPC：22 名玩家跨兩房、完整六波共用血量、連擊封包交接、戰後只寄一次獎勵',async()=>{
 const s=await start(),{gm,world,sync,raw,flush,db,seq}=s;
 const bosses=[[148338,3000000],[148339,3000000],[148340,5000000],[148341,3000000],[148345,10000000],[990943,20000000]];
 const players=Array.from({length:22},(_,i)=>i+1),totals=new Map(players.map(n=>[n,0]));
 const boss=r=>r.mobs.find(m=>m[0]===1),mine=r=>r.players.find(p=>p.me);
 const counts=async()=>(await db.query('select count(*)::int n,coalesce(sum(quantity),0)::int q from tm_gm_warehouse_deliveries')).rows[0];
 async function hit(n,d){const r=await sync(n,{h:[[1,d]]});totals.set(n,totals.get(n)+d);assert.equal(mine(r).damage,totals.get(n));return r;}
 try{
  let r=await gm('open',{...base,npc:bosses[0][0],hp:bosses[0][1],power:1,minionNpc:0,minionCount:0,minutes:120,daily:3,points:50,prize:{all:[['raffle_tickets',2]],tiers:[]},next:bosses.slice(1).map(([npc,hp])=>({npc,hp,power:1}))});
  assert.deepEqual(r.wave.list,bosses.map(b=>b[0]));assert.equal(r.wave.total,6);
  const rooms=[];for(const n of players)rooms.push((await world(n,'enter')).room);
  assert.equal(new Set(rooms.slice(0,20).map(x=>x.id)).size,1);
  assert.notEqual(rooms[20].id,rooms[0].id);assert.equal(rooms[21].id,rooms[20].id);
  for(const n of players)await sync(n);
  assert.equal((await sync(1)).players.length,20);assert.equal((await sync(21)).players.length,2);
  for(const [i,[npc,hp]]of bosses.entries()){
   if(i){await db.exec("update tm_world_boss set next_at=now()-interval '1 second' where next_at is not null");}
   for(const n of [1,21]){r=await sync(n);assert.equal(r.wave.no,i+1);assert.deepEqual(boss(r).slice(0,4),[1,npc,hp,hp]);assert.equal(boss(r)[8],null);}
   let spent=0;
   if(i===0){
    // Only the active owner can update the normal swing / combo packet.
    r=await hit(1,100);spent+=100;assert.equal(boss(r)[7],0);
    const first=[101,'attack',null,33502,32728,[100,3]];
    await sync(1,{o:[[1,33502,32728,4,first]]});assert.deepEqual(boss(await sync(2))[8],first);
    r=await hit(2,200);spent+=200;assert.equal(boss(r)[7],1);
    const second=[102,'attack',null,33502,32728,[101,6]];
    await sync(2,{o:[[1,33502,32728,4,second]]});assert.deepEqual(boss(await sync(1))[8],second);
    await sync(1,{o:[[1,33502,32728,4,[103,'attack',null,33502,32728,[999,6]]]]});
    assert.deepEqual(boss(await sync(2))[8],second,'non-owner cannot replace the synced combo');
    // A retry with the same sequence cannot add damage.
    await raw(2,{n:seq[2],s:1,p:{x:33500,y:32738,hp:5,max:9},h:[[1,200]]});
    assert.equal(mine(await sync(2)).damage,totals.get(2));
   }
   const share=Math.floor((hp-spent)/22);let left=hp-spent;
   for(const n of players){
    // Room 1 and room 2 contribute against the single database-owned HP pool.
    if(n===21){await flush();await sync(1);await flush();assert.equal(boss(await sync(21))[2],left);}
    const d=n===22?left:share;left-=d;r=await hit(n,d);
   }
   await flush();r=await sync(22);
   assert.equal(boss(r)[2],0);assert.equal(r.alive.includes(1),false);
   if(i<5){assert.equal(r.phase,'fight');assert.ok(r.wave.next>0);assert.deepEqual(await counts(),{n:0,q:0});assert.equal((await world(1,'status')).state,'open');}
   else{assert.equal(r.phase,'end');assert.equal(r.reason,'killed');assert.equal(r.wave.no,6);}
   console.log('  NPC '+npc+' complete, HP '+hp+'; 22 player contributions, wave '+(i+1)+'/6');
  }
  assert.equal([...totals.values()].reduce((a,b)=>a+b,0),44000000);
  const ranked=(await db.query('select user_id,damage::int d,paid from tm_world_damage where damage>0')).rows;
  assert.equal(ranked.length,22);for(const row of ranked){assert.equal(row.d,totals.get(Number(row.user_id.slice(-2))));assert.equal(row.paid,50);}
  assert.deepEqual(await counts(),{n:22,q:44});
  for(const n of players){await flush();r=await sync(n);assert.equal(r.reason,'killed');assert.equal(r.paid,50);}
  await db.exec('select tm_world_award(round,live,changed_by) from tm_world_boss');
  assert.deepEqual(await counts(),{n:22,q:44});
  assert.equal(Number((await db.query('select sum(points) p from tm_merc_points')).rows[0].p),1100);
 }finally{await db.close();}
});
