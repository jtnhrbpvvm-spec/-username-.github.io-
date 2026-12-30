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
  await page.selectOption('#action','cast');await page.check('#ultimate');
  for(let i=0;i<7;i++)await page.click('#step');
  await page.waitForFunction(()=>[...document.querySelectorAll('.body,.fx')].filter(x=>!x.hidden).every(i=>i.complete&&i.naturalWidth>0));
  await page.screenshot({path:path.join(root,'preview-cast-check.png')});
  if(errors.length)throw new Error(errors.join('; '));
  console.log(JSON.stringify({checkedClips:checked,characters:4,errors,preview:'preview.html'}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
