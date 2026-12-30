const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/User/AppData/Local/Python/pythoncore-3.15-64/Lib/site-packages/playwright/driver/package');
const root=path.resolve(__dirname,'../assets/sword-palace-compare/new-cast');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Users/User/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe'});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:860}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'preview.html')).href);
  const dirs=['down','down-right','right','up-right','up','up-left','left','down-left'];
  const acts=['idle','walk','attack','cast','hit','death'];
  let checked=0,bodyFrames=0;
  const ids=['huangfu','xuanyuan','yinfeng','situ','tianchen'].filter(id=>fs.existsSync(path.join(root,id,'manifest.json')));
  const manifests=Object.fromEntries(ids.map(id=>[id,JSON.parse(fs.readFileSync(path.join(root,id,'manifest.json'),'utf8').replace(/^\uFEFF/,''))]));
  const count=ids.length;
  await page.waitForFunction(count=>document.querySelectorAll('.card').length===count,count);
  await page.click('#pause');
  const repairs={};
  for(const [id,m] of Object.entries(manifests)){
   repairs[id]=m.frames.filter(f=>f.repair).length;
   if(m.frames.length!==192||new Set(m.frames.map(f=>`${f.direction}/${f.action}/${f.frame}`)).size!==192)throw new Error(`${id}: invalid body frame index`);
   for(const f of m.frames.filter(f=>f.repair)){
    const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,id,f.file))).digest('hex');
    if(!f.pass||hash!==f.repair.sha256||!fs.existsSync(path.join(root,id,f.repair.originalFile)))throw new Error(`${id}: invalid repair ${f.file}`);
   }
  }
  const baselinePath=path.join(root,'baseline-before-repair.json');
  let preserved=0;
  if(fs.existsSync(baselinePath))for(const [id,old] of Object.entries(JSON.parse(fs.readFileSync(baselinePath,'utf8'))))for(const entry of old.files){
   const f=manifests[id].frames.find(f=>`${f.direction}/${f.action}/${f.frame}`===entry.key);
   if(!f||!f.pass||f.file!==entry.file||crypto.createHash('sha256').update(fs.readFileSync(path.join(root,id,f.file))).digest('hex')!==entry.hash)throw new Error(`${id}: original passing frame changed: ${entry.key}`);
   preserved++;
  }
  let priorCastPreserved=0;
  const priorPath=path.join(root,'tianchen','prior-cast-integrity.json');
  if(fs.existsSync(priorPath))for(const [id,entries] of Object.entries(JSON.parse(fs.readFileSync(priorPath,'utf8'))))for(const e of entries){
   const f=manifests[id].frames.find(f=>f.file===e.file);
   if(!f||f.pass!==e.pass||crypto.createHash('sha256').update(fs.readFileSync(path.join(root,id,e.file))).digest('hex')!==e.sha256)throw new Error(`${id}: prior BOSS frame changed: ${e.file}`);
   priorCastPreserved++;
  }
  for(const d of dirs)for(const a of acts){
   await page.selectOption('#dir',d);await page.selectOption('#action',a);
   for(let j=0;j<4;j++){
    await page.locator('.card').first().locator('.thumb').nth(j).click();
    const expected=Object.entries(manifests).map(([id,m])=>id+'/'+m.frames.find(f=>f.direction===d&&f.action===a&&f.frame===j+1).file);
    await page.waitForFunction(expected=>[...document.querySelectorAll('.card .body')].every((i,j)=>!i.hidden&&i.getAttribute('src')===expected[j]&&i.complete&&i.naturalWidth>0),expected);
    bodyFrames+=count;
   }
   checked+=count;
  }
  await page.selectOption('#dir','down');await page.selectOption('#action','idle');
  await page.waitForFunction(()=>[...document.querySelectorAll('.body')].every(i=>i.complete&&i.naturalWidth>0));
  await page.screenshot({path:path.join(root,'preview-check.png')});
  const skillFrames={};
  const xuanyuan=JSON.parse(fs.readFileSync(path.join(root,'xuanyuan','manifest.json'),'utf8').replace(/^\uFEFF/,''));
  for(const [skill,ultimate] of [['effect',false],['effect-ultimate',true]]){
   const frames=ultimate?xuanyuan.ultimateEffects:xuanyuan.effects;
   if(frames.length!==12||frames.some(f=>!f.pass))throw new Error(`${skill}: incomplete QA (${frames.filter(f=>f.pass).length}/12)`);
   await page.selectOption('#action','idle');await page.selectOption('#action','cast');
   await page.locator('#ultimate').setChecked(ultimate);
   const seen=new Set();
   for(let i=0;i<12;i++){
    const expected=`xuanyuan/qa-frames/${skill}/effect_${String(i+1).padStart(2,'0')}.png`;
    await page.waitForFunction(expected=>{
     const fx=document.querySelectorAll('.card')[1].querySelector('.fx');
     return !fx.hidden&&fx.getAttribute('src')===expected&&fx.complete&&fx.naturalWidth>0;
    },expected);
    seen.add(expected);
    if(i<11)await page.click('#step');
   }
   skillFrames[skill]=seen.size;
  }
  await page.selectOption('#action','idle');await page.selectOption('#action','cast');
  for(let i=0;i<7;i++)await page.click('#step');
  await page.waitForFunction(()=>[...document.querySelectorAll('.body,.fx')].filter(x=>!x.hidden).every(i=>i.complete&&i.naturalWidth>0));
  await page.screenshot({path:path.join(root,'preview-cast-check.png')});
  if(errors.length)throw new Error(errors.join('; '));
  console.log(JSON.stringify({checkedClips:checked,bodyFrames,characters:count,repairs,preserved,priorCastPreserved,skillFrames,errors,preview:'preview.html'}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
