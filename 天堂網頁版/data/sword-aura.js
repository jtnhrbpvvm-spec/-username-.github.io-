// 劍寧兒、隱風（青色）、司徒薙、皇甫破天（金色）、劍天辰（金青雙色）與劍帝（紅金青三色）的普通攻擊劍氣，圖由使用者 2026-12-31 提供。平常不顯示，
//  只有普通攻擊打中的瞬間從身上爆開往外掃（只有特效，傷害不變）；劍意無雙連擊時每一下各爆一次。
//  後半圈畫在身體後面、前半圈畫在身體前面，由 island-monsters.js 在畫人物前後各呼叫一次。
window.SwordAura=(()=>{
 const SIZE=640,GROUND=.74; // GROUND＝地面圓圈在畫面上的高寬比
 // tilt＝原圖圓環的高寬比（青色已畫成橢圓，其他是正圓）
 const ART={
  cyan:{file:'assets/skill-effects/sword-palace-aura-v1.webp',center:[320,309],tilt:.74},
  gold:{file:'assets/skill-effects/sword-palace-aura-gold-v1.webp',center:[320,320],tilt:1},
  dual:{file:'assets/skill-effects/sword-palace-aura-dual-v1.webp',center:[320,320],tilt:1},
  emperor:{file:'assets/skill-effects/sword-palace-aura-emperor-v1.webp',center:[320,320],tilt:1}
 };
 const NPCS=new Map([[148338,ART.cyan],[148339,ART.cyan],[148340,ART.gold],[148341,ART.gold],[148345,ART.dual],[990943,ART.emperor]]);
 const WIDTH=310,LIFT=16,TURN=9000; // 寬度與離地高度為 1 倍角色比例的像素；9 秒轉一圈
 // [大小倍率, 透明度, 旋轉方向與速度]：外、中、內三層一起往外掃，中間不留空洞
 const LAYERS=[[1,1,1],[.64,.9,-1.2],[.38,.75,1.5]];
 const BURST=560,LEAD=60; // 爆發長度；提早 0.06 秒起步，打中時已經展開
 const bursts=new WeakMap();
 const images=new Map();
 function load(style){
  let entry=images.get(style);
  if(!entry||entry.retryAt&&performance.now()>=entry.retryAt){
   const image=new Image();image.decoding='async';entry={image};images.set(style,entry);
   image.onerror=()=>{entry.retryAt=performance.now()+30000;};
   image.src=style.file;
  }
  return entry.image.complete&&entry.image.naturalWidth?entry.image:null;
 }
 const has=mob=>NPCS.has(mob?.spawn?.npcId)&&!mob.spawn.bot&&mob.hp>0;
 // 這次普通攻擊每一下打中的時間（與 island-npc-ai.js、boss-combat.js 的命中時間相同）
 function strikes(action){
  const hits=action.sword?.hits||1,step=(action.end-action.start)/hits;
  return Array.from({length:hits},(_,i)=>action.start+step*(i+.45));
 }
 function active(mob,now){
  const action=mob.action;
  let state=bursts.get(mob);
  if(!state)bursts.set(mob,state={action:null,times:[]});
  if(action?.clip==='attack'&&state.action!==action){state.action=action;state.times.push(...strikes(action));}
  state.times=state.times.filter(t=>now<t+BURST);
  return state.times.filter(t=>now>=t-LEAD).map(t=>Math.max(0,Math.min(1,(now-t+LEAD)/(BURST+LEAD))));
 }
 function draw(pen,mob,x,y,scale,now,front){
  if(!has(mob))return;
  const style=NPCS.get(mob.spawn.npcId),art=load(style),live=active(mob,now);if(!art||!live.length)return; // 平常只預先載入圖，不畫
  const zoom=WIDTH*scale/SIZE,reach=WIDTH*scale*2.5;y-=LIFT*scale;
  pen.save();
  pen.beginPath();pen.rect(x-reach,front?y:y-reach,reach*2,reach);pen.clip();
  pen.imageSmoothingEnabled=true;
  // 先把橢圓還原成正圓再旋轉，最後壓回地面的角度，轉動時才不會晃動變形。
  const ring=(size,alpha,turn)=>{
   pen.save();pen.globalAlpha=alpha;
   pen.translate(x,y);pen.scale(zoom*size,zoom*size*GROUND);pen.rotate(turn*Math.PI*2);pen.scale(1,1/style.tilt);
   pen.drawImage(art,-style.center[0],-style.center[1],SIZE,SIZE);
   pen.restore();
  };
  for(const p of live){
   const out=1-(1-p)**2,alpha=Math.min(1,(1-p)*1.6); // 先快後慢往外掃，後段淡出
   for(const [size,strength,speed]of LAYERS)ring((.45+1.75*out)*size,alpha*strength,now/TURN*speed+out*.35*speed);
  }
  pen.restore();
 }
 return Object.freeze({npcs:new Set(NPCS.keys()),has,draw});
})();
