// 大陸全地圖的紅箭頭：把遊戲座標換算成 aden-continent-v2.webp（2000×1125）上的位置。
// 新圖是手繪示意圖，比例不一，所以用已知地點校正：先做整體換算，再依附近地點的誤差微調。
const WorldMapMarker=(()=>{
 const WIDTH=2000,HEIGHT=1125;
 // [遊戲 x, 遊戲 y, 圖上 x, 圖上 y]
 const POINTS=[
  [32745,32443,300,655],[32798,32263,243,592],[33078,32334,442,540],[33138,32236,435,462],[32938,32284,327,553],
  [32629,32808,425,800],[32540,32728,366,812],[32728,32929,607,822],[33072,32798,712,660],[33170,32759,775,628],
  [33080,33395,1135,845],[32610,33185,697,938],[32677,33392,858,992],[32602,33300,748,965],[32860,33247,898,884],
  [33395,32325,645,425],[33734,32216,800,270],[33631,32369,850,345],[33724,32490,970,365],
  [33421,32813,950,545],[33631,32660,1015,445],[33500,32747,978,512],[33311,33061,1062,672],
  [33602,33235,1380,640],[33523,33385,1425,718],[33627,33502,1550,712],[33423,33502,1418,775],
  [34055,32287,1045,182],[34041,32154,958,150],[33963,33243,1545,508],[34090,33203,1672,482],[34256,33450,1915,490]
 ];
 // 45 度視角：右＝x+y、下＝y−x
 const iso=(x,y)=>[(x-32512+y-32128)/1000,(y-32128-x+32512)/1000];
 function solve(rows){ // 3×3 最小平方：u＝c0＋c1·a＋c2·b
  const m=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];
  for(const [a,b,u] of rows){const v=[1,a,b];for(let i=0;i<3;i++){for(let j=0;j<3;j++)m[i][j]+=v[i]*v[j];m[i][3]+=v[i]*u;}}
  for(let i=0;i<3;i++)for(let k=0;k<3;k++)if(k!==i){const f=m[k][i]/m[i][i];for(let j=i;j<4;j++)m[k][j]-=f*m[i][j];}
  return m.map((r,i)=>r[3]/r[i]);
 }
 function build(points){
  const known=points.map(([x,y,u,v])=>[...iso(x,y),u,v]);
  const cu=solve(known.map(p=>[p[0],p[1],p[2]])),cv=solve(known.map(p=>[p[0],p[1],p[3]]));
  const base=(a,b)=>[cu[0]+cu[1]*a+cu[2]*b,cv[0]+cv[1]*a+cv[2]*b];
  const off=known.map(([a,b,u,v])=>{const [p,q]=base(a,b);return [a,b,u-p,v-q];});
  return (x,y)=>{
   const [a,b]=iso(x,y),[p,q]=base(a,b);let sum=0,du=0,dv=0;
   for(const [ka,kb,eu,ev] of off){const w=1/((a-ka)**2+(b-kb)**2+1e-6)**1.5;sum+=w;du+=w*eu;dv+=w*ev;}
   return [p+du/sum,q+dv/sum];
  };
 }
 const mainland=build(POINTS);
 // 島嶼：[起點 x, 起點 y, 右向範圍, 下向範圍, 圖上左右, 圖上上下]
 const ISLANDS={
  0:[32256,32768,[226,856],[-334,262],[65,285],[835,1030]],
  70:[32576,32640,[110,754],[-300,288],[1510,1790],[850,990]],
  440:[32256,32768,[178,852],[-348,354],[350,520],[995,1085]]
 };
 const island=(id,x,y)=>{
  const [sx,sy,ra,rb,ru,rv]=ISLANDS[id],a=x-sx+y-sy,b=y-sy-(x-sx),at=(v,[p,q],[s,t])=>s+(t-s)*Math.max(0,Math.min(1,(v-p)/(q-p)));
  return [at(a,ra,ru),at(b,rb,rv)];
 };
 const surface=(id,x,y)=>id===4?mainland(x,y):ISLANDS[id]?island(id,x,y):null;
 // 傳送資料沒有連到地面的地區，直接指定圖上位置
 const TOWER=[1915,490],CRYSTAL=[1075,165],PALACE=[1640,205];
 const fixed=id=>id>=72&&id<=74?CRYSTAL:id>=101&&id<=200||id>=3301&&id<=3310?TOWER:window.SwordPalaceMaps?.maps?.[id]?PALACE:null;
 const SAME={807:7};for(let id=8;id<=13;id++)SAME[id]=7; // 古魯丁地監有海底隧道通說話之島，一律標在古魯丁
 for(let id=451;id<=536;id++)if(id<479||id>=530)SAME[id]=450;
 // 地監 → 地面入口：從地面的出入口一路往內找
 let entrances=null;
 function entranceOf(id){
  const portals=window.DungeonPortals;if(!portals?.ready)return null;
  if(!entrances){
   entrances=new Map();const queue=[];
   const visit=(map,from)=>{for(const [x,y] of portals.sources(map))for(const [to] of portals.portalAt(map,x,y)?.targets||[]){
    if(to===4||ISLANDS[to]||entrances.has(to))continue;entrances.set(to,from||[map,x,y]);queue.push(to);}};
   for(const map of [4,0,70,440])visit(map,null);
   while(queue.length){const map=queue.shift();visit(map,entrances.get(map));}
  }
  return entrances.get(SAME[id])||entrances.get(id)||null;
 }
 // 回傳 {u,v,inside}；圖上沒有的地區回傳 null
 function locate(id,x,y){
  let point=surface(id,x,y),inside=false;
  if(!point){inside=true;point=fixed(id);if(!point){const e=entranceOf(id);point=e&&surface(...e);}}
  return point?{u:Math.max(0,Math.min(WIDTH,point[0])),v:Math.max(0,Math.min(HEIGHT,point[1])),inside}:null;
 }
 const style=document.createElement('style');style.textContent='.world-map-marker{position:absolute;width:34px;height:44px;margin:-44px 0 0 -17px;pointer-events:none;z-index:3;filter:drop-shadow(0 2px 3px #000c);animation:world-map-marker .9s ease-in-out infinite alternate}.world-map-marker svg{display:block;width:100%;height:100%}@keyframes world-map-marker{to{transform:translateY(-8px)}}@media(max-height:420px),(max-width:600px){.world-map-marker{width:24px;height:31px;margin:-31px 0 0 -12px}}@media(prefers-reduced-motion:reduce){.world-map-marker{animation:none}}';document.head.append(style);
 function attach(viewport,img,caption){
  const mark=document.createElement('div');mark.className='world-map-marker';mark.setAttribute('role','img');mark.setAttribute('aria-label','目前位置');
  mark.innerHTML='<svg viewBox="0 0 34 44"><path d="M11 2h12v20h9L17 42 2 22h9z" fill="#ee1c1c" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>';
  viewport.append(mark);
  const update=()=>{
   const id=window.activeMapId||0,at=locate(id,worldX,worldY),place=WorldMaps.name?.(id)||'';
   mark.hidden=!at;
   const text=!at?'亞丁大陸全圖　目前所在的「'+place+'」不在這張地圖上':'亞丁大陸全圖　紅箭頭＝目前位置'+(at.inside&&place?'（'+place+'）':'');
   if(caption.textContent!==text)caption.textContent=text;
   if(!at)return;
   const w=viewport.clientWidth,h=viewport.clientHeight,scale=Math.min(w/WIDTH,h/HEIGHT);
   mark.style.left=(w-WIDTH*scale)/2+at.u*scale+'px';mark.style.top=(h-HEIGHT*scale)/2+at.v*scale+'px';
  };
  update();
  const timer=setInterval(()=>{if(!mark.isConnected){clearInterval(timer);observer.disconnect();return;}update();},500);
  const observer=new ResizeObserver(update);observer.observe(viewport);
 }
 return {WIDTH,HEIGHT,POINTS,build,locate,attach};
})();window.WorldMapMarker=WorldMapMarker;
