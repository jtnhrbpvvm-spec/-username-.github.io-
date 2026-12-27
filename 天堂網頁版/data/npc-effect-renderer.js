// Apply native screen and multiply layers together before removing their black matte.
const NpcEffectRenderer=(()=>{
 const images=new Map(),cache=new Map(),queue=[];
 let loading=0,imageBytes=0,compositeBytes=0,nextTrim=0,warmed=false;
 const mobile=()=>!!window.PowerSaving?.mobile;
 const now=()=>performance.now();
 function trim(t=now()){
  const limit=(mobile()?48:96)*1048576;
  if(imageBytes>limit||images.size>768)for(const [file,item]of [...images].sort((a,b)=>a[1].used-b[1].used)){
   if(imageBytes<=limit&&images.size<=768)break;
   if(!item.ready||item.pins||t-item.used<30000)continue;images.delete(file);imageBytes-=item.bytes;
  }
  const budget=(mobile()?24:64)*1048576;
  while(compositeBytes>budget||cache.size>(mobile()?256:512)){
   const [key,sprite]=cache.entries().next().value;cache.delete(key);compositeBytes-=sprite.bytes;
  }
 }
 function pump(){
  while(queue.length&&loading<(mobile()?4:6)){
   const item=queue.shift();item.started=true;loading++;
   const image=item.image=new Image();image.decoding='async';
   const finish=ok=>{loading--;item.ready=ok;item.used=now();if(ok){item.bytes=image.naturalWidth*image.naturalHeight*4;imageBytes+=item.bytes;}else images.delete(item.file);
    item.resolve(ok);trim();pump();};
   image.onload=()=>{if(image.decode)image.decode().then(()=>finish(true),()=>finish(true));else finish(true);};image.onerror=()=>finish(false);
   image.src='assets/island-monsters-v2/'+item.file;
  }
 }
 function asset(file,urgent=true){
  let item=images.get(file);
  if(!item){item={file,ready:false,started:false,used:now(),bytes:0};item.promise=new Promise(resolve=>{item.resolve=resolve;});images.set(file,item);if(urgent)queue.unshift(item);else queue.push(item);pump();}
  else{item.used=now();if(urgent&&!item.started){const i=queue.indexOf(item);if(i>=0){queue.splice(i,1);queue.unshift(item);}pump();}}
  return item;
 }
 function frames(gfx,heading,elapsed,seen=new Set()){
  if(seen.has(gfx))return [];seen.add(gfx);const m=NPC_EFFECT_DATA[gfx];if(!m)return [];
  const list=m.directions['d'+heading+'/idle']||m.directions['d0/idle'];let remain=elapsed;
  const f=list?.find(f=>(remain-=f[5])<0)||list?.at(-1),rows=f?.[0]?[{frame:f,attribute:m.attribute}]:[];
  for(const id of m.parts)rows.push(...frames(id,heading,elapsed,seen));return rows;
 }
 function draw(pen,effect,elapsed,px,py,scale,view){
  const t=now();if(t>=nextTrim){nextTrim=t+5000;trim(t);}
  const rows=frames(effect.gfx,effect.heading||0,elapsed);if(!rows.length)return;
  const left=Math.min(...rows.map(r=>r.frame[1])),top=Math.min(...rows.map(r=>r.frame[2])),right=Math.max(...rows.map(r=>r.frame[1]+r.frame[3])),bottom=Math.max(...rows.map(r=>r.frame[2]+r.frame[4]));
  // Test the complete layered effect bounds before decoding/compositing it.
  // No effect which overlaps the visible viewport is omitted.
  if(view&&(px+right*scale<0||py+bottom*scale<0||px+left*scale>view.width||py+top*scale>view.height))return;
  const key=JSON.stringify(rows.map(r=>[r.frame.slice(0,5),r.attribute]));let sprite=cache.get(key);
  if(sprite){cache.delete(key);cache.set(key,sprite);}
  if(!sprite){
   const sources=rows.map(row=>asset(row.frame[0]));if(sources.some(item=>!item.ready))return;
   const canvas=document.createElement('canvas');canvas.width=right-left;canvas.height=bottom-top;if(!canvas.width||!canvas.height||canvas.width>2048||canvas.height>2048)return;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
   rows.forEach((row,i)=>{ctx.globalCompositeOperation=row.attribute===128?'multiply':row.attribute===8?'screen':'source-over';ctx.drawImage(sources[i].image,row.frame[1]-left,row.frame[2]-top);});
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),p=pixels.data;
   for(let i=0;i<p.length;i+=4){const light=Math.max(p[i],p[i+1],p[i+2]);p[i+3]=Math.round(p[i+3]*light/255);if(light){p[i]=Math.round(p[i]*255/light);p[i+1]=Math.round(p[i+1]*255/light);p[i+2]=Math.round(p[i+2]*255/light);}}
   ctx.putImageData(pixels,0,0);sprite={canvas,left,top,bytes:canvas.width*canvas.height*4};cache.set(key,sprite);compositeBytes+=sprite.bytes;trim();
  }
  pen.drawImage(sprite.canvas,px+sprite.left*scale,py+sprite.top*scale,sprite.canvas.width*scale,sprite.canvas.height*scale);
 }
 function preload(gfx,heading=null,urgent=true){
  const files=new Set(),seen=new Set();
  function collect(id){if(seen.has(id))return;seen.add(id);const m=NPC_EFFECT_DATA[id];if(!m)return;
   const lists=heading==null?Object.values(m.directions):[m.directions['d'+heading+'/idle']||m.directions['d0/idle']||[]];
   for(const frames of lists)for(const frame of frames)if(frame[0])files.add(frame[0]);for(const child of m.parts)collect(child);
  }
  collect(gfx);const required=[...files].map(file=>{const item=asset(file,urgent);item.pins=(item.pins||0)+1;return item;});
  return Promise.all(required.map(item=>item.promise)).then(ready=>!!NPC_EFFECT_DATA[gfx]&&ready.every(Boolean)).finally(()=>{
   for(const item of required){item.pins--;item.used=now();}trim();
  });
 }
 function prewarmPotions(){if(warmed)return;warmed=true;for(const [id,data]of Object.entries(NPC_EFFECT_DATA))if(data.directions?.['d0/idle']?.some(f=>f[0]?.startsWith('potion-')))preload(Number(id),0,false);}
 return {draw,preload,prewarmPotions,get stats(){return {images:images.size,imageBytes,composites:cache.size,compositeBytes,pending:queue.length+loading};}};
})();window.NpcEffectRenderer=NpcEffectRenderer;
