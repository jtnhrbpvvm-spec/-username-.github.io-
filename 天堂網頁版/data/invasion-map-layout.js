/* Original PvE battlefield, draft geometry. Not registered in WorldMaps until art/collision QA. */
(function(root,factory){
 const layout=factory();
 if(typeof module==='object'&&module.exports)module.exports=layout;
 else root.InvasionMapLayout=layout;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const map=Object.freeze({id:9900,name:'永恆水晶戰場',width:160,height:160,startX:32000,startY:32000,
  tileWidth:48,tileHeight:24,pixelWidth:7680,pixelHeight:3840,referenceWidth:2048,referenceHeight:1024,pageSize:1024,
  releaseReady:false,geometryStatus:'concept-draft'});
 const scale=map.pixelWidth/map.referenceWidth;
 // Reference-image positions are retained, avoiding cumulative rounding when the art is replaced.
 const definitions=[
  ['red','赤焰水晶',1027,305,100,50,'#ff6256','紅水晶裝置.webp','region',37,18],
  ['purple','幽冥水晶',378,479,115,58,'#c38bff','紫水晶裝置.webp','region',42,20],
  ['blue','寒冰水晶',1658,480,116,58,'#68cbff','藍水晶裝置.webp','region',42,20],
  ['green','生命水晶',1028,655,112,56,'#73ef99','綠水晶裝置.webp','region',40,20],
  ['core','玩家陣營水晶',1024,864,111,51,'#ffe4a0','玩家陣營水晶.webp','core',43,21],
  ['hub','中央戰術交會點',1025,476,79,38,'#d9d5ca',null,'junction',0,0],
  ['enemyGate','異界軍團入口',1024,211,29,14,'#e190fb',null,'enemy-spawn',0,0],
  ['entry','玩家入場點',1024,926,38,13,'#fff0bf',null,'player-spawn',0,0],
  ['westRamp','西側轉進道路',617,612,26,13,'#c4b7a5',null,'junction',0,0],
  ['eastRamp','東側轉進道路',1427,611,26,13,'#c4b7a5',null,'junction',0,0],
  ['westFork','西側交道路口',811,534,30,15,'#c4b7a5',null,'junction',0,0],
  ['eastFork','東側交道路口',1238,534,30,15,'#c4b7a5',null,'junction',0,0],
  ['southLink','營區內通路',1025,758,35,20,'#c4b7a5',null,'junction',0,0],
 ];
 function project(x,y){const a=x-map.startX,b=y-map.startY;return {x:(a+b)*24+24,y:(b-a+map.width)*12};}
 function unproject(px,py){return {x:map.startX+(px-24)/48-(py-1920)/24,y:map.startY+(px-24)/48+(py-1920)/24};}
 function referenceToWorld(x,y){return unproject(x*scale,y*scale);}
 function worldToReference(x,y){const p=project(x,y);return {x:p.x/scale,y:p.y/scale};}
 const nodes=Object.freeze(Object.fromEntries(definitions.map(([id,name,refX,refY,rx,ry,color,asset,kind,footX,footY])=>{
  const w=referenceToWorld(refX,refY);return [id,Object.freeze({id,name,kind,refX,refY,u:refX/map.referenceWidth,v:refY/map.referenceHeight,
   x:Math.round(w.x),y:Math.round(w.y),rx,ry,color,asset,footX,footY})];
 })));
 const objectives=Object.freeze(['red','purple','blue','green','core'].map(id=>nodes[id]));
 // Radius is in reference-image pixels. These are conservative draft corridors, not final terrain.
 const edges=Object.freeze([
  ['enemyGate','red',16],['red','hub',20],['purple','hub',17],['blue','hub',17],['hub','green',18],
  ['green','southLink',16],['southLink','core',20],['core','entry',17],
  ['purple','westRamp',16],['westRamp','westFork',17],['westFork','hub',17],
  ['blue','eastRamp',16],['eastRamp','eastFork',17],['eastFork','hub',17],
 ].map(Object.freeze));
 function ellipse(px,py,node,rx=node.rx,ry=node.ry){return rx>0&&ry>0&&((px-node.refX)/rx)**2+((py-node.refY)/ry)**2<=1;}
 function distanceToSegment(px,py,a,b){const x=b.refX-a.refX,y=b.refY-a.refY,t=Math.max(0,Math.min(1,((px-a.refX)*x+(py-a.refY)*y)/(x*x+y*y)));return Math.hypot(px-a.refX-t*x,py-a.refY-t*y);}
 function inBounds(x,y){return Number.isInteger(x)&&Number.isInteger(y)&&x>=map.startX&&x<map.startX+map.width&&y>=map.startY&&y<map.startY+map.height;}
 function walkableReference(px,py){
  if(objectives.some(n=>ellipse(px,py,n,n.footX,n.footY)))return false; // cannot walk through a crystal
  return Object.values(nodes).some(n=>ellipse(px,py,n))||edges.some(([a,b,r])=>distanceToSegment(px,py,nodes[a],nodes[b])<=r);
 }
 const mask=new Uint8Array(map.width*map.height);
 function index(x,y){return (y-map.startY)*map.width+x-map.startX;}
 for(let y=map.startY;y<map.startY+map.height;y++)for(let x=map.startX;x<map.startX+map.width;x++){
  const p=worldToReference(x,y);mask[index(x,y)]=walkableReference(p.x,p.y)?1:0;
 }
 function canStand(x,y){return inBounds(x,y)&&mask[index(x,y)]===1;}
 function canStep(x,y,nx,ny){const dx=nx-x,dy=ny-y;return Math.max(Math.abs(dx),Math.abs(dy))===1&&canStand(x,y)&&canStand(nx,ny)&&(!dx||!dy||canStand(nx,y)&&canStand(x,ny));}
 function approach(id){const n=nodes[id];if(!n)return null;let best=null,dist=Infinity;
  // The approach is chosen on the playable platform, below the crystal whenever possible.
  for(let y=n.y-12;y<=n.y+12;y++)for(let x=n.x-12;x<=n.x+12;x++){
   if(!canStand(x,y))continue;const p=worldToReference(x,y);if(!ellipse(p.x,p.y,n))continue;
   const d=Math.hypot(p.x-n.refX,p.y-(n.refY+(n.footY?n.footY+11:0)));if(d<dist){dist=d;best={x,y};}
  }return best;
 }
 function findPath(from,to){
  if(!from||!to||!canStand(from.x,from.y)||!canStand(to.x,to.y))return null;
  const start=index(from.x,from.y),goal=index(to.x,to.y),prev=new Int32Array(mask.length).fill(-1),queue=new Int32Array(mask.length);
  let head=0,tail=0;queue[tail++]=start;prev[start]=start;
  const steps=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while(head<tail){const i=queue[head++];if(i===goal){const out=[];let cur=i;while(true){out.push({x:map.startX+cur%map.width,y:map.startY+Math.floor(cur/map.width)});if(cur===start)break;cur=prev[cur];}return out.reverse();}
   const x=map.startX+i%map.width,y=map.startY+Math.floor(i/map.width);
   for(const [dx,dy] of steps){const nx=x+dx,ny=y+dy;if(!canStep(x,y,nx,ny))continue;const ni=index(nx,ny);if(prev[ni]!==-1)continue;prev[ni]=i;queue[tail++]=ni;}
  }return null;
 }
 // Tactical route drafts for the future server planner. No combat/AI is run here.
 const lanes=Object.freeze({
  direct:Object.freeze(['enemyGate','red','hub','green','southLink','core']),
  west:Object.freeze(['enemyGate','red','hub','purple','westRamp','westFork','hub','green','southLink','core']),
  east:Object.freeze(['enemyGate','red','hub','blue','eastRamp','eastFork','hub','green','southLink','core']),
 });
 function pathVia(ids){if(!Array.isArray(ids)||!ids.length)return null;const points=ids.map(approach);if(points.some(p=>!p))return null;
  const route=[points[0]];for(let i=1;i<points.length;i++){const part=findPath(points[i-1],points[i]);if(!part)return null;route.push(...part.slice(1));}return route;
 }
 const pages=[];
 for(let y=0;y<map.pixelHeight;y+=map.pageSize)for(let x=0;x<map.pixelWidth;x+=map.pageSize){const col=x/map.pageSize,row=y/map.pageSize;pages.push(Object.freeze({col,row,x,y,w:Math.min(map.pageSize,map.pixelWidth-x),h:Math.min(map.pageSize,map.pixelHeight-y),file:`${map.id}/page_${row}_${col}.webp`}));}
 Object.freeze(pages);
 function visiblePages({x,y,w,h},padding=0){if(![x,y,w,h,padding].every(Number.isFinite)||w<=0||h<=0||padding<0)return [];return pages.filter(p=>p.x<x+w+padding&&p.x+p.w>x-padding&&p.y<y+h+padding&&p.y+p.h>y-padding);}
 // Exact crop at an input's native resolution. Concept pages use this mapping;
 // a 7680×3840 input maps 1:1. Never resample or pretend extra pixels exist.
 function sourcePages(width,height){if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<8||height<4||width!==height*2)throw Error('戰場底圖須為 2:1 像素比例');return pages.map(p=>{const sx=Math.round(p.x*width/map.pixelWidth),sy=Math.round(p.y*height/map.pixelHeight),right=Math.round((p.x+p.w)*width/map.pixelWidth),bottom=Math.round((p.y+p.h)*height/map.pixelHeight);return {...p,file:`page_${p.row}_${p.col}.png`,sx,sy,sw:right-sx,sh:bottom-sy};});}
 return Object.freeze({map,nodes,objectives,edges,project,unproject,referenceToWorld,worldToReference,canStand,canStep,approach,findPath,lanes,pathVia,pages,visiblePages,sourcePages});
});
