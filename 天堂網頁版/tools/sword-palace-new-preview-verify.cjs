const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/User/AppData/Local/Python/pythoncore-3.15-64/Lib/site-packages/playwright/driver/package');
const root=path.resolve(__dirname,'../assets/sword-palace-compare/new-cast');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Users/User/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe'});
 try {
  const page=await browser.newPage({viewport:{width:1440,height:860}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'preview.html')).href);
  await page.waitForFunction(()=>document.querySelectorAll('.card').length===4);
  await page.click('#pause');
  const dirs=['down','down-right','right','up-right','up','up-left','left','down-left'];
  const acts=['idle','walk','attack','cast','hit','death'];
  let checked=0;
  for(const d of dirs)for(const a of acts){
   await page.selectOption('#dir',d);await page.selectOption('#action',a);
   await page.waitForFunction(()=>[...document.querySelectorAll('.card .body')].every(i=>!i.hidden&&i.complete&&i.naturalWidth>0));
   checked+=4;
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
  console.log(JSON.stringify({checkedClips:checked,characters:4,skillFrames,errors,preview:'preview.html'}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
