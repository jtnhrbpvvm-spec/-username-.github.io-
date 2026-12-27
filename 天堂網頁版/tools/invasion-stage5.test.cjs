'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createGMHandler,createGMVerifier}=require('../data/server/invasion-live.cjs'),{createPlaytestServer}=require('../data/server/invasion-playtest.cjs'),{makeEngine}=require('../data/server/invasion-engine.cjs'),transport=require('../data/invasion-client-transport.js'),L=require('../data/invasion-region-navigation.js');
test('正式傳輸預設關閉，不向未配置或非 HTTPS 主機交付登入 token',async()=>{
 let calls=0;const fetchImpl=async(url,opt)=>{calls++;assert.equal(url,'https://worker.example/api/invasion/enter');assert.equal(opt.redirect,'error');return {ok:true,json:async()=>({phase:'rift'})};};
 const tok='a-test-token-not-real-user-data';for(const cfg of [{},{invasionWorkerEnabled:true,invasionWorkerUrl:'http://worker.example'},{invasionWorkerEnabled:false,invasionWorkerUrl:'https://worker.example'},{invasionWorkerEnabled:true,invasionWorkerUrl:'https://worker.example/redirect'}])await assert.rejects(transport.request(cfg,tok,'enter',{characterId:'c'},fetchImpl));
 assert.equal(calls,0);assert.deepEqual(await transport.request({invasionWorkerEnabled:true,invasionWorkerUrl:'https://worker.example'},tok,'enter',{characterId:'c'},fetchImpl),{phase:'rift'});assert.equal(calls,1);
});
test('GM 正式控制需資料庫權限、禁止客戶端設定勝利與偽造結算',async()=>{
 const calls=[],id='33333333-3333-4333-8333-333333333333';const worker={gmStatus:async()=>({phase:'idle',ready:false}),open:async()=>calls.push('open'),close:async round=>calls.push(round),recover:async()=>calls.push('retry')};
 const h=createGMHandler(worker,{origins:['https://game.example'],verifyGM:async t=>t==='valid'});
 async function send(b,token='valid',origin='https://game.example'){let code;await h({url:'/api/invasion/gm',method:'POST',headers:{authorization:'Bearer '+token,origin},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(b));}},{writeHead(s){code=s;},end(){}});return code;}
 assert.equal(await send({action:'open'},'player'),403);assert.equal(await send({action:'open'},'valid','https://other.example'),403);assert.equal(await send({action:'open',result:'victory'}),400);assert.equal(await send({action:'close'}),400);assert.equal(await send({action:'close',roundId:id}),200);assert.equal(await send({action:'retry'}),200);assert.deepEqual(calls,[id,'retry']);
 const verify=createGMVerifier({url:'https://db.example/',publicKey:'public',fetchImpl:async(url,opt)=>{assert.equal(new URL(url).pathname,'/rest/v1/rpc/tm_gm_invasion_settings');assert.deepEqual(JSON.parse(opt.body),{p_action:'read'});return {ok:true,json:async()=>({mapId:9900,revision:1,settings:{}})};}});assert.equal(await verify('valid-auth-token-long-enough'),true);assert.equal(await verify('short'),false);
});
test('第五階段本機隔離 HTTP 測試使用五區地圖、新技能、真實模型檔與水晶素材',async()=>{
 const app=createPlaytestServer({geometry:'regions',database:':memory:',autoTick:false,gmKey:'stage5-test'});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
 const post=async(p,b,h={})=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json',...h},body:JSON.stringify(b)});assert.equal(r.status,200);return r.json();};
 try{for(const route of ['/stage5','/data/invasion-battle-ui.js','/data/invasion-battle-ui.css','/assets/invasion-map/region-draft/'+L.fingerprint+'/'+L.pages[0].file,'/assets/invasion-map/crystals/core.png','/assets/character-actions/'+encodeURIComponent('男騎士')+'/S/sword1_idle_0.png']){const r=await fetch(base+route);assert.equal(r.status,200,route);await r.arrayBuffer();}
 await post('/api/gm',{action:'open'},{'X-GM-Key':app.key});const p=await post('/api/join',{mode:'stage5',name:'守衛'});assert.equal(p.state.geometryFingerprint,L.fingerprint);assert.equal(p.state.me.appearance.role,'騎士');assert.equal(p.state.me.skills.length,2);assert.equal(p.state.me.maxHP,2500);await post('/api/gm',{action:'close'},{'X-GM-Key':app.key});assert.equal((await (await fetch(base+'/api/state',{headers:{Authorization:'Bearer '+p.token}})).json()).result,'cancelled');
 }finally{await new Promise(r=>app.server.close(r));}
});
test('正式戰場 UI 首次渲染、技能欄、五座水晶、只在伺服器結算成功後返回',async()=>{
 const e=makeEngine({prepMinutes:1},{layout:L});e.begin();e.join('p','守衛',{skills:[{id:'s',name:'技能',kind:'damage',power:100,mp:5,range:4,cooldown:2}]});const state=e.snapshot('p'),calls=[],timers=[];let nextState=state;
 class Node{constructor(tag){this.tag=tag;this.children=[];this.style={};this.open=false;this.listeners={};this.textContent='';}append(...x){this.children.push(...x);for(const n of x)n.parent=this;}replaceChildren(...x){this.children=[];this.append(...x);}remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}setAttribute(){}addEventListener(k,fn){this.listeners[k]=fn;}showModal(){this.open=true;}getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true});}getBoundingClientRect(){return {left:0,top:0,width:960,height:540};}find(cls){return this.className===cls?this:this.children.map(c=>c.find(cls)).find(Boolean);}}
 const game=new Node('main'),window={InvasionRegionNavigation:L,InvasionMapLayout:L,InvasionRegionLayout:{},TmCloud:{signedIn:true},gameFlowState:'playing',activeCharacterId:'p'},frames=[];
 const c={window,document:{hidden:false,createElement:tag=>new Node(tag),querySelector:()=>game},Image:class{set src(v){this.onload?.();}},requestAnimationFrame:fn=>(frames.push(fn),frames.length),cancelAnimationFrame(){},setInterval:fn=>(timers.push(fn),timers.length),clearInterval(){},performance:{now:()=>1000},console};
 vm.createContext(c);vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../data/invasion-battle-ui.js'),'utf8'),c);
 await window.InvasionBattle.prepare();let restored=false;window.InvasionBattle.start(state,async(op,data)=>{calls.push([op,data]);return nextState;},(s,ok)=>{restored=ok;});
 assert.equal(window.gameFlowState,'invasion');const dlg=game.children[0];assert.equal(dlg.find('ib-objectives').children.length,5);assert.equal(dlg.find('ib-skills').children.length,1);assert.equal(dlg.find('ib-head').children[2].disabled,true);frames[0](1000);
 dlg.find('ib-objectives').children[0].onclick();await new Promise(r=>setImmediate(r));assert.equal(calls[0][1].type,'objective');
 e.stop();nextState=e.snapshot('p');await timers[0]();await new Promise(r=>setImmediate(r));assert.equal(dlg.find('ib-head').children[2].disabled,true);
 nextState={...nextState,settlement:{id:nextState.id,result:'cancelled',rewardRecipients:0}};await timers[0]();await new Promise(r=>setImmediate(r));assert.equal(dlg.find('ib-head').children[2].disabled,false);dlg.find('ib-head').children[2].onclick();assert.equal(restored,true);assert.equal(window.gameFlowState,'playing');assert.equal(game.children.length,0);
});
test('野外裂縫引導只在附近啟動，伺服器確認前不切換世界，重連先查場次',async()=>{
 let now=10000,seconds=0,enabled=false,fail=false;const calls=[],notes=[],window={gameFlowState:'playing',activeCharacterId:'p',activeMapId:4,TmCloud:{signedIn:true,get invasionWorkerReady(){return enabled;},async invasionRequest(op){calls.push(op);if(op==='session')return {phase:'outside',released:true};if(fail){fail=false;throw Error('ambiguous');}return seconds++<5?{phase:'rift',seconds:seconds-1}:{phase:'prep',id:'round',me:{id:'p'}};}},InvasionLiveUI:{rift:{id:'round',rift:{mapId:4,x:100,y:100}},close(){}},InvasionBattle:{active:false,async prepare(){},start(){this.active=true;}}};
 const ctx={window,worldX:120,worldY:120,Date:{now:()=>now},document:{hidden:false,querySelector:()=>({append:n=>notes.push(n)}),createElement:()=>({setAttribute(){},remove(){}})},setInterval(){},console};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../data/invasion-entry.js'),'utf8'),ctx);
 await window.InvasionEntry.tick();assert.equal(calls.length,0);enabled=true;await window.InvasionEntry.tick();assert.deepEqual(calls,['session']);assert.equal(window.gameFlowState,'playing');
 ctx.worldX=100;ctx.worldY=101;now+=1000;fail=true;await window.InvasionEntry.tick();assert.equal(calls.at(-1),'enter');assert.equal(window.gameFlowState,'playing');
 now+=3000;await window.InvasionEntry.tick();assert.deepEqual(calls.slice(-2),['session','enter']);
 for(let i=0;i<4;i++){now+=1000;await window.InvasionEntry.tick();assert.equal(window.gameFlowState,'playing');}
 now+=1000;await window.InvasionEntry.tick();assert.equal(window.gameFlowState,'invasion');assert.equal(window.InvasionBattle.active,true);
});
