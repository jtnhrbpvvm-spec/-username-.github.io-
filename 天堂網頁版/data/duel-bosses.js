// 自製 BOSS「蒼瞳白龍」與「紫晶魔導士」（使用者 2026-12-27 提供八方向圖）。
// 世界 BOSS 專用（使用者 2026-12-27）：和功夫聖誕老人一樣沒有野外生怪點，由 GM 在世界 BOSS 選用。選單在 data/world-boss-list.js。
// 白龍的數值與動作參考巨大飛龍（107035，外觀 10573）；魔導士的動作參考新版巫妖（外觀 16578）。
// 影格在 data/duel-bosses-frames.js（tools/duel-bosses/build.py 產生）。各招的特效畫面在 duel-skill-effects.js。要載在 duel-skill-effects.js、dungeon-monster-data.js、npc-effect-data.js、combat-sound-data.js 之後。
(() => {
 const DRAGON=990940,MAGE=990941,skillArt=window.DUEL_SKILL_ART,art=window.DUEL_BOSS_ART;
 // 遊戲方向 0＝左上、順時針；mirror＝左右鏡射（原圖「右前」「左後」兩格朝向畫反，用正確的那一側鏡射）
 function clips(sheet,poses,mirror,plan,density){
  return Object.fromEntries(Object.entries(plan).map(([clip,steps])=>[clip,steps.map(([from,n,ms])=>{
   const [x,y,w,h,sx,sy]=poses[from][n];
   return [sheet,mirror?-x-w:x,y,w,h,ms,sx,sy,4096,[density,mirror]];
  })]));
 }
 const run=(clip,count,ms)=>Array.from({length:count},(_,n)=>[clip,n,ms]);
 // 格數與節奏照巨大飛龍：待機 8、走路 4（腳踩地，不浮空）、攻擊 6、特殊 14（特殊後段接回振翅）
 const dragonPlan={idle:run('idle',8,125),walk:run('walk',4,120),attack:run('attack',6,166.7),
  special:[...run('special',8,166.7),...[4,5,6,7,0,2].map(n=>['idle',n,166.7])],death:run('death',6,220)};
 // 格數與節奏照新版巫妖：待機 12、移動 8、攻擊 7、施法 13
 const magePlan={idle:run('idle',12,167),walk:run('walk',8,167),attack:run('attack',7,167),cast:run('cast',13,167),death:run('death',11,200)};
 function look(gfx,sheet,poses,dirs,plan,sound,density){
  nativeMonsterFiles.add(sheet);
  islandMonsterFrames[gfx]=Object.fromEntries(dirs.flatMap((dir,d)=>{
   const [from,flip]=[].concat(dir);
   return Object.entries(clips(sheet,poses[from],!!flip,plan,density)).map(([clip,list])=>['d'+d+'/'+clip,list]);
  }));
  combatSoundData[gfx]=combatSoundData[sound];
 }
 look(DRAGON,'duel-dragon-v2.webp',art.dragon,art.dragonDirs,dragonPlan,10573,art.dragonDensity);
 look(MAGE,'duel-mage-v2.webp',art.mage,art.mageDirs,magePlan,2495,art.mageDensity);
 // 攻擊與招式一律用使用者提供的姿勢圖，八個方向都是（面右的圖，朝左時鏡射；魔杖重擊原圖面左）
 // [姿勢, 第幾張, 毫秒]，毫秒合計＝動作時間。普通攻擊：白龍揮爪六格（預備、蓄力、揮出、命中、收勢、回復）、魔導士舉杖重擊
 const PLAN={
  breath:[DRAGON,[240,250,250,270,240,230,240,250,430].map((ms,n)=>['breath',n,ms])],
  storm:[DRAGON,[0,1,2,3,0,1,2,3,4,5].map(n=>['storm',n,190])],
  claw:[DRAGON,[150,190,140,170,160,150].map((ms,n)=>['claw',n,ms])],
  stars:[MAGE,[0,1,2,3,4,3,2,3,4,5].map(n=>['stars',n,220])],
  seal:[MAGE,[['seal',0,600],['seal',1,200],['seal',2,260],['seal',1,280],['seal',2,280],['seal',3,280]]],
  slam:[MAGE,[['seal',0,400],['slam',0,90],['slam',1,200],['slam',2,200],['slam',3,230]]] // 先舉杖，再砸下
 };
 for(const [ki,[id,plan]] of Object.entries(PLAN)){
  const file=DuelSkills.POSES[ki],density=ki==='breath'?skillArt.density:skillArt.more.poseDensity[id===DRAGON?'dragon':'mage'];nativeMonsterFiles.add(file);
  for(let d=0;d<8;d++){
   const flip=DuelSkills.flip(ki,d),list=plan.map(([pose,n,ms])=>{const [x,y,w,h,sx,sy]=pose==='breath'?skillArt.pose[n]:skillArt.more.pose[pose][n];return [file,flip<0?-x-w:x,y,w,h,ms,sx,sy,2048,[density,flip<0]];});
   islandMonsterFrames[id]['d'+d+'/'+ki]=list;if(ki==='claw'||ki==='slam')islandMonsterFrames[id]['d'+d+'/attack']=list;
  }
 }

 // 白龍的吐息與風暴改放使用者提供的吼聲（duel-skill-effects.js 的 SOUND），不再疊巨大飛龍的施法聲
 combatSoundData[DRAGON]={...combatSoundData[DRAGON],19:[]};

 const skill=(order,extra)=>({order,type:2,chance:25,hp:0,companionHp:0,triggerRange:-14,limit:0,changeTarget:0,range:0,area:[0,0],leverage:10,id:0,gfx:0,action:0,summon:[0,0,0],poly:0,reuse:0,...extra});
 const spell=(name,gfx,extra)=>({name,mp:5,reuse:0,duration:0,damage:[200,10,10],range:8,target:'attack',action:19,gfx,gfx2:0,...extra});
 function template(id,name,stats,skills){
  islandMonsterTemplates[id]={name,kind:'L1Monster',gfx:id,poison:0,paralysis:0,aggressive:true,agroSosc:true,agroCoi:true,family:'',familyAggro:0,damageReduction:0,...stats,skills,
   raw:{npcid:id,name,impl:'L1Monster',gfxid:id,lvl:stats.level,lawful:0,size:'large',undead:0,tamable:0,damage_reduction:0,hard:1,cant_resurrect:1}};
 }
 template(DRAGON,'[BOSS] 蒼瞳白龍',{intro:'-dragon',level:138,hp:800000,mp:6000,ac:-103,str:78,con:43,dex:35,wis:45,int:54,mr:112,exp:7745,ranged:3,walk:480,attack:960,cast:960,
  regeneration:{hp:3000,hpMs:3000,mp:350,mpMs:5000}},[
  // 當世界 BOSS 時，傷害招式範圍一律至少 8 格、必定命中（boss-combat.js），下面的 area 只用在其他場合
  // 雷翼風暴：血量 50% 以下，自身周圍 6 格
  skill(0,{id:DRAGON*10,clip:'storm',ki:'storm',ms:1900,hit:DuelSkills.HIT.storm,hp:50,reuse:12000,triggerRange:-6,area:[6,6],leverage:25,spell:spell('蒼瞳白龍-雷翼風暴',0,{range:0,target:'none'})}),
  // 蒼光吐息：8 格內鎖定一人，周圍 3 格一起受傷
  skill(1,{id:DRAGON*10+1,clip:'breath',ki:'breath',ms:2400,hit:DuelSkills.HIT.breath,reuse:6000,area:[3,3],leverage:25,spell:spell('蒼瞳白龍-蒼光吐息',0)}),
  // 裂空龍爪：近身重擊
  skill(2,{type:1,range:3,leverage:50,action:1,clip:'claw',ki:'claw',ms:960,hit:DuelSkills.HIT.claw})
 ]);
 template(MAGE,'[BOSS] 紫晶魔導士',{intro:'-mage',introLoop:true,level:100,hp:500000,mp:6000,ac:-85,str:43,con:40,dex:35,wis:50,int:60,mr:120,exp:6401,ranged:2,walk:960,attack:1120,cast:1600,
  regeneration:{hp:3000,hpMs:3000,mp:350,mpMs:5000}},[
  // 千星魔陣：血量 60% 以下，自身周圍 6 格
  skill(0,{id:MAGE*10,clip:'stars',ki:'stars',ms:2200,hit:DuelSkills.HIT.stars,hp:60,reuse:12000,triggerRange:-6,area:[6,6],leverage:25,spell:spell('紫晶魔導士-千星魔陣',0,{range:0,target:'none'})}),
  // 暗晶魔爆：8 格內鎖定一人，周圍 3 格一起受傷
  skill(1,{id:MAGE*10+1,clip:'cast',ki:'burst',ms:2200,hit:DuelSkills.HIT.burst,reuse:4000,chance:35,area:[3,3],leverage:25,spell:spell('紫晶魔導士-暗晶魔爆',0)}),
  // 魔法封印（同巫妖）：4 秒無法施法
  skill(2,{type:14,id:64,clip:'seal',ki:'seal',ms:1900,hit:DuelSkills.HIT.seal,chance:15,reuse:15000,spell:spell('魔法封印',0,{mp:20,damage:[0,0,0],range:6,target:'buff'})}),
  // 魔杖重擊
  skill(3,{type:1,range:2,leverage:25,action:1,clip:'slam',ki:'slam',ms:1120,hit:DuelSkills.HIT.slam})
 ]);
})();
