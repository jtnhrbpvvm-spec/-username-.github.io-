// 獨立瀏覽器與測試角色；不連外、不修改既有存檔或啟動遊戲資料庫。
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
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
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForFunction(()=>window.WeaponBlessing&&window.OwnedInventory,{},{timeout:15000}).catch(async e=>{console.error('LOAD ERRORS',errors,await page.evaluate(()=>({blessing:!!window.WeaponBlessing,inventory:!!window.OwnedInventory,scripts:Array.from(document.scripts).filter(s=>s.src.includes('blessing')).map(s=>s.src)})));throw e;});
  assert(await page.evaluate(()=>{
   entryAccount='weapon-blessing-test';entryLoggedIn=true;setEntryScreen('creation');
   const created=GameEntry.create({slot:0,name:'祝福測試',role:'騎士',gender:0,stats:{str:20,dex:12,con:14,wis:9,cha:12,int:8}});
   return created&&GameEntry.enter();
  }),'cannot enter test character');
  await page.waitForFunction(()=>gameFlowState==='playing');
  await page.evaluate(()=>{IslandMusic?.setEnabled?.(false);for(const m of document.querySelectorAll('audio,video')){m.muted=true;m.pause();}OwnedInventory.receive('weapon',1,1);OwnedInventory.receive('etcitem',990201,5);});
  const weaponUid=await page.evaluate(()=>OwnedInventory.items.find(e=>e.key==='weapon:1').uid);
  for(const [rng,outcome]of [[.5,'unchanged'],[0,'blessed'],[.9,'damaged']]){
   if(outcome==='damaged')await page.evaluate(uid=>{const rows=OwnedInventory.snapshot;delete rows.find(e=>e.uid===uid).weaponBlessing;OwnedInventory.applyChange(rows);},weaponUid);
   await page.evaluate(uid=>{const rows=OwnedInventory.snapshot;rows.forEach(e=>{if(e.slot==='weapon')e.slot=null;});rows.find(e=>e.uid===uid).slot='weapon';OwnedInventory.applyChange(rows);},weaponUid);
   const before=await page.evaluate(()=>{const p=PlayerClassStats.read();return {damage:p.meleeBonus,hit:p.meleeHitBonus};});
   await page.evaluate(()=>OwnedInventory.use(OwnedInventory.items.find(e=>e.key==='etcitem:990201').uid));
   await page.getByLabel('選擇祝福武器',{exact:true}).selectOption(weaponUid);
   await page.evaluate(n=>{window.blessingOriginalRandom=Math.random;Math.random=()=>n;},rng);
   await page.getByRole('button',{name:'確認賦予祝福',exact:true}).click();
   await page.evaluate(()=>{Math.random=window.blessingOriginalRandom;});
   const result=await page.evaluate(uid=>{const w=OwnedInventory.items.find(e=>e.uid===uid),p=PlayerClassStats.read();return {name:w.item.name,state:w.weaponBlessing,slot:w.slot,damage:p.meleeBonus,hit:p.meleeHitBonus,stored:CharacterStore.load(entryAccount)[0].inventory.find(e=>e.uid===uid).weaponBlessing};},weaponUid);
   if(outcome==='blessed'){assert(result.name.startsWith('祝福的'));assert.equal(result.damage-before.damage,3);assert.equal(result.hit-before.hit,1);assert.equal(result.stored,'blessed');}
   if(outcome==='unchanged')assert.equal(result.state,undefined);
   if(outcome==='damaged'){assert.equal(result.state,'damaged');assert(result.name.endsWith('(毀損)'));assert.equal(result.slot,null);assert.equal(result.stored,'damaged');assert.equal(await page.evaluate(uid=>OwnedInventory.use(uid),weaponUid),false);}
   console.log('PASS',outcome,JSON.stringify(result));
  }
  await page.evaluate(uid=>{panel('bag');const entry=OwnedInventory.items.find(e=>e.uid===uid),detail=document.createElement('div');showItemDetails(entry.item,detail,entry,true,document.querySelector('.inventory-window'));},weaponUid);
  assert(await page.getByText('毀損：無法裝備或使用。',{exact:true}).isVisible());
  await page.evaluate(()=>{OwnedInventory.receive('weapon',1,1);OwnedInventory.use(OwnedInventory.items.find(e=>e.key==='etcitem:990201').uid);});
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:844});const box=await page.locator('.enchant-scroll-dialog').boundingBox();assert(box&&box.x>=0&&box.x+box.width<=width+1);
  }
  assert.deepEqual(errors,[]);console.log('PASS real combat +3/+1, stored states, damaged details, desktop/mobile dialog, no page errors');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
