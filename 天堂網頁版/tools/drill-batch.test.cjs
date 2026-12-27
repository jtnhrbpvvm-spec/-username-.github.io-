const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(rate=5,count=20,fail=false){
 const weapon={id:1,kind:'weapon',name:'長劍',type:'sword',mode:'sword',sourceRules:{}},ring={id:12,kind:'armor',name:'戒指',type:'ring',ac:0,sourceRules:{}},tool={id:37001,kind:'armor',name:'初級打洞器',type:'aidl2',drillRate:rate,sourceRules:{}};
 let saves=0;const c={INTERFACE_CATALOG:{items:[weapon,ring,tool]},ITEM_USE_RULES:{definitions:{'weapon:1':{stackable:false,bless:1},'armor:12':{stackable:false,bless:1},'armor:37001':{stackable:true}},handlers:{},maxSizeExclusive:251},
  ItemProperties:require('../data/item-properties.js'),activeCharacterId:'hero',activeCharacterLevel:60,gameFlowState:'playing',job:'騎士',hp:100,mp:50,worldX:0,worldY:0,
  CharacterActions:{available:{weapons:['unarmed','sword']},weapon:'unarmed',dead:false,reset(m){this.weapon=m;}},CreationRules:{canEquip:()=>true},characterMovementBlocked:()=>false,movementAnimating:()=>false,
  DBGameRules:{syncVitals(){},automaticSkills:(r,l,s)=>s,rows:()=>[],reduction:()=>0},PlayerClassStats:{read:()=>({level:60,attributes:{dex:12,wis:12},equipmentSets:{}})},
  GameEntry:{saveActive:()=>{saves++;return !c.fail;}},document:{querySelector:()=>({})},stats(){},toast(){},Math:Object.create(Math)};
 c.fail=false;c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../data/owned-inventory.js'),'utf8'),c);
 c.OwnedInventory.activate([{uid:'w',key:'weapon:1',count:1,slot:'weapon',enchant:7,socketCount:1},{uid:'r',key:'armor:12',count:1,slot:null},{uid:'full',key:'armor:12',count:1,slot:null,socketCount:3},{uid:'t',key:'armor:37001',count,slot:null}]);
 c.fail=fail;saves=0;return {c,bag:c.OwnedInventory,holes:id=>c.OwnedInventory.snapshot.find(e=>e.uid===id).socketCount||0,left:()=>c.OwnedInventory.snapshot.find(e=>e.uid==='t')?.count||0,saves:()=>saves};
}
const plain=x=>JSON.parse(JSON.stringify(x));
test('打滿就換下一件，只扣實際用掉的數量，整批存檔一次',()=>{
 const s=fixture(100);const r=s.bag.batchDrill('t',['w','r'],20,3);assert.equal(r.used,5);assert.equal(r.holes,5);assert.deepEqual([s.holes('w'),s.holes('r'),s.left()],[3,3,15]);assert.equal(s.saves(),1);
 assert.deepEqual(plain(r.rows).map(x=>[x.uid,x.from,x.to,x.used]),[['w',1,3,2],['r',0,3,3]]);assert.equal(s.bag.snapshot.find(e=>e.uid==='w').enchant,7);
});
test('每次獨立判定機率，數量用完就停，剛好用完時移除打洞器',()=>{
 const s=fixture(5,6);const rolls=[.05,.0499,.9,.9,.01,.9];s.c.Math.random=()=>rolls.shift();const r=s.bag.batchDrill('t',['w','r'],6,3);assert.equal(r.used,6);assert.deepEqual([s.holes('w'),s.holes('r')],[3,0]);assert.equal(plain(r.rows)[1].used,1);assert.equal(s.left(),0);assert.equal(s.bag.snapshot.some(e=>e.uid==='t'),false);
});
test('目標洞數、已達目標不消耗；全失敗保留孔數與裝備',()=>{
 let s=fixture(100);assert.equal(s.bag.batchDrill('t',['w','r'],20,1).used,1);assert.deepEqual([s.holes('w'),s.holes('r'),s.left()],[1,1,19]);assert.equal(s.bag.batchDrill('t',['w','r'],19,1),null);assert.equal(s.left(),19);
 s=fixture(5);s.c.Math.random=()=>.99;const r=s.bag.batchDrill('t',['w'],8,3);assert.deepEqual([r.used,r.holes,s.holes('w'),s.left()],[8,0,1,12]);
});
test('無效內容與存檔失敗都不變更背包',()=>{
 const s=fixture(100),before=plain(s.bag.snapshot);for(const a of [['x',['w'],1,3],['t',[],1,3],['t',['full'],1,3],['t',['w','none'],1,3],['t',['w'],0,3],['t',['w'],21,3],['t',['w'],1.5,3],['t',['w'],1,4],['w',['r'],1,3],['t',['t'],1,3]])assert.equal(s.bag.batchDrill(...a),null,JSON.stringify(a));
 s.c.CharacterActions.dead=true;assert.equal(s.bag.batchDrill('t',['w'],1,3),null);s.c.CharacterActions.dead=false;assert.deepEqual(plain(s.bag.snapshot),before);
 const f=fixture(100,20,true),old=plain(f.bag.snapshot);assert.equal(f.bag.batchDrill('t',['w'],5,3),null);assert.deepEqual(plain(f.bag.snapshot),old);
});
