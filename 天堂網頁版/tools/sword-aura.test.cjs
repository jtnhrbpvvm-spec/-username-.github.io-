const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8').replaceAll('\r','');
function setup(){
 const images=[],c={performance:{now:()=>1000},Image:class{constructor(){this.complete=true;this.naturalWidth=640;images.push(this);}}};
 c.window=c;vm.createContext(c);vm.runInContext(read('data/sword-aura.js'),c);return {c,images};
}
const mob=(npcId,extra={})=>({hp:1,spawn:{npcId},...extra});
test('六位有劍氣：劍寧兒、隱風青色，皇甫破天、司徒薙金色，劍天辰金青雙色，劍帝紅金青三色；倒下就消失',()=>{
 const {c,images}=setup(),A=c.SwordAura;
 for(const id of [148338,148339,148340,148341,148345,990943])assert.equal(A.has(mob(id)),true);
 for(const m of [mob(45005),mob(148338,{hp:0}),{hp:1,spawn:{npcId:148338,bot:true}}])assert.equal(A.has(m),false);
 A.draw({save(){throw Error('不該畫');}},mob(45005),0,0,1,0,true);assert.equal(images.length,0);
 for(const id of [148338,148339,148340,148341,148345,990943])A.draw({},mob(id),0,0,1,0,true);
 assert.deepEqual(images.map(i=>i.src.split('/').at(-1)),['sword-palace-aura-v1.webp','sword-palace-aura-gold-v1.webp','sword-palace-aura-dual-v1.webp','sword-palace-aura-emperor-v1.webp']);
});
test('後半圈與前半圈剛好接在圓心，兩半位置與角度相同',()=>{
 const {c}=setup(),out=[];
 for(const front of [false,true]){const log=[];out.push(log);c.SwordAura.draw(new Proxy({},{get:(_,k)=>(...a)=>log.push([k,...a.filter(v=>typeof v==='number')]),set:()=>true}),mob(148338,{action:{clip:'attack',start:4000,end:5000}}),200,300,1,4500,front);}
 const [back,fore]=out,rect=l=>l.find(e=>e[0]==='rect');
 assert.equal(rect(back)[2]+rect(back)[4],rect(fore)[2]);
 assert.deepEqual(back.filter(e=>!['rect'].includes(e[0])),fore.filter(e=>e[0]!=='rect'));
 assert.equal(back.filter(e=>e[0]==='drawImage').length,3);
});
test('平常沒有劍氣；每次普通攻擊打中時爆開一次，連擊每一下各一次，技能與走路不觸發',()=>{
 const {c}=setup(),count=(m,now)=>{let n=0;c.SwordAura.draw(new Proxy({},{get:(_,k)=>()=>{if(k==='drawImage')n++;},set:()=>true}),m,0,0,1,now,true);return n/3;};
 for(const id of [148338,148339,148340,148341,148345,990943]){const m=mob(id);assert.equal(count(m,0),0);
 m.action={clip:'attack',start:1000,end:2000};assert.equal(count(m,1380),0);assert.equal(count(m,1450),1);assert.equal(count(m,1990),1);assert.equal(count(m,2020),0);
 m.action={clip:'attack',start:2000,end:3000};assert.equal(count(m,2450),1);assert.equal(count(m,3020),0);
 m.action={clip:'attack',start:4000,end:5000,sword:{hits:4}};assert.deepEqual([4112,4362,4612,4862].map(t=>count(m,t)),[1,2,3,3]);
 assert.equal(count(m,5500),0);for(const clip of ['cast','emperor-array','emperor-ultimate','emperor-void']){m.action={clip,start:6000,end:7000};assert.equal(count(m,6450),0);}}
 const other=mob(148339);assert.equal(count(other,2450),0);
});
test('先畫後半圈，再畫人物，最後畫前半圈',()=>{
 const s=read('data/island-monsters.js'),a=s.indexOf('SwordAura?.draw(pen,mob,x,y,spriteScale,now,false)'),b=s.indexOf('}else pen.drawImage(sheet,sx,sy,sw,sh,left+strikeX'),d=s.indexOf('SwordAura?.draw(pen,mob,x,y,spriteScale,now,true)');
 assert.ok(a>0&&a<b&&b<d);
 const html=read('index.html');assert.ok(html.indexOf('data/sword-aura.js')<html.indexOf('data/island-monsters.js'));
});
