'use strict';
// Inspect original files and generated transparent sprites without changing image pixels.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const L=require('../data/invasion-map-layout.js');
const ROOT=path.resolve(__dirname,'../assets/invasion-map');
function webpInfo(b){if(b.length<30||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP')throw Error('不是 WebP');let width=0,height=0,alpha=false;for(let p=12;p+8<=b.length;){const tag=b.toString('ascii',p,p+4),size=b.readUInt32LE(p+4),o=p+8;if(o+size>b.length)throw Error('WebP chunk 損毀');if(tag==='VP8X'&&size>=10){width=b.readUIntLE(o+4,3)+1;height=b.readUIntLE(o+7,3)+1;alpha=!!(b[o]&16);}else if(tag==='VP8 '&&!width&&size>=10){width=b.readUInt16LE(o+6)&16383;height=b.readUInt16LE(o+8)&16383;}else if(tag==='VP8L'&&!width&&size>=5){const h=b.readUInt32LE(o+1);width=(h&16383)+1;height=((h>>>14)&16383)+1;alpha=!!(h&0x10000000);}else if(tag==='ALPH')alpha=true;p=o+size+(size&1);}if(!width||!height)throw Error('無法取得 WebP 尺寸');return {width,height,alphaChannel:alpha};}
function pngAlphaInfo(b){
 if(b.length<33||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('不是 PNG');
 const width=b.readUInt32BE(16),height=b.readUInt32BE(20),depth=b[24],colorType=b[25],interlace=b[28];
 if(!width||!height||width*height>20000000||depth!==8||colorType!==6||interlace!==0)throw Error('需要非交錯 8 位元 RGBA PNG');
 const parts=[];for(let p=8;p+12<=b.length;){const n=b.readUInt32BE(p),tag=b.toString('ascii',p+4,p+8);if(p+12+n>b.length)throw Error('PNG chunk 損毀');if(tag==='IDAT')parts.push(b.subarray(p+8,p+8+n));p+=12+n;if(tag==='IEND')break;}
 const stride=width*4,raw=zlib.inflateSync(Buffer.concat(parts),{maxOutputLength:(stride+1)*height});if(raw.length!==(stride+1)*height)throw Error('PNG 像素長度錯誤');
 let previous=Buffer.alloc(stride),current=Buffer.alloc(stride),zero=0,partial=0,opaque=0,solid=0,visible=0,alphaSum=0,x0=width,y0=height,x1=-1,y1=-1;
 function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
 for(let y=0;y<height;y++){const start=y*(stride+1),filter=raw[start];if(filter>4)throw Error('PNG 過濾方式無效');for(let x=0;x<stride;x++){const a=x>=4?current[x-4]:0,up=previous[x],c=x>=4?previous[x-4]:0,delta=filter===0?0:filter===1?a:filter===2?up:filter===3?(a+up)>>1:paeth(a,up,c);current[x]=(raw[start+x+1]+delta)&255;}
  for(let x=0;x<width;x++){const a=current[x*4+3];if(a===0)zero++;else if(a===255)opaque++;else partial++;if(a>=16){visible++;alphaSum+=a;if(a>=245)solid++;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}}
  [previous,current]=[current,previous];
 }
 if(x1<0||y1<0)throw Error('圖片無可見主體');const bounds={x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};return {width,height,alphaChannel:true,transparentPixels:zero,partialPixels:partial,opaquePixels:opaque,solidPixels:solid,visiblePixels:visible,meanVisibleAlpha:alphaSum/visible,transparentRatio:zero/(width*height),bounds};
}
function info(file,parser){const b=fs.readFileSync(file);return {...parser(b),bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')};}
function inventory(root=ROOT){const source=path.join(root,'source'),crystals=path.join(root,'crystals'),names=['永恆水晶戰場概念圖.webp','永恆水晶戰場正式底圖.webp'];const backgrounds=names.filter(n=>fs.existsSync(path.join(source,n))).map(n=>({name:n,...info(path.join(source,n),webpInfo)}));const body=L.objectives.map(o=>{const original=path.join(source,o.asset),sprite=path.join(crystals,o.id+'.png');let cutout=null;if(fs.existsSync(sprite)){cutout=info(sprite,pngAlphaInfo);if(cutout.transparentRatio<.06||cutout.opaquePixels+cutout.partialPixels<1000)throw Error(o.id+' 並非有效透明物件');}return {id:o.id,name:o.name,source:o.asset,original:fs.existsSync(original)?info(original,webpInfo):null,cutout:cutout?{file:o.id+'.png',...cutout}:null};});return {mapId:L.map.id,backgrounds,crystals:body,fullResolution:backgrounds.some(b=>b.name===names[1]&&b.width===L.map.pixelWidth&&b.height===L.map.pixelHeight),readyForRelease:false};}
if(require.main===module){const report=inventory();fs.writeFileSync(path.join(ROOT,'asset-inspection.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));}
module.exports={webpInfo,pngAlphaInfo,inventory};
