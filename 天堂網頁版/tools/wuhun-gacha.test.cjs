// 武魂扭蛋機（2026-11-17）：機率表、十連保底、伺服器扣鑽與發武魂、鑽石不足不扣。
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createGameServer}=require('../data/server/local-test-server.cjs');
const G=require('../data/wuhun-gacha-data.js');
test('獎池 42 種、機率合計 100%、價格照使用者設定',()=>{
 assert.equal(G.tiers.reduce((n,t)=>n+t.ids.length,0),42);
 assert.equal(Math.round(G.tiers.reduce((n,t)=>n+t.rate,0)*1000)/1000,100);
 assert.deepEqual(G.prices,{1:300,10:2800});
});
test('十連一定有極品以上；固定亂數時落在正確等級',()=>{
 const always=()=>0; // 全部抽到上品第一隻
 const ten=G.draw(10,always);assert.equal(ten.length,10);assert(ten.some(x=>x.rank>=1));assert.equal(ten[9].tier,'極品');
 assert.equal(G.roll(()=>.999999).tier,'四神獸');
});
test('伺服器依新價格發武魂與造型抽取次數，鑽石不足不扣',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lineage-gacha-')),file=path.join(dir,'t.sqlite');
 const items={};for(const t of G.tiers)for(const id of t.ids)items['etcitem:'+id]={kind:'etcitem',stackable:true,trade:true};
 for(const t of D.tiers)for(const id of t.ids)items['etcitem:'+id]={kind:'etcitem',stackable:false,trade:true};
 items['etcitem:990105']={kind:'etcitem',stackable:true,trade:false};
 const settings={items,classes:{騎士:{base:{str:20,dex:15,con:10,wis:10,cha:10,int:10},points:0}}};
 const server=createGameServer({database:file,settings});await new Promise(r=>server.listen(0,'127.0.0.1',r));const db=new DatabaseSync(file),base='http://127.0.0.1:'+server.address().port;
 async function api(route,data,cookie){const response=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};}
 try{
  const auth=await api('/api/auth',{name:'gacha',password:'testpass',register:true});
  db.prepare('INSERT INTO states(user_id,revision,payload) VALUES(?,0,?)').run(auth.data.user.id,JSON.stringify({characters:[{id:'g',name:'g',role:'騎士',gender:0,stats:{str:20,dex:15,con:10,wis:10,cha:10,int:10},level:1,diamonds:6300,inventory:[]},null,null,null],warehouse:[]}));
  const char=()=>JSON.parse(db.prepare('SELECT payload FROM states WHERE user_id=?').get(auth.data.user.id).payload).characters[0];
  let r=await api('/api/gacha/wuhun',{characterId:'g',count:10},auth.cookie);assert.equal(r.status,200);assert.equal(r.data.results.length,10);assert.equal(char().diamonds,6300-G.prices[10]);
  assert.equal(char().inventory.reduce((n,e)=>n+e.count,0),10);assert(r.data.results.some(x=>x.tier!=='上品'));
  r=await api('/api/gacha/wuhun',{characterId:'g',count:1},auth.cookie);assert.equal(r.status,200);assert.equal(char().diamonds,6300-G.prices[10]-G.prices[1]);
  r=await api('/api/gacha/style',{characterId:'g',count:10},auth.cookie);assert.equal(r.status,200);assert.equal(r.data.styleDraws,10);assert.equal(char().diamonds,400);
  r=await api('/api/gacha/style',{characterId:'g',count:1},auth.cookie);assert.equal(r.status,200);assert.equal(r.data.styleDraws,11);assert.equal(char().diamonds,100);
  r=await api('/api/gacha/style',{characterId:'g',count:1},auth.cookie);assert.equal(r.status,400);assert.equal(char().styleDraws,11);
  r=await api('/api/gacha/wuhun',{characterId:'g',count:1},auth.cookie);assert.equal(r.status,400);assert.equal(char().diamonds,100);
  r=await api('/api/gacha/wuhun',{characterId:'g',count:5},auth.cookie);assert.equal(r.status,400);
  const state=JSON.parse(db.prepare('SELECT payload FROM states WHERE user_id=?').get(auth.data.user.id).payload);
  state.characters[0].diamonds=0;
  state.characters[0].inventory.push({uid:'raffle',key:'etcitem:990105',count:3,slot:null});
  db.prepare('UPDATE states SET payload=? WHERE user_id=?').run(JSON.stringify(state),auth.data.user.id);
  r=await api('/api/gacha/doll',{characterId:'g',count:10,expectedTickets:3},auth.cookie);
  assert.equal(r.status,400);assert.equal(char().inventory.find(item=>item.uid==='raffle').count,3);
  for(const [kind,left] of [['doll',2],['wuhun',1],['style',0]]){
   r=await api('/api/gacha/'+kind,{characterId:'g',count:1,expectedTickets:1},auth.cookie);
   assert.equal(r.status,200);
   assert.equal(char().diamonds,0);
   assert.equal(char().inventory.find(item=>item.uid==='raffle')?.count||0,left);
   if(kind==='style')assert.equal(r.data.styleDraws,12);
   else assert.equal(r.data.results.length,1);
  }
  r=await api('/api/gacha/style',{characterId:'g',count:1,expectedTickets:1},auth.cookie);
  assert.equal(r.status,409);assert.equal(char().styleDraws,12);
  const mixed=JSON.parse(db.prepare('SELECT payload FROM states WHERE user_id=?').get(auth.data.user.id).payload);
  mixed.characters[0].diamonds=2000;
  mixed.characters[0].inventory.push({uid:'raffle-a',key:'etcitem:990105',count:1},{uid:'raffle-b',key:'etcitem:990105',count:2});
  db.prepare('UPDATE states SET payload=? WHERE user_id=?').run(JSON.stringify(mixed),auth.data.user.id);
  r=await api('/api/gacha/doll',{characterId:'g',count:10,expectedTickets:3},auth.cookie);
  assert.equal(r.status,200);assert.equal(r.data.results.length,10);
  assert.equal(char().diamonds,40);
  assert(!char().inventory.some(item=>item.key==='etcitem:990105'));
 }finally{server.close();db.close();}
});
// 魔法娃娃扭蛋機（2026-11-17）：89 隻、機率合計 100%、十連保底高級以上、伺服器路由會發娃娃道具
const D=require('../data/doll-gacha-data.js');
test('娃娃獎池 89 隻、七級機率合計 100%、帕歐 20 分在超越',()=>{
 assert.equal(D.tiers.reduce((n,t)=>n+t.ids.length,0),89);
 assert.equal(Math.round(D.tiers.reduce((n,t)=>n+t.rate,0)*1000)/1000,100);
 assert.deepEqual(D.tiers.find(t=>t.tier==='超越').ids,[39149]);
 const ten=D.draw(10,()=>0);assert(ten.some(x=>x.rank>=1));
 const s=require('../data/server/server-settings.json');for(const t of D.tiers)for(const id of t.ids)assert(s.items['etcitem:'+id],'伺服器沒有道具 etcitem:'+id);
});
test('伺服器依新價格扣鑽並發娃娃道具',async()=>{
 assert.deepEqual(D.prices,{1:300,10:2800});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lineage-doll-')),file=path.join(dir,'t.sqlite');
 const items={};for(const t of D.tiers)for(const id of t.ids)items['etcitem:'+id]={kind:'etcitem',stackable:false,trade:true};
 const server=createGameServer({database:file,settings:{items,classes:{騎士:{base:{str:20,dex:15,con:10,wis:10,cha:10,int:10},points:0}}}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const db=new DatabaseSync(file),base='http://127.0.0.1:'+server.address().port;
 const api=async(route,data,cookie)=>{const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
 try{const auth=await api('/api/auth',{name:'dollg',password:'testpass',register:true});
  db.prepare('INSERT INTO states(user_id,revision,payload) VALUES(?,0,?)').run(auth.data.user.id,JSON.stringify({characters:[{id:'g',name:'g',role:'騎士',gender:0,stats:{str:20,dex:15,con:10,wis:10,cha:10,int:10},level:1,diamonds:3200,inventory:[]},null,null,null],warehouse:[]}));
  const r=await api('/api/gacha/doll',{characterId:'g',count:10},auth.cookie);assert.equal(r.status,200);assert.equal(r.data.results.length,10);
  const character=()=>JSON.parse(db.prepare('SELECT payload FROM states WHERE user_id=?').get(auth.data.user.id).payload).characters[0];
  assert.equal(character().inventory.length,10);assert.equal(character().diamonds,400);
  const single=await api('/api/gacha/doll',{characterId:'g',count:1},auth.cookie);
  assert.equal(single.status,200);assert.equal(single.data.results.length,1);assert.equal(character().inventory.length,11);assert.equal(character().diamonds,100);
 }finally{server.close();db.close();}
});
