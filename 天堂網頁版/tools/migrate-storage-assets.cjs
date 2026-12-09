'use strict';

const {execFileSync} = require('node:child_process');
const {readFile,stat} = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname,'..');
const types = {
 '.bin':'application/octet-stream','.gif':'image/gif','.jpg':'image/jpeg','.jpeg':'image/jpeg',
 '.js':'text/javascript','.json':'application/json','.m4a':'audio/mp4','.mp3':'audio/mpeg',
 '.mp4':'video/mp4','.png':'image/png','.wav':'audio/wav','.webp':'image/webp'
};

async function main(){
 const mode=process.argv[2]||'inventory';
 if(!['inventory','upload','verify'].includes(mode))throw Error('Use inventory, upload or verify.');
 const all=execFileSync('git',['ls-files','-z','--','assets/'],{cwd:root,maxBuffer:32*1024*1024})
  .toString('utf8').split('\0').filter(Boolean);
 const files=all.filter(file=>Object.hasOwn(types,path.extname(file).toLowerCase()));
 const excluded=all.length-files.length;
 if(mode==='inventory'){
  const groups={};
  for(const file of files){
   const ext=path.extname(file).toLowerCase();
   const group=groups[ext]??={files:0,bytes:0};
   group.files++;
   group.bytes+=(await stat(path.join(root,file))).size;
  }
  console.table(groups);
  console.log(files.length+' assets, '+excluded+' excluded files.');
  return;
 }

 const origin=new URL(process.env.TIANMO_STORAGE_URL||'');
 const bucket=process.env.TIANMO_STORAGE_BUCKET;
 const key=process.env.TIANMO_STORAGE_SERVER_KEY;
 if(origin.protocol!=='https:'||!bucket||!/^[-a-z0-9]+$/.test(bucket)||mode==='upload'&&!key)
  throw Error('Set the HTTPS project URL, destination bucket and server key in the local environment.');
 let cursor=0,checked=0,failures=0;
 async function processFiles(){
  while(cursor<files.length){
   const file=files[cursor++];
   try{
    const object=file.split('/').map(encodeURIComponent).join('/');
    const publicUrl=new URL('/storage/v1/object/public/'+bucket+'/'+object,origin);
    const expected=(await stat(path.join(root,file))).size;
    if(mode==='upload'){
     const target=new URL('/storage/v1/object/'+bucket+'/'+object,origin);
     const payload=await readFile(path.join(root,file));
     const headers={apikey:key,'Content-Type':types[path.extname(file).toLowerCase()],
      'Cache-Control':'max-age=3600','x-upsert':'true'};
     if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
     const upload=await fetch(target,{method:'POST',headers,body:payload,signal:AbortSignal.timeout(30000),redirect:'error'});
     await upload.body?.cancel();
     if(!upload.ok)throw Error('upload HTTP '+upload.status);
    }
    const metadata=await fetch(publicUrl,{method:'HEAD',signal:AbortSignal.timeout(15000),redirect:'error'});
    if(!metadata.ok||Number(metadata.headers.get('content-length')??-1)!==expected)
     throw Error('public verification HTTP '+metadata.status+' or byte count mismatch');
    checked++;
    if(checked%1000===0)console.log(checked+' / '+files.length+' accessible');
   }catch(error){
    failures++;
    if(failures<=30)console.error(file+': '+error.message);
   }
  }
 }
 await Promise.all(Array.from({length:8},processFiles));
 console.log(checked+' / '+files.length+' publicly accessible, '+failures+' failed, '+excluded+' excluded.');
 if(failures)process.exitCode=1;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
