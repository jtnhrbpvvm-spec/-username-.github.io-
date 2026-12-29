// Offline render of existing sprite files into two separate MP4 comparisons.
// No source sprites are modified; identical layout, duration and timing for both.
const fs=require('node:fs'),path=require('node:path'),{fileURLToPath}=require('node:url');
const {chromium}=require('C:/Users/User/AppData/Local/Python/pythoncore-3.15-64/Lib/site-packages/playwright/driver/package');
const root=path.resolve(__dirname,'../assets/sword-palace-compare/jianninger/compare-muse');
const data=JSON.parse(fs.readFileSync(path.join(root,'comparison.json'),'utf8').replace(/^\uFEFF/,''));
const output=path.resolve(process.argv[2]||path.join(root,'videos'));
fs.mkdirSync(output,{recursive:true});
const jobs=[{id:'repaired',title:'MUSE 修復版',name:'劍寧兒_MUSE修復版_動作展示.mp4'},
            {id:'gpt',title:'ChatGPT V3',name:'劍寧兒_ChatGPT V3_動作展示.mp4'}];
const labels={idle:'待機',walk:'行走',attack:'普通攻擊',cast:'技能施放',hit:'受擊',death:'死亡',effect:'千里絕冰'};
const directions={'down':'正面 ↓','down-right':'右下 ↘','right':'右 →','up-right':'右上 ↗','up':'背面 ↑','up-left':'左上 ↖','left':'左 ←','down-left':'左下 ↙'};
const durations={idle:4,walk:4,attack:4,cast:4.5,hit:4,death:5,effect:4.5};
const videoLength=Object.values(durations).reduce((a,b)=>a+b,0);
function realPath(url){return url.startsWith('file:')?fileURLToPath(url):path.resolve(root,url)}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'C:/Users/User/AppData/Local/ms-playwright/chromium-1254/chrome-win64/chrome.exe',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required']});
 try{
 for(const job of jobs){
  const v=data.versions.find(x=>x.id===job.id);
  if(v.count!==380)throw new Error(job.title+' is incomplete');
  const page=await browser.newPage({viewport:{width:1920,height:1080}});
  page.on('pageerror',e=>console.error('Render error:',e));
  await page.setContent('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><style>html,body{margin:0;background:#111923}canvas{display:block}</style><canvas width="1920" height="1080"></canvas>');
  await page.evaluate(({job,labels,directions,durations})=>{
   const c=document.querySelector('canvas'),g=c.getContext('2d',{alpha:false});
   const images=Object.create(null);
   const ordered=Object.keys(labels);
   const segments=[];let end=0;
   for(const a of ordered){segments.push({a,start:end,end:end+durations[a]});end+=durations[a]}
   const W=c.width,H=c.height;
   function text(s,x,y,sz=25,color='#d5e4f1',align='left',weight=400){
     g.font=weight+' '+sz+'px "Microsoft JhengHei","Microsoft YaHei",sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y)
   }
   function rounded(x,y,w,h,rad,color,stroke){g.beginPath();g.roundRect(x,y,w,h,rad);g.fillStyle=color;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=1.3;g.stroke()}}
   function checker(x,y,w,h){
     g.save();g.beginPath();g.roundRect(x,y,w,h,9);g.clip();
     g.fillStyle='#2b3c49';g.fillRect(x,y,w,h);
     g.fillStyle='#30424f';const s=24;
     for(let r=0;r<Math.ceil(h/s);r++)for(let k=0;k<Math.ceil(w/s);k++){if((r+k)%2===0)g.fillRect(x+k*s,y+r*s,s,s)}
     g.restore()
   }
   function fit(im,x,y,w,h){
     if(!im)throw new Error('Missing image in render');
     const scale=Math.min(w/im.naturalWidth,h/im.naturalHeight),sw=im.naturalWidth*scale,sh=im.naturalHeight*scale;
     g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
     g.drawImage(im,x+(w-sw)/2,y+(h-sh)/2,sw,sh);
   }
   let previousKey='',background=null;
   function draw(t,force=false){
     const s=segments.find(x=>t<x.end)||segments[segments.length-1],a=s.a,elapsed=Math.max(0,t-s.start);
     const n=images[a].count;
     const frame=a==='death'?Math.min(n-1,Math.floor((elapsed%2.5)*8)):Math.floor(elapsed*8)%n;
     const key=a+'-'+frame;
     // Background is redrawn on a new image; other frames update only the progress line.
     if(key!==previousKey||force){
       g.fillStyle='#111923';g.fillRect(0,0,W,H);
       text('劍寧兒｜'+job.title,44,43,38,'#f1f6ff','left',700);
       text('原始逐幀素材 ・ 8 FPS',1876,44,23,'#a8bcd0','right');
       g.strokeStyle='#385164';g.lineWidth=2;g.beginPath();g.moveTo(44,80);g.lineTo(1876,80);g.stroke();
       text(labels[a],44,111,31,'#b9e3ff','left',700);
       text('第 '+(frame+1)+' / '+n+' 幀',1876,111,25,'#c7d9e7','right');
       if(a==='effect'){
         checker(535,151,850,838);
         fit(images[a].frames.none[frame],550,165,820,810);
         text('獨立技能特效',960,1020,26,'#a9bfce','center');
       }else{
         const left=44,top=146,cellW=445,cellH=424,gapX=17,gapY=15;
         let i=0;for(const [dir,name] of Object.entries(directions)){
           const x=left+(i%4)*(cellW+gapX),y=top+Math.floor(i/4)*(cellH+gapY);
           rounded(x,y,cellW,cellH,12,'#1c2a35','#3b5364');
           checker(x+9,y+8,cellW-18,cellH-48);
           // Both versions are contained in the same display box; no stretching.
           fit(images[a].frames[dir][frame],x+17,y+12,cellW-34,cellH-56);
           text(name,x+cellW/2,y+cellH-20,23,'#dae9f5','center',600);i++;
         }
       }
       previousKey=key;
     }
     g.fillStyle='#111923';g.fillRect(0,1032,W,48);
     const start=44,avail=1832;
     const barX=start,barY=1045;g.fillStyle='#344b5a';g.fillRect(barX,barY,avail,4);
     g.fillStyle='#9ed7ff';g.fillRect(barX,barY,avail*Math.min(1,t/end),4);
     for(const seg of segments){const x=start+avail*seg.start/end;text(labels[seg.a],x,1065,17,seg.a===a?'#e4f4ff':'#8ea6b8','left',seg.a===a?700:400)}
   }
   window.loadGroup=async function({a,count,frames}){
     const result={count,frames:{}};
     for(const [dir,urls] of Object.entries(frames)){
       result.frames[dir]=await Promise.all(urls.map(async src=>{const im=new Image();im.src=src;await im.decode();return im}));
     }
     images[a]=result;
   };
   window.renderAt=t=>draw(t,true);
   window.record=async function(){
     const mime=['video/mp4;codecs=avc1.420028','video/mp4;codecs=avc1.42001E','video/mp4'].find(x=>MediaRecorder.isTypeSupported(x));
     if(!mime)throw new Error('MP4 unsupported by encoder');
     draw(0,true);const stream=c.captureStream(24),chunks=[];
     const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4500000});
     const done=new Promise((resolve,reject)=>{recorder.onstop=resolve;recorder.onerror=e=>reject(e.error||e)});
     recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
     recorder.start(1000);
     const start=performance.now();
     await new Promise(resolve=>{
       function tick(now){const t=(now-start)/1000;if(t>=end){draw(end-.01);resolve();return}draw(t);requestAnimationFrame(tick)}
       requestAnimationFrame(tick)
     });
     recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());
     const bytes=new Uint8Array(await new Blob(chunks,{type:'video/mp4'}).arrayBuffer());
     let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
     return btoa(s);
   };
  },{job,labels,directions,durations});
  for(const a of v.actions){
    const grouped={};for(const f of a.files.sort((a,b)=>a.number-b.number)){(grouped[f.dir]??=[]).push('data:image/png;base64,'+fs.readFileSync(realPath(f.url)).toString('base64'))}
    await page.evaluate(async data=>window.loadGroup(data),{a:a.id,count:a.expected/Object.keys(grouped).length,frames:grouped});
  }
  console.log('Recording '+job.title+' — '+videoLength+' seconds');
  await page.evaluate(()=>renderAt(0));
  // Reference frame for local visual quality control, not a replacement for the MP4.
  await page.locator('canvas').screenshot({path:path.join(output,job.id+'-preview.png')});
  const encoded=await page.evaluate(()=>record());
  const target=path.join(output,job.name);
  fs.writeFileSync(target,Buffer.from(encoded,'base64'));
  if(fs.statSync(target).size<100000)throw new Error('Encoded video unexpectedly small: '+target);
  console.log('Saved '+target+' ('+fs.statSync(target).size+' bytes)');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
