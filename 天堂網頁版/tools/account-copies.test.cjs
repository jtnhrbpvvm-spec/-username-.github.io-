const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f),'utf8');
const plain=x=>JSON.parse(JSON.stringify(x));
const CARDS='lineage-web-transform-cards-v1:',TDJ='lineage-web-tdj-systems-v1:';
function fixture({cards={},dolls={},wuhun={},active={},prizes}={}){
 const store=new Map(),roles=['a','b','c'].map(id=>({id,collection:[]}));
 const c={activeCharacterId:'b',entryAccount:'t',entryCharacters:roles,DOLL_ID_ALIASES:{80346:55006},addEventListener(){},
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}};
 if(prizes!==undefined)c.TmCloud={accountPrizes:(kind,id)=>prizes===null?null:prizes[kind+':'+id]||0};
 c.window=c;vm.createContext(c);vm.runInContext(read('account-collections.js'),c);
 for(const {id} of roles){
  const now=active[id]||{};
  store.set(CARDS+id,JSON.stringify({owned:cards,active:now.card??null}));
  store.set(TDJ+id,JSON.stringify({pets:{},petActives:[],dolls:{owned:dolls,active:now.doll??null},wuhun:{owned:wuhun,active:now.soul??null,ringV:2,ringSlots:[],rings:{}}}));
 }
 return {c,A:c.AccountCollections,roles,store,active:id=>[JSON.parse(store.get(CARDS+id)).active,JSON.parse(store.get(TDJ+id)).dolls.active,JSON.parse(store.get(TDJ+id)).wuhun.active]};
}
const use={card:'死騎',doll:'55006',soul:'9'};
test('持有數比其他角色使用的份數多就能用，用滿才擋下',()=>{
 const f=fixture({active:{a:use}});
 for(const [kind,id] of [['cards','死騎'],['dolls',55006],['wuhun','9']]){
  assert.equal(f.A.users(kind,id),1);assert.equal(f.A.reserved(kind,id,1),true);assert.equal(f.A.reserved(kind,id,2),false);assert.equal(f.A.reserved(kind,id),true);
 }
 const g=fixture({active:{a:use,c:use}});assert.equal(g.A.reserved('cards','死騎',2),true);assert.equal(g.A.reserved('cards','死騎',3),false);
 g.c.activeCharacterId='a';assert.equal(g.A.users('cards','死騎'),1,'自己不算在其他角色內');assert.equal(g.A.users('dolls',null),0);
});
test('整理帳號時同一種最多保留持有數個角色，超出的才解除',()=>{
 for(const [count,kept] of [[1,1],[2,2],[3,3]]){
  const f=fixture({cards:{死騎:count},dolls:{55006:count},wuhun:{9:count},active:{a:use,b:use,c:use}});f.A.reconcile(f.roles,'t');
  assert.deepEqual(['a','b','c'].map(id=>f.active(id).filter(Boolean).length),[0,1,2].map(i=>i<kept?3:0));
 }
 const f=fixture({dolls:{55006:1,80346:1},active:{a:{doll:'55006'},b:{doll:'80346'}}});f.A.reconcile(f.roles,'t');assert.ok(f.active('b')[1],'同一隻的舊編號合併計算');
});
test('雲端轉蛋數量一起計算；還沒載入時不清除使用狀態',()=>{
 const active={a:use,b:use};
 let f=fixture({active,prizes:{'style:死騎':2,'doll:55006':2,'wuhun:9':2}});f.A.reconcile(f.roles,'t');assert.deepEqual(f.active('b'),['死騎','55006','9']);
 f=fixture({active,cards:{死騎:1},prizes:{'style:死騎':1,'doll:55006':1,'wuhun:9':1}});f.A.reconcile(f.roles,'t');assert.deepEqual(f.active('b'),['死騎',null,null]);assert.deepEqual(f.active('a'),['死騎','55006','9']);
 f=fixture({active,prizes:null});f.A.reconcile(f.roles,'t');assert.deepEqual(f.active('b'),['死騎','55006','9']);
});
test('儲存一個角色不會動到其他角色的使用狀態',()=>{
 const f=fixture({cards:{死騎:2},active:{a:use}});f.A.save('cards','b',{owned:{死騎:2},active:'死騎'});assert.equal(f.active('a')[0],'死騎');assert.equal(f.active('b')[0],'死騎');
 f.A.save('cards','b',{owned:{死騎:2},active:null});assert.equal(f.active('a')[0],'死騎');
});
test('武魂實際流程：第二個角色能裝備，融合與獻祭保留所有使用中的份數',()=>{
 const f=fixture(),c=f.c;Object.assign(c,{Math:Object.create(Math),gameFlowState:'playing',gameCatalogData:{dolls:[]},bossEnchantData:[],queueMicrotask(){},render(){},toasts:[],flash(){},wuhunImage(){},CharacterActions:{dead:false}});c.toast=t=>c.toasts.push(t);
 vm.runInContext(read('tdj-systems-data.js'),c);const s=read('tdj-systems.js'),cut=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b));
 vm.runInContext(cut('  const dolls =','  const dollImage =')+cut('  // 可消耗數量','  const DOLL_FUSION_RATES')+cut('  function fusionMaterials','  function dollFusionPool')+cut('  function refreshSoulStats','  // 進出遊戲')+';this.api={equip:equipWuhun,unequip:unequipWuhun,recipe:soulFusionRecipe,fuse:fuseSoul,change:changeRings,freeDolls,state:()=>state,reload(){owner="";ensure()}};',c);
 const soul=vm.runInContext("wuhunData.find(w=>w.tier==='下品').id",c),set=(id,owned,active)=>f.store.set(TDJ+id,JSON.stringify({dolls:{owned:{},active:null},wuhun:{owned:{[soul]:owned},active,ringV:2,ringSlots:[],rings:{}}}));
 const load=(owned,a,b=null,third=null)=>{set('a',owned,a);set('b',owned,b);set('c',owned,third);c.api.reload();};
 load(1,String(soul));assert.equal(c.api.equip(soul),false);assert.match(c.toasts.at(-1),/其他角色使用中/);
 load(2,String(soul));assert.equal(c.api.equip(soul),true);assert.equal(f.active('a')[2],String(soul));assert.equal(f.active('b')[2],String(soul));
 load(6,String(soul),String(soul));assert.equal(c.api.recipe(0).available,4);assert.equal(c.api.fuse(0),false);assert.equal(c.api.state().wuhun.owned[soul],6);
 load(7,String(soul),String(soul));assert.equal(c.api.recipe(0).available,5);c.Math.random=()=>.999;assert.ok(c.api.fuse(0));assert.equal(c.api.state().wuhun.owned[soul],2);
 load(2,String(soul),null,String(soul));assert.equal(c.api.change('offer',soul),false,'兩個角色都在用，不能獻祭');
});
test('雲端轉蛋數量以帳號為準：未載入、換帳號回傳未知，未開放雲端商城視為 0',()=>{
 const s=read('cloud-account.js'),c={config:{economyEnabled:true},user:{id:'u1'}};c.window=c;c.activeCharacterId=null;vm.createContext(c);
 vm.runInContext(s.slice(s.indexOf(' let prizeOwner=null'),s.indexOf(' const pendingKey=(uid,characterId)'))+';this.api={rememberPrizes,prizeOwned,accountPrizes};',c);
 assert.equal(c.api.accountPrizes('doll','55006'),null);
 c.api.rememberPrizes('u1','a',{prizes:[{kind:'doll',id:'55006',quantity:2}]});
 assert.equal(c.api.prizeOwned('doll','55006'),0,'進入角色前舊查詢為 0');assert.equal(c.api.accountPrizes('doll','55006'),2);assert.equal(c.api.accountPrizes('doll','1'),0);
 c.user={id:'u2'};assert.equal(c.api.accountPrizes('doll','55006'),null);c.config.economyEnabled=false;assert.equal(c.api.accountPrizes('doll','55006'),0);
});
const stonesOf=rows=>rows.map(row=>row&&plain(row.bossEnchant?.stones||null));
test('附魔石第一次合併相加，之後重複整理不再增加',()=>{
 const f=fixture();f.roles[0].bossEnchant={stones:{62000:3},weapons:{w:{id:62000,lv:1}}};f.roles[1].bossEnchant={stones:{62000:2,62001:1},weapons:{}};
 let rows=[...f.A.reconcile(f.roles,'t'),null];
 for(let i=0;i<3;i++){assert.deepEqual(stonesOf(rows),[...Array(3).fill({62000:5,62001:1}),null]);rows=f.A.reconcile(rows,'t');}
 assert.deepEqual(plain(rows[0].bossEnchant.weapons),{w:{id:62000,lv:1}});assert.deepEqual(plain(rows[1].bossEnchant.weapons),{});
 assert.equal(fixture().A.reconcile(fixture().roles,'t')[0].bossEnchant,undefined,'沒有附魔資料就不新增欄位');
 const g=fixture();g.store.set(TDJ+'a',JSON.stringify({enchant:{stones:{62000:4}}}));g.roles[1].bossEnchant={stones:{62000:1}};
 assert.deepEqual(stonesOf(g.A.reconcile(g.roles,'t'))[2],{62000:5},'只存在舊位置的也要算');
});
test('存檔時同步給其他角色，用完不會復活；新角色直接共用',()=>{
 const f=fixture();f.roles[0].bossEnchant={stones:{62000:1}};let rows=f.A.reconcile(f.roles,'t');
 rows[1]={...rows[1],bossEnchant:{...rows[1].bossEnchant,stones:{}}};rows=f.A.shareStones(rows,1);
 assert.deepEqual(stonesOf(rows),[{},{},{}]);assert.deepEqual(stonesOf(f.A.reconcile(rows,'t')),[{},{},{}]);
 rows[0]={...rows[0],bossEnchant:{...rows[0].bossEnchant,stones:{62001:7}}};rows=f.A.shareStones(rows,0);rows.push({id:'new',collection:[]});
 assert.deepEqual(stonesOf(f.A.reconcile(rows,'t')),Array(4).fill({62001:7}));
});
test('刪除角色後附魔石留在帳號；刪到最後一個也能由新角色接續',()=>{
 const f=fixture();f.roles[0].bossEnchant={stones:{62000:3}};let rows=f.A.reconcile(f.roles,'t');
 rows=[null,rows[1],null];assert.deepEqual(stonesOf(f.A.reconcile(rows,'t')),[null,{62000:3},null]);
 f.c.entryAccount='t';f.A.archive(rows[1]);
 assert.deepEqual(stonesOf(f.A.reconcile([{id:'new',collection:[]}],'t')),[{62000:3}]);
});
