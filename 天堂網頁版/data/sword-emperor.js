// Original Sword Palace boss; body and VFX atlases generated from the approved QA frames.
// No automatic world spawn. Public GM selection is gated independently from the unfinished maps.
(()=>{
 const ID=990943,ART=window.SWORD_EMPEROR_ART;
 const directions=['up-left','up','up-right','right','down-right','down','down-left','left'];
 const actions={idle:240,walk:150,attack:260,cast:600,hit:100,death:240};
 const kinds=['emperor-array','emperor-ultimate'];
 const HIT={'emperor-array':6/12,'emperor-ultimate':7/12};
 const clips={};
 for(const [heading,dir] of directions.entries())for(const [action,ms] of Object.entries(actions)){
  const list=ART.body[dir][action].map(([file,sx,sy,w,h,x,y])=>{
   nativeMonsterFiles.add(file);
   // A native 1x atlas uses its original image coordinates (HD cuts use local coordinates).
   return [file,-x,-y,w,h,ms,sx,sy,1448];
  });
  clips[`d${heading}/${action}`]=list;
  if(action==='cast')for(const [i,kind] of kinds.entries()){
   const duration=i?3600:2400;
   clips[`d${heading}/${kind}`]=list.map(f=>[...f.slice(0,5),duration/4,...f.slice(6)]);
  }
 }
 islandMonsterFrames[ID]=clips;
 // Deliberately do not attach another boss's music or voice. Follow the arena's existing sound setting.
 combatSoundData[ID]={};
 const skill=(order,kind,name,{radius,ms,reuse,chance,hp,mp,damage,leverage,target})=>({
  order,type:2,chance,hp,companionHp:0,triggerRange:-radius,limit:0,changeTarget:0,range:radius,area:[radius,radius],leverage,
  id:ID*10+order,gfx:0,action:19,summon:[0,0,0],poly:0,reuse,clip:kind,ki:kind,ms,hit:HIT[kind],
  spell:{name,mp,reuse:0,duration:0,damage,range:radius,target,action:19,gfx:0,gfx2:0}
 });
 // Initial balance proposal: the ultimate becomes available below 60% HP, not every attack.
 const level=180,hp=20000000;
 islandMonsterTemplates[ID]={name:'[BOSS] 劍帝・軒轅無敵',kind:'L1Monster',gfx:ID,level,hp,mp:8000,ac:-200,
  str:90,con:80,dex:70,wis:80,int:90,mr:160,exp:10000,ranged:3,walk:600,attack:1040,cast:2400,
  poison:0,paralysis:0,aggressive:true,agroSosc:true,agroCoi:true,family:'',familyAggro:0,damageReduction:0,
  regeneration:{hp:0,hpMs:3000,mp:500,mpMs:5000},skills:[
   skill(0,kinds[1],'大千諸仙弒魔訣',{radius:10,ms:3600,reuse:18000,chance:55,hp:60,mp:90,damage:[400,15,10],leverage:20,target:'attack'}),
   skill(1,kinds[0],'軒轅劍陣',{radius:8,ms:2400,reuse:8000,chance:35,hp:0,mp:40,damage:[260,12,8],leverage:15,target:'none'})
  ],raw:{npcid:ID,name:'劍帝・軒轅無敵',impl:'L1Monster',gfxid:ID,lvl:level,lawful:0,size:'large',undead:0,tamable:0,damage_reduction:0,hard:1,cant_resurrect:1}};
 // Two atlases only, loaded on demand for the boss rather than during initial game load.
 const images=new Map();
 function sheet(kind){
  let entry=images.get(kind);
  if(!entry||entry.retryAt&&performance.now()>=entry.retryAt){
   const spec=ART.effects[kind===kinds[0]?'array':'ultimate'],image=new Image();image.decoding='async';
   entry={image,spec};images.set(kind,entry);
   image.onerror=()=>{entry.retryAt=performance.now()+30000;};
   image.src='assets/skill-effects/'+spec.file;
  }
  return entry;
 }
 function preload(npc){if(npc?.gfx===ID){for(const kind of kinds)sheet(kind);}}
 function draw(pen,effect,elapsed,x,y,tx,ty,scale){
  if(elapsed<0||elapsed>=effect.cast||!kinds.includes(effect.ki))return;
  const {spec,image}=sheet(effect.ki);if(!image.complete||!image.naturalWidth)return;
  const frame=Math.min(11,Math.floor(elapsed/effect.cast*12)),cell=spec.cell,ultimate=effect.ki===kinds[1];
  const size=(ultimate?470:380)*scale,cx=ultimate?tx:x,cy=ultimate?ty:y;
  pen.save();pen.imageSmoothingEnabled=true;
  // Keep the spell anchored at the same origin used by range/damage evaluation.
  pen.drawImage(image,frame%4*cell,Math.floor(frame/4)*cell,cell,cell,cx-size/2,cy-size*.70,size,size);
  pen.restore();
 }
 window.SwordEmperorSkills={kinds,HIT,preload,draw,duration:cast=>cast,id:ID};
})();
