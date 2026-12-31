const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f+'.js'),'utf8');
function fixture(){
 const requests=[],draws=[];let nextPending=false;
 function node(tag='div'){
  return {tag,dataset:{},style:{},children:[],hidden:true,width:300,height:150,append(child){this.children.push(child);},getContext(){return {clearRect(){},drawImage(image,...crop){draws.push({file:image.src,crop});}};}};
 }
 class Image{
  constructor(){this.complete=false;this.naturalWidth=0;}
  set src(v){this._src=v;requests.push(v);if(!nextPending){this.complete=true;this.naturalWidth=2048;this.onload?.();}nextPending=false;}
  get src(){return this._src;}
 }
 const c=vm.createContext({window:{},document:{createElement:node},Image,performance:{now:()=>0},monsterActionIndex:{},deathKnightOriginalLayers:{},deathKnightLayers:{},weaponMorphModes:{},weaponMorphFrames:{},characterHeading:'S'});
 for(const name of ['wuhun-auto-data','wuhun-boss-loop-data','wuhun-boss-gesture-data','wuhun-more-effects','monster-actions','wuhun-auto-cast'])vm.runInContext(read(name),c);
 const api=vm.runInContext('MonsterActions',c),caster=vm.runInContext('WuhunAutoCast',c);
 const compact=()=>{const n=node('canvas');n.dataset.compactAtlas='1';return n;};
 const layers={shadow:compact(),light:compact(),extras:node()};layers.extras.dataset.compactAtlas='1';
 return {api,caster,c,requests,draws,node,compact,layers,waitNext(){nextPending=true;}};
}
test('Lucifer draws just cropped frame and matching overlays, and does not repaint an unchanged frame',()=>{
 const f=fixture(),body=f.compact(),pose={clip:'idle',time:1};
 assert.equal(f.api.draw(body,22020,'S',pose,1,null,f.layers),true);
 const frame=vm.runInContext("monsterActionIndex[22020]['d5/idle'][0]",f.c);
 assert.equal(body.width,frame[3]);assert.equal(body.height,frame[4]);
 assert.deepEqual(f.draws[0].crop,[frame[6],frame[7],frame[3],frame[4],0,0,frame[3],frame[4]]);
 assert.equal(body.style.backgroundImage,undefined);
 assert.equal(f.layers.extras.children.length,2);
 assert.ok(f.layers.extras.children.every(n=>n.tag==='canvas'));
 assert.ok(f.requests.length<=6,'only current/next body and overlay sheets are loaded');
 const count=f.draws.length;
 for(let n=0;n<8;n++)assert.equal(f.api.draw(body,22020,'S',pose,1,null,f.layers),true);
 assert.equal(f.draws.length,count);
 assert.equal(f.api.draw(body,22020,'S',{clip:'idle',time:185},1,null,f.layers),true);
 assert.ok(f.draws.length>count);
});
test('Lucifer keeps last valid body while the next sheet is still downloading; other sprites keep CSS atlas behavior',()=>{
 const f=fixture(),body=f.compact();
 const first={clip:'idle',time:0};
 assert.equal(f.api.draw(body,22020,'S',first,1,null,f.layers),true);
 const frames=vm.runInContext('monsterActionIndex[22020]',f.c);
 let target;for(const [key,clip] of Object.entries(frames)){if(!key.endsWith('/idle'))continue;let time=0;for(const frame of clip){if(!f.requests.some(file=>file.endsWith('/'+frame[0]))){target={heading:['NW','N','NE','E','SE','S','SW','W'][Number(key[1])],time};break;}time+=frame[5];}if(target)break;}
 assert.ok(target);const before=f.draws.length;
 f.waitNext();assert.equal(f.api.draw(body,22020,target.heading,{clip:'idle',time:target.time+1},1,null,f.layers),true);
 assert.equal(f.draws.length,before,'keep last canvas pixels until the new sheet is loaded');
 f.waitNext();
 const sprite=f.compact(),frame=['wuhun-more-16734-test.webp',0,0,30,40,100,0,0,2048];
 assert.equal(f.api.paintSprite(sprite,frame,0,0,1),false);
 const legacy=f.node();assert.equal(f.api.draw(legacy,22020,'S',first,1,null),true);
 assert.ok(legacy.style.backgroundImage.includes('wuhun-more-16734'));
});
test('Lucifer casting retains original phase and effect tracks without eager effect-sheet preload',()=>{
 const f=fixture(),phantom={gfx:22020},pose={clip:'idle',time:0};
 f.caster.update(phantom,0,pose,true);
 const result=f.caster.update(phantom,3000,pose,true);
 assert.equal(result.casting,true);assert.equal(result.pose.clip,'bossCastGesture');
 assert.equal(f.requests.length,0);
 assert.ok(phantom.cast.effects.length>0);
 const effects=f.caster.update(phantom,3500,pose,true).effects;
 assert.ok(effects.length>0);
 for(const [,frame] of effects)assert.equal(f.api.paintSprite(f.compact(),frame,frame[1],frame[2],1),true);
 const finished=f.caster.update(phantom,3000+phantom.cast.total+1,pose,true);
 assert.equal(finished.effects.length,0);assert.equal(phantom.cast,null);
});
test('Lucifer cache releases old atlas references and drops cold completed sheets',()=>{
 const f=fixture(),sprite=f.compact();
 const frame=i=>['wuhun-more-16734-test-'+i+'.webp',0,0,16,16,100,0,0,2048];
 for(let i=0;i<15;i++)assert.equal(f.api.paintSprite(sprite,frame(i),0,0,1),true);
 assert.equal(f.requests.length,15);
 f.api.paintSprite(sprite,frame(0),0,0,1);assert.equal(f.requests.length,16,'oldest sheet was evicted');
 f.api.releaseLuciferAtlases();
 f.api.paintSprite(sprite,frame(14),0,0,1);assert.equal(f.requests.length,17,'unequip releases atlas cache');
});
