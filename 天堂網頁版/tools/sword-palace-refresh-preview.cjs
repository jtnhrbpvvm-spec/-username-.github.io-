// Update local QA preview without modifying any original character images.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../assets/sword-palace-compare/new-cast');
const ids=['huangfu','xuanyuan','yinfeng','situ','tianchen'];
const data=ids.flatMap(id=>{const p=path.join(root,id,'manifest.json');return fs.existsSync(p)?[JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''))]:[]});
for(const m of data)if(m.id!==undefined&&m.bodyFrames!==m.frames.length)throw new Error(`Frame count mismatch: ${m.id}`);
fs.writeFileSync(path.join(root,'manifest.js'),'window.PALACE_NEW_ATLAS = '+JSON.stringify(data)+';\n','utf8');
console.log(data.map(m=>`${m.id}: ${m.passedBody}/${m.expectedBody}`).join('\n'));
