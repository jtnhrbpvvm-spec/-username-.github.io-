const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{fileURLToPath}=require('node:url');
const root=path.resolve(__dirname,'..'),compare=path.join(root,'assets/sword-palace-compare/jianninger/compare-muse');
const index=JSON.parse(fs.readFileSync(path.join(compare,'comparison.json'),'utf8').replace(/^\uFEFF/,''));
const dirs=['up-left','up','up-right','right','down-right','down','down-left','left'];
const art=new Map(),manifest=[];
for(const [vi,id] of ['repaired','gpt'].entries()){
 const version=index.versions.find(v=>v.id===id),clips={},files=[];
 if(version.count!==380)throw Error('Incomplete: '+id);
 for(const a of version.actions){
  for(const f of a.files){
   const file='jnqa-'+id+'-'+a.id+'-'+(f.dir||'fx')+'-'+f.number+'.png';
   const p=f.url.startsWith('file:')?fileURLToPath(f.url):path.resolve(compare,f.url);
   if(!fs.existsSync(p))throw Error('Missing '+p);
   art.set(file,p); files.push(file);
   const n=a.id==='effect'?-1:dirs.indexOf(f.dir);
   if(n<0&&a.id!=='effect')throw Error(f.dir);
   const key=n<0?'effect':'d'+n+'/'+(a.id==='hit'?'hurt':a.id);
   const [w,h]=a.id==='effect'?(vi?[314,314]:[512,640]):vi?[256,256]:[512,640];
   (clips[key]??=[]).push([file,-w/2,-h+(vi?12:24),w,h,125,0,0,0]);
  }
 }
 for(const [key,a] of Object.entries(clips))if(key.includes('/hurt'))clips[key.replace('/hurt','/hit')]=a;
 manifest.push({id,gfx:991001+vi,clips,scale:vi?0.55:0.22,files});
}
const injectSource=fs.readFileSync(path.join(__dirname,'jianninger-game-test.js'),'utf8');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.woff2':'font/woff2','.svg':'image/svg+xml','.wasm':'application/wasm'};
function send(res,body,type='text/plain; charset=utf-8'){res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body)}
const port=Number(process.env.JN_GAME_PORT||8767);
const server=http.createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1'),name=decodeURIComponent(url.pathname);
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
  if(name==='/__jn-game-test.js')return send(res,'window.JN_GAME_MANIFEST='+JSON.stringify(manifest)+';\n'+injectSource,types['.js']);
  if(name==='/data/cloud-account-config.js')return send(res,'window.TIANMO_CLOUD_CONFIG={enabled:false};',types['.js']);
  if(name==='/data/asset-storage.js')return send(res,'// QA local assets only. No service worker or cloud uploads.',types['.js']);
  if(name==='/data/entry-updates.json'){
   const release=JSON.parse(fs.readFileSync(path.join(root,'data/entry-updates.json'),'utf8').replace(/^\uFEFF/,''));
   return send(res,JSON.stringify({...release,version:release.version+'-JNQA',notes:['本機劍寧兒雙版本動作測試：兩套圖像使用遊戲原生怪物畫布；不影響正式伺服器。',...release.notes]}),types['.json']);
  }
  if(name==='/data/island-monsters.js'){
   let code=fs.readFileSync(path.join(root,'data/island-monsters.js'),'utf8');
   code=code.replace('const spriteScale=scale*(mob.spawn.shadow?', 'const spriteScale=scale*(mob.spawn.jnScale??1)*(mob.spawn.shadow?');
   code=code.replace('function advance(mob,now){','function advance(mob,now){if(mob.spawn.jnQA&&window.JnGameQA?.demo){if(mob.step&&now>=mob.step.end){mob.x=mob.step.x;mob.y=mob.step.y;mob.step=null;}return;}');
   code=code.replace('if(/^mythic-pet-hd-/.test(file))','if(file.startsWith("jnqa-")){window.JnGameQA.loadArt(file,image);return image;}\n    if(/^mythic-pet-hd-/.test(file))');
   code=code.replace('if(mob.spawn.shadow)pen.restore();','if(mob.spawn.shadow)pen.restore();\n      if(mob.spawn.jnQA)window.JnGameQA?.paintEffect(pen,mob,x,y,scale,now);');
   return send(res,code,types['.js']);
  }
  if(name==='/'||name==='/index.html'){
   let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
   html=html.replace(/<\/body>/i,'<script defer src="/__jn-game-test.js"></script></body>');
   if(!html.includes('/__jn-game-test.js'))html+='\n<script defer src="/__jn-game-test.js"></script>';
   return send(res,html,types['.html']);
  }
  let file=name.startsWith('/__jn-art/')?art.get(name.slice('/__jn-art/'.length)):path.resolve(root,'.'+name);
  if(!file||(!name.startsWith('/__jn-art/')&&(!file.startsWith(root+path.sep)||file.split(path.sep).some(s=>s.startsWith('.'))))){res.writeHead(403);return res.end();}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':types[path.extname(file).toLowerCase()]||'application/octet-stream','Content-Length':fs.statSync(file).size,'Cache-Control':name.startsWith('/__jn-art/')?'public, max-age=3600':'no-cache'});
  if(req.method==='HEAD')return res.end();
  fs.createReadStream(file).pipe(res);
 }catch(e){console.error(e.message);if(!res.headersSent)res.writeHead(500);res.end();}
});
server.listen(port,'127.0.0.1',()=>console.log('劍寧兒雙版本實戰測試：http://127.0.0.1:'+port+'/'));
