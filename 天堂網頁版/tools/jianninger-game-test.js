/* QA-only integration, loaded by the local test server after the existing game scripts. */
(()=>{
 const manifest=window.JN_GAME_MANIFEST,labels=['劍寧兒｜MUSE 修復版','劍寧兒｜ChatGPT V3'];
 const sprites=new Map(),mobs=[],api={demo:true,raw:false,mobs,manifest,loadArt,paintEffect,action,spawn};
 window.JnGameQA=api;
 for(const item of manifest)islandMonsterFrames[item.gfx]=item.clips;
 function loadArt(file,img){
  if(sprites.has(file)){img.src=sprites.get(file);return;}
  const url='/__jn-art/'+encodeURIComponent(file);
  if(!file.includes('-repaired-')||api.raw){img.src=url;return;}
  // Local preview only: remove border-connected near-black background, leaving the original file intact.
  const src=new Image();
  src.onload=()=>{
   const c=document.createElement('canvas');c.width=src.naturalWidth;c.height=src.naturalHeight;
   const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(src,0,0);
   const data=g.getImageData(0,0,c.width,c.height),a=data.data,w=c.width,h=c.height,n=w*h,visited=new Uint8Array(n),queue=new Int32Array(n);let k=0,end=0;
   function push(i){if(i<0||i>=n||visited[i])return;visited[i]=1;const p=i*4;if(Math.max(a[p],a[p+1],a[p+2])<=18){a[p+3]=0;queue[end++]=i;}}
   for(let x=0;x<w;x++){push(x);push((h-1)*w+x);}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
   while(k<end){const i=queue[k++];if(i%w)push(i-1);if(i%w<w-1)push(i+1);push(i-w);push(i+w);}
   g.putImageData(data,0,0);c.toBlob(b=>{if(!b){img.src=url;return;}const u=URL.createObjectURL(b);sprites.set(file,u);img.src=u;},'image/png');
  };src.onerror=()=>img.src=url;src.src=url;
 }
 function paintEffect(pen,mob,x,y,scale,now){
  if(!mob.jnEffect||now>mob.jnEffect.end)return;
  const frames=manifest[mob.spawn.jnIndex].clips.effect;
  const index=Math.min(frames.length-1,Math.floor((now-mob.jnEffect.start)/125)),f=frames[Math.max(0,index)],img=effects.get(f[0]);
  if(!img?.complete||!img.naturalWidth)return;
  const w=180*scale,h=w*img.naturalHeight/img.naturalWidth;
  pen.save();pen.imageSmoothingEnabled=true;pen.drawImage(img,x-w/2,y-h/2,w,h);pen.restore();
 }
 const effects=new Map();
 function loadEffects(){for(const a of manifest)for(const f of a.clips.effect){const i=new Image();effects.set(f[0],i);loadArt(f[0],i);}}
 function spawn(){
  if(GameEntry.state!=='playing')return;
  for(const m of mobs.splice(0))IslandMonsters.removeAlly(m);
  const x=worldX,y=worldY,map=window.activeMapId||0,base=islandMonsterTemplates[148338];
  if(!base)throw Error('Missing 劍寧兒 original NPC data');
  const candidates=[];
  for(let dr=3;dr<=9;dr++)for(let dx=-dr;dx<=dr;dx++)for(let dy=-dr;dy<=dr;dy++){
   if(Math.max(Math.abs(dx),Math.abs(dy))!==dr)continue;
   const X=x+dx,Y=y+dy,c=WorldMaps.cell(map,X,Y);
   if(c&&!(c&128)&&!IslandMonsters.occupied(X,Y))candidates.push([X,Y,dx+dy,dy-dx]);
  }
  // Keep both actors on roughly the same on-screen row, left and right of the player.
  const p=[candidates.filter(c=>c[2]<-3).sort((a,b)=>Math.abs(a[2]+5)+Math.abs(a[3]+2)-Math.abs(b[2]+5)-Math.abs(b[3]+2))[0],
          candidates.filter(c=>c[2]>3).sort((a,b)=>Math.abs(a[2]-5)+Math.abs(a[3]+2)-Math.abs(b[2]-5)-Math.abs(b[3]+2))[0]];
  if(p.some(v=>!v))throw Error('出生點周圍無足夠測試格，請先移到廣場');
  for(let i=0;i<2;i++){
   const [X,Y]=p[i],a=manifest[i],npc={...base,gfx:a.gfx,name:labels[i],hp:1000,mp:100,attack:1100,aggressive:false};
   const spawn={npc,npcId:148338,mapId:map,spawnId:991001+i,point:[X,Y],heading:5,bounds:[X-5,Y-5,X+5,Y+5],random:[0,0],movement:8,respawn:[8,8],jnQA:true,jnScale:a.scale,jnIndex:i};
   const m=IslandMonsters.addArena(spawn,X,Y);m.rest=Infinity;m.phase=0;mobs.push(m);
   for(const f of a.clips['d5/idle'])IslandMonsters.preload([f[0]]);
  }
  api.demo=true;status('已載入兩套角色｜同一地圖、分開選取');schedule();
 }
 const stepVectors=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
 let direction=5;
 function action(clip){
  if(!mobs.length)spawn();api.demo=true;
  const now=movementTime();
  for(const m of mobs){
   const a=manifest[m.spawn.jnIndex],frames=a.clips['d'+direction+'/'+(clip==='hit'?'hurt':clip)];
   m.heading=direction;m.step=null;m.hp=m.spawn.npc.hp;m.respawnAt=0;m.death=null;m.action=null;m.jnEffect=null;
   if(clip==='idle')continue;
   if(clip==='walk'){
    const [dx,dy]=stepVectors[direction],nx=m.x+dx,ny=m.y+dy;
    if(WorldMaps.cell(m.spawn.mapId,nx,ny)&&!(WorldMaps.cell(m.spawn.mapId,nx,ny)&128)){m.step={x:nx,y:ny,start:now,end:now+1000};}
   }else if(clip==='death'){
    m.hp=0;m.respawnAt=Infinity;m.death={x:m.x,y:m.y,start:now,end:now+1000,until:Infinity};
   }else{
    m.action={clip:clip==='hit'?'hurt':clip,start:now,end:now+(frames?.length||12)*125};
    if(clip==='cast'){m.jnEffect={start:now,end:now+1500};loadEffects();}
   }
  }
  status(({idle:'待機',walk:'行走',attack:'普通攻擊',cast:'千里絕冰',hit:'受擊',death:'死亡'})[clip]);schedule();
 }
 function status(t){document.querySelector('#jnqa-status').textContent=t;}
 const panel=document.createElement('div');panel.id='jn-qa-panel';
 panel.style.cssText='position:fixed;z-index:500000;bottom:15px;left:50%;transform:translateX(-50%);background:rgba(16,23,32,.94);border:1px solid #829db9;border-radius:8px;padding:9px 12px;font:13px Microsoft JhengHei,sans-serif;color:#dcecff;max-width:94vw;box-shadow:0 4px 16px #0009;display:none;';
 panel.innerHTML='<div style="font-weight:bold;margin-bottom:5px">劍寧兒｜遊戲內雙版本測試 <span id="jnqa-status" style="font-weight:normal;color:#a9c5df"></span></div><div style="display:flex;gap:5px;flex-wrap:wrap"><button data-a="idle">待機</button><button data-a="walk">行走</button><button data-a="attack">普攻</button><button data-a="cast">千里絕冰</button><button data-a="hit">受擊</button><button data-a="death">死亡</button><select id="jnqa-heading"><option value="0">↖ 西北</option><option value="1">↑ 北</option><option value="2">↗ 東北</option><option value="3">→ 東</option><option value="4">↘ 東南</option><option value="5" selected>↓ 南</option><option value="6">↙ 西南</option><option value="7">← 西</option></select><button id="jnqa-combat">實戰 AI</button><button id="jnqa-reset">重新生成</button></div>';
 for(const b of panel.querySelectorAll('button,select'))b.style.cssText='background:#233345;border:1px solid #7894ae;color:#e8f2ff;padding:5px 8px;border-radius:4px;font:inherit;cursor:pointer';
 panel.addEventListener('click',e=>{
  e.stopPropagation();const a=e.target.dataset.a;if(a){action(a);return;}
  if(e.target.id==='jnqa-reset'){spawn();return;}
  if(e.target.id==='jnqa-combat'){action('idle');api.demo=false;for(const m of mobs){m.rest=0;m.spawn.npc.aggressive=true;m.angry=true;IslandNpcAi.provoke(m,IslandMonsters.all);}status('實戰 AI 已啟用（測試數值）');}
 });
 panel.querySelector('select').addEventListener('change',e=>{direction=Number(e.target.value);action('idle');});
 document.body.append(panel);
 async function boot(){
  if(GameEntry.state==='login'){
   const account='jn_game_qa';
   if(!GameEntry.login(account,'local'))throw Error('本機測試登入失敗');
   if(!GameEntry.characters[0]){GameEntry.startCreate(0);if(!GameEntry.create({name:'劍神宮測試',slot:0,role:'騎士',gender:0,stats:{str:18,con:18,dex:14,wis:9,int:9,cha:7}}))throw Error('本機測試角色建立失敗');}
   GameEntry.selectSlot(0);if(!GameEntry.enter())throw Error('本機測試角色進入失敗');
  }
  panel.style.display='block';
  // The engine may initialize the scene asynchronously; start after the map is visible.
  await new Promise(r=>setTimeout(r,1200));spawn();loadEffects();
 }
 window.addEventListener('load',()=>boot().catch(e=>{panel.style.display='block';status(e.message);console.error(e);}),{once:true});
})();
