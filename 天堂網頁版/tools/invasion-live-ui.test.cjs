'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createWorldAuthorityClient}=require('../data/server/invasion-world-authority.cjs');
const root=path.resolve(__dirname,'..');
test('可信任世界接口要求 HTTPS、完整能力與明確解鎖確認',async()=>{
 const calls=[],id='round-a';let released=true;
 const a=createWorldAuthorityClient({url:'https://world.example/',serviceKey:'test-only-server-secret',fetchImpl:async(url,opt)=>{calls.push({url:String(url),opt});return {ok:true,json:async()=>String(url).endsWith('/ready')?{authoritativeMovement:true,authoritativeCombat:true,exclusiveRoundLease:true}:{roundId:id,released}};}});
 assert.throws(()=>createWorldAuthorityClient({url:'http://world.example/',serviceKey:'test-only-server-secret'}));
 assert.equal(await a.ready(),true);await a.observe('u','char');await a.reserve({roundId:id,characterId:'char'});await a.releaseRound(id);
 assert.deepEqual(calls.map(c=>new URL(c.url).pathname),['/internal/invasion/ready','/internal/invasion/observe','/internal/invasion/reserve','/internal/invasion/release-round']);
 assert.equal(calls[0].opt.redirect,'error');released=false;await assert.rejects(a.releaseRound(id),/尚未確認/);
 const partial=createWorldAuthorityClient({url:'https://world.example/',serviceKey:'test-only-server-secret',fetchImpl:async()=>({ok:true,json:async()=>({authoritativeMovement:true,exclusiveRoundLease:true})})});assert.equal(await partial.ready(),false);
});
function fixture(){
 const intervals=[],chat=[],calls=[];let next={phase:'closed'};
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.listeners={};this.open=false;this.textContent='';}
  append(...nodes){for(const n of nodes){this.children.push(n);n.parent=this;}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  setAttribute(){}
  addEventListener(k,fn){this.listeners[k]=fn;}
  showModal(){this.open=true;}
  close(){this.open=false;this.listeners.close?.();}
  querySelector(sel){return this.children.find(c=>c.matches(sel))||this.children.map(c=>c.querySelector(sel)).find(Boolean)||null;}
  matches(sel){return sel.startsWith('.')?String(this.className).split(' ').includes(sel.slice(1)):this.tag===sel;}
 }
 const game=new Node('main'),window={gameFlowState:'playing',activeCharacterId:'a',activeMapId:4,WorldMaps:{name:()=> '野外'},GameChat:{say:(...args)=>chat.push(args)},TmCloud:{signedIn:true,offlineOnly:false,invasionStatus:async()=>{calls.push('status');return next;},invasionWeekRank:async()=>{calls.push('rank');return {week:'2026-12-21',rank:[{rank:1,name:'守衛',score:325,battles:1,victories:1}]};}}};
 const ctx={window,document:{hidden:false,querySelector:()=>game,createElement:tag=>new Node(tag)},setInterval:(fn,ms)=>intervals.push({fn,ms}),project:()=>[10,20],getRenderedSceneView:()=>({zoom:2,ox:0,oy:0,width:640,height:480}),Date,console};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(root,'data/invasion-live-ui.js'),'utf8'),ctx);
 return {game,window,chat,calls,intervals,set(v){next=v;},flush:()=>new Promise(r=>setImmediate(r))};
}
test('未開場只顯示狀態，排行榜按需讀取；不提供直接傳送',async()=>{
 const f=fixture();f.window.InvasionLiveUI.open();f.window.InvasionLiveUI.tick();await f.flush();
 const dlg=f.game.querySelector('dialog');assert.equal(dlg.querySelector('.invasion-status').textContent,'目前沒有開放場次');assert.equal(f.chat.length,0);assert.deepEqual(f.calls,['status']);
 const rank=dlg.querySelector('.dc-button');rank.onclick();await f.flush();assert.ok(dlg.querySelector('.invasion-rank-table'));assert.deepEqual(f.calls,['status','rank']);
 assert.equal(f.game.querySelector('.invasion-rift-marker'),null);f.window.activeCharacterId='b';f.window.InvasionLiveUI.tick();await f.flush();assert.equal(f.game.querySelector('dialog'),null);
});
test('真實狀態回覆才顯示公告和對應地圖裂縫；登出清除',async()=>{
 const f=fixture();f.set({phase:'battle',id:'round',difficulty:'heroic',rift:{mapId:4,x:100,y:110,name:'測試'},endsAt:new Date(Date.now()+300000).toISOString()});
 f.window.InvasionLiveUI.open();f.window.InvasionLiveUI.tick();await f.flush();assert.equal(f.chat.length,1);assert.match(f.game.querySelector('.invasion-status').textContent,/英雄.*100, 110/);f.intervals.find(x=>x.ms===150).fn();assert.ok(f.game.querySelector('.invasion-rift-marker'));
 f.window.activeMapId=5;f.intervals.find(x=>x.ms===150).fn();assert.equal(f.game.querySelector('.invasion-rift-marker'),null);f.window.TmCloud.signedIn=false;f.window.InvasionLiveUI.tick();assert.equal(f.game.querySelector('dialog'),null);
});
test('入口載入活動 UI 且登入更新日誌如實記錄未開放',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),menu=fs.readFileSync(path.join(root,'data/reference-menu.js'),'utf8'),notes=JSON.parse(fs.readFileSync(path.join(root,'data/entry-updates.json'),'utf8'));
 assert.ok(html.indexOf('src="data/cloud-account.js?')<html.indexOf('src="data/invasion-live-ui.js?'));
 assert.match(html,/href="data\/invasion-live-ui.css\?v=/);assert.match(menu,/InvasionLiveUI\?\.open/);assert.ok(notes.notes.some(t=>t.includes('異界入侵')&&t.includes('未開放')));
});
