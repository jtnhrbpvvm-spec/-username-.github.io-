const fs=require('node:fs'),path=require('node:path'),{chromium}=require('C:/Users/User/AppData/Local/Python/pythoncore-3.15-64/Lib/site-packages/playwright/driver/package');
const root=path.resolve(__dirname,'..'),out=path.join(root,'assets/sword-palace-compare/jianninger/compare-muse/game-test-output');
fs.mkdirSync(out,{recursive:true});
const W=1500,H=900,FPS=8,delta=125000;
const directions=[5,4,3,2,1,0,7,6],dirName={5:'南 ↓',4:'東南 ↘',3:'東 →',2:'東北 ↗',1:'北 ↑',0:'西北 ↖',7:'西 ←',6:'西南 ↙'};
const acts=[['idle','待機',6],['walk','行走',8],['attack','普通攻擊',8],['cast','千里絕冰',12],['hit','受擊',4],['death','死亡',8]];
// ISO BMFF muxing of AVC access units from browser WebCodecs. Each frame is from a real game screenshot.
const B=(...a)=>Buffer.concat(a),u8=x=>Buffer.from([x]),u16=x=>{let b=Buffer.alloc(2);b.writeUInt16BE(x);return b},u32=x=>{let b=Buffer.alloc(4);b.writeUInt32BE(x>>>0);return b},str=s=>Buffer.from(s,'ascii'),zero=n=>Buffer.alloc(n);
const box=(type,...a)=>{const b=B(...a);return B(u32(b.length+8),str(type),b)};
const full=(type,flags,...a)=>box(type,u32(flags),...a);
const matrix=B(u32(65536),u32(0),u32(0),u32(0),u32(65536),u32(0),u32(0),u32(0),u32(1073741824));
function mp4(samples,desc){
 const duration=samples.length*125,ftyp=box('ftyp',str('isom'),u32(512),str('isomiso2avc1mp41'));
 const payload=B(...samples.map(s=>s.bytes));const media=box('mdat',payload);
 const stsd=full('stsd',0,u32(1),box('avc1',zero(6),u16(1),zero(16),u16(W),u16(H),u32(0x480000),u32(0x480000),u32(0),u16(1),zero(32),u16(24),u16(65535),box('avcC',desc)));
 const keys=samples.map((s,i)=>s.key?i+1:null).filter(Boolean);
 const stbl=box('stbl',stsd,full('stts',0,u32(1),u32(samples.length),u32(125)),full('stsc',0,u32(1),u32(1),u32(samples.length),u32(1)),full('stsz',0,u32(0),u32(samples.length),...samples.map(s=>u32(s.bytes.length))),full('stco',0,u32(1),u32(ftyp.length+8)),full('stss',0,u32(keys.length),...keys.map(u32)));
 const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
 const minf=box('minf',full('vmhd',1,u16(0),zero(6)),dinf,stbl);
 const mdia=box('mdia',full('mdhd',0,u32(0),u32(0),u32(1000),u32(duration),u16(0x55c4),u16(0)),full('hdlr',0,u32(0),str('vide'),zero(12),str('VideoHandler\0')),minf);
 const trak=box('trak',full('tkhd',7,u32(0),u32(0),u32(1),u32(0),u32(duration),zero(8),u16(0),u16(0),u16(0),u16(0),matrix,u32(W*65536),u32(H*65536)),mdia);
 const moov=box('moov',full('mvhd',0,u32(0),u32(0),u32(1000),u32(duration),u32(65536),u16(256),zero(10),matrix,zero(24),u32(2)),trak);
 return B(ftyp,media,moov);
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Users/User/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required']});
 const errors=[],samples=[],coverage=[];let decoderConfig;
 try{
  const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1,serviceWorkers:'block'});
  page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message)});
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8767')?r.continue():r.abort());
  const enc=await browser.newPage({viewport:{width:W,height:H}});
  await enc.exposeFunction('receive',({data,key,config})=>{if(config)decoderConfig=Buffer.from(config,'base64');samples.push({bytes:Buffer.from(data,'base64'),key})});
  await enc.route('http://127.0.0.1:8767/__jn-encoder',r=>r.fulfill({contentType:'text/html',body:'<canvas width="'+W+'" height="'+H+'"></canvas>'}));await enc.goto('http://127.0.0.1:8767/__jn-encoder');
  const config=await enc.evaluate(async({W,H,FPS})=>{
   const base={width:W,height:H,framerate:FPS,bitrate:5000000,latencyMode:'realtime',avc:{format:'avc'}};
   let choice;for(const codec of ['avc1.420028','avc1.4d0028','avc1.640028']){if((await VideoEncoder.isConfigSupported({...base,codec})).supported){choice={...base,codec};break}}
   if(!choice)throw Error('H264 encoder unavailable');
   const b64=a=>{let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(s)};
   window.jobs=[];window.encoder=new VideoEncoder({output:(chunk,metadata)=>{const a=new Uint8Array(chunk.byteLength);chunk.copyTo(a);jobs.push(window.receive({data:b64(a),key:chunk.type==='key',config:metadata.decoderConfig?.description?b64(new Uint8Array(metadata.decoderConfig.description)):null}))},error:e=>{window.encError=e.message}});
   encoder.configure(choice);
   const c=document.querySelector('canvas'),g=c.getContext('2d',{alpha:false});
   window.encodeFrame=async({data,index})=>{if(window.encError)throw Error(encError);const im=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'image/jpeg'}));g.drawImage(im,0,0,W,H);im.close();const f=new VideoFrame(c,{timestamp:index*125000,duration:125000});encoder.encode(f,{keyFrame:index%32===0});f.close();if(encoder.encodeQueueSize>8)await encoder.flush()};
   window.finish=async()=>{await encoder.flush();await Promise.all(jobs);encoder.close();if(window.encError)throw Error(encError)};
   return choice.codec;
  },{W,H,FPS});console.log('Encoder',config);
  await page.goto('http://127.0.0.1:8767/',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.JnGameQA?.mobs.length===2&&JnGameQA.mobs.every(m=>m.lastDrawn?.sheet?.naturalWidth>0),null,{timeout:120000});
  await page.waitForTimeout(1200);
  const cdp=await page.context().newCDPSession(page);
  await page.evaluate(()=>{
    window.captureBase=movementTime();window.captureTime=captureBase;
    movementTime=()=>window.captureTime;
    window.captureHome=JnGameQA.mobs.map(m=>[m.x,m.y]);
    // A label on the actual game viewport identifies the current motion and direction.
    const el=document.createElement('div');el.id='jn-capture-label';el.style.cssText='position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:9999999;min-width:400px;max-width:80vw;background:#121c28eb;color:#fff;border:1px solid #8ab3cf;border-radius:8px;padding:10px 20px;text-align:center;font:600 20px Microsoft JhengHei,sans-serif;box-shadow:0 2px 14px #0008;pointer-events:none;';document.body.append(el);
    document.querySelector('#jn-qa-panel').style.bottom='14px';
    window.captureClip=({heading,clip,name,headingName,n,section,sections})=>{
      window.captureTime+=2000;
      const select=document.querySelector('#jnqa-heading');select.value=heading;select.dispatchEvent(new Event('change'));
      JnGameQA.mobs.forEach((m,i)=>{[m.x,m.y]=captureHome[i];m.homeX=m.x;m.homeY=m.y;m.step=null});
      JnGameQA.action(clip);
      window.capStart=captureTime;
      JnGameQA.mobs.forEach(m=>{m.phase=-capStart;
        // Keep the in-game step interpolation, even when a spawn tile borders a blocked object in the test village.
        if(clip==='walk'&&!m.step){const dxdy=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]][heading];m.step={x:m.x+dxdy[0],y:m.y+dxdy[1],start:capStart,end:capStart+1000}}
      });
      const files=JnGameQA.manifest.flatMap(a=>a.clips['d'+heading+'/'+(clip==='hit'?'hurt':clip)].map(f=>f[0]));
      IslandMonsters.preload(files);
      document.querySelector('#jn-capture-label').textContent='劍寧兒｜'+headingName+' ・ '+name+'   '+section+'/'+sections;
    };
    window.captureAt=({f})=>{window.captureTime=capStart+f*125+12;};
  });
  let frameIndex=0,section=0,sections=directions.length*acts.length;
  async function capture(){
   const {data}=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:88,fromSurface:true,captureBeyondViewport:false});
   await enc.evaluate(x=>encodeFrame(x),{data,index:frameIndex++});
  }
  for(const d of directions){
   // preload one direction at a time to avoid evicting the whole game's art cache
   await page.evaluate(d=>IslandMonsters.preload(JnGameQA.manifest.flatMap(a=>['idle','walk','attack','cast','hurt','death'].flatMap(c=>a.clips['d'+d+'/'+c].map(f=>f[0])))),d);
   for(const [clip,name,n] of acts){
    section++;
    await page.evaluate(x=>captureClip(x),{heading:d,headingName:dirName[d],clip,name,n,section,sections});
    for(let f=0;f<n;f++){
     const expected=await page.evaluate(({d,clip,f})=>JnGameQA.manifest.map(a=>a.clips['d'+d+'/'+(clip==='hit'?'hurt':clip)][f][0]),{d,clip,f});
     await page.evaluate(f=>captureAt({f}),f);
     await page.waitForFunction(expected=>JnGameQA.mobs.every((m,i)=>m.lastDrawn?.file===expected[i]&&m.lastDrawn?.sheet?.naturalWidth>0),expected,{timeout:20000});
     await capture();
     coverage.push({d,clip,f:f+1,files:expected});
    }
    // Hold the last pose briefly, after displaying every source frame.
    if(clip==='death'||clip==='cast'){await capture();}
   }
   console.log('Direction complete',dirName[d],frameIndex,'frames');
  }
  await enc.evaluate(()=>finish());
  if(samples.length!==frameIndex||!decoderConfig||coverage.length!==368)throw Error('Incomplete samples '+samples.length+'/'+frameIndex+' source '+coverage.length);
  const output=path.join(out,'劍寧兒_遊戲完整動作比較.mp4');
  fs.writeFileSync(output,mp4(samples,decoderConfig));
  const qa=path.join(out,'game-animation-coverage.json');
  fs.writeFileSync(qa,JSON.stringify({video:output,width:W,height:H,fps:FPS,frames:frameIndex,sourceFramesPerVersion:coverage.length,seconds:frameIndex/FPS,errors,coverage},null,2));
  console.log('Saved',output,fs.statSync(output).size,'bytes /',frameIndex/FPS,'seconds');
  // Check real video metadata and decode multiple separated positions.
  const e=await browser.newPage();
  await e.route('http://127.0.0.1:8767/__jn-final.mp4',r=>r.fulfill({contentType:'video/mp4',path:output}));await e.route('http://127.0.0.1:8767/__jn-player',r=>r.fulfill({contentType:'text/html',body:'<video muted controls src="/__jn-final.mp4"></video>'}));await e.goto('http://127.0.0.1:8767/__jn-player');
  const result=await e.evaluate(async()=>{const v=document.querySelector('video');if(!v)throw Error('Video element not available');if(v.readyState<2)await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=j});v.pause();const c=document.createElement('canvas');c.width=150;c.height=90;const g=c.getContext('2d');const checks=[];for(const t of [0.2,11,22,33,44,47]){await new Promise((r,j)=>{v.onseeked=r;v.onerror=j;v.currentTime=Math.min(t,v.duration-.15)});await new Promise(r=>setTimeout(r,250));g.drawImage(v,0,0,150,90);const pixels=g.getImageData(0,0,150,90).data;let sum=0;for(let i=0;i<pixels.length;i+=19)sum=(sum*31+pixels[i])>>>0;checks.push(sum)}return {duration:v.duration,width:v.videoWidth,height:v.videoHeight,checks}});
  if(Math.abs(result.duration-frameIndex/FPS)>.2||new Set(result.checks).size<5||result.width!==W||result.height!==H)throw Error('Playback validation failed '+JSON.stringify(result));
  console.log('Verified:',JSON.stringify(result));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
