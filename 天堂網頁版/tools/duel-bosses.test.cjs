const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const g={islandMonsterFrames:{},islandMonsterTemplates:{},islandMonsterSpawns:[],nativeMonsterFiles:new Set(),NPC_EFFECT_DATA:{},combatSoundData:{10573:{1:[]},2495:{1:[]}}};
g.window=g;vm.createContext(g);for(const f of ['data/duel-bosses-frames.js','data/duel-skill-art.js','data/duel-skill-effects.js','data/duel-bosses.js','data/world-boss-list.js'])vm.runInContext(read(f),g);
const bosses=[[990940,'蒼瞳白龍','duel-dragon-v2.webp',{idle:8,walk:4,special:14,death:6}],[990941,'紫晶魔導士','duel-mage-v2.webp',{idle:12,walk:8,cast:13,death:11}]];
test('八方向動作影格齊全，格數照巨大飛龍與新版巫妖',()=>{
 for(const [id,,sheet,plan] of bosses){assert.ok(g.nativeMonsterFiles.has(sheet));
  for(let d=0;d<8;d++)for(const [clip,count] of Object.entries(plan)){const list=g.islandMonsterFrames[id]['d'+d+'/'+clip];assert.equal(list?.length,count,id+' d'+d+clip);
   for(const f of list){assert.equal(f.length,10);assert.equal(f[0],sheet);assert.ok(f.slice(1,8).every(Number.isFinite)&&f[3]>10&&f[4]>10&&f[5]>0);assert.ok((f[6]+f[3])*f[9][0]<=4097);assert.ok(f[9][0]>1,'高解析繪製要大於 1 倍');}}}
});
test('朝左的方向用朝右的完整原圖鏡射（左側原圖被格線切到）；腳底固定踩地',()=>{
 const f=g.islandMonsterFrames;assert.deepEqual([0,1,2,3,4,5,6,7].filter(d=>f[990941]['d'+d+'/idle'][0][9][1]),[0,4,7]);
 assert.deepEqual([0,1,2,3,4,5,6,7].filter(d=>f[990940]['d'+d+'/idle'][0][9][1]),[0,6,7]);
 for(const id of [990940,990941])for(const [k,list] of Object.entries(f[id]))if(/idle|walk/.test(k)){const low=list.map(q=>q[2]+q[4]);assert.ok(Math.max(...low)-Math.min(...low)<8&&Math.min(...low)>3,id+k+' 腳底要固定踩在地面');}
 const a=f[990941]['d4/idle'][3],b=f[990941]['d6/idle'][3];assert.equal(a[1],-b[1]-b[3]);assert.equal(a[6],b[6]);
});
test('範本、技能動作、特效與 GM 選單一致',()=>{
 for(const [id,name] of bosses){const n=g.islandMonsterTemplates[id],menu=g.WORLD_BOSS_LIST.boss.find(r=>r[0]===id);
  assert.ok(n.name==='[BOSS] '+name&&menu[1]===name);assert.deepEqual([menu[2],menu[3]],[n.level,n.hp]);assert.ok(g.combatSoundData[id]);
  for(const k of n.skills){if(k.clip)assert.ok(g.islandMonsterFrames[id]['d0/'+k.clip],k.clip);if(k.spell)assert.ok(k.spell.mp<=n.mp);}
  assert.equal(g.islandMonsterSpawns.length,0,'世界 BOSS 專用，沒有野外生怪點');}
});
test('載入順序：在怪物、掉落、特效與音效資料之後',()=>{
 const html=read('index.html'),at=f=>{const i=html.indexOf('src="data/'+f);assert.ok(i>0,f);return i;};
 assert.ok(at('duel-bosses-frames.js')<at('duel-bosses.js?')&&at('duel-skill-art.js')<at('duel-skill-effects.js')&&at('duel-skill-effects.js')<at('duel-bosses.js?'));for(const f of ['dungeon-monster-data.js','npc-effect-data.js','combat-sound-data.js'])assert.ok(at(f)<at('duel-bosses-frames.js'),f);
});
test('蒼光吐息與暗晶魔爆：招式、命中時點、八方向姿勢與播放',()=>{
 const pick=id=>g.islandMonsterTemplates[id].skills.filter(k=>k.ki),breath=pick(990940).find(k=>k.ki==='breath'),burst=pick(990941).find(k=>k.ki==='burst'),D=g.DuelSkills,f=g.islandMonsterFrames[990940];
 assert.deepEqual([breath.ki,breath.clip,breath.hit,burst.ki,burst.clip,burst.hit],['breath','breath',D.HIT.breath,'burst','cast',D.HIT.burst]);assert.ok(breath.spell.damage.some(Boolean)&&burst.spell.damage.some(Boolean));
 for(let d=0;d<8;d++){const list=f['d'+d+'/breath'];assert.equal(list.length,9);assert.equal(list.reduce((n,k)=>n+k[5],0),2400);assert.equal(list[0][0],D.POSE);assert.ok(list.every(k=>k.length===10&&k.slice(1,8).every(Number.isFinite)&&k[9][0]>1));}
 assert.ok(g.nativeMonsterFiles.has(D.POSE));assert.equal(f['d3/breath'][0][1],-f['d7/breath'][0][1]-f['d7/breath'][0][3]);
 // 圖片備妥後，整段播放時間都畫得出來，不會有無效座標
 g.Image=class{constructor(){this.complete=true;this.naturalWidth=1;}};let drawn=0;
 const pen=new Proxy({},{get:(o,k)=>k==='drawImage'?(...a)=>{drawn++;assert.ok(a.slice(1).every(Number.isFinite)&&a.slice(3,5).every(v=>v>0));}:k in o?o[k]:()=>{},set:(o,k,v)=>{if(k==='globalAlpha')assert.ok(v>=0&&v<=1);o[k]=v;return true;}});
 for(const [ki,cast] of [['breath',2400],['burst',2200]])for(let h=0;h<8;h++)for(let ms=0;ms<D.duration(cast);ms+=33){const before=drawn;D.draw(pen,{ki,cast,heading:h},ms,300,300,h<4?420:180,380,1);if(ki==='burst'&&ms>0&&ms<cast*1.2)assert.ok(drawn>before);if(ki==='breath'&&ms>cast*.45&&ms<cast*.9)assert.ok(drawn>before);}
 const im=read('data/island-monsters.js');assert.ok(/DuelSkills/.test(im)&&/kiArt\(effect\.ki\)\.draw/.test(im)&&/DuelSkills\?\.preload/.test(read('data/arena-battle.js')));
});
test('其餘五招：動作、姿勢方向、命中時點與播放；傷害與冷卻不變',()=>{
 const D=g.DuelSkills,want={storm:[990940,0,1900],claw:[990940,2,960],stars:[990941,0,2200],seal:[990941,2,1900],slam:[990941,3,1120]};
 g.Image=class{constructor(){this.complete=true;this.naturalWidth=1;}};let drawn=0;
 const pen=new Proxy({},{get:(o,k)=>k==='drawImage'?(...a)=>{drawn++;assert.ok(a.slice(1).every(Number.isFinite)&&a.slice(3,5).every(v=>v>0));}:k in o?o[k]:()=>{},set:(o,k,v)=>{if(k==='globalAlpha')assert.ok(v>=0&&v<=1);o[k]=v;return true;}});
 for(const [ki,[id,order,ms]] of Object.entries(want)){
  const k=g.islandMonsterTemplates[id].skills.find(s=>s.order===order);assert.deepEqual([k.ki,k.clip,k.ms,k.hit],[ki,ki,ms,D.HIT[ki]]);assert.ok(D.kinds.includes(ki)&&g.nativeMonsterFiles.has(D.POSES[ki]));
  for(let h=0;h<8;h++){
   const list=g.islandMonsterFrames[id]['d'+h+'/'+ki];assert.ok(Math.abs(list.reduce((n,f)=>n+f[5],0)-ms)<1e-6);
   for(const f of list){assert.equal(f.length,10);assert.ok(f.slice(1,8).every(Number.isFinite)&&f[9][0]>1&&(f[6]+f[3])*f[9][0]<=f[8]+1);assert.equal(f[0],D.POSES[ki]);}
   if(ki==='claw'||ki==='slam')assert.equal(g.islandMonsterFrames[id]['d'+h+'/attack'],list,'普通攻擊也用使用者提供的攻擊圖');
   assert.equal(Math.abs(D.flip(ki,h)),1);
   for(let t=0;t<D.duration(ms);t+=33){const before=drawn;D.draw(pen,{ki,cast:ms,heading:h},t,300,300,h<4?420:180,380,1);if(t>ms*k.hit&&t<ms*.93)assert.ok(drawn>before,ki+t);}
  }
 }
 const s=(id,n)=>g.islandMonsterTemplates[id].skills.find(k=>k.order===n);
 assert.deepEqual([s(990940,0).reuse,s(990940,0).leverage,s(990940,2).leverage,s(990940,2).range,s(990941,0).reuse,s(990941,2).reuse,s(990941,3).leverage,s(990941,3).range].join(),'12000,25,50,3,12000,15000,25,2');
});
test('白龍揮爪六格、登場音樂與技能吼聲',()=>{
 const D=g.DuelSkills,f=g.islandMonsterFrames[990940],played=[];
 for(let d=0;d<8;d++){const list=f['d'+d+'/attack'];assert.equal(list.length,6);assert.equal(new Set(list.map(q=>[q[6],q[7]].join())).size,6,'六張不同的圖');
  let t=0;const hit=960*D.HIT.claw,at=list.findIndex(q=>(t+=q[5])>hit);assert.equal(at,2,'命中時正好是揮出那一格');}
 g.CombatSound={roar:id=>played.push(id)};for(const k of D.kinds)D.roar(k);assert.deepEqual(played.sort(),['duel-dragon-breath','duel-dragon-claw','duel-dragon-storm']);
 assert.equal(g.islandMonsterTemplates[990940].intro,'-dragon');assert.equal(g.islandMonsterTemplates[990940].introLoop,undefined);assert.deepEqual([g.islandMonsterTemplates[990941].intro,g.islandMonsterTemplates[990941].introLoop],['-mage',true]);
 assert.equal(g.combatSoundData[990940][19].length,0);assert.notEqual(g.combatSoundData[990940],g.combatSoundData[10573]);
});
test('登場音樂只放一次，之後接回競技場音樂；離場後清除',()=>{
 const made=[],w={gameFlowState:'playing',activeMapId:4,addEventListener(){},MUSIC_ZONES:{sys:{Hunting:6},zones:{},tracks:[0]}};
 const el=()=>({style:{},classList:{add(){},remove(){}},setAttribute(){},append(){}});
 const s={window:w,worldX:33504,worldY:32738,panel(){},setInterval:()=>1,clearInterval(){},localStorage:{getItem:()=>null,setItem(){}},Date,Math,Number,Object,String,console,
  document:{hidden:false,addEventListener(){},createElement:el,head:el(),body:el(),querySelector:()=>null},
  Audio:class{constructor(){this.paused=true;this.src='';this.on={};made.push(this);}addEventListener(k,fn){this.on[k]=fn;}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}};
 vm.createContext(s);vm.runInContext(read('data/island-music.js'),s);const m=w.IslandMusic,now=()=>m.track.match(/\/music(-?\w+)\.mp3/)[1],end=()=>{const a=made.find(q=>q.src===m.track);a.on.ended();};
 m.sync();assert.equal(now(),'-arena1');m.intro('-dragon');assert.equal(now(),'-dragon');m.intro('-dragon');end();assert.equal(now(),'-arena1');end();assert.equal(now(),'-arena2');end();assert.equal(now(),'-arena1','不會再繞回登場音樂');
 s.document.hidden=true;m.sync();s.document.hidden=false;m.sync();assert.equal(now(),'-arena1','切回分頁不重放登場音樂');
 m.intro(null);m.sync();assert.equal(m.scene,'arena');
 const cur=()=>made.find(q=>q.src===m.track);m.intro('-mage',true);assert.equal(now(),'-mage');assert.equal(cur().loop,true,'循環到死亡');end();m.sync();assert.equal(now(),'-mage');m.intro(null);m.sync();assert.equal(now(),'-arena1');assert.equal(cur().loop,false);
 m.intro('-mage',true);cur().on.error();assert.equal(now(),'-arena1','讀不到時改放競技場音樂');
});
test('技能圖在背景解碼：解碼好才畫、失敗改用一般圖片、換 BOSS 時釋放',async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),closed=[],drawn=[],gone=new Set(['seal']);
 const g={DUEL_SKILL_ART:null,CombatSound:{preload(){}},Image:class{constructor(){this.complete=true;this.naturalWidth=1;}},fetch:async u=>({ok:!gone.has(u.match(/duel-(\w+)\./)[1]),blob:async()=>u}),createImageBitmap:async u=>({u,close(){closed.push(u.match(/duel-(\w+)\./)[1]);}})};g.window=g;vm.createContext(g);
 for(const f of ['duel-skill-art','duel-skill-effects'])vm.runInContext(fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8'),g);
 const pen=new Proxy({},{get:(o,k)=>k==='drawImage'?i=>drawn.push(i):k in o?o[k]:()=>{},set:(o,k,v)=>{o[k]=v;return true;}}),show=ki=>{drawn.length=0;g.DuelSkills.draw(pen,{ki,cast:2000,heading:3},1100,0,0,90,20,1);return drawn[0];},wait=()=>new Promise(r=>setTimeout(r,5));
 g.DuelSkills.preload({skills:[{ki:'breath'},{ki:'claw'}]});assert.equal(show('breath'),undefined,'還沒解碼好不畫，不會卡住');await wait();assert.match(show('breath').u,/duel-breath/);
 g.DuelSkills.preload({skills:[{type:1}]});assert.deepEqual(closed,[],'其他怪物不影響');
 g.DuelSkills.preload({skills:[{ki:'seal'},{ki:'burst'}]});assert.deepEqual(closed.sort(),['breath','claw']);await wait();assert.ok(show('seal') instanceof g.Image,'失敗時用一般圖片');assert.match(show('burst').u,/duel-burst/);
});
