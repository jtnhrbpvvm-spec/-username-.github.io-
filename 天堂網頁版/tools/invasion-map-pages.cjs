'use strict';
// Build only after the ORIGINAL 7680×3840 battlefield art is available.
// This does not register map 9900, modify published files or upload assets.
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const layout=require('../data/invasion-map-layout.js');
const {map,pages}=layout;
function assertDimensions(width,height){
 if(width!==map.pixelWidth||height!==map.pixelHeight)throw new Error(`原始底圖必須為 ${map.pixelWidth}×${map.pixelHeight}，收到 ${width}×${height}。禁止把概念圖自動放大當成正式底圖。`);
}
async function build(source,destination,sharp){
 const metadata=await sharp(source).metadata();assertDimensions(metadata.width,metadata.height);
 if(metadata.pages>1||metadata.orientation&&metadata.orientation!==1)throw Error('底圖必須是單張、正向的完整影像。');
 const dest=path.resolve(destination,String(map.id));
 // Exclusive creation: never overwrite an existing build by accident.
 await fs.mkdir(path.dirname(dest),{recursive:true});await fs.mkdir(dest);
 const report=[];
 for(const p of pages){
  const crop={left:p.x,top:p.y,width:p.w,height:p.h},file=path.join(dest,path.basename(p.file));
  await sharp(source).extract(crop).toColourspace('srgb').webp({lossless:true,effort:4}).toFile(file);
  const original=await sharp(source).extract(crop).toColourspace('srgb').ensureAlpha().raw().toBuffer();
  const result=await sharp(file).toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  if(result.info.width!==p.w||result.info.height!==p.h||!original.equals(result.data))throw Error(`分區驗證失敗：${p.file}`);
  const data=await fs.readFile(file);report.push({...p,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')});
 }
 // Only a fully verified build gets a manifest; a failed build remains visibly incomplete.
 const manifest={mapId:map.id,width:map.pixelWidth,height:map.pixelHeight,size:map.pageSize,geometryStatus:map.geometryStatus,releaseReady:false,pages:report};
 await fs.writeFile(path.join(dest,'draft-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 return manifest;
}
if(require.main===module)(async()=>{
 const source=process.argv[2];if(!source)throw Error('使用方式：node tools/invasion-map-pages.cjs <7680×3840原始底圖> [本機素材輸出目錄]');
 let sharp;try{sharp=require('sharp');}catch{throw Error('需要現有 region-background 建圖工具所用的 sharp 套件，請將 NODE_PATH 指向已安裝套件的目錄。');}
 const destination=process.argv[3]||path.resolve(__dirname,'../assets/invasion-map');
 const result=await build(path.resolve(source),destination,sharp);
 console.log(`已無損切割並逐像素核對 ${result.pages.length} 張分區圖（未開放／未上傳）。`);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={assertDimensions,build};
