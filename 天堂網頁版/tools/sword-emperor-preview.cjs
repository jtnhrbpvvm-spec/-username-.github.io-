// Isolated, real game entry + arena engine. No production requests, accounts or rewards.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(root,'assets/sword-palace-compare/new-cast/xuanyuan/gameplay'));
fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),rel=decodeURIComponent(url.pathname)==='/'?'/index.html':decodeURIComponent(url.pathname),file=path.resolve(root,'.'+rel);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.json':'application/json'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 const context=await browser.newContext({viewport:{width:1200,height:800},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname!=='127.0.0.1')return route.abort();if(u.pathname==='/data/cloud-account-config.js')return route.fulfill({contentType:'text/javascript',body:'window.TIANMO_CLOUD_CONFIG={enabled:false};'});if(u.pathname==='/data/local-server-client.js')return route.fulfill({contentType:'text/javascript',body:'/* isolated local login */'});return route.continue();});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.waitForFunction(()=>window.GameEntry&&window.CharacterCreation&&window.SwordEmperorSkills&&window.DiamondCommerce,{},{timeout:60000});
 await page.evaluate(()=>{if(!GameEntry.login('劍帝隔離測試','preview'))throw Error('Login failed: '+document.querySelector('#login-message').textContent);if(!GameEntry.startCreate(0))throw Error('Start creation failed');CharacterCreation.selectClass('騎士');CharacterCreation.setGender(0);CharacterCreation.roll();document.querySelector('#creation-name').value='劍帝測試';if(!CharacterCreation.commit())throw Error('Creation failed: '+document.querySelector('#creation-message').textContent);if(!GameEntry.enter())throw Error('Entry failed');});
 await page.waitForFunction(()=>window.NativeWorld?.active&&!window.NativeWorld.loading,{},{timeout:60000});
 console.log('Entered actual game');
 await page.evaluate(async()=>{FloatingWindows.closeAll();await WorldMaps.travel(4,33504,32738);});
 await page.waitForFunction(()=>window.activeMapId===4&&NativeWorld.active&&!NativeWorld.loading,{},{timeout:60000});
 console.log('Entered arena map');
 await page.evaluate(()=>{
  // Only the network boundary is simulated. All client UI, combat, rendering and sync are original game code.
  const local={id:'sword-emperor-local-only',seat:0,character:window.activeCharacterId,world:true};
  window.Colosseum={...window.Colosseum,battle:local};
  window.__emperorTest={serverHp:20000000,owner:1,action:null,sent:[],hits:[],frames:[],lastDamage:0};
  const q=window.__emperorTest,damage=CharacterActions.damage;
  CharacterActions.damage=function(n,...args){const before=hp,result=damage.call(this,n,...args);q.hits.push({n,before,after:hp,at:movementTime(),clip:ArenaBattle.mobs[0]?.action?.clip,owner:q.owner});return result;};
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(image,...args){if(image?.src?.includes('sword-emperor-v1-')){if(q.frames.length<2000)q.frames.push({url:image.src,source:args.slice(0,4)});}return draw.call(this,image,...args);};
  window.TmCloud.worldSync=async d=>{
   q.sent.push(structuredClone(d));for(const [no,amount] of d.h||[])if(no===1)q.serverHp=Math.max(0,q.serverHp-amount);
   const next=(d.o||[]).find(o=>o[0]===1);if(next?.[4]&&q.owner===0)q.action=next[4];
   return {n:d.n,rev:q.sent.length,world:true,power:1,stage:1,phase:'fight',left:900000,seat:0,best:0,mobs:[[1,990943,q.serverHp,20000000,33502,32737,4,q.owner,q.action,null]],players:[{seat:0,name:'劍帝測試',me:true,damage:20000000-q.serverHp}],mail:[]};
  };
  // Disposable test only: enough HP to survive both spells, deterministic first eligible skill.
  maxHp=50000;hp=50000;stats();Math.random=()=>0;
 });
 await page.waitForFunction(()=>ArenaBattle.mobs[0]?.lastDrawn?.file?.includes('sword-emperor-v1-')&&window.__emperorTest.frames.some(f=>f.url.includes('/native-monsters/')),{},{timeout:60000});
 await page.screenshot({path:path.join(out,'emperor-appearance.png')});
 await page.evaluate(()=>{window.__emperorTest.owner=0;});
 await page.waitForFunction(()=>ArenaBattle.mobs[0]?.own);
 console.log('Boss drawn in actual arena');
 for(const [clip,phase] of [['emperor-array',20000000],['emperor-ultimate',11000000],['emperor-void',10000000]]){
  await page.evaluate(({clip,phase})=>{const q=window.__emperorTest,m=ArenaBattle.mobs[0];q.serverHp=phase;m.hp=phase;m.ready=0;m.windup=null;m.skillUse.clear();m.alert=true;m.angry=true;m.action=null;hp=50000;stats();},{clip,phase});
  await page.waitForFunction(clip=>ArenaBattle.mobs[0]?.action?.clip===clip,clip,{timeout:20000});
  await page.waitForTimeout(700);
  await page.screenshot({path:path.join(out,clip+'.png')});
  await page.waitForFunction(clip=>window.__emperorTest.hits.some(h=>h.clip===clip&&h.n>0&&h.after<h.before),clip,{timeout:10000});
  console.log(clip,'landed',await page.evaluate(clip=>window.__emperorTest.hits.find(h=>h.clip===clip),clip));
 }
 // Replay another seat's synced cast using the actual receive()/play() implementation.
 await page.evaluate(()=>{const q=window.__emperorTest;q.owner=1;q.action=null;});
 await page.waitForFunction(()=>!ArenaBattle.mobs[0]?.own);
 for(const [clip,order,id] of [['emperor-array',1,9000001],['emperor-ultimate',0,9000002],['emperor-void',2,9000003]]){
  await page.evaluate(({clip,order,id})=>{const q=window.__emperorTest;hp=50000;stats();q.action=[id,clip,order,33504,32738];},{clip,order,id});
  await page.waitForFunction(clip=>window.__emperorTest.hits.some(h=>h.owner===1&&h.clip===clip&&h.after<h.before),clip,{timeout:12000});
  console.log('Remote actor replay landed',clip);
 }
 // The actual damage API submits outgoing damage to the arena, whose simulated server confirms it.
 await page.evaluate(()=>IslandMonsters.damage(ArenaBattle.mobs[0],20000000));
 await page.waitForFunction(()=>ArenaBattle.mobs[0]?.hp===0&&window.__emperorTest.serverHp===0,{},{timeout:15000});
 await page.waitForTimeout(450);await page.screenshot({path:path.join(out,'emperor-death.png')});
 const result=await page.evaluate(()=>({hits:window.__emperorTest.hits,worldRequests:window.__emperorTest.sent.length,casts:window.__emperorTest.sent.flatMap(d=>d.o||[]).map(o=>o[4]?.[1]).filter(Boolean),effectFiles:[...new Set(window.__emperorTest.frames.map(f=>f.url.split('/').at(-1)))],serverHp:window.__emperorTest.serverHp}));
 assert.ok(result.effectFiles.some(f=>f.includes('array'))&&result.effectFiles.some(f=>f.includes('ultimate')),'both exact effect atlas images drawn');
 assert.ok(result.effectFiles.some(f=>/sword-emperor-v1-(se-s|e-ne|n-nw|w-sw)/.test(f)),'original body atlas drawn');
 assert.ok(result.casts.includes('emperor-array')&&result.casts.includes('emperor-ultimate')&&result.casts.includes('emperor-void'),'both casts sent through arena sync');
 console.log(JSON.stringify({result,errors},null,2));
 if(errors.length)throw Error(errors.join('\n'));
 fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(result,null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
