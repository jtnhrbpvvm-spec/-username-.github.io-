// node tools/sword-palace-assets.cjs [圖片來源資料夾]
// 未提供來源時只檢查遊戲內九張素材。提供來源時先檢查全部檔案，再複製。
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),sandbox={window:{SWORD_PALACE_RELEASE:{draft:true}}};
vm.runInNewContext(fs.readFileSync(path.join(root,'data/sword-palace-maps.js'),'utf8'),sandbox);
const palace=sandbox.window.SwordPalaceMaps,files=palace.areas.map(a=>({source:a.file,dest:palace.imageUrl(a.id)}));
files.unshift({source:'09-八區完整鳥瞰.webp',dest:palace.overview});
function dimensions(b){
 if(b.length<30||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP')throw Error('不是有效 WebP');
 for(let p=12;p+8<=b.length;){
  const tag=b.toString('ascii',p,p+4),len=b.readUInt32LE(p+4),i=p+8;if(i+len>b.length)throw Error('WebP 資料不完整');
  if(tag==='VP8X'&&len>=10)return [1+b.readUIntLE(i+4,3),1+b.readUIntLE(i+7,3)];
  if(tag==='VP8 '&&len>=10&&b[i+3]===157&&b[i+4]===1&&b[i+5]===42)return [b.readUInt16LE(i+6)&16383,b.readUInt16LE(i+8)&16383];
  if(tag==='VP8L'&&len>=5&&b[i]===47){const n=b.readUInt32LE(i+1);return [(n&16383)+1,((n>>>14)&16383)+1];}
  p=i+len+(len%2);
 }
 throw Error('無法讀取 WebP 尺寸');
}
const source=process.argv[2]?path.resolve(process.argv[2]):null,valid=[];
for(const f of files){
 try{
  const actual=source?path.join(source,f.source):path.join(root,f.dest),data=fs.readFileSync(actual),[width,height]=dimensions(data);
  if(width<2048||height<1152||Math.abs(width/height-16/9)>.012)throw Error('需要至少 2048×1152 的 16:9 原圖');
  valid.push({...f,data,width,height,hash:crypto.createHash('sha256').update(data).digest('hex')});
  console.log('OK',f.source,width+'×'+height,data.length+' bytes');
 }catch(error){console.error('缺少／無效',f.source,error.message);}
}
if(valid.length!==files.length){console.error('未完成素材檢查，不複製、不開放。');process.exitCode=1;}
else{
 if(source)for(const f of valid){const output=path.join(root,f.dest);fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,f.data);}
 console.log('九張場景素材均已通過本機檢查。尚須上傳 Storage、驗證及遊戲實戰後才能開放。');
}
