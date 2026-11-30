// 獨立瀏覽器與測試角色；不連外、不修改既有存檔或啟動遊戲資料庫。
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const fixtureConfig={role:process.env.BLESSING_TEST_ROLE||'騎士',weaponId:Number(process.env.BLESSING_TEST_WEAPON||1),enchant:Number(process.env.BLESSING_TEST_ENCHANT||0)};
const server=http.createServer((req,res)=>{
 const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+rel+(rel.endsWith('/')?'index.html':''));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),args:['--mute-audio']});
  const context=await browser.newContext({viewport:{width:1280,height:900}}),url='http://127.0.0.1:'+server.address().port;
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  const page=await context.newPage(),errors=[],consoleErrors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',message=>{
   if(message.type()==='error')consoleErrors.push({text:message.text(),url:message.location().url});
  });
  await page.goto(url);await page.waitForFunction(()=>window.WeaponBlessing&&window.OwnedInventory,{},{timeout:15000}).catch(async e=>{console.error('LOAD ERRORS',errors,await page.evaluate(()=>({blessing:!!window.WeaponBlessing,inventory:!!window.OwnedInventory,scripts:Array.from(document.scripts).filter(s=>s.src.includes('blessing')).map(s=>s.src)})));throw e;});
  assert(await page.evaluate(config=>{
   entryAccount='weapon-blessing-test';entryLoggedIn=true;setEntryScreen('creation');
   const stats={...CreationRules.classes[config.role].base};let remaining=75-Object.values(stats).reduce((a,b)=>a+b,0);for(const k of CreationRules.keys){const add=Math.min(20-stats[k],remaining);stats[k]+=add;remaining-=add;}
   const created=GameEntry.create({slot:0,name:'祝福測試',role:config.role,gender:config.role==='油傘女'?1:0,stats});
   return created&&GameEntry.enter();
  },fixtureConfig),'cannot enter test character');
  await page.waitForFunction(()=>gameFlowState==='playing');
  await page.evaluate(config=>{IslandMusic?.setEnabled?.(false);for(const m of document.querySelectorAll('audio,video')){m.muted=true;m.pause();}OwnedInventory.receive('weapon',config.weaponId,1);OwnedInventory.receive('etcitem',990201,5);},fixtureConfig);
  const weaponUid=await page.evaluate(id=>OwnedInventory.items.find(e=>e.key==='weapon:'+id).uid,fixtureConfig.weaponId);
  // 原本的普通／祝福武器強化卷軸與新卷軸分別測試；不在此測試銷毀裝備。
  await page.evaluate(uid=>{const rows=OwnedInventory.snapshot;rows.forEach(e=>{if(e.slot==='weapon')e.slot=null;});rows.find(e=>e.uid===uid).enchant=6;OwnedInventory.applyChange(rows);},weaponUid);
  for(const scrollId of [40087,140087]){
   const result=await page.evaluate(id=>{const uid=OwnedInventory.receive('etcitem',id,1);return {uid,opened:OwnedInventory.use(uid)};},scrollId);
   assert(result.opened,'original scroll must accept +6 weapon');
   await page.getByLabel('選擇強化裝備',{exact:true}).selectOption(weaponUid);
   assert.equal(await page.getByRole('button',{name:'確認強化',exact:true}).isEnabled(),true);
   if(fixtureConfig.role==='油傘女'){
    await page.evaluate(()=>{window.enchantOriginalRandom=Math.random;Math.random=()=>0;});
    await page.getByRole('button',{name:'確認強化',exact:true}).click();
    await page.evaluate(()=>{Math.random=window.enchantOriginalRandom;});
    const enchant=await page.evaluate(uid=>OwnedInventory.items.find(row=>row.uid===uid).enchant,weaponUid);
    assert.equal(enchant,scrollId===40087?7:8,'parasol enchant must continue beyond safe +6');
   }
   await page.evaluate(()=>document.querySelector('#panel').hidden=true);console.log('PASS original weapon scroll target',scrollId);
  }
  for(const [rng,outcome]of [[.5,'unchanged'],[0,'blessed'],[.9,'damaged']]){
   if(outcome==='damaged')await page.evaluate(uid=>{const rows=OwnedInventory.snapshot;delete rows.find(e=>e.uid===uid).weaponBlessing;OwnedInventory.applyChange(rows);},weaponUid);
   await page.evaluate(({uid,enchant})=>{const rows=OwnedInventory.snapshot;rows.forEach(e=>{if(e.slot==='weapon')e.slot=null;});rows.find(e=>e.uid===uid).slot='weapon';rows.find(e=>e.uid===uid).enchant=enchant;OwnedInventory.applyChange(rows);},{uid:weaponUid,enchant:fixtureConfig.enchant});
   const before=await page.evaluate(()=>{const p=PlayerClassStats.read();return {damage:p.meleeBonus,hit:p.meleeHitBonus};});
   await page.evaluate(()=>OwnedInventory.use(OwnedInventory.items.find(e=>e.key==='etcitem:990201').uid));
   await page.getByLabel('選擇祝福裝備',{exact:true}).selectOption(weaponUid);
   await page.evaluate(n=>{window.blessingOriginalRandom=Math.random;Math.random=()=>n;},rng);
   await page.getByRole('button',{name:'確認賦予祝福',exact:true}).click();
   await page.evaluate(()=>{Math.random=window.blessingOriginalRandom;});
   const result=await page.evaluate(uid=>{const w=OwnedInventory.items.find(e=>e.uid===uid),p=PlayerClassStats.read();return {name:w.item.name,enchant:w.enchant,state:w.weaponBlessing,slot:w.slot,damage:p.meleeBonus,hit:p.meleeHitBonus,stored:CharacterStore.load(entryAccount)[0].inventory.find(e=>e.uid===uid).weaponBlessing};},weaponUid);
   assert.equal(result.enchant,fixtureConfig.enchant);
   if(outcome==='blessed'){assert(result.name.startsWith('祝福的 '));
    const fullName=await page.evaluate(uid=>{panel('bag');const entry=OwnedInventory.items.find(e=>e.uid===uid),detail=document.createElement('div');showItemDetails(entry.item,detail,entry,true,document.querySelector('.inventory-window'));return detail.querySelector('.classic-detail-heading strong').textContent;},weaponUid);
    assert.equal(fullName,(fixtureConfig.enchant?'+'+fixtureConfig.enchant+' ':'')+result.name);console.log('PASS full weapon name',fullName);
    await page.evaluate(()=>{BagDetails.hide();});
    assert.equal(result.damage-before.damage,3);assert.equal(result.hit-before.hit,1);assert.equal(result.stored,'blessed');}
   if(outcome==='unchanged')assert.equal(result.state,undefined);
   if(outcome==='damaged'){assert.equal(result.state,'damaged');assert(result.name.endsWith('(毀損)'));assert.equal(result.slot,null);assert.equal(result.stored,'damaged');assert.equal(await page.evaluate(uid=>OwnedInventory.use(uid),weaponUid),false);}
   console.log('PASS',outcome,JSON.stringify(result));
   await page.reload();
   assert(await page.evaluate(()=>GameEntry.login('weapon-blessing-test','local-test')&&GameEntry.selectSlot(0)&&GameEntry.enter()),'cannot re-enter test character');
   const restored=await page.evaluate(uid=>{
    const weapon=OwnedInventory.items.find(entry=>entry.uid===uid);
    return {state:weapon.weaponBlessing,enchant:weapon.enchant,slot:weapon.slot};
   },weaponUid);
   assert.deepEqual(restored,{state:result.state,enchant:result.enchant,slot:result.slot});
   console.log('PASS relog',outcome);
   if(outcome==='blessed'){
    const nativeBlessing=await page.evaluate(uid=>{
     const item=OwnedInventory.items.find(entry=>entry.uid===uid).item;
     const icon=itemIcon(item);
     icon.id='test-blessing-outline';
     icon.loading='eager';
     document.body.append(icon);
     return !!item.blessed;
    },weaponUid);
    assert.equal(nativeBlessing,false);
    await page.waitForFunction(()=>document.querySelector('#test-blessing-outline')?.src.startsWith('data:image/png'),{},{timeout:5000});
    await page.locator('#test-blessing-outline').evaluate(icon=>icon.remove());
    console.log('PASS rainbow icon after relog');
   }
  }
  await page.evaluate(uid=>{panel('bag');const entry=OwnedInventory.items.find(e=>e.uid===uid),detail=document.createElement('div');showItemDetails(entry.item,detail,entry,true,document.querySelector('.inventory-window'));},weaponUid);
  assert(await page.getByText('毀損：無法裝備或使用。',{exact:true}).isVisible());
  await page.evaluate(()=>{OwnedInventory.receive('weapon',1,1);OwnedInventory.use(OwnedInventory.items.find(e=>e.key==='etcitem:990201').uid);});
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:844});const box=await page.locator('.enchant-scroll-dialog').boundingBox();assert(box&&box.x>=0&&box.x+box.width<=width+1);
  }
  await page.evaluate(()=>{document.querySelector('#panel').hidden=true;});
  const armorUid=await page.evaluate(()=>{
   const item=INTERFACE_CATALOG.items.find(item=>{
    if(item.kind!=='armor'||item.type!=='ring'||!CreationRules.canEquip(job,item))return false;
    const rule=ITEM_USE_RULES.definitions['armor:'+item.id];
    return rule&&rule.minLevel<=activeCharacterLevel&&(!rule.maxLevel||rule.maxLevel>=activeCharacterLevel);
   });
   if(!item)return null;
   const uid=OwnedInventory.receive('armor',item.id,1),rows=OwnedInventory.snapshot;
   for(const row of rows)if(row.slot==='ring1')row.slot=null;
   rows.find(row=>row.uid===uid).slot='ring1';
   return OwnedInventory.applyChange(rows)?uid:null;
  });
  assert(armorUid,'could not equip test accessory');
  const beforeDefense=await page.evaluate(()=>NativeCombatRules.defense());
  await page.evaluate(()=>OwnedInventory.use(OwnedInventory.items.find(e=>e.key==='etcitem:990201').uid));
  await page.getByLabel('選擇祝福裝備',{exact:true}).selectOption(armorUid);
  await page.evaluate(()=>{Math.random=()=>0;});
  await page.getByRole('button',{name:'確認賦予祝福',exact:true}).click();
  const afterDefense=await page.evaluate(()=>NativeCombatRules.defense());
  assert.equal(afterDefense.ac-beforeDefense.ac,-1);
  assert.equal(afterDefense.mr-beforeDefense.mr,3);
  await page.reload();
  assert(await page.evaluate(()=>GameEntry.login('weapon-blessing-test','local-test')&&GameEntry.selectSlot(0)&&GameEntry.enter()));
  assert.equal(await page.evaluate(uid=>OwnedInventory.items.find(entry=>entry.uid===uid).weaponBlessing,armorUid),'blessed');
  console.log('PASS accessory dialog, real AC −1 / MR +3, relog');
  await page.evaluate(()=>{
   const uid=OwnedInventory.receive('etcitem',990202,1);
   if(!OwnedInventory.use(uid))throw Error('Could not open the repair dialog');
  });
  const repairTarget=page.getByLabel('選擇毀損裝備',{exact:true});
  assert.equal(await repairTarget.locator('option').count(),2);
  await repairTarget.selectOption(weaponUid);
  await page.getByRole('button',{name:'確認毀損修復',exact:true}).click();
  await page.reload();
  assert(await page.evaluate(()=>GameEntry.login('weapon-blessing-test','local-test')&&GameEntry.selectSlot(0)&&GameEntry.enter()));
  const repaired=await page.evaluate(uid=>{
   const weapon=OwnedInventory.items.find(entry=>entry.uid===uid);
   return {name:weapon.item.name,enchant:weapon.enchant||0,state:weapon.weaponBlessing,scroll:OwnedInventory.items.some(entry=>entry.key==='etcitem:990202')};
  },weaponUid);
  assert(!repaired.name.includes('毀損'));
  assert.equal(repaired.enchant,fixtureConfig.enchant);
  assert.equal(repaired.state,undefined);
  assert.equal(repaired.scroll,false);
  console.log('PASS repair dialog, scroll consumed, original enhancement after relog');
  assert.deepEqual(errors,[]);
  if(consoleErrors.length)console.log('Console errors:',JSON.stringify([...new Set(consoleErrors.map(error=>JSON.stringify(error)))].map(error=>JSON.parse(error))));
  console.log('PASS real combat +3/+1, stored states, damaged details, desktop/mobile dialog, no page errors');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
