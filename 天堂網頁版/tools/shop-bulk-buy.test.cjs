const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f),'utf8'),products=require('../data/diamond-shop-data.js');
const pack=products.find(p=>p.itemId===990204),scroll=products.find(p=>p.itemId===990202);
function shop({cloud=false,failAt=0,leaveAt=0,yes=true}={}){
 const calls=[],asked=[],progress=[];let active=0;
 const c={asked,calls,progress,gameFlowState:'playing',activeCharacterId:'hero',CARD_PACK:{id:990204},confirm:t=>{asked.push(t);return yes;}};
 const one=name=>async()=>{assert.equal(active++,0,'一次只能有一筆進行中');await new Promise(setImmediate);active--;calls.push(name);
  if(calls.length===failAt)throw Error('鑽石不足。');if(calls.length===leaveAt)c.activeCharacterId='other';};
 c.window=c;c.TmCloud={buyCardPack:one('beta'),buyDiamondShopItem:one('wallet')};
 c.CardPack={available:()=>true,canBuy:()=>true,check:async()=>{}};
 c.GameEntry={buyDiamondProduct:(id,n)=>calls.push([id,n])};
 vm.createContext(c);const s=read('diamond-commerce.js');
 vm.runInContext('let busy=false,notice="",reloads=0;const usesCloudWallet=()=>'+cloud+',render=()=>{},loadCloudGacha=async()=>{reloads++},status={set textContent(v){progress.push(v)}},win={querySelector:()=>status};'
  +s.slice(s.indexOf(' const BULK_BUY=10;'),s.indexOf(' // 扭蛋機（2026-11-17）'))+';this.buy=(...a)=>buyProduct(...a);this.state=()=>({busy,notice,reloads});',c);
 return c;
}
test('卡包買 10 個：逐筆送出 10 張單據，確認金額為總價',async()=>{
 const c=shop();await c.buy(pack,'卡片抽卡包',false,10);
 assert.equal(c.calls.length,10);assert.deepEqual(c.asked,['花費 100 鑽石購買 卡片抽卡包 × 10？']);assert.equal(c.progress.at(-1),'購買中 10／10…');
 assert.equal(c.state().notice,'已購買 卡片抽卡包 × 10。');assert.equal(c.state().busy,false);
 const w=shop({cloud:true});await w.buy(pack,'卡片抽卡包',false,10);assert.equal(w.calls.length,10);assert.equal(w.state().reloads,1);
});
test('中途失敗或換角色立刻停止，顯示實際買到的數量；取消不購買',async()=>{
 let c=shop({failAt:4});await c.buy(pack,'卡片抽卡包',false,10);assert.equal(c.calls.length,4);assert.equal(c.state().notice,'已買到 卡片抽卡包 × 3，其餘未完成：鑽石不足。');assert.equal(c.state().busy,false);
 c=shop({failAt:1});await c.buy(pack,'卡片抽卡包',false,10);assert.equal(c.state().notice,'鑽石不足。');
 c=shop({leaveAt:2});await c.buy(pack,'卡片抽卡包',false,10);assert.equal(c.calls.length,2);
 c=shop({yes:false});await c.buy(pack,'卡片抽卡包',false,10);assert.equal(c.calls.length,0);
});
test('買 1 個與確認上次購買都只送 1 筆；修復捲 10 個一次扣款',async()=>{
 const c=shop();await c.buy(pack,'卡片抽卡包');await c.buy(pack,'卡片抽卡包',true);assert.equal(c.calls.length,2);assert.equal(c.asked.length,1);
 const s=shop();await s.buy(scroll,'修復捲',false,10);assert.equal(JSON.stringify(s.calls),'[[990202,10]]');assert.deepEqual(s.asked,['花費 3000 鑽石購買 修復捲 × 10？']);
});
test('本機扣款全部成功或全部不扣',()=>{
 const s=read('entry-flow.js'),c={gameFlowState:'playing',activeCharacterId:'h',CARD_PACK:{id:990204},DIAMOND_SHOP_PRODUCTS:products,entryCharacters:[{id:'h',diamonds:3500}],got:[],ok:true};
 c.window=c;c.OwnedInventory={receive:(k,id,n)=>c.ok&&!!c.got.push([id,n])};vm.createContext(c);
 vm.runInContext(s.slice(s.indexOf('function buyDiamondProduct('),s.indexOf('window.GameEntry={')),c);
 const left=()=>c.entryCharacters[0].diamonds;
 c.ok=false;assert.throws(()=>c.buyDiamondProduct(990202,10),/未扣鑽石/);assert.equal(left(),3500);
 c.ok=true;c.buyDiamondProduct(990202,10);assert.equal(left(),500);assert.deepEqual(c.got,[[990202,10]]);
 assert.throws(()=>c.buyDiamondProduct(990202,10),/鑽石不足/);c.buyDiamondProduct(990202);assert.equal(left(),200);
 for(const n of [0,-1,1.5,101,NaN])assert.throws(()=>c.buyDiamondProduct(990202,n),/數量有誤/);
});
