/* Navigation for the five supplied islands. Geometry is deliberately local-only until play QA. */
(function(root,factory){const api=typeof module==='object'&&module.exports?factory(require('./invasion-map-layout.js'),require('./invasion-region-layout.js')):factory(root.InvasionMapLayout,root.InvasionRegionLayout);if(typeof module==='object'&&module.exports)module.exports=api;else root.InvasionRegionNavigation=api;})(typeof globalThis!=='undefined'?globalThis:this,function(Base,Regions){
 'use strict';
 const fingerprint='226b4e6ad876d093526013188237ff61677da604e1935b35ce51d77e6aacaf77';
 const composition=Regions.compose({enemy:{width:1792,height:1344},red:{width:1792,height:1344},purple:{width:1408,height:1760},blue:{width:1408,height:1760},south:{width:1408,height:1760}});
 const map=Object.freeze({...Base.map,geometryStatus:'five-region-navigation-draft',releaseReady:false});
 const scale=map.pixelWidth/map.referenceWidth;
 // Source pixels, manually traced from the five original images, NOT the old concept mask.
 // Areas are conservative paved platforms; roads follow bends instead of their bounding boxes.
 const design={
  enemy:{pads:[['enemyGate',1180,545,105,47],['enemyExit',824,711,126,68],['enemyCampWest',350,610,80,42],['enemyCampSouth',337,900,77,43]],roads:[ [40,[1180,545],[1090,584],[1020,625],[949,668],[824,711]], [38,[824,711],[690,737],[612,728],[550,701],[493,669],[432,643],[350,610]], [39,[690,737],[641,770],[545,816],[495,851],[415,889],[337,900]] ]},
  red:{pads:[['red',890,640,232,146,69,39],['redNorth',1430,270,56,30],['redWest',447,174,50,31],['redEast',1450,1027,58,32],['redSouth',425,966,53,32]],roads:[ [44,[1430,270],[1350,315],[1265,365],[1165,440],[1095,512],[1040,555]],[43,[447,174],[505,240],[535,318],[572,392],[639,467],[698,510],[750,548]],[48,[1450,1027],[1362,979],[1280,929],[1204,877],[1144,826],[1098,769],[1045,722]],[47,[425,966],[467,907],[521,853],[581,805],[631,769],[698,722]] ]},
  purple:{pads:[['purple',713,742,145,99,55,31],['purpleEast',1268,658,48,29],['purpleSouth',835,1519,55,36],['purpleNorthWest',370,414,66,38]],roads:[ [37,[835,737],[925,719],[1010,704],[1110,686],[1194,670],[1268,658]], [42,[819,807],[878,861],[938,922],[1002,1000],[1066,1073],[1056,1120],[1007,1191],[984,1251],[1015,1303],[965,1399],[905,1464],[835,1519]], [38,[613,674],[592,615],[532,551],[462,492],[370,414]], [40,[611,808],[566,881],[512,943],[438,1008],[390,1081],[404,1140],[457,1198],[531,1255],[609,1322],[674,1390],[744,1452],[835,1519]] ]},
  blue:{pads:[['blue',720,795,176,110,61,33],['blueWest',244,816,72,43],['blueSouth',919,1245,56,37],['blueNorthShrine',735,287,66,38],['blueMainBridge',594,1267,45,33]],roads:[ [40,[244,816],[307,861],[365,913],[430,946],[492,938],[550,910],[600,876]], [43,[838,873],[905,927],[969,986],[1016,1047],[1051,1109],[1037,1153],[995,1202],[919,1245]], [38,[724,720],[720,633],[717,539],[716,439],[722,354],[735,287]], [42,[712,886],[683,984],[661,1073],[633,1153],[609,1214],[594,1267]] ]},
  south:{pads:[['green',639,1018,87,55,39,25],['core',594,1190,144,82,64,37],['entry',742,1252,48,34],['hub',720,690,52,30],['southNorth',763,205,39,43],['southWest',283,788,47,31],['southEast',1090,960,45,29]],roads:[ [39,[763,205],[755,325],[748,430],[733,501],[763,537],[815,574],[820,625],[797,670],[720,690]], [37,[283,788],[359,769],[427,730],[492,688],[558,648],[603,656],[649,686],[720,690]], [39,[1090,960],[1010,918],[935,873],[862,835],[795,805],[705,805],[698,766],[720,690]], [36,[720,690],[698,766],[682,830],[676,896],[664,947],[650,977]], [42,[639,1066],[640,1103],[623,1136]], [40,[702,1150],[741,1196],[742,1252]] ]}
 };
 const labels={enemyGate:'異界軍團出生祭壇',enemyExit:'異界基地通道',enemyCampWest:'軍團西營地',enemyCampSouth:'軍團南營地',redNorth:'熔岩北門',redWest:'熔岩西門',redEast:'熔岩東門',redSouth:'熔岩南門',purpleEast:'幽冥東門',purpleSouth:'幽冥南門',purpleNorthWest:'幽冥西北祭壇',blueWest:'寒冰西門',blueSouth:'寒冰南門',blueNorthShrine:'寒冰北方神殿',blueMainBridge:'寒冰主橋',southNorth:'主城北門',southWest:'主城西門',southEast:'主城東門',hub:'主城戰術交會點',entry:'玩家出生點'};
 const portalDefs=[['enemyExit','redNorth'],['redWest','purpleEast'],['redEast','blueWest'],['redSouth','southNorth'],['purpleSouth','southWest'],['blueSouth','southEast']];
 const portalIds=new Set(portalDefs.flat());
 const nodeRows={},shapes=[];
 for(const [id,d] of Object.entries(design)){
  const p=composition.placements.find(r=>r.id===id),s=p.scale;
  const pos=(x,y)=>({x:p.x+x*p.w/p.sourceWidth,y:p.y+y*p.h/p.sourceHeight});
  const stretch=(x,y)=>({rx:x*p.w/p.sourceWidth,ry:y*p.h/p.sourceHeight});
  const pads=d.pads.map(([name,x,y,rx,ry,fx=0,fy=0])=>{const q=pos(x,y),r=stretch(rx,ry),f=stretch(fx,fy),old=Base.nodes[name],world=Base.unproject(q.x,q.y);const pad={id:name,region:id,...q,...r,footX:f.rx,footY:f.ry};nodeRows[name]={id:name,region:id,name:labels[name]||old?.name||name,kind:portalIds.has(name)?'portal':old?.kind||'junction',color:old?.color||'#bca7ff',asset:old?.asset||null,refX:q.x/scale,refY:q.y/scale,rx:r.rx/scale,ry:r.ry/scale,footX:f.rx/scale,footY:f.ry/scale,x:Math.round(world.x),y:Math.round(world.y)};return pad;});
  const roads=d.roads.map(([radius,...points])=>({radius:radius*s,points:points.map(([x,y])=>pos(x,y))}));shapes.push({id,pads,roads});
 }
 const nodes=Object.freeze(Object.fromEntries(Object.entries(nodeRows).map(([k,v])=>[k,Object.freeze(v)])));
 const objectives=Object.freeze(Regions.objectives.map(id=>nodes[id]));
 const N=map.width*map.height,mask=new Int8Array(N),W=map.width,S=map.startX,T=map.startY;
 const index=(x,y)=>(y-T)*W+x-S,coord=i=>({x:S+i%W,y:T+Math.floor(i/W)});
 const inBounds=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=S&&x<S+W&&y>=T&&y<T+map.height;
 const ellipse=(x,y,p,rx=p.rx,ry=p.ry)=>rx>0&&ry>0&&((x-p.x)/rx)**2+((y-p.y)/ry)**2<=1;
 function seg(x,y,a,b){const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/d)):0;return Math.hypot(x-a.x-dx*t,y-a.y-dy*t);}
 for(let i=0;i<N;i++){const c=coord(i),q=Base.project(c.x,c.y);for(let j=0;j<shapes.length;j++){const s=shapes[j];if(s.pads.some(p=>p.footX&&ellipse(q.x,q.y,p,p.footX,p.footY)))continue;
   if(s.pads.some(p=>ellipse(q.x,q.y,p))||s.roads.some(r=>r.points.slice(1).some((p,k)=>seg(q.x,q.y,r.points[k],p)<=r.radius))){mask[i]=j+1;break;}}}
 // The rounded grid cell at the crystal base is always solid even on a small pedestal.
 for(const n of objectives)if(inBounds(n.x,n.y))mask[index(n.x,n.y)]=0;
 const canStand=(x,y)=>inBounds(x,y)&&mask[index(x,y)]>0;
 const regionAt=(x,y)=>canStand(x,y)?shapes[mask[index(x,y)]-1].id:null;
 function canStep(x,y,nx,ny){if(!canStand(x,y)||!canStand(nx,ny))return false;const dx=nx-x,dy=ny-y,r=mask[index(x,y)];return Math.max(Math.abs(dx),Math.abs(dy))===1&&mask[index(nx,ny)]===r&&(!dx||!dy||(mask[index(nx,y)]===r&&mask[index(x,ny)]===r));}
 const approaches={};for(const s of shapes)for(const p of s.pads){const n=nodes[p.id];let best=null,md=Infinity;for(let y=n.y-12;y<=n.y+12;y++)for(let x=n.x-12;x<=n.x+12;x++){if(regionAt(x,y)!==s.id)continue;const q=Base.project(x,y);if(!ellipse(q.x,q.y,p))continue;const d=Math.hypot(q.x-p.x,q.y-p.y-(p.footY?p.footY+12:0));if(d<md){md=d;best={x,y};}}if(!best)throw Error('未能定位通行點 '+p.id);approaches[p.id]=Object.freeze(best);}
 const approach=id=>approaches[id]||null;
 const portals=Object.freeze(portalDefs.map(([from,to])=>Object.freeze({from,to,a:approach(from),b:approach(to)})));
 const jumps=new Map();for(const p of portals){const a=index(p.a.x,p.a.y),b=index(p.b.x,p.b.y);if(a===b||jumps.has(a)||jumps.has(b))throw Error('通道入口重疊');jumps.set(a,b);jumps.set(b,a);}
 function canTraverse(x,y,nx,ny){return canStep(x,y,nx,ny)||(canStand(x,y)&&canStand(nx,ny)&&jumps.get(index(x,y))===index(nx,ny));}
 // Precompute only real edges, including fixed two-way magical channels. No void tiles.
 const neighbors=Array.from({length:N},()=>[]),walkNeighbors=Array.from({length:N},()=>[]),steps=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
 for(let i=0;i<N;i++){if(!mask[i])continue;const {x,y}=coord(i);for(const [dx,dy] of steps)if(canStep(x,y,x+dx,y+dy))walkNeighbors[i].push(index(x+dx,y+dy));neighbors[i]=walkNeighbors[i].slice();if(jumps.has(i))neighbors[i].push(jumps.get(i));}
 // Bounded reverse distance fields share work among many monsters targeting the same district.
 const fields=new Map();function field(goal){let d=fields.get(goal);if(d){fields.delete(goal);fields.set(goal,d);return d;}d=new Int16Array(N).fill(-1);const q=new Int32Array(N);let h=0,t=0;q[t++]=goal;d[goal]=0;while(h<t){const i=q[h++];for(const j of neighbors[i])if(d[j]===-1){d[j]=d[i]+1;q[t++]=j;}}if(fields.size>=64)fields.delete(fields.keys().next().value);fields.set(goal,d);return d;}
 function distance(from,to){if(!from||!to||!canStand(from.x,from.y)||!canStand(to.x,to.y))return Infinity;const d=field(index(to.x,to.y))[index(from.x,from.y)];return d<0?Infinity:d;}
 function findPath(from,to){const d=distance(from,to);if(!Number.isFinite(d))return null;const goal=index(to.x,to.y),f=field(goal);let i=index(from.x,from.y);const out=[coord(i)];while(i!==goal){const next=neighbors[i].find(j=>f[j]===f[i]-1);if(next===undefined)return null;i=next;out.push(coord(i));}return out;}
 // Combat and occupation cannot use a portal, attack across a cliff, or cut corners through walls.
 function canInteract(a,b,r){if(!a||!b||!Number.isInteger(r)||r<0||!canStand(a.x,a.y)||regionAt(a.x,a.y)!==regionAt(b.x,b.y)||Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))>r)return false;
  const start=index(a.x,a.y),goal=index(b.x,b.y);if(start===goal)return true;const queue=[start],ds=new Map([[start,0]]);for(let i=0;i<queue.length;i++){const v=queue[i],d=ds.get(v);if(d>=r)continue;for(const j of walkNeighbors[v]){if(j===goal)return true;if(!ds.has(j)){ds.set(j,d+1);queue.push(j);}}}return false;}
 function pathVia(ids){const pts=ids.map(approach);if(!pts.length||pts.some(x=>!x))return null;let result=[pts[0]];for(let i=1;i<pts.length;i++){const p=findPath(pts[i-1],pts[i]);if(!p)return null;result.push(...p.slice(1));}return result;}
 const lanes=Object.freeze({direct:['enemyGate','enemyExit','redNorth','red','redSouth','southNorth','hub','green','core'],west:['enemyGate','enemyExit','redNorth','redWest','purpleEast','purple','purpleSouth','southWest','hub','core'],east:['enemyGate','enemyExit','redNorth','redEast','blueWest','blue','blueSouth','southEast','hub','core']});
 const stats=Object.freeze(Object.fromEntries(shapes.map((s,i)=>[s.id,mask.reduce((n,r)=>n+(r===i+1?1:0),0)])));
 return Object.freeze({...Base,map,composition,fingerprint,nodes,objectives,edges:[],portals,approach,canStand,canStep,canTraverse,canInteract,regionAt,distance,findPath,pathVia,lanes,stats});
});
