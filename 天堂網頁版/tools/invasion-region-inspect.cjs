'use strict';
// Run in the repository after the five user-provided source WebPs are available.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const R=require('../data/invasion-region-layout.js'),{webpInfo}=require('./invasion-assets-check.cjs');
const source=path.resolve(__dirname,'../assets/invasion-map/source');
function inspect(dir=source){const sources=R.regions.map(region=>{const file=path.join(dir,region.file);if(!fs.existsSync(file))return {id:region.id,file:region.file,available:false};const st=fs.lstatSync(file);if(!st.isFile())throw Error(region.file+' 不是原始圖檔');const b=fs.readFileSync(file),info=webpInfo(b);return {id:region.id,file:region.file,available:true,...info,bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')};});const complete=sources.every(s=>s.available);return {complete,sources,layout:complete?R.compose(Object.fromEntries(sources.map(s=>[s.id,s]))):null};}
if(require.main===module){const result=inspect();console.log(JSON.stringify(result,null,2));if(!result.complete)process.exitCode=2;}
module.exports={inspect};
