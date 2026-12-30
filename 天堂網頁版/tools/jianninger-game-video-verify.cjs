const {chromium}=require('C:/Users/User/AppData/Local/Python/pythoncore-3.15-64/Lib/site-packages/playwright/driver/package');
const path=require('path'),fs=require('fs');
(async()=>{
const dir=path.resolve(__dirname,'../assets/sword-palace-compare/jianninger/compare-muse/game-test-output');
const file=path.join(dir,'劍寧兒_遊戲完整動作比較.mp4');
const b=await chromium.launch({headless:true,executablePath:'C:/Users/User/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe',args:['--autoplay-policy=no-user-gesture-required']});
try{
 const p=await b.newPage({viewport:{width:1500,height:900}});
 await p.goto('http://127.0.0.1:8767/assets/sword-palace-compare/jianninger/compare-muse/game-test-output/'+encodeURIComponent('完整動畫播放.html'));
 await p.waitForFunction(()=>document.querySelector('video').readyState>=2,null,{timeout:30000});
 await p.evaluate(()=>document.querySelector('video').pause());
 const results=[];
 for(const t of [.25,3.6,5.4,11,22,33,44,47]){
   const result=await p.evaluate(async t=>{const v=document.querySelector('video');await new Promise((res,rej)=>{v.onseeked=res;v.onerror=rej;v.currentTime=t});await new Promise(r=>setTimeout(r,250));const canvas=document.createElement('canvas');canvas.width=v.videoWidth;canvas.height=v.videoHeight;const g=canvas.getContext('2d');g.drawImage(v,0,0);return {t:v.currentTime,duration:v.duration,w:v.videoWidth,h:v.videoHeight,jpeg:canvas.toDataURL('image/jpeg',.92).split(',')[1]};},t);
   const bytes=Buffer.from(result.jpeg,'base64');fs.writeFileSync(path.join(dir,'video-QA-'+t+'.jpg'),bytes);const hash=require('crypto').createHash('sha256').update(bytes).digest('hex');results.push({t:result.t,duration:result.duration,width:result.w,height:result.h,hash});console.log(t,hash.slice(0,16))
 }
 if(new Set(results.map(r=>r.hash)).size<7)throw Error('Too few distinct decoded samples');
 fs.writeFileSync(path.join(dir,'game-video-validation.json'),JSON.stringify(results,null,2));console.log('Playback verified',results.length);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
