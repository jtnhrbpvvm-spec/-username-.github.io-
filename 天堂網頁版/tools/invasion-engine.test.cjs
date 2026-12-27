'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const L=require('../data/invasion-map-layout.js');
const {makeEngine,validateSettings,chooseDifficulty,validateProfile}=require('../data/server/invasion-engine.cjs');
const {createPlaytestServer,timeSlot}=require('../data/server/invasion-playtest.cjs');
const settings={prepMinutes:1,bossAfterMinutes:1,captureSeconds:5};
test('GM 規則驗證、60分鐘預設、四難度權重、臺灣排程與獎品設定',()=>{
 const s=validateSettings();assert.equal(s.minutes,60);assert.equal(s.prepMinutes,3);assert.equal(chooseDifficulty(s.weights,()=>0),'normal');assert.equal(chooseDifficulty(s.weights,()=>.56),'rare');assert.equal(chooseDifficulty(s.weights,()=>.9),'heroic');assert.equal(chooseDifficulty(s.weights,()=>.99),'legendary');
 for(const bad of [{minutes:0},{weights:{normal:100,rare:10,heroic:1,legendary:0}},{minutes:30,bossAfterMinutes:28},{schedule:[{day:7,time:'20:00'}]},{schedule:[{day:6,time:'25:00'}]},{rewards:[{key:'diamonds',count:10}]},{rewards:[{key:'etcitem:1',count:1},{key:'etcitem:1',count:2}]}])assert.throws(()=>validateSettings(bad));
 assert.deepEqual(timeSlot(new Date('2026-12-26T12:00:00Z')),{day:6,time:'20:00',key:'2026-12-26T20:00'});
});
test('伺服器處理移動與占領，不接受偽造傷害、瞬移與越界',()=>{
 const e=makeEngine(settings,{random:()=>0});e.begin();e.join('p','守衛');assert.throws(()=>e.issue('unknown',{type:'objective',id:'red'}));assert.throws(()=>e.issue('p',{type:'move',x:0,y:0}));assert.throws(()=>e.issue('p',{type:'damage',amount:999999}));assert.throws(()=>e.issue('p',{type:'objective',id:'unknown'}));
 const before=e.snapshot('p').me;e.issue('p',{type:'objective',id:'green'});assert.deepEqual(e.snapshot('p').me,before);e.tick(60);const start=e.snapshot();assert.equal(start.phase,'battle');assert.equal(start.monsters.length,8);assert.equal(start.crystals.green.owner,'neutral');e.tick(5);const s=e.snapshot('p');assert.equal(s.crystals.green.owner,'players');assert.equal(s.buffs.players.regen,1);assert.equal(s.me.captures,1);assert.ok(s.me.score>=300);assert.ok(s.monsters.some(m=>m.role==='hunter'&&m.target==='p'));assert.ok(s.monsters.some(m=>m.target==='red'&&m.role==='capture'));e.tick(60);const t=e.snapshot();assert.equal(t.crystals.red.owner,'enemy');assert.ok(t.buffs.enemy.attack>1);assert.ok(t.monsters.every(m=>L.canStand(m.x,m.y)));assert.ok(t.players.every(p=>L.canStand(p.x,p.y)));
});
test('多人同場分兵、擊殺、兩座據點占領、召喚領主並勝利',()=>{
 const e=makeEngine({...settings,bossKills:1,baseWave:3,maxMonsters:15,waveSeconds:300},{random:()=>0});e.begin();for(let i=0;i<8;i++){e.join('p'+i,'隊員'+i);e.issue('p'+i,{type:'objective',id:i<2?'green':i<4?'blue':'red'});}
 let bossSeen=false,s;for(let i=0;i<300;i++){e.tick(1);s=e.snapshot();bossSeen||=!!s.boss;if(s.phase==='battle')for(let j=4;j<8;j++){const p=s.players.find(p=>p.id==='p'+j),target=s.monsters.find(m=>m.boss)||s.monsters.find(m=>Math.max(Math.abs(m.x-p.x),Math.abs(m.y-p.y))<18);if(p.hp&&target)e.issue(p.id,{type:'attack',id:target.id});}if(s.result)break;}
 assert.equal(s.result,'victory');assert.ok(bossSeen);assert.ok(s.kills>=2);assert.ok(s.rank[0].score>0);assert.ok(s.crystals.core.hp>0);assert.ok(s.crystals.blue.owner==='players'&&s.crystals.green.owner==='players');const end=s.elapsed;e.tick(50);assert.equal(e.snapshot().elapsed,end);assert.throws(()=>e.join('late','來遲了'));
});
test('軍團不只攻擊玩家：先搶占區域、取得增益，分兵後摧毀核心',()=>{
 const e=makeEngine({...settings,bossKills:9999,baseWave:12,maxMonsters:30,waveSeconds:60,crystalHP:100,coreHP:1000},{random:()=>0});e.begin({difficulty:'legendary'});e.join('p','未防守');e.tick(300);const s=e.snapshot();assert.equal(s.result,'defeat');assert.equal(s.crystals.core.hp,0);assert.ok(Object.values(s.crystals).filter(c=>c.owner==='enemy').length>=2);assert.ok(s.logs.some(l=>l.message.includes('核心被摧毀')));assert.ok(s.monsters.length<=30);
});
test('活動取消保留最終狀態；時間到未勝利不結算成勝利',()=>{
 const e=makeEngine({minutes:30,prepMinutes:1,bossAfterMinutes:1},{random:()=>0});e.begin();assert.throws(()=>e.begin());e.stop();assert.equal(e.snapshot().result,'cancelled');e.begin();e.tick(1800);assert.equal(e.snapshot().result,'defeat');
});
test('可信任戰力、伺服器技能傷害、耗魔、冷卻與目標限制',()=>{
 const profile=validateProfile({maxHP:3000,maxMP:50,attack:150,damageTakenPermille:500,skills:[{id:'strike',name:'戰場雷擊',kind:'damage',power:35,mp:20,cooldown:5,range:8},{id:'heal',name:'治療',kind:'heal',power:50,mp:10,cooldown:5,range:4}]});
 assert.throws(()=>validateProfile({...profile,attack:999999}));
 assert.throws(()=>validateProfile({...profile,skills:[profile.skills[0],profile.skills[0]]}));
 const e=makeEngine(settings,{random:()=>0});e.begin();e.join('p','守衛',profile);e.join('friend','隊友');assert.equal(e.snapshot('p').me.hp,3000);assert.equal(e.snapshot('p').me.mp,50);
 assert.throws(()=>e.issue('p',{type:'cast',id:'p',skillId:'heal'}));
 e.issue('p',{type:'objective',id:'enemyGate'});e.tick(65);
 const s=e.snapshot('p'),target=s.monsters.find(m=>Math.max(Math.abs(m.x-s.me.x),Math.abs(m.y-s.me.y))<=8);
 assert.ok(target);assert.throws(()=>e.issue('p',{type:'cast',id:'friend',skillId:'strike'}));
 const before=e.snapshot('p').rank.find(r=>r.name==='守衛').damage,after=e.issue('p',{type:'cast',id:target.id,skillId:'strike',power:999999});
 assert.equal(after.me.mp,30);assert.equal(after.me.skills[0].readyIn,5);assert.equal(after.rank.find(r=>r.name==='守衛').damage-before,35);
 assert.throws(()=>e.issue('p',{type:'cast',id:target.id,skillId:'strike'}));assert.throws(()=>e.issue('p',{type:'cast',id:target.id,skillId:'unknown'}));assert.equal(e.snapshot('p').me.mp,30);
 e.issue('p',{type:'cast',id:'p',skillId:'heal'});assert.equal(e.snapshot('p').me.mp,20);assert.equal(e.snapshot('p').rank.find(r=>r.name==='守衛').damage,before+35);
 // Reconnecting cannot supply a new profile or refill HP/MP.
 e.join('p','守衛',{maxHP:999999,maxMP:999999});assert.equal(e.snapshot('p').me.maxHP,3000);assert.equal(e.snapshot('p').me.mp,20);
});
test('本機 HTTP GM 權限、設定保存、開場、兩玩家同場、指令、結算與隔離',async()=>{
 const app=createPlaytestServer({database:':memory:',gmKey:'test-secret',autoTick:false});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));const address='http://127.0.0.1:'+app.server.address().port;
 const call=async(route,data,headers={})=>{const res=await fetch(address+route,{method:data===undefined?'GET':'POST',headers:{...headers,...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)})});return [res.status,await res.json()];};const gm={'X-GM-Key':'test-secret'};
 try{
  assert.equal((await fetch(address+'/')).status,200);assert.equal((await fetch(address+'/tools/invasion-playtest.js')).status,200);assert.ok(Array.isArray((await call('/api/art'))[1]));assert.equal((await call('/source/server-settings.json'))[0],404);assert.equal((await call('/api/gm'))[0],403);assert.equal((await call('/api/gm',{action:'open'}))[0],403);
  assert.equal((await call('/api/gm',{action:'save',settings:{...settings,minutes:80}},gm))[0],200);let [code,result]=await call('/api/gm',undefined,gm);assert.equal(result.settings.minutes,80);
  [code,result]=await call('/api/gm',{action:'open',difficulty:'rare'},gm);assert.equal(code,200);assert.equal(result.state.difficulty,'rare');assert.equal(result.state.remaining,4800);
  const [,p1]=await call('/api/join',{name:'A'}),[,p2]=await call('/api/join',{name:'B'});assert.ok(p1.token&&p2.token&&p1.token!==p2.token);assert.equal(p2.state.players.length,2);assert.equal((await call('/api/action',{type:'objective',id:'red'}))[0],401);
  const auth={Authorization:'Bearer '+p1.token};assert.equal((await call('/api/action',{type:'objective',id:'green'},auth))[0],200);
  assert.equal((await call('/api/gm',{action:'advance',seconds:60},gm))[0],200);const [,s1]=await call('/api/state',undefined,auth),[,s2]=await call('/api/state',undefined,{Authorization:'Bearer '+p2.token});assert.equal(s1.id,s2.id);assert.equal(s1.monsters.length,s2.monsters.length);assert.notEqual(s1.me.id,s2.me.id);
  assert.equal((await call('/api/gm',{action:'save',settings:{...settings,minutes:90}},gm))[1].state.settings.minutes,80,'活動中的設定不得被即時改掉');
  assert.equal((await call('/api/gm',{action:'close'},gm))[1].state.result,'cancelled');const [,g]=await call('/api/gm',undefined,gm);assert.equal(g.history.length,1);
  assert.equal((await call('/api/gm',{action:'open'},gm))[1].state.settings.minutes,90);assert.equal((await call('/api/action',{type:'stop'},auth))[0],401,'新場次不能沿用舊測試身分');
  assert.equal((await call('/api/gm',{action:'close'},{...gm,Origin:'https://other.example'}))[0],403);
 }finally{await new Promise(resolve=>app.server.close(resolve));}
});
test('排程只觸發一次，按臺灣時間自動開場',async()=>{
 const date=Date.parse('2026-12-26T12:00:00Z');const app=createPlaytestServer({database:':memory:',autoTick:false,now:()=>date,gmKey:'schedule-secret'});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
 const gm=async data=>{const r=await fetch(`http://127.0.0.1:${app.server.address().port}/api/gm`,{method:'POST',headers:{'Content-Type':'application/json','X-GM-Key':'schedule-secret'},body:JSON.stringify(data)});assert.equal(r.status,200);return r.json();};
 try{assert.equal(app.getState().phase,'idle');app.schedule();assert.equal(app.getState().phase,'idle');await gm({action:'save',settings:{schedule:[{day:6,time:'20:00'}]}});app.schedule();assert.equal(app.getState().phase,'prep');await gm({action:'close'});app.schedule();assert.equal(app.getState().phase,'ended');}finally{await new Promise(resolve=>app.server.close(resolve));}
});
test('GM 儲存設定在測試伺服器重啟後仍存在',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'invasion-sqlite-')),database=path.join(dir,'test.sqlite');let app;
 const listen=async()=>{app=createPlaytestServer({database,gmKey:'test-secret',autoTick:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));return 'http://127.0.0.1:'+app.server.address().port+'/api/gm';};
 try{let url=await listen();const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-GM-Key':'test-secret'},body:JSON.stringify({action:'save',settings:{minutes:90,schedule:[{day:1,time:'20:00'}]}})});assert.equal(res.status,200);await res.json();await new Promise(r=>app.server.close(r));app=null;url=await listen();const result=await (await fetch(url,{headers:{'X-GM-Key':'test-secret'}})).json();assert.equal(result.settings.minutes,90);assert.deepEqual(result.settings.schedule,[{day:1,time:'20:00'}]);}finally{if(app)await new Promise(r=>app.server.close(r));for(const file of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,file));fs.rmdirSync(dir);}
});
test('實戰前端程式首次繪圖、載入同場狀態、GM 控制與玩家按鈕均綁定',async()=>{
 const html=fs.readFileSync(path.join(__dirname,'invasion-playtest.html'),'utf8'),js=fs.readFileSync(path.join(__dirname,'invasion-playtest.js'),'utf8');
 const ctx=new Proxy({},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>{o[k]=v;return true;}});
 function node(){return {style:{},children:[],value:'',textContent:'',checked:false,append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;},getContext:()=>ctx};}
 const nodes=Object.fromEntries([...html.matchAll(/id="([\w]+)"/g)].map(([,id])=>[id,node()]));Object.assign(nodes.battle,{width:1280,height:640});const fields=Object.fromEntries([...html.matchAll(/name="([\w]+)"/g)].map(([,id])=>[id,node()]));nodes.gmForm.elements={namedItem:k=>fields[k]};
 const e=makeEngine(settings,{random:()=>0});e.begin();e.join('p','測試');e.tick(60);const state=e.snapshot('p');const calls=[];
 const c={InvasionMapLayout:L,document:{getElementById:id=>nodes[id],createElement:node},fetch:async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>url==='/api/gm'?{settings:validateSettings(),state,history:[]}:state};},setInterval(){},URL,console};vm.createContext(c);vm.runInContext(js,c);await new Promise(r=>setImmediate(r));
 assert.equal(nodes.stats.children.length,6);assert.equal(nodes.crystals.children.length,5);assert.equal(nodes.objectives.children.length,6);assert.match(nodes.myStatus.textContent,/HP/);assert.equal(nodes.join.disabled,true);nodes.gmKey.value='test';nodes.gmRead.onclick();await new Promise(r=>setImmediate(r));assert.equal(nodes.gmFields.disabled,false);assert.equal(fields.minutes.value,60);assert.ok(calls.some(r=>r.url==='/api/gm'&&r.opts.headers['X-GM-Key']==='test'));
 nodes.objectives.children[0].onclick();await new Promise(r=>setImmediate(r));assert.ok(calls.some(r=>r.url==='/api/action'&&JSON.parse(r.opts.body).id==='red'));
});
