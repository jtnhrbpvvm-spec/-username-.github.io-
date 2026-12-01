const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../data/portable-teleport.js'),'utf8');
function fixture(){
 let rows=[{uid:'a',key:'etcitem:40308',count:100},{uid:'b',key:'etcitem:40308',count:100},{uid:'p',key:'etcitem:40010',count:10}],hook=async()=>{},fail=false,throws=false,wall=false,commits=0,prepares=0;
 const c={PORTABLE_TELEPORT_ROUTES:[{id:1,name:'村莊',category:'village',mapId:4,x:10,y:10,price:150,minLevel:1,maxLevel:200,monsters:['安普'],drops:['皮革']}],gameFlowState:'playing',activeCharacterId:'hero',activeCharacterLevel:30,activeMapId:0,worldX:1,worldY:2,document:{addEventListener(){},createElement(){return {setAttribute(){},append(){}}},querySelector(){return {append(){}}}},setInterval(){},CharacterActions:{dead:false},TeleportMapRules:{0:{escapable:true,usableItem:true},4:{escapable:true,usableItem:true}},IslandMonsters:{occupied:()=>false,playEffect(){}},movementTime:()=>1000,resetMovementState(){},recenter(){},OwnedInventory:{get snapshot(){return structuredClone(rows);},applyChange(next,effect){if(throws)throw Error('save error');if(fail)return false;commits++;rows=structuredClone(next);c.worldX=effect.position.x;c.worldY=effect.position.y;return true;}},WorldMaps:{cell:()=>wall?0:1,prepare:async()=>{prepares++;await hook();},activate:id=>{c.activeMapId=id;return true;},arrived(){}}};c.window=c;vm.createContext(c);vm.runInContext(source,c);return {c,api:c.PortableTeleport,get rows(){return rows;},set rows(v){rows=v;},get commits(){return commits;},get prepares(){return prepares;},set hook(v){hook=v;},set fail(v){fail=v;},set throws(v){throws=v;},set wall(v){wall=v;}};
}
test('隨身傳送只扣一次正確天幣，可從多個堆疊付款並保留其他物品',async()=>{const f=fixture(),r=await f.api.travel(1);assert(r.ok);assert.equal(f.c.activeMapId,4);assert.equal(f.c.worldX,10);assert.equal(f.commits,1);assert.equal(f.rows.filter(e=>e.key==='etcitem:40308').reduce((n,e)=>n+e.count,0),50);assert.equal(f.rows.find(e=>e.uid==='p').count,10);assert(f.api.matches(f.api.routes[0],'皮革'));});
test('死亡、石化、禁傳地圖、天幣不足及無落點時不扣款',async()=>{for(const setup of [f=>f.c.CharacterActions.dead=true,f=>f.c.IslandNpcAi={cursed:true},f=>f.c.TeleportMapRules[0].escapable=false,f=>f.rows=[{key:'etcitem:40308',count:1}],f=>f.wall=true]){const f=fixture();setup(f);const before=JSON.stringify(f.rows);assert.equal((await f.api.travel(1)).ok,false);assert.equal(JSON.stringify(f.rows),before);assert.equal(f.commits,0);assert.equal(f.c.activeMapId,0);}});
test('載入期間重複點擊、換角色、移動、關閉視窗與餘額減少均不會重複扣款',async()=>{for(const change of [f=>f.c.activeCharacterId='other',f=>f.c.worldX=9,f=>f.api.close(),f=>f.rows=[{key:'etcitem:40308',count:1}]]){const f=fixture();let ready;f.hook=()=>new Promise(r=>ready=r);const first=f.api.travel(1);assert.equal((await f.api.travel(1)).ok,false);change(f);ready();assert.equal((await first).ok,false);assert.equal(f.commits,0);assert.equal(f.c.activeMapId,0);}});
test('準備失敗或存檔失敗會保留天幣與原本地圖，載入後取最新背包',async()=>{for(const mode of ['prepare','save','throw']){const f=fixture(),before=JSON.stringify(f.rows);if(mode==='prepare')f.hook=async()=>{throw Error('load error');};else if(mode==='save')f.fail=true;else f.throws=true;assert.equal((await f.api.travel(1)).ok,false);assert.equal(JSON.stringify(f.rows),before);assert.equal(f.c.activeMapId,0);assert.equal(f.c.worldX,1);}
 const f=fixture();f.hook=async()=>{f.rows=[{key:'etcitem:40308',count:200},{uid:'p',key:'etcitem:40010',count:9}];};assert((await f.api.travel(1)).ok);assert.equal(f.rows.find(e=>e.uid==='p').count,9);
});
test('祭壇只在成功傳送時消耗一把正確的背包鑰匙',async()=>{
 const key={key:'etcitem:49242',name:'底比斯歐西里斯祭壇鑰匙',count:1};
 const f=fixture(),route=f.api.routes[0];
 Object.assign(route,{price:0,requiredItem:key});
 f.rows=[{key:'etcitem:49273',count:1}];
 assert.equal((await f.api.travel(1)).ok,false);
 assert.equal(f.prepares,0);
 f.rows=[key];
 f.hook=async()=>{f.rows=[];};
 assert.equal((await f.api.travel(1)).ok,false);
 assert.equal(f.commits,0);
 f.rows=[{...key,count:2}];
 f.hook=async()=>{};
 f.fail=true;
 assert.equal((await f.api.travel(1)).ok,false);
 assert.deepEqual(f.rows,[{...key,count:2}]);
 assert.equal(f.c.activeMapId,0);
 f.fail=false;
 assert.equal((await f.api.travel(1)).ok,true);
 assert.equal(f.commits,1);
 assert.deepEqual(f.rows,[key]);
 assert.equal((await f.api.travel(1)).ok,true);
 assert.deepEqual(f.rows,[]);
 assert.equal((await f.api.travel(1)).ok,false);
 assert.equal(f.commits,2);
});

test('地監傳送等樓梯資料載入，避開樓梯周圍並登記安全落點',async()=>{
 const f=fixture(),route=f.api.routes[0];
 route.category='dungeon';
 let ready=false,finishLoad,settled=false;
 f.c.DungeonPortals={
  get ready(){return ready;},
  loaded:new Promise(resolve=>{finishLoad=()=>{ready=true;resolve();};}),
  portalAt:(map,x,y)=>ready&&map===4&&x===10&&y===10,
  settle(){settled=true;}
 };
 const travel=f.api.travel(1);
 assert.equal(f.prepares,0);
 finishLoad();
 const result=await travel;
 assert.equal(result.ok,true);
 assert.ok(Math.max(Math.abs(result.x-10),Math.abs(result.y-10))>=2);
 assert.equal(settled,true);
 assert.equal(f.commits,1);
});
test('附近全是樓梯觸發格時取消傳送且不扣款',async()=>{
 const f=fixture();
 f.c.DungeonPortals={ready:true,portalAt:()=>true};
 const result=await f.api.travel(1);
 assert.equal(result.ok,false);
 assert.equal(f.commits,0);
 assert.equal(f.prepares,0);
});
