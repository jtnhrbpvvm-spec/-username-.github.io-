// 怪物「魔導少女」（使用者 2026-12-28 提供八方向走路、施法動作與五招特效圖）。
// 沒有野外生怪點與掉落，由 GM 在世界 BOSS 選用，可以當 BOSS，也可以當小怪（data/world-boss-list.js）。
// 影格 data/magician-girl-frames.js 由 tools/dark-magician-girl/build.py 產生；五招畫面在 duel-skill-effects.js（ki 名稱 girl-*）。
(() => {
 const ID=990942,sheet='magician-girl.webp',{density,clips}=window.MAGICIAN_GIRL_ART,HIT=DuelSkills.HIT,CAST=1600;
 nativeMonsterFiles.add(sheet);
 const list=(name,ms,mirror)=>clips[name].map(([x,y,w,h,sx,sy])=>[sheet,mirror?-x-w:x,y,w,h,ms,sx,sy,4096/density,[density,!!mirror]]);
 // 遊戲方向 0＝左上、順時針；[走路圖,走路鏡射,待機圖,待機鏡射,施法鏡射]。施法原圖面右，朝左時鏡射
 const DIRS=[['up-left',0,'up',0,1],['up',0,'up',0,0],['up-left',1,'up',1,0],['left',1,'left',1,0],['down-right',0,'front',0,0],['down',0,'front',0,0],['down-left',0,'down-left',0,1],['left',0,'left',0,1]];
 islandMonsterFrames[ID]=Object.fromEntries(DIRS.flatMap(([walk,wm,idle,im,cm],d)=>Object.entries({
  walk:list('walk/'+walk,90,wm),idle:list('idle/'+idle,190,im),cast:list('cast',CAST/8,cm),attack:list('cast',140,cm),death:list('death',150,cm)
 }).map(([clip,frames])=>['d'+d+'/'+clip,frames])));
 // 音效沿用冷酷的艾莉絲（外觀 3180），施法用牠的特殊攻擊聲
 combatSoundData[ID]={...combatSoundData[3180],19:combatSoundData[3180]?.[30]||[]};

 const skill=(order,ki,name,extra,target={range:8,target:'attack'})=>({order,type:2,chance:25,hp:0,companionHp:0,triggerRange:-8,limit:0,changeTarget:0,range:0,area:[0,0],leverage:20,id:ID*10+order,gfx:0,action:0,summon:[0,0,0],poly:0,reuse:5000,
  clip:'cast',ki,ms:CAST,hit:HIT[ki],...extra,spell:{name:'魔導少女-'+name,mp:5,reuse:0,duration:0,damage:[120,10,10],action:19,gfx:0,gfx2:0,...target}});
 const name='魔導少女';
 islandMonsterTemplates[ID]={name,kind:'L1Monster',gfx:ID,level:90,hp:100000,mp:5000,ac:-75,str:38,con:35,dex:40,wis:45,int:50,mr:100,exp:5185,ranged:2,walk:720,attack:1120,cast:CAST,
  poison:0,paralysis:0,aggressive:true,agroSosc:true,agroCoi:true,family:'',familyAggro:0,damageReduction:0,regeneration:{hp:1000,hpMs:3000,mp:300,mpMs:5000},
  skills:[
   // 當世界 BOSS 時，傷害招式範圍一律至少 8 格、必定命中（boss-combat.js），下面的 area 只用在其他場合
   skill(0,'girl-heart','愛心爆裂',{hp:50,reuse:12000,triggerRange:-5,area:[5,5],leverage:25},{range:0,target:'none'}), // 血量 50% 以下，自身周圍 5 格
   skill(1,'girl-circle','魔法陣',{reuse:9000,area:[3,3]}),
   skill(2,'girl-tornado','花瓣龍捲',{reuse:7000,area:[2,2]}),
   skill(3,'girl-blast','星光爆破',{reuse:6000,area:[2,2]}),
   skill(4,'girl-orb','暗黑魔彈',{reuse:3000,chance:35})
  ],
  raw:{npcid:ID,name,impl:'L1Monster',gfxid:ID,lvl:90,lawful:0,size:'small',undead:0,tamable:0,damage_reduction:0,hard:0,cant_resurrect:1}};
})();
