const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('油傘女只多開放武器 1003，其他武器與同編號物品不受影響',()=>{
 const w=(kind,id)=>({kind,id,allowed:['騎士']});
 const c={INTERFACE_CATALOG:{items:[w('weapon',1003),w('weapon',1004),w('armor',1003)],skills:[]},ITEM_USE_RULES:{definitions:{}}};
 vm.createContext(c);vm.runInContext(fs.readFileSync(__dirname+'/../data/oil-parasol-rules.js','utf8'),c);
 const has=(kind,id)=>c.INTERFACE_CATALOG.items.find(i=>i.kind===kind&&i.id===id).allowed.includes('油傘女');
 assert.equal(has('weapon',1003),true);assert.equal(has('weapon',1004),false);assert.equal(has('armor',1003),false);
});
