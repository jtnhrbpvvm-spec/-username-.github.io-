// Original, sprite-free fallback for the five Sword Palace spell gfx IDs.
// Native art wins when available. This module only paints; it never applies damage.
window.SwordPalaceSkillEffects=(()=>{
 const spells=Object.freeze({
  20039:{name:'蒼海劍訣',ms:920,color:'#42c9ff',light:'#d5fdff'},
  20048:{name:'誅仙劍訣',ms:1100,color:'#a16cff',light:'#f4e5ff'},
  20093:{name:'蔽日千光',ms:1180,color:'#ff4b39',light:'#fff1b0'},
  20225:{name:'萬劍歸一',ms:1350,color:'#43efd0',light:'#ffebac'},
  20226:{name:'天外一劍',ms:1050,color:'#80bbff',light:'#ffffdf'}
 });
 const TAU=Math.PI*2,clamp=t=>Math.min(1,Math.max(0,t));
 const ease=t=>1-Math.pow(1-clamp(t),3),smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
 const duration=id=>spells[id]?.ms||0;
 function stroke(p,c,w,a){p.strokeStyle=c;p.lineWidth=w;p.globalAlpha=clamp(a);p.stroke();}
 function line(p,x,y,tx,ty,col,light,w,a){
  p.beginPath();p.moveTo(x,y);p.lineTo(tx,ty);stroke(p,col,w*3,.19*a);stroke(p,col,w*1.6,.7*a);stroke(p,light,w*.55,a);
 }
 function ring(p,x,y,r,col,light,a,ratio=.54){
  p.beginPath();p.ellipse(x,y,Math.max(.1,r),Math.max(.1,r*ratio),0,0,TAU);
  stroke(p,col,9,a*.14);stroke(p,col,3,a*.7);stroke(p,light,1,a*.95);
 }
 function burst(p,x,y,r,col,light,a){
  if(a<=0)return;
  const g=p.createRadialGradient(x,y,0,x,y,Math.max(1,r));
  g.addColorStop(0,light);g.addColorStop(.18,col);g.addColorStop(1,'transparent');
  p.globalAlpha=clamp(a);p.fillStyle=g;p.fillRect(x-r,y-r,r*2,r*2);
 }
 // Draw one unmistakable sword, with a double-edged blade, crossguard and hilt.
 // Local +X is the tip; no blur/filter, image fetch or temporary canvas allocation.
 function sword(p,x,y,ang,len,col,light,a){
  if(a<=0)return;
  p.save();p.translate(x,y);p.rotate(ang);const w=Math.max(2,len*.058);
  p.beginPath();p.moveTo(len*.76,0);p.lineTo(len*.07,-w);p.lineTo(-len*.15,-w*.75);
  p.lineTo(-len*.15,-w*2.1);p.lineTo(-len*.24,-w*2.1);p.lineTo(-len*.24,-w*.48);
  p.lineTo(-len*.43,-w*.48);p.lineTo(-len*.48,0);p.lineTo(-len*.43,w*.48);
  p.lineTo(-len*.24,w*.48);p.lineTo(-len*.24,w*2.1);p.lineTo(-len*.15,w*2.1);
  p.lineTo(-len*.15,w*.75);p.lineTo(len*.07,w);p.closePath();
  stroke(p,col,w*3.2,.18*a);stroke(p,col,w*1.35,.75*a);
  p.fillStyle=light;p.globalAlpha=clamp(a*.88);p.fill();stroke(p,col,1.1,a);
  p.restore();
 }
 function sigil(p,r,t,col,light,a,n=8){
  ring(p,0,0,r,col,light,a);ring(p,0,0,r*.77,col,light,a*.75);
  p.beginPath();
  for(let i=0;i<n;i++){
   const z=i*TAU/n+t,zz=z+TAU/(n*2);
   p.moveTo(Math.cos(z)*r,Math.sin(z)*r*.54);
   p.lineTo(Math.cos(zz)*r*.62,Math.sin(zz)*r*.335);
   p.lineTo(Math.cos(z+TAU/n)*r,Math.sin(z+TAU/n)*r*.54);
  }
  stroke(p,col,3,a*.66);stroke(p,light,1,a*.8);
 }
 function sparks(p,t,r,col,light,a,n=14){
  for(let i=0;i<n;i++){
   const z=i*2.399963,travel=r*(.28+.72*((i*7%13)/12))*ease(t),x=Math.cos(z)*travel,y=Math.sin(z)*travel*.58-28*t;
   line(p,x,y,x+Math.cos(z)*8,y+Math.sin(z)*4,col,light,1.45,a*(.35+.65*(i%3)/2));
  }
 }
 function sea(p,t,c,l,a,dir){
  const d=ease(t),r=28+d*132;
  // Continuous layered cyan tides and a fan of sweeping blade edges.
  p.save();p.rotate(dir);for(let i=0;i<3;i++){
   const phase=clamp(t-i*.12),rr=30+125*ease(phase);
   if(t<i*.12)continue;
   p.beginPath();p.ellipse(-36+phase*48,0,rr,rr*.46,0,-1.18,1.18);
   stroke(p,c,18,a*.16);stroke(p,c,6,a*.8);stroke(p,l,2.3,a);
  }
  for(let i=-2;i<=2;i++){const z=i*.34;sword(p,Math.cos(z)*(r*.7-24),Math.sin(z)*r*.34,z,42,c,l,a*.9);}
  p.restore();ring(p,0,0,r*.84,c,l,a*.78);sparks(p,t,150,c,l,a);
 }
 function slayer(p,t,c,l,a){
  const r=100+13*Math.sin(t*TAU);
  sigil(p,r,t*.8,c,l,a);
  for(let i=0;i<8;i++){
   const z=i*TAU/8+t*.45,d=1-ease(clamp((t-.17-(i%2)*.11)/.52));
   const x=Math.cos(z)*(24+r*d),y=Math.sin(z)*(15+r*d*.57)-24*d;
   sword(p,x,y,Math.atan2(-y,-x),48,c,l,a);
  }
  const hit=1-Math.min(1,Math.abs(t-.62)/.31);
  burst(p,0,-14,74,c,l,hit*.8);line(p,-88,36,88,-52,c,l,3.8,hit*a);
  line(p,88,36,-88,-52,c,l,3.8,hit*a);sparks(p,t,115,c,l,a*.8);
 }
 function sunlight(p,t,c,l,a){
  const r=30+ease(t)*142,hit=1-Math.min(1,Math.abs(t-.36)/.38);
  // Red-gold solar disk with radial rays and a spiralling barrage.
  burst(p,0,-43,85,c,l,Math.max(.18,hit)*a);ring(p,0,-43,29+t*44,c,l,a,1);
  for(let i=0;i<16;i++){
   const z=i*TAU/16+t*.52,x=Math.cos(z),y=Math.sin(z),d=r*(i%2?.86:1);
   line(p,x*21,y*15-30,x*d,y*d*.67-30,c,l,i%2?2.2:3.5,a*.93);
   if(i%2===0)sword(p,x*d*.66,y*d*.44-30,z,39,c,l,a);
  }
  ring(p,0,0,r,c,l,a);sparks(p,t,r,c,l,a,18);
 }
 function unison(p,t,c,l,a){
  const r=145*(1-smooth((t-.24)/.58))+15;
  sigil(p,102+t*19,-t*1.25,c,l,a);
  for(let i=0;i<12;i++){
   const z=i*TAU/12+t*1.45,orbit=r+12*Math.sin(i+t*8);
   const x=Math.cos(z)*orbit,y=Math.sin(z)*orbit*.55-30;
   const angle=Math.atan2(-12-y,-x);
   sword(p,x,y,angle,44,c,l,a);
   if(t>.2)line(p,x-Math.cos(angle)*25,y-Math.sin(angle)*25,x,y,c,l,2,a*.55);
  }
  const hit=smooth((t-.58)/.25)*(1-smooth((t-.88)/.12));
  sword(p,0,-64+40*ease((t-.5)/.4),Math.PI/2,118,c,l,hit);
  burst(p,0,-10,87,c,l,hit*.9);ring(p,0,0,36+138*ease((t-.65)/.35),c,l,hit);
 }
 function heaven(p,t,c,l,a,dir){
  // A massive descending blade: brilliant trail, impact star and expanding shockwaves.
  const fall=smooth(t/.52),x=(1-fall)*-Math.cos(dir)*62,y=-182+fall*174;
  const ang=Math.atan2(174,Math.cos(dir)*62),strike=smooth((t-.42)/.14);
  line(p,x-Math.cos(ang)*108,y-Math.sin(ang)*108,x,y,c,l,7,a*(1-strike*.7));
  sword(p,x,y-34,ang,140,c,l,a*(1-strike*.65));
  sigil(p,77+t*27,0,c,l,a*.72,6);
  const hit=strike*(1-smooth((t-.63)/.37)),r=20+150*ease((t-.43)/.57);
  burst(p,0,-10,95,c,l,hit*.88);
  for(let i=0;i<8;i++){const z=i*TAU/8+Math.PI/8;line(p,0,-8,Math.cos(z)*r,Math.sin(z)*r*.56-8,c,l,2.3,hit);}
  ring(p,0,0,r,c,l,hit);sparks(p,t,150,c,l,hit);
 }
 const painters={20039:sea,20048:slayer,20093:sunlight,20225:unison,20226:heaven};
 function draw(p,e,elapsed,x,y,scale,view,dir=0){
  const s=spells[e.gfx];if(!s||elapsed<0||elapsed>=s.ms||!Number.isFinite(x)||!Number.isFinite(y)||!(scale>0))return false;
  // Cull far-away effects before any drawing, including the highest descending blade.
  const extent=275*scale;
  if(view&&(x+extent<0||x-extent>view.width||y+extent<0||y-extent>view.height))return false;
  const t=elapsed/s.ms,a=Math.min(1,.38+t*9)*Math.pow(1-t,.68);
  p.save();p.translate(x,y);p.scale(scale,scale);p.lineCap='round';p.lineJoin='round';
  painters[e.gfx](p,t,s.color,s.light,a,Number.isFinite(dir)?dir:0);
  p.restore();return true;
 }
 return Object.freeze({spells,duration,draw});
})();
