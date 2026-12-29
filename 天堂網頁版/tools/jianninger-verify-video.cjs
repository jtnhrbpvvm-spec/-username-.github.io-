const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('C:/Users/User/AppData/Local/Python/pythoncore-3.15-64/Lib/site-packages/playwright/driver/package');
const dir=path.resolve(process.argv[2]);
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Users/User/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe',args:['--autoplay-policy=no-user-gesture-required']});
 const reports=[];
 try{
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.mp4'))){
   const bytes=fs.readFileSync(path.join(dir,name));let boxes=[],end=0;
   for(let p=0;p+8<=bytes.length;){const n=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8);if(n<8||p+n>bytes.length)throw Error('Broken MP4 box: '+type);boxes.push(type);end=p+n;p+=n}
   if(end!==bytes.length||!boxes.includes('moov')||!boxes.includes('mdat'))throw Error('Bad MP4: '+name);
   const page=await browser.newPage({viewport:{width:1920,height:1080}});
   await page.setContent('<video muted playsinline></video><canvas width="1920" height="1080"></canvas>');
   const info=await page.evaluate(async b64=>{
    const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),v=document.querySelector('video'),c=document.querySelector('canvas'),ctx=c.getContext('2d');
    const wait=(event,timeout=10000)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Timed out: '+event)),timeout);v.addEventListener(event,()=>{clearTimeout(timer);resolve()},{once:true});v.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('Decode error: '+v.error?.message))},{once:true})});
    const ready=wait('loadeddata');v.src=URL.createObjectURL(new Blob([b],{type:'video/mp4'}));await ready;
    const initialDuration=v.duration;
    const samples=[];
    for(const t of [.5,5.5,9.5,14,18,23,28]){
     const seeked=wait('seeked');v.currentTime=t;await seeked;ctx.drawImage(v,0,0,c.width,c.height);
     let sum=0;const data=ctx.getImageData(0,0,c.width,c.height).data;for(let i=0;i<data.length;i+=257)sum=(sum*31+data[i])>>>0;
     samples.push({requested:t,decoded:v.currentTime,checksum:sum});
    }
    await v.play();await new Promise(r=>setTimeout(r,350));v.pause();
    return {width:v.videoWidth,height:v.videoHeight,duration:Number.isFinite(v.duration)?v.duration:null,initialDuration:Number.isFinite(initialDuration)?initialDuration:null,seekable:v.seekable.length?v.seekable.end(v.seekable.length-1):0,playedAfterSeek:v.currentTime,samples}
   },bytes.toString('base64'));
   if(info.width!==1920||info.height!==1080||info.playedAfterSeek<=28.05||new Set(info.samples.map(s=>s.checksum)).size!==7)throw Error('Video validation failed: '+name);
   const report={name,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),...info};
   reports.push(report);console.log(JSON.stringify(report));await page.close();
  }
 }finally{await browser.close()}
 fs.writeFileSync(path.join(dir,'video-validation.json'),JSON.stringify(reports,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
