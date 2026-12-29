const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..','data',f+'.js'),'utf8'),g={PLAYER_ABILITY_DATA:{skills:{}},OwnedInventory:{items:[]}};
g.window=g;vm.createContext(g);vm.runInContext(read('player-ability-rules'),g);
const R=g.PlayerAbilityRules||vm.runInContext('PlayerAbilityRules',g),me={level:70,attributes:{int:35}},mob=(level,mr)=>({spawn:{npc:{level,mr}}});
test('奇古獸每強化 2 加 5% 命中，攻擊魔法不受影響',()=>{
 const t=mob(70,80),base=R.magicDamageChance(me,t);assert.equal(base,55);
 for(const [e,add]of [[undefined,0],[0,0],[1,0],[2,5],[3,5],[7,15],[10,25],[-2,0]])assert.equal(R.kiringkuHitChance(me,t,e),base+add,'+'+e);
 assert.equal(R.magicDamageChance(me,t),base);
});
test('上下限 5%～95%，低於 5% 的目標先補足差距才會上升',()=>{
 assert.equal(R.kiringkuHitChance(me,mob(70,0),15),95);assert.equal(R.kiringkuHitChance(me,mob(120,200),10),5);
 assert.equal(R.kiringkuHitChance(me,mob(70,190),4),10);
});
test('普通攻擊與能力視窗都用到強化值',()=>{
 assert.match(read('island-combat'),/const equippedWeapon=[^\n]+\n\s*const landed=kiringku\?Math\.random\(\)\*100<PlayerAbilityRules\.kiringkuHitChance\(profile,mob,equippedWeapon\?\.enchant\)/);
 assert.match(read('character-bag-panels'),/奇古獸命中修正[^\n]+kiringkuEnchantHit/);
});
