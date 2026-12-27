'use strict';
// Render the actual engine ground mask and five independent crystal layers for local visual QA.
// Does not edit any source art or the verified terrain pages.
const fs=require('node:fs/promises'),path=require('node:path');
const L=require('../data/invasion-region-navigation.js'),{pngAlphaInfo}=require('./invasion-assets-check.cjs');
const root=path.resolve(__dirname,'../assets/invasion-map'),draft=path.join(root,'region-draft',L.fingerprint);
async function render(sharp=require('sharp')){
 const W=L.map.pixelWidth,H=L.map.pixelHeight,s=W/L.map.referenceWidth,qa=path.join(draft,'navigation-qa');await fs.mkdir(qa,{recursive:true});
 const b=Buffer.alloc(W*H*4);function put(x,y,r,g,bl,a){if(x<0||y<0||x>=W||y>=H)return;const i=(y*W+x)*4;b[i]=r;b[i+1]=g;b[i+2]=bl;b[i+3]=a;}
 function mark(cx,cy,rx,ry,color,shape){for(let y=Math.floor(cy-ry);y<=Math.ceil(cy+ry);y++)for(let x=Math.floor(cx-rx);x<=Math.ceil(cx+rx);x++){const dx=(x-cx)/rx,dy=(y-cy)/ry,v=shape==='diamond'?Math.abs(dx)+Math.abs(dy):dx*dx+dy*dy;if(v<=1)put(x,y,...color);}}
 for(let y=L.map.startY;y<L.map.startY+L.map.height;y++)for(let x=L.map.startX;x<L.map.startX+L.map.width;x++)if(L.canStand(x,y)){const p=L.project(x,y);mark(p.x,p.y,23,11,[71,238,163,115],'diamond');}
 for(const p of L.portals)for(const a of [p.a,p.b]){const q=L.project(a.x,a.y);mark(q.x,q.y,38,20,[220,171,255,235]);mark(q.x,q.y,25,12,[67,28,135,240]);}
 const overlay=await sharp(b,{raw:{width:W,height:H,channels:4}}).png().toBuffer();
 const sprites=[];for(const n of L.objectives){const bytes=await fs.readFile(path.join(root,'crystals',n.id+'.png')),bounds=pngAlphaInfo(bytes).bounds,w=Math.round(n.footX*s*(n.kind==='core'?2.45:2.25)),h=Math.round(w*bounds.h/bounds.w);const input=await sharp(bytes).extract({left:bounds.x,top:bounds.y,width:bounds.w,height:bounds.h}).resize(w,h).png().toBuffer();sprites.push({input,left:Math.round(n.refX*s-w/2),top:Math.round(n.refY*s-h+n.footY*s*.6)});}
 const base=path.join(draft,'battlefield.webp'),composite=async overlays=>sharp(base).composite(overlays).png().toBuffer();
 const combined=await composite([{input:overlay,left:0,top:0},...sprites]);
 await sharp(combined).resize(1920,960).png().toFile(path.join(qa,'overview.png'));
 // Separate regional crops allow verification at the full original placement scale.
 for(const p of L.composition.placements)await sharp(combined).extract({left:p.x,top:p.y,width:p.w,height:p.h}).resize({width:900,withoutEnlargement:true}).png().toFile(path.join(qa,p.id+'.png'));
 console.log(qa);
}
if(require.main===module)render().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={render};
