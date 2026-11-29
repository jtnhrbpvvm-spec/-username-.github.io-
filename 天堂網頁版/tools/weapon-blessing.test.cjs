const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(rows,fail=false){
 const weapon={id:1,kind:'weapon',name:'長劍',type:'sword',mode:'sword',sourceRules:{hitmodifier:2,dmgmodifier:4}};
 const bow={...weapon,id:2,name:'長弓',type:'bow'};
 const scroll={id:40087,kind:'etcitem',name:'對武器施法的卷軸',type:'scroll'};
 const c={INTERFACE_CATALOG:{items:[weapon,bow,scroll]},ITEM_USE_RULES:{definitions:{'weapon:1':{stackable:false,bless:1},'weapon:2':{stackable:false,bless:1},'etcitem:40087':{stackable:true}},handlers:{},maxSizeExclusive:180},
  ItemProperties:require('../data/item-properties.js'),activeCharacterId:'hero',activeCharacterLevel:60,gameFlowState:'playing',job:'騎士',hp:100,mp:50,worldX:0,worldY:0,
  CharacterActions:{available:{weapons:['unarmed','sword']},weapon:'unarmed',dead:false,reset(mode){this.weapon=mode;}},
  CreationRules:{canEquip:()=>true},characterMovementBlocked:()=>false,movementAnimating:()=>false,
  DBGameRules:{syncVitals(){},automaticSkills:(r,l,s)=>s},GameEntry:{saveActive:()=>!fail},document:{querySelector:()=>({})},stats(){},toast(){},Math:Object.create(Math)};
 c.window=c;vm.createContext(c);for(const name of ['weapon-blessing.js','owned-inventory.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',name),'utf8'),c,{filename:name});
 c.OwnedInventory.activate(rows||[{uid:'w',key:'weapon:1',count:1,slot:'weapon',enchant:7,soul:{id:42,lv:2}},{uid:'s',key:'etcitem:990201',count:2,slot:null}]);
 return {c,bag:c.OwnedInventory,api:c.WeaponBlessing};
}
test('三等分機率邊界、每次扣一張，成功加成及前綴且禁止重複祝福',()=>{
 for(const [rng,state]of [[0,'blessed'],[1/3-Number.EPSILON,'blessed'],[1/3,undefined],[2/3-Number.EPSILON,undefined],[2/3,'damaged'],[.999999,'damaged']]){
  const {c,bag,api}=fixture();c.Math.random=()=>rng;assert.equal(api.apply('s','w'),true);
  const w=bag.items.find(e=>e.uid==='w');assert.equal(w.weaponBlessing,state);assert.equal(bag.snapshot.find(e=>e.uid==='s').count,1);
  assert.equal(w.enchant,7);assert.equal(w.soul.lv,2);
  if(state==='blessed'){assert.equal(w.item.name,'祝福的 長劍');assert.deepEqual(c.ItemProperties.attackModifiers(w.item,false),{hit:3,damage:7});assert.equal(api.apply('s','w'),false);assert.equal(bag.snapshot.find(e=>e.uid==='s').count,1);}
  else if(state==='damaged'){assert.equal(w.item.name,'長劍(毀損)');assert.equal(w.slot,null);assert.equal(c.CharacterActions.weapon,'unarmed');assert.equal(bag.use('w'),false);assert.equal(bag.equip('w'),false);assert.equal(api.apply('s','w'),false);}
  else assert.equal(w.slot,'weapon');
 }
});
test('存檔失敗回復卷軸、武器狀態及穿戴',()=>{
 for(const rng of [0,.5,.9]){const {c,bag,api}=fixture(undefined,true),before=JSON.stringify(bag.snapshot);c.Math.random=()=>rng;assert.equal(api.apply('s','w'),false);assert.equal(JSON.stringify(bag.snapshot),before);assert.equal(c.CharacterActions.weapon,'sword');}
});
test('強化值與原生祝福／詛咒不代表已賦予祝福，成功不改動這兩個欄位',()=>{
 for(const enchant of [0,6,9])for(const bless of [0,1,2]){
  const {c,bag,api}=fixture([{uid:'w',key:'weapon:1',count:1,slot:null,enchant,bless},{uid:'s',key:'etcitem:990201',count:1}]);
  assert.equal(api.error(bag.items[0]),'');assert.equal(bag.items[0].weaponBlessing,undefined);
  c.Math.random=()=>0;assert.equal(api.apply('s','w'),true);
  const row=bag.items[0];assert.equal(row.enchant,enchant);assert.equal(row.bless,bless);assert.equal(row.weaponBlessing,'blessed');assert.equal(row.item.name,'祝福的 長劍');
 }
});
test('弓只增加遠攻，原始目錄不受污染；倉庫與重新載入保留狀態',()=>{
 for(const state of ['blessed','damaged']){
  const {c,bag}=fixture([{uid:'w',key:'weapon:2',count:1,slot:null,weaponBlessing:state}]);
  assert.equal(c.INTERFACE_CATALOG.items.find(i=>i.id===2).name,'長弓');
  if(state==='blessed'){assert.deepEqual(c.ItemProperties.attackModifiers(bag.items[0].item,true),{hit:3,damage:7});assert.deepEqual(c.ItemProperties.attackModifiers(bag.items[0].item,false),{hit:0,damage:0});}
  assert.equal(bag.transfer('w',false,0),'');assert.equal(bag.storedItems[0].weaponBlessing,state);
  assert.equal(bag.transfer('w',true,0),'');bag.activate(bag.snapshot);assert.equal(bag.items[0].weaponBlessing,state);
 }
});
test('毀損狀態不能透過直接交易重新裝備，非法狀態拒絕讀入',()=>{
 const {bag}=fixture([{uid:'w',key:'weapon:1',count:1,slot:null,weaponBlessing:'damaged'}]);
 const next=bag.snapshot;next[0].slot='weapon';assert.equal(bag.applyChange(next),false);
 assert.throws(()=>bag.activate([{uid:'w',key:'weapon:1',count:1,weaponBlessing:'invalid'}]),/祝福資料/);
});
test('不變可再嘗試；最後一張卷軸移除；無效目標及倒地不扣卷軸',()=>{
 const {c,bag,api}=fixture();c.Math.random=()=>.5;assert.equal(api.apply('s','w'),true);c.Math.random=()=>0;assert.equal(api.apply('s','w'),true);assert(!bag.snapshot.some(e=>e.uid==='s'));
 const f=fixture(),before=JSON.stringify(f.bag.snapshot);assert.equal(f.api.apply('s','s'),false);assert.equal(f.api.apply('missing','w'),false);f.c.CharacterActions.dead=true;assert.equal(f.api.apply('s','w'),false);assert.equal(JSON.stringify(f.bag.snapshot),before);
});
test('正式物品目錄的編號不衝突，卷軸沿用現有圖示且沒有取得配方',()=>{
 const c={panel(){}};c.window=c;vm.createContext(c);
 for(const name of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','db-active-settings.js','weapon-blessing.js','db-game-rules.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',name),'utf8'),c,{filename:name});
 const matches=c.INTERFACE_CATALOG.items.filter(i=>i.id===c.WeaponBlessing.id);assert.equal(matches.length,1);assert.equal(matches[0].name,'賦予祝福卷軸');
 assert.equal(matches[0].icon,c.INTERFACE_CATALOG.items.find(i=>i.kind==='etcitem'&&i.id===40087).icon);
 assert(!c.DBGameRules.craftRecipes().some(r=>r.new_item===c.WeaponBlessing.id));
});
