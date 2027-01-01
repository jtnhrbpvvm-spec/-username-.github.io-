const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const c={INTERFACE_CATALOG:{items:[{kind:'etcitem',id:40323}]},ITEM_USE_RULES:{definitions:{'etcitem:40323':{}}}};c.window=c;
vm.runInNewContext(fs.readFileSync(__dirname+'/../data/awakening.js','utf8'),c);const A=c.Awakening;
const gear=(id,enchant,safe=-1,more={})=>({count:1,...(enchant===undefined?{}:{enchant}),item:{kind:'armor',id,sourceRules:{safenchant:safe}},...more});
test('六類專屬升級裝備達 +6 或 6 階可覺醒，未達不行',()=>{
 const ok=[[21230,6],[21230,9],[70226],[70228],[70235],[70246],[301036],[301059],[404175],[404179],[404186],[404196],[404209],[600350],[600353],[600354],[600357],[600365]];
 const no=[[21230,5],[21230],[70220],[70225],[70229],[70238],[301030],[301035],[404174],[404180],[404195],[404200]];
 for(const [id,e] of ok)assert.equal(A.reason(gear(id,e)),'',id);for(const [id,e] of no)assert.match(A.reason(gear(id,e)),/6 階/,id);
 assert.equal(A.level(gear(70228)),8);assert.equal(A.level(gear(404179)),10);assert.equal(A.level(gear(404196)),6);assert.equal(A.level(gear(600365)),12);assert.equal(A.level(gear(21230,9)),9);
});
test('耳環只看階，不看「+」值；其他無法強化的裝備與一般規則不變',()=>{
 assert.match(A.reason(gear(70220,9)),/6 階/);assert.equal(A.reason(gear(340000,9)),'此裝備無法強化，不能覺醒。');assert.equal(A.reason({count:1,enchant:9,item:{kind:'weapon',id:404186,sourceRules:{safenchant:-1}}}),'此裝備無法強化，不能覺醒。');
 assert.equal(A.reason(gear(20001,6,4)),'');assert.match(A.reason(gear(20001,5,4)),/\+6/);assert.match(A.reason(gear(600353,0,-1,{unid:true})),/鑑定/);
});
test('會被當成升階材料的裝備有提醒',()=>{for(const id of [404175,404178,600353,301039,301059])assert(A.losesOnCraft(gear(id)));for(const id of [404179,600350,600354,70226,21230,404186])assert(!A.losesOnCraft(gear(id)));});
