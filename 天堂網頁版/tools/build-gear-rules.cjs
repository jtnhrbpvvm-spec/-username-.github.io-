// 產生 tools/supabase/tianmo-gear-guard.sql 的裝備規則：不能強化、沒有任何取得方式。
// 用遊戲本身的規則計算每隻怪的掉落、商店、寶箱、製作、任務與強化鏈。新增或移除裝備來源後必須重跑：
//   PLAYWRIGHT_BROWSER=<Chrome 路徑> node tools/build-gear-rules.cjs     （需要 playwright 或 playwright-core）
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),file=path.join(__dirname,'supabase/tianmo-gear-guard.sql');
function collect(){
 const items=INTERFACE_CATALOG.items,byId=new Map(items.map(i=>[i.id,i])),found=new Set(),made=new Map();
 const add=(id,enchant=0)=>{id=Number(id);if(!byId.has(id))return;found.add(id);if(enchant>0)(made.get(id)||made.set(id,new Set()).get(id)).add(Number(enchant));};
 const spawns=new Set([...islandMonsterSpawns,...(typeof dungeonMonsterSpawns!=='undefined'?dungeonMonsterSpawns:[])]);
 for(const s of spawns){
  const npc=s.npc?.name?s.npc:islandMonsterTemplates[s.npcId],mob={spawn:{...s,npc}};
  for(const d of [...(killRewardData.drops[s.npcId]||[]),...DBGameRules.extraDrops(mob)])add(d.id);
  for(const r of DBGameRules.killRewards(mob))add(r.key.split(':')[1]);
 }
 for(const rows of Object.values(NATIVE_NPC_DIALOGS.shops))for(const r of rows)add(r[0],r[5]);
 for(const r of islandNpcServiceData.shop||[])add(Array.isArray(r)?r[0]:r.id);
 for(const role of ['王族','騎士','妖精','法師','黑妖','戰士','龍騎士','幻術師','油傘女'])for(const e of DBGameRules.starter(role,[]))add(e.key.split(':')[1]);
 for(const q of LEVEL_QUESTS){for(const [id] of q.reward||[])add(id);for(const t of q.targets||[])add(t.item);for(const m of q.spawns||[])for(const d of killRewardData.drops[m.npcId]||[])add(d.id);} // 獎勵、收集品與任務怪掉落
 for(const p of DIAMOND_SHOP_PRODUCTS)for(const m of JSON.stringify(p).matchAll(/\d{4,}/g))add(m[0]);
 add(21230); // 耶誕鈴鐺：聖誕活動，由活動系統強化
 // 使用者 2027-01-01 指定為正常裝備：滅龍奪魂T恤 +0～+9（滅龍奪魂強化卷軸，近戰／遠攻／魔法）。麥斯特耳環只能用麥斯特強化卷軸升「階」（換成下一階的道具），有「+」值就是用了一般飾品卷，算異常
 for(const i of items)if(i.kind==='armor'&&/滅龍奪魂T恤/.test(i.name))add(i.id);
 const boxes=[...DBGameRules.rows('etcitem_box'),...DBGameRules.rows('etcitem_boxs')],recipes=DBGameRules.craftRecipes();
 const ids=v=>String(v??'').split(',').filter(Boolean).map(Number),chain=/麥斯特的|15週年紀念戒指/;
 for(let size=-1;size!==found.size;){
  size=found.size;
  for(const b of boxes)if(found.has(b.box_item_id)&&!REMOVED_ITEM_IDS.has(b.get_item_id))add(b.get_item_id,b.enchant);
  for(const r of recipes){const m=ids(r.materials);if(!m.length||!m.every(id=>found.has(id)))continue;
   add(r.new_item,r.new_item_Enchantlvl);if(r.bonus_item)add(r.bonus_item,r.bonus_item_enchant);if(r.residue_item)add(r.residue_item,r.residue_enchant);}
  for(const id of [...found]){const next=byId.get(id+1);if(chain.test(byId.get(id).name)&&chain.test(next?.name||''))add(id+1);}
 }
 const gear=items.filter(i=>i.kind==='weapon'||i.kind==='armor'),key=i=>i.kind+':'+i.id;
 return {total:gear.length,spawns:spawns.size,
  locked:gear.filter(i=>Number(i.sourceRules?.safenchant??0)<0&&i.id!==21230).map(i=>[key(i),[...(made.get(i.id)||[])]]),
  missing:gear.filter(i=>!found.has(i.id)).map(key)};
}
async function run(){
 let chromium;for(const name of [process.env.PLAYWRIGHT_MODULE,'playwright','playwright-core'].filter(Boolean))try{({chromium}=require(name));break;}catch{}
 if(!chromium)throw Error('需要 playwright 或 playwright-core');
 const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));
  if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.writeHead(404).end();
  r.setHeader('Content-Type',{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css'}[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(r);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER,args:['--no-sandbox']});
 try{
  const page=await (await browser.newContext({serviceWorkers:'block'})).newPage();
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
  await page.waitForFunction(()=>typeof LEVEL_QUESTS!=='undefined'&&typeof DIAMOND_SHOP_PRODUCTS!=='undefined'&&window.ChristmasEvent&&document.readyState==='complete',{},{timeout:90000});
  const d=await page.evaluate('('+collect+')()');
  if(d.spawns<5000||d.missing.length>d.total*.7)throw Error('來源資料不完整，沒有更新');
  const rows=new Map();for(const [k,ok]of d.locked)rows.set(k,[true,false,ok]);for(const k of d.missing)rows.set(k,[rows.has(k),true,rows.get(k)?.[2]||[]]);
  const list=[...rows].sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true})).map(([k,[a,b,ok]])=>k.replace('weapon:','w').replace('armor:','a')+(a&&b?'!':a?'':'?')+ok.map(n=>'+'+n).join('')).join(' ');
  const sql=fs.readFileSync(file,'utf8').replace(/(-- <rules>\r?\n)[^]*?(\r?\n-- <\/rules>)/,(_,a,b)=>a+"select $list$"+list+"$list$::text as list"+b);
  fs.writeFileSync(file,sql);console.log('不能強化 '+d.locked.length+'、沒有取得方式 '+d.missing.length+'（全部裝備 '+d.total+'）');
 }finally{await browser.close();server.close();}
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1;});
