// 蒼瞳白龍「蒼光吐息」（breath）與紫晶魔導士「暗晶魔爆」（burst）等七招的招式畫面，素材為使用者 2026-12-27 提供的技能圖。
// 和 santa-ki-effects.js 同一種用法：由 island-monsters.js 的 playKi 從出招開始播，e＝動作進度（0～1）。
// 命中時點 HIT 要和 duel-bosses.js 兩招的 hit 一致。圖集與座標由 tools/duel-bosses/skills.py 產生（data/duel-skill-art.js）。
window.DuelSkills=(()=>{
 const A=window.DUEL_SKILL_ART,TAIL=750,FIRE=.42,HIT={breath:.52,burst:.5,storm:.45,claw:.45,stars:.55,seal:.5,slam:.45,'girl-orb':.62,'girl-tornado':.55,'girl-heart':.55,'girl-circle':.55,'girl-blast':.62},POSE='duel-dragon-breath-v2.webp',
  POSES={breath:POSE,claw:'duel-dragon-skills-v3.webp',storm:'duel-dragon-skills-v3.webp',stars:'duel-mage-skills-v2.webp',seal:'duel-mage-skills-v2.webp',slam:'duel-mage-skills-v2.webp'},images={},
  SOUND={storm:'duel-dragon-storm',breath:'duel-dragon-breath',claw:'duel-dragon-claw'}; // 白龍放技能的吼聲（使用者 2026-12-27）：assets/combat-sound/，音量與開關跟著戰鬥音效
 const clamp=v=>Math.max(0,Math.min(1,v)),part=(e,a,b)=>clamp((e-a)/(b-a)),smooth=t=>t*t*(3-2*t);
 // 先在背景解碼成點陣圖，第一次出招才不會卡住畫面（2026-12-28）；不支援或失敗時用一般圖片
 const URL_OF=name=>'assets/skill-effects/duel-'+name+'.webp?v=1',plain=art=>{art.image=new Image();art.image.decoding='async';art.image.src=URL_OF(art.name);};
 function sheet(name){
  let art=images[name];
  if(!art){
   art=images[name]={name};
   if(typeof createImageBitmap!=='function'||typeof fetch!=='function')plain(art);
   else fetch(URL_OF(name)).then(r=>r.ok?r.blob():Promise.reject(r.status)).then(blob=>createImageBitmap(blob)).then(bitmap=>{if(images[name]===art)art.bitmap=bitmap;else bitmap.close();}).catch(()=>plain(art));
  }
  return art.bitmap||(art.image?.complete&&art.image.naturalWidth?art.image:null);
 }
 // 進場先下載好，第一次出招才看得到
 function preload(npc){
  const use=new Set((npc?.skills||[]).map(k=>k.ki));if([...use].some(ki=>DRAW[ki]))for(const [name,art]of Object.entries(images))if(!use.has(name)){delete images[name];art.bitmap?.close();} // 換 BOSS 時釋放上一隻的圖
  for(const k of npc?.skills||[])if(DRAW[k.ki]){sheet(k.ki);if(SOUND[k.ki])CombatSound.preload(SOUND[k.ki]);if(POSES[k.ki])window.IslandMonsters?.warm(POSES[k.ki],true,npc.gfx);}
 }
 function roar(ki){if(SOUND[ki])CombatSound.roar(SOUND[ki]);}
 // 八個方向一律用使用者提供的攻擊圖（使用者 2026-12-27：有提供攻擊動畫怎麼沒裝上）：圖面右，朝左時鏡射；正上、正下用面右的圖
 const side=h=>h>0&&h<6?1:-1;
 const flip=(ki,h)=>side(h)*(ki==='slam'?-1:1); // 魔杖重擊的原圖朝左砸
 const mouth=h=>[A.mouth[0]*side(h),A.mouth[1]];
 function put(pen,img,[sx,sy,w,h],dx,dy,dw,dh,alpha){if(alpha<=0||dw<=0||dh<=0)return;pen.globalAlpha=Math.min(1,alpha);pen.drawImage(img,sx,sy,w,h,dx,dy,dw,dh);}
 function breath(pen,e,ms,x,y,tx,ty,s,heading,effect){
  const img=sheet('breath');if(!img)return;const p=A.breath,dir=side(heading),[mx,my]=mouth(heading),X=x+mx*s,Y=y+my*s,TY=ty-34*s;
  let TX=tx;if(heading!==1&&heading!==5&&(TX-X)*dir<30*s)TX=X+30*s*dir; // 目標貼在龍腳邊時，光束仍從嘴前往下噴，不會穿過身體
  const len=Math.hypot(TX-X,TY-Y)||1,a=Math.atan2(TY-Y,TX-X),go=smooth(part(e,FIRE,HIT.breath)),off=part(e,.82,.94);
  if(go>0&&off<1){
   pen.save();pen.translate(X,Y);pen.rotate(a);const [sx,sy,w,h]=p.beam,shake=1+.1*Math.sin(ms/21),thick=112*s*shake*(1-off*.8);
   put(pen,img,[sx,sy,w,h],0,-thick/2,(len+34*s)*go,thick,1-off);
   pen.globalCompositeOperation='lighter'; // 光紋沿著光束往前流動，整條維持由細到粗
   for(let n=0;n<3;n++){const q=(ms/420+n/3)%1,from=q*.8,wide=thick*(.3+.62*from),long=len*go;put(pen,img,p.boom,long*from-wide*.5,-wide*.34,wide,wide*.68,(1-off)*.55*Math.sin(q*Math.PI));}
   const r=(38+6*Math.sin(ms/27))*s;put(pen,img,p.boom,-r,-r,r*2,r*2,(1-off)*.8);pen.restore();
  }
  const b=part(e,HIT.breath-.02,.86),hold=part(e,.74,.92);
  if(b>0&&hold<1){const r=(60+115*smooth(Math.min(1,b*2.4)))*s*(1+.05*Math.sin(ms/33));pen.save();pen.translate(TX,TY);pen.scale(1,.78);pen.rotate(ms/1500);put(pen,img,p.boom,-r,-r,r*2,r*2,Math.min(1,b*6)*(1-hold));pen.restore();}
  const c=(e-.7)*effect.cast/1000/.95; // 碎冰：爆炸後往外飛散
  if(c>0&&c<1){const k=.62+.62*(1-(1-c)**2),w=300*k*s,h=350*k*s;put(pen,img,p.ice,TX-w/2,TY-h*.56,w,h,Math.min(1,c*5)*(1-c)*1.35);}
  if(e>=.97){const g=part(ms-effect.cast*.97,0,720),[ox,oy]=A.ghostAt;if(g<1){pen.save();pen.translate(x,y-14*g*s);pen.scale(dir,1);put(pen,img,p.ghost,ox*s,oy*s,p.ghost[2]*s,p.ghost[3]*s,.85*(1-g));pen.restore();}} // 收招：龍影化成光塵
 }
 // 七個階段的播放時點：法陣亮起 → 魔力漩渦 → 暗焰升起 → 光柱（命中）→ 爆炸 → 水晶飛散 → 餘燼
 const AT=[.05,.24,.39,.51,.66,.82,1.04],END=1.3;
 function burst(pen,e,ms,x,y,tx,ty,s){
  const img=sheet('burst');if(!img)return;const d=A.burstDensity;let i=AT.findLastIndex(t=>e>=t);
  const draw=(n,alpha,k=1)=>{const [sx,sy,w,h,ox,oy]=A.burst[n];put(pen,img,[sx,sy,w,h],tx+ox*s*k,ty+oy*s*k,w/d*s*k,h/d*s*k,alpha);};
  if(i<0)return draw(0,e/AT[0],.75+.25*smooth(e/AT[0]));
  if(i===AT.length-1)return draw(i,1-part(e,AT[i],END),1+.06*part(e,AT[i],END));
  const q=part(e,AT[i],AT[i+1]),pulse=1+.015*Math.sin(ms/45); // 前一格先留著，下一格淡入後才退場，不會閃爍
  draw(i,1-part(q,.55,1),pulse);draw(i+1,smooth(part(q,.3,.85)),pulse*(i===2||i===3?.9+.1*q:1));
 }
 // 以下五招的圖在 A.more：[圖集x,圖集y,寬,高,x偏移,y偏移,遊戲寬,遊戲高]
 function stamp(pen,img,name,x,y,s,alpha,{k=1,wide=1,dir=1}={}){const [sx,sy,w,h,ox,oy,gw,gh]=A.more[name];pen.save();pen.translate(x,y);pen.scale(dir,1);put(pen,img,[sx,sy,w,h],ox*s*k*wide,oy*s*k,gw*s*k*wide,gh*s*k,alpha);pen.restore();}
 const pop=(e,a,b)=>1-(1-part(e,a,b))**3;
 // 雷翼風暴：五道雷光龍捲從白龍身邊甩出，繞著外圈旋轉
 function storm(pen,e,ms,x,y,tx,ty,s){
  const img=sheet('storm');if(!img)return;const out=pop(e,.25,HIT.storm+.12),alpha=part(e,.22,.36)*(1-part(e,1.05,1.32));if(alpha<=0)return;
  const list=Array.from({length:5},(_,n)=>{const a=n*Math.PI*.4+.3+ms/900;return [x+Math.cos(a)*(70+210*out)*s,y+Math.sin(a)*(35+115*out)*s,n];}).sort((a,b)=>a[1]-b[1]);
  const clear=(X,Y)=>Y<y+40*s?1-.85*clamp(1.5-Math.abs(X-x)/(110*s)):1; // 轉到白龍身前後時變淡，不擋住龍身
  for(const [X,Y,n] of list)stamp(pen,img,'storm',X,Y,s,alpha*.92*clear(X,Y),{k:(.45+.4*out)*(1+.04*Math.sin(ms/70+n*2)),wide:1+.12*Math.sin(ms/95+n),dir:Math.sin(ms/130+n*1.7)>0?1:-1});
 }
 // 裂空龍爪：命中瞬間四道爪痕由上往下撕開
 function claw(pen,e,ms,x,y,tx,ty,s,heading){
  const img=sheet('claw');if(!img)return;const cut=pop(e,.38,HIT.claw+.08),alpha=1-part(e,.85,1.4);if(cut<=0||alpha<=0)return;
  const [sx,sy,w,h,ox,oy,gw,gh]=A.more.claw,dir=flip('claw',heading),k=1+.12*part(e,.5,1.4);
  pen.save();pen.translate(tx,ty-38*s);pen.scale(dir*s*k,s*k);put(pen,img,[sx,sy,w,h*cut],ox,oy,gw,gh*cut,alpha);
  const flash=1-part(e,.45,.7);if(flash>0&&cut>.5){pen.globalCompositeOperation='lighter';put(pen,img,[sx,sy,w,h*cut],ox,oy,gw,gh*cut,flash*.7);}pen.restore();
 }
 // 千星魔陣：六格連續圖跟著魔導士播放（已把人物挖空），星圖法陣從腳下展開到攻擊範圍
 const STAR=[0,.17,.36,.53,.74,.94],STAR_END=1.22;
 function stars(pen,e,ms,x,y,tx,ty,s,heading){
  const img=sheet('stars');if(!img)return;const dir=flip('stars',heading),grow=pop(e,.12,HIT.stars),pulse=1+.012*Math.sin(ms/60);
  stamp(pen,img,'ring',x,y,s,part(e,.1,.3)*(e<HIT.stars-.03?.7:1)*(1-part(e,1,1.3)),{k:(.35+.65*grow)*pulse});
  const i=STAR.findLastIndex(t=>e>=t),q=part(e,STAR[i],STAR[i+1]??STAR_END),last=i===STAR.length-1;
  stamp(pen,img,'step'+i,x,y,s,(i?1:part(e,0,.08))*(last?.8*(1-q):1-part(q,.6,1)),{dir});
  if(!last)stamp(pen,img,'step'+(i+1),x,y,s,smooth(part(q,.35,.9))*(i===4?.8:1),{dir});
 }
 // 魔法封印：鎖鏈法陣在目標腳下收緊
 function seal(pen,e,ms,x,y,tx,ty,s){
  const img=sheet('seal');if(!img)return;const alpha=part(e,.12,HIT.seal)*(1-part(e,1.02,1.34));if(alpha>0)stamp(pen,img,'seal',tx,ty,s,alpha,{k:1.35-.35*pop(e,.12,HIT.seal)+.015*Math.sin(ms/50)});
 }
 // 魔杖重擊：命中時地面震裂、暗焰外擴
 function slam(pen,e,ms,x,y,tx,ty,s){
  const img=sheet('slam');if(!img)return;const alpha=part(e,.4,.46)*(1-part(e,.95,1.55));if(alpha>0)stamp(pen,img,'slam',tx,ty,s,alpha,{k:.3+.45*pop(e,.4,.72)});
 }
 // 魔導少女五招（使用者 2026-12-28 提供，每招 8 格，tools/dark-magician-girl/build.py 排成 4×2、每格 400）
 // cell：第 n 格畫在 (x,y)，size＝遊戲內邊長，(cx,cy)＝圖內對準點；film：依時點表播放，前一格淡出、下一格淡入
 function cell(pen,img,n,x,y,size,alpha,cx=.5,cy=.5){put(pen,img,[n%4*400,(n>>2)*400,400,400],x-size*cx,y-size*cy,size,size,alpha);}
 function film(pen,img,e,first,at,x,y,size,cx,cy){
  const i=at.findLastIndex(t=>e>=t);if(i<0||i===at.length-1)return;const q=part(e,at[i],at[i+1]),last=i===at.length-2;
  cell(pen,img,first+i,x,y,size,(i?1:Math.min(1,q*4))*(last?1-q:1-part(q,.6,1)),cx,cy);if(!last)cell(pen,img,first+i+1,x,y,size,smooth(part(q,.4,.95)),cx,cy);
 }
 const wand=(x,y,s,h,up)=>[x+side(h)*(up?31:51)*s,y-(up?178:105)*s]; // 舉杖與前刺時的杖頭位置
 // 杖頭蓄力 → 飛向目標 → 命中爆開。暗黑魔彈有自己的飛行圖，星光爆破用星旋飛過去
 function bolt(pen,e,x,y,tx,ty,s,heading,ki){
  const img=sheet(ki);if(!img)return;const orb=ki==='girl-orb',hit=HIT[ki],go=.49,[ux,uy]=wand(x,y,s,heading,true),[fx,fy]=wand(x,y,s,heading),TY=ty-42*s;
  if(e<go){const m=smooth(part(e,.38,go)),k=part(e,.06,.4);film(pen,img,e,0,[.06,.26,.56],ux+(fx-ux)*m,uy+(fy-uy)*m,(60+80*k)*s);}
  else if(e<hit){
   const q=part(e,go,hit),X=fx+(tx-fx)*q,Y=fy+(TY-fy)*q;
   if(orb){pen.save();pen.translate(X,Y);pen.rotate(Math.atan2(TY-fy,tx-fx));cell(pen,img,q<.5?2:3,0,0,170*s,1,.64,.49);pen.restore();}
   else{pen.save();pen.translate(X,Y);pen.rotate(e*30);cell(pen,img,1,0,0,150*s,1);pen.restore();}
  }else film(pen,img,e,orb?4:2,orb?[hit,.74,.92,1.12,1.4]:[hit,.7,.8,.92,1.06,1.22,1.42],tx,TY,(orb?250:280)*s);
 }
 function girlTornado(pen,e,ms,x,y,tx,ty,s){const img=sheet('girl-tornado');if(img)film(pen,img,e,0,[.24,.38,.5,.62,.76,.9,1.05,1.2,1.4],tx+Math.sin(ms/90)*3*s,ty+6*s,310*s,.5,.84);}
 function girlCircle(pen,e,ms,x,y,tx,ty,s){const img=sheet('girl-circle');if(img)film(pen,img,e,0,[.14,.28,.42,.52,.62,.86,1.05,1.2,1.42],tx,ty,400*s,.495,.71);}
 // 愛心爆裂：愛心在杖頭上長大，移到身前裂開，往四周爆散
 function girlHeart(pen,e,ms,x,y,tx,ty,s,heading){
  const img=sheet('girl-heart');if(!img)return;const [ux,uy]=wand(x,y,s,heading,true),m=smooth(part(e,.36,HIT['girl-heart'])),X=ux+(x-ux)*m,Y=uy+(y-80*s-uy)*m;
  film(pen,img,e,0,[.08,.24,.4,.5,.6,.78,.98,1.18,1.42],X,Y,(110+90*part(e,.08,.45)+260*pop(e,.45,.75))*s,.5,.47);
 }
 const girlBolt=(pen,e,ms,x,y,tx,ty,s,heading,effect)=>bolt(pen,e,x,y,tx,ty,s,heading,effect.ki);
 const DRAW={breath,burst,storm,claw,stars,seal,slam,'girl-orb':girlBolt,'girl-blast':girlBolt,'girl-tornado':girlTornado,'girl-circle':girlCircle,'girl-heart':girlHeart};
 function draw(pen,effect,elapsed,x,y,tx,ty,scale){pen.save();pen.imageSmoothingEnabled=true;DRAW[effect.ki](pen,elapsed/effect.cast,elapsed,x,y,tx,ty,scale,effect.heading,effect);pen.restore();}
 return {draw,preload,roar,SOUND,side,duration:cast=>cast+TAIL,kinds:Object.keys(DRAW),HIT,POSE,POSES,flip};
})();
