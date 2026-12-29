// 劍神宮：八張獨立場景，保留原始比例；以原生世界格座標產生碰撞及階梯。
// 正式素材尚未校驗時不註冊地圖，避免玩家進入空白區域或被困。
window.SwordPalaceMaps=(()=>{
 const enabled=window.SWORD_PALACE_RELEASE?.enabled===true;
 if(!enabled&&!window.SWORD_PALACE_RELEASE?.draft)return {enabled:false};
 const START_X=32704,START_Y=32768,SIZE=192,IMAGE_X=512,IMAGE_W=8192,IMAGE_H=4608;
 const ASSET='assets/region-background/';
 // 以原圖千分比標記地面，排除天空、懸崖、欄杆、建物與大型障礙物。
 const areas=[
  {id:4001,name:'劍神宮・山門',file:'01-山門.webp',safe:true,spawn:[500,680],
   floor:[[[300,615],[365,563],[447,515],[570,502],[608,567],[660,588],[741,572],[766,631],[721,699],[688,745],[580,815],[472,840],[380,804],[306,749]],[[670,734],[740,707],[837,845],[813,900],[729,890],[647,792]],[[342,620],[401,559],[438,482],[411,462],[347,511],[305,578]]]},
  {id:4002,name:'劍神宮・外門演武場',file:'02-外門演武場.webp',spawn:[492,603],mob:148319,count:18,
   floor:[[[236,479],[408,347],[498,344],[569,383],[660,406],[741,441],[739,504],[638,574],[563,668],[503,707],[405,659],[297,594]],[[228,477],[236,545],[355,602],[425,643],[421,696],[336,665],[252,618]]]},
  {id:4003,name:'劍神宮・內門修煉區',file:'03-內門修煉區.webp',spawn:[480,540],mob:148324,count:14,
   floor:[[[344,453],[394,414],[473,397],[554,412],[603,443],[637,489],[626,549],[600,579],[545,620],[470,626],[411,607],[366,571],[337,524]],[[374,592],[423,623],[478,651],[521,646],[580,613],[604,640],[549,695],[492,727],[428,711],[365,663],[334,628]],[[365,558],[405,592],[430,635],[404,649],[369,618],[350,582]]]},
  {id:4004,name:'劍神宮・執法殿',file:'04-執法殿.webp',spawn:[599,785],mob:148329,count:12,
   floor:[[[366,489],[452,479],[440,543],[428,654],[445,705],[535,729],[648,715],[664,652],[634,549],[604,485],[655,488],[735,619],[787,744],[748,808],[645,866],[514,851],[372,808],[350,703]],[[461,722],[532,735],[645,724],[660,779],[614,840],[514,830],[466,793]]]},
  {id:4005,name:'劍神宮・落花劍境',file:'05-落花劍境.webp',spawn:[480,555],mob:148338,boss:true,count:1,
   floor:[[[304,533],[335,462],[402,425],[480,412],[553,425],[603,463],[634,517],[630,568],[586,638],[510,674],[430,665],[354,636],[310,587]],[[338,627],[375,656],[348,694],[299,743],[263,733],[286,684]]]},
  {id:4006,name:'劍神宮・御風劍境',file:'06-御風劍境.webp',spawn:[500,535],mob:148339,boss:true,count:1,
   floor:[[[340,472],[399,424],[477,409],[558,420],[625,451],[657,493],[652,560],[612,613],[538,650],[452,654],[375,625],[333,576],[325,522]],[[372,624],[413,653],[369,698],[324,753],[299,740],[323,692]]]},
  {id:4007,name:'劍神宮・破天劍境',file:'07-破天劍境.webp',spawn:[500,600],mob:148340,boss:true,count:1,
   floor:[[[294,583],[335,520],[408,487],[490,477],[582,492],[658,540],[699,594],[687,662],[637,715],[558,760],[471,765],[395,743],[331,701],[296,651]],[[338,704],[371,741],[329,783],[274,823],[243,807],[279,759]]]},
  {id:4008,name:'劍神宮・萬劍禁地',file:'08-萬劍禁地.webp',spawn:[570,625],mob:148341,boss:true,count:1,
   floor:[[[341,518],[412,470],[497,450],[546,505],[603,532],[665,524],[715,488],[781,502],[844,555],[862,613],[822,668],[728,706],[625,717],[523,714],[430,680],[363,626],[332,578]],[[405,665],[448,698],[408,741],[361,798],[320,786],[347,741]]]}
 ];
 // 對應各區地面傳送點；抵達點使用場景內獨立安全落點，避免來回觸發。
 const links=[
  [4001,[365,570],4002,[477,662]],
  [4002,[560,422],4003,[440,655]],
  [4002,[680,480],4004,[585,824]],
  [4003,[382,542],4005,[330,585]],
  [4003,[590,511],4006,[355,550]],
  [4004,[390,690],4007,[327,660]],
  [4004,[725,707],4008,[395,630]]
 ];
 function contains(p,poly){
  let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;
 }
 function toImage(x,y){const a=x-START_X,b=y-START_Y;return [((a+b)*24+24-IMAGE_X)*1000/IMAGE_W,(b-a+SIZE)*12*1000/IMAGE_H];}
 function toWorld(p){const a=(IMAGE_X+p[0]*IMAGE_W/1000-24)/24,b=p[1]*IMAGE_H/1000/12-SIZE;return [Math.round(START_X+(a-b)/2),Math.round(START_Y+(a+b)/2)];}
 const index=(x,y)=>(y-START_Y)*SIZE+x-START_X;
 const inBounds=(x,y)=>x>=START_X&&x<START_X+SIZE&&y>=START_Y&&y<START_Y+SIZE;
 const masks=new Map();
 for(const a of areas){
  const mask=new Uint8Array(SIZE*SIZE);
  for(let y=START_Y;y<START_Y+SIZE;y++)for(let x=START_X;x<START_X+SIZE;x++){
   const p=toImage(x,y);
   if(a.floor.some(poly=>contains(p,poly)))mask[index(x,y)]=1;
  }
  masks.set(a.id,mask);
 }
 const walk=(id,x,y)=>inBounds(x,y)&&!!masks.get(id)?.[index(x,y)];
 function nearest(id,point){
  const [x,y]=toWorld(point);
  for(let n=0;n<=16;n++)for(let dy=-n;dy<=n;dy++)for(let dx=-n;dx<=n;dx++)if(Math.max(Math.abs(dx),Math.abs(dy))===n&&walk(id,x+dx,y+dy)&&[[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>walk(id,x+dx+a,y+dy+b)))return [x+dx,y+dy];
  throw Error('劍神宮無有效地面：'+id+' '+point);
 }
 // 去除不連通的裝飾平台或零星邊緣格；所有玩家可站立格均能從出生點步行抵達。
 for(const a of areas){
  const mask=masks.get(a.id),[x,y]=nearest(a.id,a.spawn),seen=new Uint8Array(mask.length),queue=[[x,y]];seen[index(x,y)]=1;
  for(let i=0;i<queue.length;i++){const [u,v]=queue[i];for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=u+dx,ny=v+dy,k=index(nx,ny);if(walk(a.id,nx,ny)&&!seen[k]){seen[k]=1;queue.push([nx,ny]);}}}
  masks.set(a.id,seen);
 }
 function rle(data){const out=[];for(const v of data){if(out.length&&out[out.length-2]===v)out[out.length-1]++;else out.push(v,1);}return out;}
 const maps={},regions={},portals=[],spawns=[];
 for(const a of areas){
  const [x,y]=nearest(a.id,a.spawn),terrain=new Uint8Array(SIZE*SIZE),collision=new Uint8Array(SIZE*SIZE);
  for(let ty=START_Y;ty<START_Y+SIZE;ty++)for(let tx=START_X;tx<START_X+SIZE;tx++)if(walk(a.id,tx,ty)){
   const i=index(tx,ty);terrain[i]=a.safe?31:15;collision[i]=128|(walk(a.id,tx+1,ty)?1:0)|(walk(a.id,tx,ty-1)?2:0);
  }
  maps[a.id]={id:a.id,name:a.name,startX:START_X,startY:START_Y,width:SIZE,height:SIZE,spawn:{x,y},rules:{teleportable:false,escapable:true,markable:false,usableItem:true},home:{mapId:4,points:[[32608,32734]]},terrain:rle(terrain),collision:rle(collision)};
  regions[a.id]={id:a.id,startX:START_X,startY:START_Y,width:SIZE,height:SIZE,size:9216,pages:{'0,0':{x:IMAGE_X,y:0,w:IMAGE_W,h:IMAGE_H,groups:[],variants:{'':'sword-palace.webp'}}},cells:{},groups:{},swordPalace:true};
  if(a.mob){const [mx,my]=nearest(a.id,a.boss?[a.id===4008?660:500,a.id===4008?620:550]:a.spawn);
   spawns.push({mapId:a.id,spawnId:940000+a.id,zone:a.name,count:a.count,npcId:a.mob,group:0,point:[mx,my],random:a.boss?[0,0]:[18,18],bounds:a.boss?[0,0,0,0]:[mx-18,my-18,mx+18,my+18],heading:4,respawn:a.boss?[3600,3600]:[60,120],movement:a.boss?8:12,boss:!!a.boss});
  }
 }
 for(const [a,pa,b,pb]of links){
  const p=nearest(a,pa),q=nearest(b,pb);
  portals.push({mapId:a,point:p,targets:[[b,maps[b].spawn.x,maps[b].spawn.y]],note:maps[b].name});
  portals.push({mapId:b,point:q,targets:[[a,maps[a].spawn.x,maps[a].spawn.y]],note:maps[a].name});
 }
 portals.push({mapId:4001,point:nearest(4001,[768,825]),targets:[[4,32608,32734]],note:'返回古魯丁村莊'});
 function register(){
  if(!enabled)return;
  for(const [id,map]of Object.entries(maps)){if(window.NATIVE_DUNGEON_MAPS[id])throw Error('劍神宮地圖編號衝突 '+id);window.NATIVE_DUNGEON_MAPS[id]=map;}
  // 將專案既有的同編號動作圖接到怪物引擎，不改用其他角色外觀。
  for(const gfx of [13219,12283,13216])if(!islandMonsterFrames[gfx]&&typeof monsterActionIndex!=='undefined'&&monsterActionIndex[gfx]){
   islandMonsterFrames[gfx]=Object.fromEntries(Object.entries(monsterActionIndex[gfx]).map(([clip,frames])=>[clip,frames.map(([file,...frame])=>['../monster-actions/'+file,...frame])]));
  }
  for(const spawn of spawns){const npc=islandMonsterTemplates[spawn.npcId];if(npc&&islandMonsterFrames[npc.gfx])islandMonsterSpawns.push({...spawn,npc});}
 }
 const imageUrl=id=>ASSET+id+'/sword-palace.webp';
 return {enabled,areas,maps,regions,portals,spawns,register,walk,toImage,toWorld,imageUrl,overview:ASSET+'4001/sword-palace-overview.webp',geometry:{startX:START_X,startY:START_Y,size:SIZE,imageX:IMAGE_X,imageW:IMAGE_W,imageH:IMAGE_H}};
})();
window.SwordPalaceMaps.register?.();
