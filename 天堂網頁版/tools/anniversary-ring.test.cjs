const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f),'utf8');
function fixture(id,count=1,slot=null){
 const toasts=[];let rows=[{uid:'r',key:'armor:'+id,count:1,slot,socketCount:2},{uid:'s',key:'etcitem:60237',count,slot:null}];
 const item=key=>{const [kind,n]=key.split(':');return {id:+n,kind,name:key,type:kind==='armor'?'ring':'scroll',sourceRules:{safenchant:-1}};};
 const c={gameFlowState:'playing',CharacterActions:{dead:false},ITEM_USE_RULES:{definitions:{'etcitem:60237':{bless:1}}},Math:Object.create(Math),toast:t=>toasts.push(t),document:{querySelector:()=>({})},
  OwnedInventory:{get items(){return rows.map(r=>({...r,item:item(r.key)}));},get snapshot(){return structuredClone(rows);},applyChange(next){rows=next;return true;},displayName:e=>e.key}};
 c.window=c;vm.createContext(c);vm.runInContext(read('item-effects.js'),c);
 return {c,api:c.ItemEffects,toasts,rows:()=>rows};
}
test('三種戒指各階機率邊界：成功換下一編號並保留孔數，失敗維持原樣，都扣一張',()=>{
 for(const base of [404050,404056,404062])for(const [stage,rate] of [20,15,10,5,5].entries()){
  for(const [roll,next] of [[rate/100-1e-9,1],[rate/100,0]]){
   const f=fixture(base+stage,2,'ring1');f.c.Math.random=()=>roll;
   assert.equal(f.api.applyEnchant('s','r','anniversaryRing'),true);
   assert.deepEqual(f.rows()[0],{uid:'r',key:'armor:'+(base+stage+next),count:1,slot:'ring1',socketCount:2});
   assert.equal(f.rows()[1].count,1);
  }
 }
});
test('+5 與其他飾品不能使用，卷軸不消耗',()=>{
 for(const id of [404055,404061,404067,404049,404068,70220]){const f=fixture(id);assert.equal(f.api.applyEnchant('s','r','anniversaryRing'),false);assert.equal(f.rows()[1].count,1);}
});
test('批次強化到 +5 停止，剩餘卷軸保留；停止階級不可超過 5',()=>{
 const f=fixture(404050,9);f.c.Math.random=()=>0;
 assert.equal(f.api.batchEnchant('s',['r'],6),false);
 assert.equal(f.api.batchEnchant('s',['r'],5),true);assert.equal(f.rows()[0].key,'armor:404055');assert.equal(f.rows()[1].count,4);
 const g=fixture(404062,9);g.c.Math.random=()=>.99;
 assert.equal(g.api.batchEnchant('s',['r'],5),true);assert.deepEqual(g.rows().map(r=>r.key),['armor:404062']);
});
test('圖鑑下一階編號',()=>{
 const {api}=fixture(404050);assert.equal(api.nextEarringId(404050),404051);assert.equal(api.nextEarringId(404055),null);assert.equal(api.nextEarringId(404066),404067);assert.equal(api.nextEarringId(70220),70221);
});
test('羊男的寶箱只有一種獎勵：羊男的硬幣 1～2000',()=>{
 const source=read('db-game-rules.js'),start=source.indexOf("  tables.set('etcitem_box',[...rows('etcitem_box').filter(row=>row.box_item_id!==86004)");
 const tables=new Map([['etcitem_box',[{box_item_id:86004,get_item_id:86003,random:500,randomint:1000000,min_count:1000000,max_count:1000000},{box_item_id:1,get_item_id:2}]]]);
 vm.runInNewContext(source.slice(start,source.indexOf('  const split=value=>',start)),{tables,rows:n=>tables.get(n)});
 const boxes=tables.get('etcitem_box');assert.equal(boxes.length,2);
 const box=boxes.filter(r=>r.box_item_id===86004);assert.equal(box.length,1);
 assert.equal(box[0].get_item_id,86003);assert.equal(box[0].min_count,1);assert.equal(box[0].max_count,2000);assert.equal(box[0].random,box[0].randomint);
});
test('羊男的寶箱掉落：只加新遺忘之島與新傲慢之塔 1～10 樓，機率同羊男的硬幣',()=>{
 const source=read('db-game-rules.js').replace(/\r\n/g,'\n'),start=source.indexOf('  const clothDrops='),end=source.indexOf('  const spiritTombElementDrops',start);
 const drops=vm.runInNewContext(source.slice(start,end)+';addedMapDrops');
 const coin=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/database/table-194.js'),'utf8').match(/\[86003,[^\]]*\]/)[0]).at(-1);
 const maps=[...drops].filter(([,d])=>d.ids.includes(86004));
 assert.deepEqual(maps.map(([m])=>m),[1700,...Array.from({length:10},(_,i)=>3301+i)]);
 for(const [,d] of maps)assert.equal(d.chance,coin);
});
