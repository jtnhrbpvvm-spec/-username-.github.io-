const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('變身圖下載失敗後隔幾秒重試，成功後恢復走路動作，不會每個畫面都重抓',()=>{
 let now=0;const images=[];
 class Image{constructor(){images.push(this);this.complete=false;this.naturalWidth=0;}finish(ok){this.complete=true;this.naturalWidth=ok?100:0;(ok?this.onload:this.onerror)?.();}}
 const c={Image,performance:{now:()=>now},weaponMorphModes:{},weaponMorphFrames:{},monsterActionIndex:{1:{'d5/walk':[['a.webp',0,0,10,10,100,0,0,100],['a.webp',0,0,10,10,100,10,0,100]]}},deathKnightOriginalLayers:{},deathKnightLayers:{}};
 c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../data/monster-actions.js'),'utf8')+';globalThis.M=MonsterActions',c);
 const el={style:{}},draw=()=>c.M.draw(el,1,'S',{clip:'walk',phase:.6},1);
 assert.equal(draw(),false);assert.equal(images.length,1);images[0].finish(false);
 now=2900;draw();assert.equal(images.length,1);
 now=3000;draw();draw();assert.equal(images.length,2);images[1].finish(false);
 now=8900;draw();assert.equal(images.length,2);
 now=9000;draw();assert.equal(images.length,3);images[2].finish(true);
 assert.equal(draw(),true);assert.equal(el.style.backgroundPosition,'-10px 0px');
 now=1e6;draw();assert.equal(images.length,3);
});
