'use strict';
// Local verified asset set. No remote upload, public registration or live release flag.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const L=require('../invasion-region-navigation.js'),{webpInfo}=require('../../tools/invasion-assets-check.cjs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function createRegionAssets(root){
 const dir=path.join(root,L.fingerprint),m=JSON.parse(fs.readFileSync(path.join(dir,'draft-manifest.json'),'utf8'));
 if(m.fingerprint!==L.fingerprint||m.mapId!==L.map.id||m.width!==L.map.pixelWidth||m.height!==L.map.pixelHeight||m.releaseReady!==false||m.geometryStatus!=='region-draft'||JSON.stringify(m.placements)!==JSON.stringify(L.composition.placements)||m.pages?.length!==L.pages.length)throw Error('五區底圖與通行座標不符，請勿開場');
 function checked(rel,sha,w,h){const file=path.join(dir,rel),st=fs.lstatSync(file);if(!st.isFile())throw Error('圖檔不是普通檔案：'+rel);const b=fs.readFileSync(file),info=webpInfo(b);if(hash(b)!==sha||info.width!==w||info.height!==h)throw Error('五區底圖校驗失敗：'+rel);return file;}
 if(m.master?.file!=='battlefield.webp'||m.master.sha256!=='1ff677e8a2d800f60f2cd6ffcec7984eb56f0a75ab6c0bb2a974accc9634760e')throw Error('完整底圖不符已核對版本');
 checked('battlefield.webp',m.master.sha256,m.width,m.height);
 const files=new Map();const pages=L.pages.map((p,i)=>{const q=m.pages[i];if(q.file!==p.file||q.x!==p.x||q.y!==p.y||q.w!==p.w||q.h!==p.h||q.row!==p.row||q.col!==p.col||!/^[a-f0-9]{64}$/.test(q.sha256))throw Error('分區清單不一致');const file=path.basename(p.file);files.set(file,checked(p.file,q.sha256,p.w,p.h));return {...p,file,sx:p.x,sy:p.y,sw:p.w,sh:p.h};});
 const manifest=Object.freeze({kind:'five-region-navigation',sha:L.fingerprint,width:m.width,height:m.height,readyForRelease:false,pages});
 return {manifest,locate:(fingerprint,file)=>fingerprint===L.fingerprint?files.get(file)||null:null};
}
module.exports={createRegionAssets};
