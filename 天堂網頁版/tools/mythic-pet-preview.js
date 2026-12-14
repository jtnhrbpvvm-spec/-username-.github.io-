const islandMonsterTemplates = {}, islandMonsterFrames = {}, nativeMonsterFiles = new Set();
const movementTime = () => performance.now(), tile = () => 1;
let worldX = 8, worldY = 4;
window.gameFlowState = 'playing';
window.activeCharacterId = 'pet-preview';
window.activeMapId = 0;
const CharacterActions = {dead:false};
const IslandNpcAi = {reset(){}};
const IslandCombat = {clearShot:()=>true};
const allies = new Set();
const target = {x:13,y:4,hp:400,spawn:{npc:{name:'訓練木樁',ac:0}}};
let fighting = false, hits = 0;
const IslandMonsters = {
  get target(){return fighting&&target.hp?target:null;},
  around:()=>[],occupied:(x,y)=>[...allies].some(m=>m.x===x&&m.y===y),
  addAlly:mob=>allies.add(mob),removeAlly:mob=>allies.delete(mob),hasMob:mob=>allies.has(mob),
  playEffect(){},damage(mob,n){mob.hp=Math.max(0,mob.hp-n);hits++;}
};
MythicPets.register();

function canvasOf(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas;
}

async function loadAtlas(pet,index){
  const atlas=canvasOf(112*16,112*8), pen=atlas.getContext('2d');
  for(const [route,columns,offset] of [['source',6,0],['motion',10,6]]){
    const response=await fetch('/'+route+'/'+(index+1));
    if(!response.ok)throw new Error(pet.name+' 影格檔讀取失敗');
    const bitmap=await createImageBitmap(await response.blob());
    const source=canvasOf(bitmap.width,bitmap.height), ctx=source.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);bitmap.close();
    const {width,height}=source, {data}=ctx.getImageData(0,0,width,height);
    const rows=[];
    for(let row=0;row<8;row++){
      const cells=[];
      for(let col=0;col<columns;col++){
        const x=Math.round(col*width/columns),y=Math.round(row*height/8);
        const w=Math.round((col+1)*width/columns)-x,h=Math.round((row+1)*height/8)-y;
        let l=w,t=h,r=-1,b=-1;
        for(let j=0;j<h;j++)for(let i=0;i<w;i++){
          if(data[((y+j)*width+x+i)*4+3]<48)continue;
          l=Math.min(l,i);t=Math.min(t,j);r=Math.max(r,i);b=Math.max(b,j);
        }
        if(r<l||r-l<w*.25||b-t<h*.25)throw new Error(pet.name+' 缺少影格 '+route+' '+row+'/'+col);
        cells.push([x+l,y+t,r-l+1,b-t+1]);
      }
      rows.push(cells);
    }
    const scale=Math.min(67/Math.max(...rows.map(c=>c[0][2])),53/Math.max(...rows.map(c=>c[0][3])));
    for(const [row,cells] of rows.entries())for(const [col,[x,y,w,h]] of cells.entries()){
      const ratio=Math.min(scale,82/w,66/h);
      pen.save();
      pen.translate((offset+col)*112+56,row*112+89);
      if(index===5&&row===0)pen.scale(-1,1);
      pen.drawImage(source,x,y,w,h,-w*ratio/2,-h*ratio,w*ratio,h*ratio);
      pen.restore();
    }
  }
  for(let heading=0;heading<8;heading++)for(const clip of ['walk','attack','cast']){
    const frames=pet.frames['d'+heading+'/'+clip];
    const signatures=new Set(frames.map(([, , ,w,h, ,x,y])=>{
      const pixels=pen.getImageData(x,y,w,h).data;
      let hash=2166136261;
      for(let i=0;i<pixels.length;i++)hash=Math.imul(hash^pixels[i],16777619);
      return hash;
    }));
    const expected={walk:8,attack:6,cast:7}[clip];
    if(signatures.size!==expected)throw new Error(pet.name+' '+clip+' '+heading+' 的獨立影格不足');
  }
  const blob=await new Promise(resolve=>atlas.toBlob(resolve,'image/webp',.88));
  const response=await fetch('/atlas/'+(index+1),{method:'POST',body:blob});
  if(!response.ok)throw new Error(await response.text());
  return {atlas:await createImageBitmap(blob),bytes:blob.size};
}

const scene=document.querySelector('#scene'), pen=scene.getContext('2d');
const status=document.querySelector('#status');
const sheets=new Map();
let selected=null, active=null, followed=false, nextPlayerX=8, started=0;
function drawPet(pet,clip,time,heading,x,y,scale=1,fixedFrame=null){
  const frames=pet.frames['d'+heading+'/'+clip];
  const index=fixedFrame??Math.floor(Math.max(0,time)/frames[0][5])%frames.length;
  const [,dx,dy,w,h,speed,sx,sy]=frames[index];
  const atlas=sheets.get(pet.id).atlas;
  pen.drawImage(atlas,sx,sy,w,h,x+dx*scale,y+dy*scale,w*scale,h*scale);
}
function text(value,x,y,size=16,color='#e8d8a8'){
  pen.fillStyle=color;pen.font=size+'px system-ui';pen.textAlign='center';pen.fillText(value,x,y);
}
function stepToward(mob,x,y,t){
  const tx=mob.x+Math.sign(x-mob.x),ty=mob.y+Math.sign(y-mob.y);
  if(tx===mob.x&&ty===mob.y)return false;
  mob.heading=tx<mob.x?6:2;
  mob.step={x:tx,y:ty,start:t,end:t+250};
  return true;
}
function render(t){
  if(active){
    if(worldX!==nextPlayerX&&t-started>125){worldX+=Math.sign(nextPlayerX-worldX);started=t;}
    if(active.step&&t>=active.step.end){
      active.x=active.step.x;active.y=active.step.y;active.step=null;
      followed ||= active.x>9;
    }
    Summons.update(active,t,stepToward);
  }
  pen.fillStyle='#141812';pen.fillRect(0,0,1000,620);
  text('八種寵物 · 待機、移動、攻擊',500,34,24);
  for(let i=0;i<MythicPets.pets.length;i++){
    const pet=MythicPets.pets[i],x=20+(i%4)*243,y=55+Math.floor(i/4)*162;
    pen.fillStyle=pet===selected?'#322e21':'#20251d';pen.fillRect(x,y,230,151);
    pen.strokeStyle=pet===selected?'#d3ad57':'#57543b';pen.strokeRect(x,y,230,151);
    for(const [j,clip] of ['idle','walk','attack'].entries()){
      drawPet(pet,clip,t, j===1?6:2,x+40+j*75,y+91,.78);
      text(['待機','移動','攻擊'][j],x+40+j*75,y+112,14,'#acaa92');
    }
    text(pet.name,x+115,y+138,19);
  }
  pen.fillStyle='#253326';pen.fillRect(20,386,960,212);
  for(let y=420;y<595;y+=21){
    pen.strokeStyle='#3b4935';pen.beginPath();pen.moveTo(25,y);pen.lineTo(975,y);pen.stroke();
  }
  text('召喚與戰鬥測試',500,416,20);
  if(active){
    const step=active.step, q=step?Math.max(0,Math.min(.999,(t-step.start)/(step.end-step.start))):0;
    const attacking=active.action?.end>t;
    const petX=170+(active.x+(step?(step.x-active.x)*q:0))*40;
    const petY=495+(active.y+(step?(step.y-active.y)*q:0)-4)*9;
    drawPet(selected,step?'walk':attacking?'attack':'idle',attacking?t-active.action.start:t,active.heading,petX,petY,1.07,step?Math.floor(q*selected.frames['d'+active.heading+'/walk'].length):null);
    text(selected.name,petX,petY+24,16);
    text('◆',170+worldX*40,505,24,'#84c8f0');
    text('玩家',170+worldX*40,531,14,'#b3deee');
    text('訓練木樁 '+target.hp+' / 400 HP',690,472,16);
    pen.fillStyle='#875e3a';pen.fillRect(682,480,16,38);
    text('跟隨 '+(followed?'通過':'等待測試')+'　｜　有效命中 '+hits+' 次',500,568,18);
  }
  requestAnimationFrame(render);
}
function summon(pet,button){
  worldX=nextPlayerX=8;fighting=false;target.hp=400;hits=0;followed=false;
  selected=pet;active=Summons.previewPet(pet.id);
  if(!active)throw new Error('召喚失敗 '+pet.name);
  for(const item of document.querySelectorAll('#pets button'))item.setAttribute('aria-pressed',String(item===button));
}
async function start(){
  for(const [i,pet] of MythicPets.pets.entries())sheets.set(pet.id,await loadAtlas(pet,i));
  const list=document.querySelector('#pets');
  for(const pet of MythicPets.pets){
    const button=document.createElement('button');
    button.textContent=pet.name;button.onclick=()=>summon(pet,button);list.append(button);
  }
  list.firstElementChild.click();
  for(const id of ['move','fight','capture'])document.querySelector('#'+id).disabled=false;
  document.querySelector('#move').onclick=()=>{fighting=false;nextPlayerX=worldX===8?13:8;started=movementTime();};
  document.querySelector('#fight').onclick=()=>{target.hp=400;hits=0;active.ready=0;fighting=true;};
  document.querySelector('#capture').onclick=async()=>{
    const response=await fetch('/capture',{method:'POST',body:await new Promise(resolve=>scene.toBlob(resolve))});
    if(!response.ok)throw new Error(await response.text());
    status.textContent='已儲存測試畫面';
  };
  const bytes=[...sheets.values()].reduce((total,item)=>total+item.bytes,0);
  status.textContent='8 個圖集已載入，共 '+Math.round(bytes/1024)+' KB。';
  requestAnimationFrame(render);
  if(new URLSearchParams(location.search).has('verify')){
    for(const [index,pet] of MythicPets.pets.entries()){
      summon(pet,list.children[index]);
      if(allies.size!==1||active.spawn.npc.name!==pet.name||Summons.snapshot.length)throw new Error('召喚或存檔隔離失敗 '+pet.name);
      worldX=nextPlayerX=11;
      let now=movementTime();
      Summons.update(active,now,stepToward);
      if(!active.step||active.step.x<=active.x)throw new Error('跟隨失敗 '+pet.name);
      active.step=null;active.x=12;active.y=4;
      target.hp=400;fighting=true;
      const originalRandom=Math.random;
      Math.random=()=>.5;
      try{Summons.update(active,now,stepToward);}finally{Math.random=originalRandom;}
      if(active.action?.clip!=='attack')throw new Error('攻擊動畫失敗 '+pet.name);
      await new Promise(resolve=>setTimeout(resolve,410));
      if(target.hp>=400||hits<1)throw new Error('未造成傷害 '+pet.name);
    }
    followed=true;
    render(movementTime());
    await document.querySelector('#capture').onclick();
    status.textContent='PASS | 8/8 召喚、跟隨、攻擊、實際扣血 | '+Math.round(bytes/1024)+' KB';
  }
}
start().catch(error=>{status.textContent=error.message;console.error(error);});
