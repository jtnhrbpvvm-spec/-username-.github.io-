'use strict';
// Build local-only five-region terrain and verified 1024px pages from the supplied art.
// The five islands are not a verified walkable map; never register or upload them here.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {inspect}=require('./invasion-region-inspect.cjs');
const {pages}=require('../data/invasion-map-layout.js');
const root=path.resolve(__dirname,'../assets/invasion-map');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function build({source=path.join(root,'source'),output=path.join(root,'region-draft'),sharp=require('sharp')}={}){
 const report=inspect(source);
 if(!report.complete)throw Error('五區原圖不齊全，無法建置。');
 const {layout,sources}=report, fingerprint=sha(JSON.stringify({method:'region-composite-v1',layout,sources,background:'#080910'}));
 const dest=path.join(output,fingerprint), manifestPath=path.join(dest,'draft-manifest.json');
 await fs.mkdir(output,{recursive:true});
 // Never overwrite an existing build: if its manifest exists, verify every output before reuse.
 try{await fs.mkdir(dest);}catch(e){if(e.code!=='EEXIST')throw e;const manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));
  if(manifest.fingerprint!==fingerprint||manifest.releaseReady!==false||manifest.pages.length!==pages.length)throw Error('既有建置清單不一致');
  for(const f of [manifest.master,manifest.preview,...manifest.pages]){const b=await fs.readFile(path.join(dest,f.file));if(sha(b)!==f.sha256)throw Error('既有檔案驗證失敗：'+f.file);}
  return {dest,manifest,reused:true};}
 const entries=[];
 for(const p of layout.placements){const bytes=await fs.readFile(path.join(source,p.file)),verified=sources.find(s=>s.id===p.id);if(sha(bytes)!==verified.sha256)throw Error('原圖於建置中變動：'+p.file);
  const input=await sharp(bytes).toColourspace('srgb').resize(p.w,p.h,{fit:'fill',kernel:'lanczos3'}).png().toBuffer();entries.push({input,left:p.x,top:p.y});}
 const image=await sharp({create:{width:layout.width,height:layout.height,channels:3,background:'#080910'}}).composite(entries).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const rawInfo={width:image.info.width,height:image.info.height,channels:image.info.channels};
 if(rawInfo.width!==7680||rawInfo.height!==3840||rawInfo.channels!==3)throw Error('合成尺寸不符');
 const masterBuffer=await sharp(image.data,{raw:rawInfo}).webp({lossless:true,effort:4}).toBuffer();
 const decoded=await sharp(masterBuffer).removeAlpha().raw().toBuffer();if(!decoded.equals(image.data))throw Error('完整底圖無損驗證失敗');
 const write=async(file,buffer,meta={})=>{await fs.writeFile(path.join(dest,file),buffer,{flag:'wx'});return {file,bytes:buffer.length,sha256:sha(buffer),...meta};};
 const master=await write('battlefield.webp',masterBuffer,{width:layout.width,height:layout.height});
 const preview=await write('preview.png',await sharp(image.data,{raw:rawInfo}).resize(1920,960).png().toBuffer(),{width:1920,height:960});
 await fs.mkdir(path.join(dest,'9900'));
 const resultPages=[];
 for(const p of pages){const region={left:p.x,top:p.y,width:p.w,height:p.h};const expected=await sharp(image.data,{raw:rawInfo}).extract(region).raw().toBuffer();
  const buffer=await sharp(expected,{raw:{width:p.w,height:p.h,channels:3}}).webp({lossless:true,effort:4}).toBuffer();
  const result=await sharp(buffer).removeAlpha().raw().toBuffer({resolveWithObject:true});
  if(result.info.width!==p.w||result.info.height!==p.h||!result.data.equals(expected))throw Error('切圖像素驗證失敗：'+p.file);
  const {file,...geometry}=p;resultPages.push(await write(file,buffer,geometry));}
 const manifest={fingerprint,mapId:layout.mapId,width:layout.width,height:layout.height,geometryStatus:'region-draft',releaseReady:false,source:'five-separate-region-artworks',sources,placements:layout.placements,anchors:layout.anchors,links:layout.links,master,preview,pages:resultPages,notes:[...layout.notes,'完整底圖及全部分區均以無損 WebP 輸出及逐像素比對。','未合成跨區橋樑、未核准碰撞、未加入水晶物件、未上傳 Storage。']};
 await fs.writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
 return {dest,manifest,reused:false};
}
if(require.main===module)build().then(r=>console.log(JSON.stringify({directory:r.dest,fingerprint:r.manifest.fingerprint,master:r.manifest.master,pages:r.manifest.pages.length,releaseReady:r.manifest.releaseReady,reused:r.reused},null,2))).catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
module.exports={build};
