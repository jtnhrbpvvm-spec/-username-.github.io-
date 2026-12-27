const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../data/card-pack.js'),'utf8');
function fixture(stacks,{failAt=0,leaveAt=0,pending=null,hold=false}={}){
 const opened=[],toasts=[],logs=[];let reloads=0,active=0,root=null;
 const el=tag=>({tag,className:'',children:[],textContent:'',append(...n){for(const x of n){x.parent=this;this.children.push(x);}},replaceChildren(...n){this.children=[];this.append(...n);},setAttribute(){},focus(){},
  querySelector(){return null;},remove(){if(root===this)root=null;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}});
 const c={activeCharacterId:'hero',gameFlowState:'playing',CharacterActions:{dead:false},setTimeout:fn=>setImmediate(fn),clearTimeout(){},CARD_PACK:{key:'etcitem:990204',media:{}},
  document:{createElement:el,body:{append(n){root=n;}}},OwnedInventory:{items:stacks.map(([uid,count])=>({uid,count,key:'etcitem:990204',slot:null}))},
  MonsterCards:{ready:true,parse:id=>/^\d+$/.test(id),name:id=>'卡'+id,reload:async()=>{reloads++;}},MonsterCardsUI:{face:()=>el('span')},toast:t=>toasts.push(t),logMessage:t=>logs.push(t),
  TmCloud:{cardPackEnabled:true,cardPackStatus:async()=>true,cardPackSaleStatus:async()=>true,pendingCardPackOpen:()=>pending,
   async openCardPack(uid){assert.equal(active++,0,'一次只能開一包');await new Promise(setImmediate);active--;if(opened.length+1===failAt)throw Error('開包結果尚未確認');
    const row=c.OwnedInventory.items.find(r=>r.uid===uid);if(row&&!--row.count)c.OwnedInventory.items=c.OwnedInventory.items.filter(r=>r!==row);opened.push(uid);if(opened.length===leaveAt)c.activeCharacterId='other';return {cardId:String(opened.length)};}}};
 c.window=c;vm.createContext(c);vm.runInContext(source,c);
 const text=n=>n?[n.textContent,...n.children.map(text)].filter(Boolean).join('|'):'';
 return {c,opened,toasts,logs,reloads:()=>reloads,text:()=>text(root)};
}
const run=async(f,uid='a')=>f.c.CardPack.open(uid,f.c.CardPack.batchSize());
test('持有 25 包一次開 10 包，結果列出 10 張，卡冊只重讀一次',async()=>{
 const f=fixture([['a',25]]);assert.equal(f.c.CardPack.batchSize(),10);assert.equal(await run(f),true);
 assert.equal(f.opened.length,10);assert.equal(f.c.OwnedInventory.items[0].count,15);assert.equal(f.reloads(),1);
 assert.match(f.text(),/獲得 10 張卡片/);for(let i=1;i<=10;i++)assert.ok(f.text().includes('卡'+i));assert.doesNotMatch(f.text(),/開啟中/);assert.equal(f.logs.length,1);assert.equal(f.c.CardPack.busy,false);
});
test('不足 10 包開現有數量；分成兩疊會接著開下一疊',async()=>{
 const f=fixture([['a',2],['b',1]]);assert.equal(f.c.CardPack.batchSize(),3);await run(f);assert.deepEqual(f.opened,['a','a','b']);
 assert.equal(fixture([]).c.CardPack.openBatch('a'),false);
});
test('中途失敗：已開出的照樣顯示並說明原因；第一包就失敗則照舊提示',async()=>{
 let f=fixture([['a',10]],{failAt:4});assert.equal(await run(f),true);assert.equal(f.opened.length,3);assert.match(f.text(),/獲得 3 張卡片/);assert.match(f.text(),/已開 3 包後停止：開包結果尚未確認/);assert.equal(f.c.CardPack.busy,false);
 f=fixture([['a',10]],{failAt:1});assert.equal(await run(f),false);assert.equal(f.text(),'');assert.deepEqual(f.toasts,['開包結果尚未確認']);assert.equal(f.c.CardPack.busy,false);
});
test('換角色立刻停止；未確認的上一包先沿用原單號；連點不重複開',async()=>{
 let f=fixture([['a',10]],{leaveAt:2});await run(f);assert.equal(f.opened.length,2);assert.equal(f.text(),'');
 f=fixture([['a',10]],{pending:{uid:'old'}});await run(f);assert.equal(f.opened[0],'old');assert.equal(f.opened[1],'a');
 f=fixture([['a',10]]);const first=run(f);assert.equal(f.c.CardPack.openBatch('a'),false);assert.equal(f.c.CardPack.use('a'),false);await first;assert.equal(f.opened.length,10);
});
test('單包開啟維持原本畫面',async()=>{
 const f=fixture([['a',3]]);await f.c.CardPack.open('a');assert.equal(f.opened.length,1);assert.match(f.text(),/獲得卡片！/);assert.deepEqual(f.toasts,['獲得「卡1」！']);assert.equal(f.logs.length,0);
});
