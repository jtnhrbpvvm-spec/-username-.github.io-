const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const stages=[[600350,600351,3000,10000000,80],[600351,600352,5000,20000000,60],[600352,600353,8000,30000000,40]];
const copies=value=>JSON.parse(JSON.stringify(value));
const item=(id,uid='base')=>({key:'armor:'+id,uid,count:1,slot:null,socketCount:3,awakening:2,weaponBlessing:'blessed',bless:1});
const currency=(key,count)=>({key,uid:key,count,slot:null});
function fixture(initial,random=[],reject=false){
 let bag=copies(initial),saves=0,sockets=0,uid=0,effect=null;
 const c={panel(){},hp:100,mp:100,job:'騎士',activeCharacterLevel:80,Math:Object.create(Math),crypto:{randomUUID:()=>`new-${++uid}`},document:{addEventListener(){}},uiElement:()=>({children:[],value:'',append(...items){this.children.push(...items);},get valueAsNumber(){return Number(this.value);}})};
 c.window=c;c.Math.random=()=>{assert.ok(random.length,'unexpected random roll');return random.shift();};vm.createContext(c);
 for(const name of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','db-active-settings.js','removed-items.js','db-game-rules.js'])vm.runInContext(fs.readFileSync(path.join(root,'data',name),'utf8'),c,{filename:name});
 c.OwnedInventory={get snapshot(){return copies(bag);},rollNewSockets(rows,start){sockets+=rows.length-start;},applyChange(next,vitals){saves++;effect=vitals;if(reject)return false;bag=copies(next);return true;}};
 return {rules:c.DBGameRules,c,get bag(){return bag;},get saves(){return saves;},get sockets(){return sockets;},get effect(){return effect;}};
}
const getRecipe=(f,product)=>f.rules.craftRecipes().find(r=>r.npcid===111404&&r.new_item===product&&r.upgradeBase);
const total=(bag,key)=>bag.filter(r=>r.key===key).reduce((n,r)=>n+r.count,0);
test('三階臂章升階材料與機率正確，失敗保留原 UID／孔數／覺醒／祝福，成功只換編號',()=>{
 for(const [base,product,crystals,gold,rate] of stages){
  for(const success of [false,true]){
   const before=item(base),f=fixture([before,currency('etcitem:39287',crystals+10),currency('etcitem:40308',gold+20)],[(rate+(success?-1:0))/100]);
   const r=getRecipe(f,product);assert.ok(r);assert.equal(r.rnd,rate);assert.equal(r.residue_item,base);
   assert.deepEqual(copies(f.rules.craftMaterials(r).map(m=>[m.key,m.count,m.enchant])),[['armor:'+base,1,0],['etcitem:39287',crystals,0],['etcitem:40308',gold,0]]);
   const result=f.rules.craftBatch(r.npcid,r.id,true,1);assert.equal(result.attempted,1);
   assert.match(result.message,success?/成功/:/失敗.*原臂章已保留/);
   assert.deepEqual(f.bag.find(row=>row.uid===before.uid),{...before,key:'armor:'+(success?product:base)});
   assert.equal(total(f.bag,'etcitem:39287'),10);assert.equal(total(f.bag,'etcitem:40308'),20);
   assert.equal(f.saves,1);assert.equal(f.sockets,0);assert.equal(f.effect.skipAutoSell,true);
  }
 }
});
test('批量升階每件臂章只抽一次，成功失敗混合時扣除正確材料且不複製裝備',()=>{
 const first=item(600350,'A'),second={...item(600350,'B'),socketCount:1};
 const f=fixture([first,second,currency('etcitem:39287',6000),currency('etcitem:40308',20000000)],[.1,.95]);
 const r=getRecipe(f,600351),action={},qty=f.rules.craftQuantity(r,action,true);qty.controls.children[1].onclick();assert.equal(qty.read(),2);
 assert.equal(f.rules.craftBatch(r.npcid,r.id,true,3).attempted,0);assert.equal(f.saves,0);
 const result=f.rules.craftBatch(r.npcid,r.id,true,2);assert.equal(result.attempted,2);assert.match(result.message,/成功 1 次，失敗 1 次/);
 assert.deepEqual(f.bag,[{...first,key:'armor:600351'},second]);assert.equal(f.saves,1);assert.equal(f.sockets,0);
});
test('已穿戴、鎖定、毀損、材料不足及存檔失敗，皆不得扣除原臂章或材料',()=>{
 for(const base of [{...item(600350),slot:'shield'},{...item(600350),locked:true},{...item(600350),weaponBlessing:'damaged'},item(600350)]){
  const initial=[base,currency('etcitem:39287',3000),currency('etcitem:40308',9999999)];
  // 前三個情境材料充足，單獨證明裝備不可用；最後一個情境金幣差1。
  if(base.slot||base.locked||base.weaponBlessing==='damaged')initial[2].count=10000000;
  const f=fixture(initial),r=getRecipe(f,600351);
  assert.equal(f.rules.craftBatch(r.npcid,r.id,true,1).attempted,0);assert.equal(f.saves,0);assert.deepEqual(f.bag,initial);
 }
 const initial=[item(600350),currency('etcitem:39287',3000),currency('etcitem:40308',10000000)];
 const f=fixture(initial,[.1],true),r=getRecipe(f,600351);assert.match(f.rules.craftBatch(r.npcid,r.id,true,1).message,/無法存檔/);assert.deepEqual(f.bag,initial);
});
test('四個100%覺醒臂章配方保留，皆可使用+10臂章、5顆對應龍魂石、5,000萬金幣完成',()=>{
 for(const [stone,output] of [[350057,600354],[350058,600357],[350059,600360],[350060,600363]]){
  const f=fixture([item(600353),currency('etcitem:'+stone,5),currency('etcitem:40308',50000000)],[.99]);
  const r=f.rules.craftRecipes().find(r=>r.npcid===111404&&r.new_item===output&&r.rnd===100);assert.ok(r);assert.deepEqual(copies(f.rules.craftMaterials(r).map(m=>[m.key,m.count])),[['armor:600353',1],['etcitem:'+stone,5],['etcitem:40308',50000000]]);
  assert.equal(f.rules.craftBatch(r.npcid,r.id,true,1).attempted,1);assert.equal(f.bag.length,1);assert.equal(f.bag[0].key,'armor:'+output);assert.equal(f.saves,1);
 }
});
test('完整材料稽核：三階升階及四種覺醒正常；保留已停用的舊兌換憑證政策',()=>{
 const r=JSON.parse(execFileSync(process.execPath,[path.join(root,'tools/crafting-material-audit.cjs'),'--json'],{encoding:'utf8'}));
 assert.deepEqual(r.failed.filter(x=>[600351,600352,600353,600354,600357,600360,600363].includes(x.productId)),[]);
});
