const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),settle=()=>new Promise(r=>setImmediate(r));
function boot(reply,store={}){
 let now=1.8e12;const said=[],calls=[],node=tag=>{const n={tag,children:[],dataset:{},className:'',textContent:'',setAttribute(){},append(...c){for(const x of c){x.parent=n;n.children.push(x);}},remove(){const l=n.parent?.children,i=l?.indexOf(n);if(i>=0)l.splice(i,1);n.parent=null;},querySelector:s=>all(n).find(x=>'.'+x.className===s)};return n;};
 const all=n=>n.children.flatMap(c=>[c,...all(c)]),stage=node('main');let opened=0;
 class D extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
 const g={Date:D,Math,setInterval(){},document:{hidden:false,createElement:node,querySelector:()=>stage},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}},islandMonsterTemplates:{990940:{name:'[BOSS] 蒼瞳白龍'}},
  gameFlowState:'playing',activeCharacterId:'a',GameChat:{say:t=>said.push(t)},Colosseum:{battle:null,openWorld(){opened++;}},TmCloud:{signedIn:true,offlineOnly:false,worldNotice:async()=>{calls.push(now);return typeof reply==='function'?reply(now):reply;}}};
 g.window=g;vm.createContext(g);vm.runInContext(read('data/world-boss-notice.js'),g);
 return {g,said,calls,store,stage,all:()=>all(stage),get opened(){return opened;},async go(ms=0){now+=ms;g.WorldBossNotice.tick();await settle();g.WorldBossNotice.tick();},get now(){return now;}};
}
const START=1.8e12+40*60000,row=n=>n<START?{round:'r1',npc:990940,startsIn:START-n}:null;
test('開始前 30 分鐘才跳出，顯示名稱與倒數，開始後消失',async()=>{
 const s=boot(row);await s.go();assert.equal(s.stage.children.length,0,'還有 40 分鐘');await s.go(9.9*60000);assert.equal(s.stage.children.length,0);
 await s.go(.2*60000);assert.equal(s.stage.children.length,1);const text=s.all().map(n=>n.textContent).join('|');assert.match(text,/蒼瞳白龍/);assert.match(text,/30 分鐘後開始/);assert.equal(s.said.length,1);
 await s.go(20*60000);assert.equal(s.stage.children.length,1);assert.match(s.all().map(n=>n.textContent).join('|'),/10 分鐘後開始/);assert.equal(s.said.length,1,'聊天欄只留一行');
 await s.go(10*60000);assert.equal(s.stage.children.length,0);
});
test('按下按鈕後同一場不再顯示，重新整理也一樣；下一場照常',async()=>{
 let round='r1';const s=boot(()=>({round,npc:990940,startsIn:6e5}));await s.go();s.all().find(n=>n.textContent==='知道了').onclick();assert.equal(s.stage.children.length,0);await s.go(1000);assert.equal(s.stage.children.length,0);
 const again=boot({round:'r1',npc:990940,startsIn:6e5},s.store);await again.go();assert.equal(again.stage.children.length,0);
 round='r2';await s.go(4*60000);assert.equal(s.stage.children.length,1);s.all().find(n=>n.textContent==='查看活動').onclick();assert.equal(s.opened,1);assert.equal(s.stage.children.length,0);
});
test('競技場戰鬥中先不跳；GM 關閉後收回；查詢不頻繁；未登入與舊後台不影響',async()=>{
 let on=true;const s=boot(()=>on?{round:'r1',npc:990940,startsIn:15e5}:null);s.g.Colosseum.battle={};await s.go();assert.equal(s.stage.children.length,0);s.g.Colosseum.battle=null;await s.go(1000);assert.equal(s.stage.children.length,1);
 assert.equal(s.calls.length,1);on=false;await s.go(4*60000);assert.equal(s.stage.children.length,0);assert.equal(s.calls.length,2);
 s.g.TmCloud.signedIn=false;await s.go(1e6);assert.equal(s.calls.length,2);
 const old=boot(()=>{throw Object.assign(Error('x'),{code:'PGRST202'});});await old.go();await old.go(10*60000);assert.equal(old.calls.length,1);assert.equal(old.stage.children.length,0);
});
test('接入：載入順序、雲端呼叫與 GM 勾選',()=>{
 const html=read('index.html'),gm=read('gm.html'),js=read('data/gm-admin.js');assert.ok(html.indexOf('data/colosseum.js')<html.indexOf('data/world-boss-notice.js'));assert.ok(read('data/cloud-account.js').includes("rpc('tm_world_notice'"));
 assert.match(gm,/name="notify" type="checkbox"/);assert.ok(js.includes("s.notify=worldField('notify').checked")&&js.includes("worldField('notify').checked=notify===true"));
});
test('跨過午夜的場次寫明日',async()=>{
 const d=new Date(1.8e12);d.setHours(23,45,0,0);const s=boot({round:'r9',npc:990940,startsIn:20*60000});await s.go(d.getTime()-s.now);assert.match(s.all().map(n=>n.textContent).join('|'),/明日 00:05 開放/);
});
