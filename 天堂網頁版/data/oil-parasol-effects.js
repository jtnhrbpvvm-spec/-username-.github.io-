window.OilParasolEffects=(()=>{
 const full=2*Math.PI;
 const styles={
  slash:[330,'#ff994c'],counter:[380,'#ffcf70'],sweep:[480,'#ffbb68'],
  riposte:[500,'#ffc27c'],twin:[490,'#ef92e5'],twinShadow:[490,'#9cb4ff'],
  hit:[220,'#ffc276'],shield:[620,'#71ebe0'],shieldHit:[280,'#a5fff1'],
  shieldBreak:[440,'#71ebe0'],recharge:[560,'#82ffe9'],
  step:[550,'#88e6ac'],evade:[330,'#a6f2c0'],shadow:[600,'#b5a4ff']
 };
 function arc(pen,x,y,rx,ry,start,end,color,width){
  pen.strokeStyle=color;pen.lineWidth=width;pen.beginPath();
  pen.ellipse(x,y,rx,ry,0,start,end);pen.stroke();
 }
 function shards(pen,color,t,count,radius,centerY){
  pen.fillStyle=color;
  for(let i=0;i<count;i++){
   const a=i*full/count+.35, x=Math.cos(a)*radius, y=centerY+Math.sin(a)*radius*.62;
   const size=(2+i%3)*(1-t*.55);
   pen.beginPath();pen.moveTo(x,y-size);pen.lineTo(x+size,y+size*.65);
   pen.lineTo(x-size*.55,y+size);pen.closePath();pen.fill();
  }
 }
 function swing(pen,kind,color,t,angle){
  const ring=kind==='sweep'||kind==='riposte'||kind==='twin'||kind==='twinShadow';
  const radius=(ring?25:22)+(ring?31:20)*t;
  pen.rotate(ring?0:angle);
  const head=ring?t*full*1.5:t*2.2-1.1,tail=head-(ring?3.5:1.45);
  arc(pen,0,0,radius,radius*(ring?.53:.78),tail,head,color,7-4*t);
  arc(pen,0,0,radius+2,radius*(ring?.53:.78)+1,head-.7,head,'#fff5d9',2);
  if(kind==='riposte')shards(pen,'#8ef5ef',t,7,radius,0);
 }
 function ward(pen,color,t){
  const radius=16+19*Math.min(1,t*3),height=radius*1.35;
  pen.fillStyle='#59e4cf24';pen.beginPath();
  pen.ellipse(0,0,radius,height,0,Math.PI,full);
  pen.ellipse(0,0,radius,radius*.31,0,0,Math.PI);pen.closePath();pen.fill();
  arc(pen,0,0,radius,height,Math.PI,full,color,2);
  arc(pen,0,0,radius,radius*.31,0,full,color,2);
  arc(pen,0,-height*.42,radius*.88,radius*.29,0,Math.PI,'#bcfff2',1);
 }
 function steps(pen,color,t){
  for(let i=0;i<4;i++){
   const from=t*28+i*9;
   arc(pen,-from,5+i%2*6,3.5,1.7,0,full,color,1.5);
  }
  arc(pen,0,0,12+16*t,5+5*t,0,Math.PI,color,1.5);
 }
 function draw(pen,effect,elapsed,x,y,scale,angle){
  const t=Math.max(0,Math.min(1,elapsed/effect.duration)),kind=effect.parasol;
  const color=styles[kind][1];
  pen.save();pen.translate(x,y);pen.scale(scale,scale);
  pen.globalAlpha=(1-t)*Math.min(1,.65+t*5);pen.globalCompositeOperation='lighter';pen.lineCap='round';
  if(kind==='shield')ward(pen,color,t);
  else if(kind==='step'||kind==='evade'){pen.rotate(angle);steps(pen,color,t);}
  else if(kind==='shadow'||kind==='recharge'||kind==='shieldBreak'||kind==='shieldHit'||kind==='hit'){
   const radius=kind==='recharge'?42-29*t:9+30*t;
   const centerY=kind==='shadow'?3:-18;
   arc(pen,0,centerY,radius,radius*.56,0,kind==='recharge'?full*(.5+.5*t):full,color,2);
   shards(pen,color,t,kind==='hit'?5:9,radius,centerY);
  }else{
   pen.translate(0,kind==='slash'||kind==='counter'?-20:-8);
   swing(pen,kind,color,t,angle);
  }
  pen.restore();
 }
 return {draw,duration:kind=>styles[kind]?.[0]};
})();
