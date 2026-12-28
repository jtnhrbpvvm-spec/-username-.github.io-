// AUTO 掛機中使用商城、傭兵團不會被中斷。AUTO_SRC 可指定另一份 data 目錄（對照舊版用）。
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=process.env.AUTO_SRC||path.join(__dirname,'../data');
const read=f=>fs.readFileSync(path.join(dir,f),'utf8').replaceAll('\r\n','\n');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i,a+' … '+b);return s.slice(i,j);};
const tick=()=>new Promise(r=>setImmediate(r)),plain=v=>JSON.parse(JSON.stringify(v));
const gold=rows=>rows.filter(r=>r.key==='etcitem:40308').reduce((n,r)=>n+r.count,0);

// 模擬雲端：版本不同且內容不同就回報衝突，和 tm_sync_beta_account_assets 相同。
function cloud(){
 const src=read('cloud-account.js'),store=new Map(),screens=[];
 const bag=[{uid:'g',key:'etcitem:40308',count:50000,slot:null},{uid:'w',key:'weapon:1',count:1,slot:'weapon'}];
 const row={id:'hero',level:50,role:'騎士',inventory:plain(bag),diamonds:100,collection:[]};
 const server={revision:7,snapshot:null,experience:1000,expRevision:3,gates:{}};
 let rows=[row],live=plain(bag);
 const c={console,setTimeout,clearTimeout,queueMicrotask,crypto:require('node:crypto').webcrypto,Date,
  localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
  config:{},user:{id:'u'},revision:1,assetsEnabled:true,progressEnabled:true,checkpointEnabled:false,offlineOnly:false,entryAccount:'acc',entryCharacters:rows,entrySelectedSlot:0,
  pending:null,acknowledged:'',verifiedVitalStamp:null,tradeRestrictionMessage:'',job:'騎士',gameFlowState:'playing',activeCharacterId:'hero',activeCharacterExperience:1000,activeCharacterLevel:50,
  accountKey:()=>'acc',mercenaryEnabled:()=>true,signedInCharacter:()=>true,selectionMessage(){},updateEntrySelection(){},setEntryScreen:s=>{screens.push(s);c.gameFlowState=s;},
  flushRoster:async()=>{},syncLiveGmWarehouse:async()=>{},checkpointOf:()=>null,checkpointStamp:()=>'null',vitalAssetProof:()=>null,unchangedProgress:()=>false,queueMicro:null,
  CharacterStore:{load:()=>plain(rows),warehouse:()=>[]},prevSave:(k,next)=>{rows=plain(next);return plain(next);},
  AccountCollections:{collection:()=>[],reconcile:r=>r,finishRestore(){}},
  PlayerProgression:{initialExperience:r=>r.id==='hero'?c.activeCharacterExperience:0,levelFor:()=>50,maxExperience:1e9,experienceCurveVersion:1},PlayerGrowth:{advance(){}},
  MERCENARY_RULES:{recruitGoldPerHour:1000},
  DBGameRules:{automaticSkills:()=>({ids:[]}),
   addItem:(b,k,n)=>{const r=b.find(x=>x.key===k&&!x.slot);if(r)r.count+=n;else b.push({uid:'n'+k,key:k,count:n,slot:null});return true;},
   takeItem:(b,k,n)=>{const r=b.find(x=>x.key===k&&!x.slot);if(!r||r.count<n)return false;r.count-=n;return true;}},
  OwnedInventory:{owner:'hero',get snapshot(){return plain(live);},skills:{ids:[]},applyChange:next=>{live=plain(next);rows[0].inventory=plain(next);return true;}},
  saveActiveCharacter:()=>{rows[0].inventory=plain(live);return true;}};
 c.window=c;
 const at=['characters','hero','inventory'];
 c.rpc=async(name,args)=>{
  const gate=server.gates[name];
  if(name==='tm_sync_beta_account_assets'){
   const conflict=args.p_revision!==server.revision&&JSON.stringify(args.p_snapshot)!==JSON.stringify(server.snapshot);
   if(!conflict&&JSON.stringify(args.p_snapshot)!==JSON.stringify(server.snapshot)){server.snapshot=plain(args.p_snapshot);server.revision++;}
   const out=plain({revision:server.revision,snapshot:server.snapshot,conflict});await tick();return out;
  }
  if(name==='tm_sync_experience'){
   const conflict=args.p_revision!==server.expRevision&&args.p_experience!==server.experience;
   if(!conflict&&args.p_experience!==server.experience){server.experience=args.p_experience;server.expRevision++;}
   const out={experience:server.experience,revision:server.expRevision,conflict};await tick();return out;
  }
  if(name==='tm_hire_random_merc'||name==='tm_merc_mission'){
   if(args.p_assets_revision!==server.revision)throw Error('TM_MERC_SYNC');
   const b=server.snapshot.characters.hero.inventory,g=b.find(r=>r.key==='etcitem:40308');
   if(name==='tm_hire_random_merc')g.count-=args.p_hours*1000;else{g.count+=700;server.experience+=300;server.expRevision++;}
   server.revision++;
   const out=plain({inventory:b,assetsRevision:server.revision,cost:1000,result:{gold:700,experience:300}});
   await gate?.();return out;
  }
  throw Error('未預期 '+name);
 };
 vm.createContext(c);
 const code=[
  'let progressTimer=null,progressFlight=null,assetFlight=null,assetBaseline=null,settlingMercMission=false;const progressQueue=new Set(),forcedProgress=new Set(),mercAssetDebits=new Map(),mercMissionRewards=new Map();',
  "const queueProgress=(id,force)=>{progressQueue.add(id);if(force)forcedProgress.add(id);};const cloudMercRpc=(n,a={})=>rpc(n,{p_character_id:activeCharacterId,...a});",
  cut(src,' async function flush(){',' let lastGiftCheck=0').replace(/ function vitalAssetProof[\s\S]*$/,''),
  cut(src,' async function syncAssets(force){',' async function flushRoster(){'),
  cut(src,' async function syncCharacterProgress(',' function enterAfterSync(){'),
  cut(src,' const mercHireKey=',' async function getMercBoard(){'),
  src.includes(' async function holdMercSync(')?cut(src,' async function holdMercSync(',' function pendingMercHire(){'):'',
  cut(src,' function pendingMercHire(){',' async function getMercMission(){'),
  cut(src,' async function actMercMission(',' async function getDailyWalletStatus(){'),
  'this.api={flush,flushAssets,flushProgress,hireMerc,actMercMission,queueProgress,get baseline(){return JSON.parse(assetBaseline)}};'];
 vm.runInContext(code.join('\n').replace('const linkedSkills=','var linkedSkills='),c);
 rows[0].cloudProgress={experience:1000,revision:3};
 server.snapshot=null;
 return {c,server,screens,store,api:c.api,get live(){return live;},loot:n=>{live.find(r=>r.key==='etcitem:40308').count+=n;c.saveActiveCharacter();},
  daily:d=>{rows[0].daily=d;},
  exp:n=>{c.activeCharacterExperience+=n;c.api.queueProgress('hero');},
  async ready(){store.set('lineage-cloud-assets-revision:acc','7');server.snapshot={};await c.api.flushAssets();assert.equal(server.revision,8);}};
}
test('招募傭兵的回覆還沒到，背景同步先跑：不退回選角，金幣只扣一次且保留掛機所得',async()=>{
 const f=cloud();await f.ready();
 f.server.gates.tm_hire_random_merc=async()=>{f.loot(500);await f.api.flush();await tick();};
 await f.api.hireMerc(1);await f.api.flush();
 assert.deepEqual(f.screens,[]);assert.equal(gold(f.live),50000-1000+500);assert.equal(gold(f.server.snapshot.characters.hero.inventory),49500);
});
test('同步途中撿到的金幣，不會被招募後的雲端背包蓋掉',async()=>{
 const f=cloud();await f.ready();
 const rpc=f.c.rpc;let once=true;f.loot(10);
 f.c.rpc=async(n,a)=>{const r=await rpc(n,a);if(once&&n==='tm_sync_beta_account_assets'){once=false;f.loot(300);}return r;};
 await f.api.hireMerc(1);await f.api.flush();
 assert.deepEqual(f.screens,[]);assert.equal(gold(f.live),50000+310-1000);
});
test('招募後掛機計數有變動，下次領獎不會被當成其他裝置衝突',async()=>{
 const f=cloud();await f.ready();
 f.c.DailyQuests={currentDaily:d=>d||null,mergeDaily:(a,b)=>a||b};
 f.server.gates.tm_hire_random_merc=async()=>{f.daily({kills:3});};
 await f.api.hireMerc(1);await f.api.actMercMission('claim','patrol','m1');await f.api.flush();
 assert.deepEqual(f.screens,[]);assert.equal(gold(f.live),49700);assert.equal(f.server.snapshot.characters.hero.tdj.dailyQuests.kills,3);
});
test('領取任務獎勵時背景同步經驗與背包：不退回選角，經驗與金幣都入帳',async()=>{
 const f=cloud();await f.ready();
 f.server.gates.tm_merc_mission=async()=>{f.exp(40);f.loot(20);await f.api.flushProgress();await f.api.flush();await tick();};
 await f.api.actMercMission('claim','patrol','m1');await f.api.flush();
 assert.deepEqual(f.screens,[]);assert.equal(gold(f.live),50720);assert.equal(f.c.activeCharacterExperience,1340);
});
test('真正的其他裝置更新仍會退回選角',async()=>{
 const f=cloud();await f.ready();
 f.server.snapshot.characters.hero.inventory.push({uid:'x',key:'weapon:2',count:1,slot:null});f.server.revision++;f.loot(5);
 await f.api.flush();assert.deepEqual(f.screens,['selection']);
});

test('背包同步鎖定期間打死怪物：不停止 AUTO，解鎖後照原獎勵發一次；背包真的滿了仍會停止',()=>{
 const s=read('player-progression.js'),body=cut(s,'  function award(mob){','  return {roll,');
 let stops=0,given=0,full=false;const c={worldX:0,CharacterActions:{dead:false},IslandCombat:{stop(){stops++;}},document:{querySelector:()=>({})},updateReferenceHud(){},
  OwnedInventory:{owner:'h',locked:true,reward(){if(c.OwnedInventory.locked||full)return false;given++;return true;}},gameFlowState:'playing',activeCharacterId:'h',activeCharacterLevel:5};
 c.window=c;vm.createContext(c);vm.runInContext('const roll=()=>({experience:5,loot:[]});'+body+';this.award=award;',c);
 const mob={spawn:{npc:{name:'怪'}}};
 assert.equal(c.award(mob),false);assert.equal(stops,0);
 c.OwnedInventory.locked=false;assert.equal(c.award(mob),true);assert.equal(c.award(mob),true);assert.equal(given,1);
 full=true;assert.equal(c.award({spawn:{npc:{name:'怪'}}}),false);assert.equal(stops,1);
});
test('在輸入欄或下拉選單按方向鍵不停止 AUTO，在畫面上按仍會停止',()=>{
 const line=read('reference-hud.js').split('\n').find(l=>l.startsWith("addEventListener('keydown'"));let on,stops=0;
 vm.runInNewContext(line,{addEventListener:(_,f)=>on=f,stopReferenceAuto:()=>stops++});
 on({key:'ArrowDown',target:{closest:()=>({})}});assert.equal(stops,0);on({key:'ArrowDown',target:{closest:()=>null}});on({key:'ArrowDown',target:{}});assert.equal(stops,2);
});
test('本機伺服器：只動到背包與鑽石的操作直接套用；動到其他欄位才重新進場',async()=>{
 const s=read('local-server-client.js'),screens=[],applied=[];
 const base=()=>({revision:1,warehouse:[],characters:[{id:'h',level:9,diamonds:500,inventory:[]}]});
 const run=async change=>{
  const next=base();next.revision=2;change(next.characters[0]);screens.length=applied.length=0;
  const c={online:true,user:{name:'a'},entryAccount:'a',gameFlowState:'playing',activeCharacterId:'h',entryCharacters:[],entrySelectedSlot:0,saveActiveCharacter(){},flush:async()=>{},originalSave(){},updateEntrySelection(){},
   setEntryScreen:x=>screens.push(x),GameEntry:{enter(){}},OwnedInventory:{owner:'h',snapshot:[],applyChange:b=>{applied.push(b);return true;}},request:async()=>({state:next})};
  c.window=c;vm.createContext(c);
  vm.runInContext('let busy=false,pending=null,revision=1,serverState='+JSON.stringify(base())+';'+cut(s,' const comparable=',' function applyMercIncome(')+cut(s,' function installState(',' CharacterStore.save=')+cut(s,s.includes(' // 只動到這些欄位')?' // 只動到這些欄位':' async function act(',' // 只查詢')+';this.act=act;',c);
  await c.act('/api/shop/diamond',{});return [screens.length,applied.length];
 };
 assert.deepEqual(await run(r=>{r.diamonds=200;r.inventory=[{uid:'n',key:'etcitem:990202',count:1}];}),[0,1]);
 assert.deepEqual(await run(r=>{r.level=10;}),[1,0]);
});
