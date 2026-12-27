const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../data/db-game-rules.js'),'utf8');
function fixture(count,limit=Infinity){
 const logs=[],toasts=[];let opened=0,dialog=null;
 const el=tag=>({tag,style:{},children:[],append(...n){this.children.push(...n);},setAttribute(){},remove(){dialog=null;},showModal(){dialog=this;},close(){this.onclose?.();}});
 const names={1:'金幣',2:'藥水',3:'長劍',49096:'已解鎖的寶箱',49092:'龜裂之核'};
 let bag=[{uid:'box',key:'etcitem:9',count,slot:null}];
 const c={gameFlowState:'playing',activeCharacterId:'hero',CharacterActions:{dead:false},setTimeout:fn=>setImmediate(fn),byId:new Map(Object.entries(names).map(([id,name])=>[+id,{id:+id,name,icon:'x.png'}])),job:'騎士',roleFlag:{騎士:1},movementTime:()=>0,
  RETIRED_GOLD_IDS:new Set(),boxRolls:new Map(),keyFor:id=>'etcitem:'+id,add:()=>true,take:()=>true,Math:Object.create(Math),
  rows:name=>name==='etcitem_boxs'?[{box_item_id:9,get_item_id:1,count:1000,use_type:255,enchant:0}]:name==='etcitem_box'?[{box_item_id:9,get_item_id:2,random:50,randomint:100,min_count:2,max_count:2,enchant:0},{box_item_id:9,get_item_id:3,random:50,randomint:100,min_count:1,max_count:1,enchant:7}]:[],
  document:{querySelector:()=>({set textContent(v){logs.push(v);}}),getElementById:()=>null,createElement:el,body:{append(){}}},uiElement:(tag,cls,text)=>Object.assign(el(tag),{textContent:text}),
  toast:t=>toasts.push(t),logMessage:t=>logs.push(t)};
 c.window=c;let roll=0;c.Math.random=()=>(Math.floor(roll++/2)%2?.75:.25);
 c.OwnedInventory={owner:'hero',get snapshot(){return structuredClone(bag);},get items(){return bag.map(e=>({...e,item:{id:9,kind:'etcitem',name:'測試寶箱'}}));},applyChange(next){if(opened>=limit)return false;opened++;bag=next;return true;},use:uid=>c.api.openBox(uid)};
 vm.createContext(c);vm.runInContext(source.slice(source.indexOf('  function openBox(uid){'),source.indexOf('  function useItem(uid){'))+';this.api={openBox,useAllBoxes,unlockChest};',c);
 return {c,logs,toasts,dialog:()=>dialog,left:()=>bag[0]?.count||0};
}
const rowsOf=d=>d.children.find(n=>n.tag==='ul').children.map(li=>li.children.slice(1).map(n=>n.textContent).join(' '));
test('開 25 個：全部獎勵彙總列出，對話框只記一筆完整結果',async()=>{
 const f=fixture(25);await f.c.api.useAllBoxes('box');
 assert.deepEqual(rowsOf(f.dialog()),['金幣 ×25,000','藥水 ×26','+7 長劍 ×12']);
 assert.equal(f.logs.length,1);assert.equal(f.logs[0],'開啟 測試寶箱 × 25，獲得 金幣 × 25000、藥水 × 26、+7 長劍 × 12');assert.equal(f.left(),0);
});
test('中途放不下時只列實際開到的，並說明剩餘數量',async()=>{
 const f=fixture(25,3);await f.c.api.useAllBoxes('box');assert.deepEqual(rowsOf(f.dialog()),['金幣 ×3,000','藥水 ×4','+7 長劍 ×1']);assert.match(f.logs[0],/× 3，.*其餘 22 個留在背包/);assert.equal(f.left(),22);
 const none=fixture(5,0);await none.c.api.useAllBoxes('box');assert.equal(none.dialog(),null);assert.match(none.toasts[0],/0／5/);
});
test('單個開啟照舊逐筆記錄，批量等待期間手動開的不混入彙總',async()=>{
 const f=fixture(3);f.c.api.openBox('box');assert.equal(f.logs.length,1);assert.equal(f.dialog(),null);
 const g=fixture(20),run=g.c.api.useAllBoxes('box');g.c.api.openBox('box');await run;assert.equal(g.logs.length,2);assert.equal(rowsOf(g.dialog())[0],'金幣 ×19,000');
});
