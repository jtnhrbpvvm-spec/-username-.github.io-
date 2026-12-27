/* Five independent, user-designed terrain islands on one logical map. Draft; no production registration. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.InvasionRegionLayout=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const width=7680,height=3840,mapId=9900;
 // These are layout slots, NOT image crops. Each region is fitted proportionally without enlargement.
 // The central stack preserves the original north/south strategic relationship, with opposing flanks.
 const regions=Object.freeze([
  {id:'enemy',name:'異界基地區',file:'異界基地區.webp',x:2820,y:0,w:2040,h:1110,anchors:{enemyGate:[.47,.34],enemyExit:[.79,.84]}},
  {id:'red',name:'北熔岩區',file:'北熔岩區.webp',x:2820,y:1130,w:2040,h:1200,anchors:{red:[.50,.475],redNorth:[.79,.23],redSouth:[.79,.76],redWest:[.25,.67]}},
  {id:'purple',name:'西紫區',file:'西紫區.webp',x:250,y:860,w:2440,h:2150,anchors:{purple:[.515,.42],purpleEast:[.91,.38],purpleSouth:[.69,.74]}},
  {id:'blue',name:'東冰晶區',file:'東冰晶區.webp',x:4990,y:860,w:2440,h:2150,anchors:{blue:[.51,.45],blueWest:[.245,.455],blueSouth:[.30,.90]}},
  {id:'south',name:'南綠主城區',file:'南綠主城區.webp',x:2820,y:2350,w:2040,h:1490,anchors:{green:[.46,.58],core:[.42,.675],entry:[.23,.88],southHub:[.51,.35],southNorth:[.55,.085],southWest:[.095,.42],southEast:[.91,.615]}},
 ].map(Object.freeze));
 const links=Object.freeze([['enemyExit','redNorth'],['redWest','purpleEast'],['redSouth','blueWest'],['redSouth','southNorth'],['purpleSouth','southWest'],['blueSouth','southEast']].map(Object.freeze));
 const objectives=Object.freeze(['red','purple','blue','green','core']);
 const labels=Object.freeze({enemyGate:'異界軍團出生點',enemyExit:'基地出口',red:'赤焰水晶',redNorth:'熔岩北入口',redSouth:'熔岩南入口',redWest:'熔岩西入口',purple:'幽冥水晶',purpleEast:'紫區東入口',purpleSouth:'紫區南入口',blue:'寒冰水晶',blueWest:'冰區西入口',blueSouth:'冰區南入口',green:'生命水晶',core:'玩家陣營核心',entry:'玩家出生點',southHub:'主城交會點',southNorth:'主城北入口',southWest:'主城西入口',southEast:'主城東入口'});
 const colors=Object.freeze({red:'#ff6256',purple:'#c38bff',blue:'#68cbff',green:'#73ef99',core:'#ffe4a0'});
 function compose(sizes){
  if(!sizes||typeof sizes!=='object')throw Error('缺少五區圖檔尺寸');
  const placements=regions.map(r=>{const s=sizes[r.id];if(!s||!Number.isSafeInteger(s.width)||!Number.isSafeInteger(s.height)||s.width<1||s.height<1||s.width*s.height>50000000)throw Error(r.name+' 缺少可讀原圖');const scale=Math.min(1,r.w/s.width,r.h/s.height),w=Math.round(s.width*scale),h=Math.round(s.height*scale),x=Math.round(r.x+(r.w-w)/2),y=Math.round(r.y+(r.h-h)/2);return {id:r.id,name:r.name,file:r.file,sourceWidth:s.width,sourceHeight:s.height,x,y,w,h,scale};});
  const anchors={};for(const r of regions){const p=placements.find(x=>x.id===r.id);for(const [id,[u,v]] of Object.entries(r.anchors)){const x=Math.round(p.x+p.w*u),y=Math.round(p.y+p.h*v),worldX=Math.round(32000+(x-24)/48-(y-1920)/24),worldY=Math.round(32000+(x-24)/48+(y-1920)/24);anchors[id]={id,name:labels[id],region:r.id,x,y,worldX,worldY,inWorld:worldX>=32000&&worldX<32160&&worldY>=32000&&worldY<32160,kind:objectives.includes(id)?'crystal':id==='entry'||id==='enemyGate'?'spawn':'connection',color:colors[id]||'#e4d6b0'};}}
  return {mapId,width,height,source:'five-region-composite',releaseReady:false,geometryStatus:'region-draft',placements,anchors,links:links.map(([a,b])=>({from:a,to:b,mode:'unvalidated-link'})),notes:['五區依原始比例置入，沒有放大素材。','跨區道路為待驗證連接點，不能當成已實裝可通行地形。','祭壇中心和入口為預估位置，確認畫面後才設定碰撞與世界座標。']};
 }
 function identify(name){const clean=String(name).normalize('NFC').replace(/\.(?:webp|png|jpe?g)(?:\.(?:webp|png|jpe?g))?$/i,'').replace(/\s*\(\d+\)$/,'');return regions.find(r=>r.file.replace('.webp','')===clean)?.id||null;}
 function pageRects(){const out=[];for(let y=0;y<height;y+=1024)for(let x=0;x<width;x+=1024)out.push({row:y/1024,col:x/1024,x,y,w:Math.min(1024,width-x),h:Math.min(1024,height-y)});return out;}
 return {width,height,mapId,regions,objectives,links,compose,identify,pageRects};
});
