// 自製 BOSS「蒼瞳白龍」與「紫晶魔導士」（使用者 2026-12-27 提供八方向圖）。
// 世界 BOSS 專用（使用者 2026-12-27）：和功夫聖誕老人一樣沒有野外生怪點，由 GM 在世界 BOSS 選用。選單在 data/world-boss-list.js。
// 白龍的數值與動作參考巨大飛龍（107035，外觀 10573）；魔導士的動作參考新版巫妖（外觀 16578）。
// 影格在 data/duel-bosses-frames.js（tools/duel-bosses/build.py 產生）。要載在 dungeon-monster-data.js、npc-effect-data.js、combat-sound-data.js 之後。
(() => {
 const DRAGON=990940,MAGE=990941,FROST=990942,DARK=990943,art=window.DUEL_BOSS_ART;
 // 遊戲方向 0＝左上、順時針；mirror＝左右鏡射（原圖「右前」「左後」兩格朝向畫反，用正確的那一側鏡射）
 function clips(sheet,poses,mirror,plan,density){
  return Object.fromEntries(Object.entries(plan).map(([clip,steps])=>[clip,steps.map(([from,n,ms,rise=0])=>{
   const [x,y,w,h,sx,sy]=poses[from][n];
   return [sheet,mirror?-x-w:x,y-rise,w,h,ms,sx,sy,4096,[density,mirror]];
  })]));
 }
 const run=(clip,count,ms)=>Array.from({length:count},(_,n)=>[clip,n,ms]);
 // 格數與節奏照巨大飛龍：待機 8、飛行 4、攻擊 6、特殊 14（特殊後段接回振翅）
 const dragonPlan={idle:run('idle',8,125),walk:[['idle',4,83.3,16],['idle',0,83.3,20],['idle',2,83.3,18],['idle',3,83.3,16]],attack:run('attack',6,166.7),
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
 look(DRAGON,'duel-dragon.webp',art.dragon,art.dragonDirs,dragonPlan,10573,art.dragonDensity);
 look(MAGE,'duel-mage.webp',art.mage,art.mageDirs,magePlan,2495,art.mageDensity);
 // 特效圖集：320×280 一格，8 欄 2 列，落點 (160,196)
 for(const [id,name] of [[FROST,'frost'],[DARK,'dark']])NPC_EFFECT_DATA[id]={attribute:0,parts:[],directions:{'d0/idle':
  Array.from({length:16},(_,n)=>['../skill-effects/duel-'+name+'.webp',-160,-196,320,280,70,n%8*320,Math.floor(n/8)*280])}};

 const skill=(order,extra)=>({order,type:2,chance:25,hp:0,companionHp:0,triggerRange:-14,limit:0,changeTarget:0,range:0,area:[0,0],leverage:10,id:0,gfx:0,action:0,summon:[0,0,0],poly:0,reuse:0,...extra});
 const spell=(name,gfx,extra)=>({name,mp:5,reuse:0,duration:0,damage:[200,10,10],range:8,target:'attack',action:19,gfx,gfx2:0,...extra});
 function template(id,name,stats,skills){
  islandMonsterTemplates[id]={name,kind:'L1Monster',gfx:id,poison:0,paralysis:0,aggressive:true,agroSosc:true,agroCoi:true,family:'',familyAggro:0,damageReduction:0,...stats,skills,
   raw:{npcid:id,name,impl:'L1Monster',gfxid:id,lvl:stats.level,lawful:0,size:'large',undead:0,tamable:0,damage_reduction:0,hard:1,cant_resurrect:1}};
 }
 template(DRAGON,'[BOSS] 蒼瞳白龍',{level:138,hp:800000,mp:6000,ac:-103,str:78,con:43,dex:35,wis:45,int:54,mr:112,exp:7745,ranged:3,walk:480,attack:960,cast:960,
  regeneration:{hp:3000,hpMs:3000,mp:350,mpMs:5000}},[
  // 當世界 BOSS 時，傷害招式範圍一律至少 8 格、必定命中（boss-combat.js），下面的 area 只用在其他場合
  // 雷翼風暴：血量 50% 以下，自身周圍 6 格
  skill(0,{id:DRAGON*10,clip:'special',ms:1900,hit:.45,hp:50,reuse:12000,triggerRange:-6,area:[6,6],leverage:25,spell:spell('蒼瞳白龍-雷翼風暴',3924,{range:0,target:'none'})}),
  // 蒼光吐息：8 格內鎖定一人，周圍 3 格一起受傷
  skill(1,{id:DRAGON*10+1,clip:'special',ms:1900,hit:.5,reuse:6000,area:[3,3],leverage:25,spell:spell('蒼瞳白龍-蒼光吐息',FROST)}),
  // 裂空龍爪：近身重擊
  skill(2,{type:1,range:3,leverage:50,action:1})
 ]);
 template(MAGE,'[BOSS] 紫晶魔導士',{level:100,hp:500000,mp:6000,ac:-85,str:43,con:40,dex:35,wis:50,int:60,mr:120,exp:6401,ranged:2,walk:960,attack:1120,cast:1600,
  regeneration:{hp:3000,hpMs:3000,mp:350,mpMs:5000}},[
  // 千星魔陣：血量 60% 以下，自身周圍 6 格
  skill(0,{id:MAGE*10,clip:'cast',ms:2200,hit:.55,hp:60,reuse:12000,triggerRange:-6,area:[6,6],leverage:25,spell:spell('紫晶魔導士-千星魔陣',DARK,{range:0,target:'none'})}),
  // 暗晶魔爆：8 格內鎖定一人，周圍 3 格一起受傷
  skill(1,{id:MAGE*10+1,clip:'cast',ms:1900,hit:.55,reuse:4000,chance:35,area:[3,3],leverage:25,spell:spell('紫晶魔導士-暗晶魔爆',DARK)}),
  // 魔法封印（同巫妖）：4 秒無法施法
  skill(2,{type:14,id:64,clip:'cast',ms:1900,chance:15,reuse:15000,spell:spell('魔法封印',0,{mp:20,damage:[0,0,0],range:6,target:'buff'})}),
  // 魔杖重擊
  skill(3,{type:1,range:2,leverage:25,action:1})
 ]);
})();
