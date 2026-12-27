'use strict';
// Isolated local test service. Does not use live accounts, saves, currency or inventory.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {makeEngine,validateSettings}=require('./invasion-engine.cjs');
const {map,objectives}=require('../invasion-map-layout.js');
const regionLayout=require('../invasion-region-layout.js');
const {pngAlphaInfo,webpInfo}=require('../../tools/invasion-assets-check.cjs');
const {createConceptBuilder}=require('./invasion-concept-pages.cjs');
const {createRegionAssets}=require('./invasion-region-assets.cjs');
const regionNavigation=require('../invasion-region-navigation.js');
const ROOT=path.resolve(__dirname,'../..');
const assets=new Map([['/',['tools/invasion-playtest.html','text/html; charset=utf-8']],['/data/invasion-map-layout.js',['data/invasion-map-layout.js','text/javascript; charset=utf-8']],['/tools/invasion-playtest.js',['tools/invasion-playtest.js','text/javascript; charset=utf-8']],['/tools/invasion-region-assembler.html',['tools/invasion-region-assembler.html','text/html; charset=utf-8']],['/data/invasion-region-layout.js',['data/invasion-region-layout.js','text/javascript; charset=utf-8']],['/tools/invasion-region-assembler.js',['tools/invasion-region-assembler.js','text/javascript; charset=utf-8']]]);
assets.set('/data/invasion-region-navigation.js',['data/invasion-region-navigation.js','text/javascript; charset=utf-8']);
for(const file of ['data/invasion-battle-ui.js','data/character-data.js','data/character-action-data.js','tools/invasion-stage5-preview.js'])assets.set('/'+file,[file,'text/javascript; charset=utf-8']);
assets.set('/stage5',['tools/invasion-stage5-preview.html','text/html; charset=utf-8']);
assets.set('/data/invasion-battle-ui.css',['data/invasion-battle-ui.css','text/css; charset=utf-8']);
const artNames=['永恆水晶戰場正式底圖.webp','永恆水晶戰場概念圖.webp',...objectives.map(o=>o.asset)];
const regionNames=regionLayout.regions.map(r=>r.file);
const taipei=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function timeSlot(date){const p=Object.fromEntries(taipei.formatToParts(date).map(x=>[x.type,x.value]));return {day:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.weekday),time:p.hour+':'+p.minute,key:p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute};}
function createPlaytestServer(options={}){
 const useRegions=options.geometry==='regions',navigation=useRegions?regionNavigation:require('../invasion-map-layout.js');
 const regionAssets=useRegions?createRegionAssets(options.regionRoot||path.join(ROOT,'assets/invasion-map/region-draft')):null;
 const db=new DatabaseSync(options.database??path.join(ROOT,'assets/invasion-map/playtest.sqlite'));
 const source=options.source||path.join(ROOT,'assets/invasion-map/source');
 const crystalDir=options.crystalDir||path.join(ROOT,'assets/invasion-map/crystals'),checked=new Map();
 const concept=createConceptBuilder(source,options.conceptRoot||path.join(ROOT,'assets/invasion-map/concept-pages'));
 const formal=createConceptBuilder(source,options.formalRoot||path.join(ROOT,'assets/invasion-map/formal-pages'),{formal:true});
 db.exec(`create table if not exists config(id integer primary key check(id=1),data text not null);
 create table if not exists rounds(id text primary key,finished_at integer not null,result text not null,rank text not null);
 create table if not exists scheduled_slots(slot text primary key);`);
 let config=validateSettings(JSON.parse(db.prepare('select data from config where id=1').get()?.data||'{}'));
 const newEngine=()=>makeEngine(config,{id:crypto.randomUUID,layout:navigation});let engine=newEngine();
 const key=options.gmKey||crypto.randomBytes(16).toString('hex'),sessions=new Map(),now=options.now||Date.now;
 const secret=s=>typeof s==='string'&&Buffer.byteLength(s)===Buffer.byteLength(key)&&crypto.timingSafeEqual(Buffer.from(s),Buffer.from(key));
 function persistFinished(){const s=engine.snapshot();if(s.phase==='ended')db.prepare('insert or ignore into rounds values(?,?,?,?)').run(s.id,now(),s.result,JSON.stringify(s.rank));}
 function active(){return ['prep','battle'].includes(engine.snapshot().phase);}
 function start(difficulty){if(active())throw Error('活動進行中，請先關閉。');persistFinished();engine=newEngine();sessions.clear();engine.begin({difficulty,start:now()});}
 function advance(seconds){engine.tick(seconds);persistFinished();}
 function schedule(){if(active())return;const slot=timeSlot(new Date(now()));if(!config.schedule.some(s=>s.day===slot.day&&s.time===slot.time))return;if(db.prepare('insert or ignore into scheduled_slots values(?)').run(slot.key).changes)start();}
 const error=(status,message)=>Object.assign(Error(message),{status});
 function json(res,status,payload){const body=JSON.stringify(payload);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body);}
 function body(req){return new Promise((resolve,reject)=>{let size=0;const chunks=[];req.on('data',c=>{size+=c.length;if(size>16384){reject(error(413,'請求過大'));return;}chunks.push(c);});req.on('end',()=>{if(size>16384)return;try{const data=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');if(!data||typeof data!=='object'||Array.isArray(data))throw Error();resolve(data);}catch{reject(error(400,'JSON 格式錯誤'));}});req.on('error',reject);});}
 function binary(req){return new Promise((resolve,reject)=>{let size=0;const chunks=[];req.on('data',c=>{size+=c.length;if(size>6*1024*1024){reject(error(413,'分區檔案過大'));return;}chunks.push(c);});req.on('end',()=>{if(size<=6*1024*1024)resolve(Buffer.concat(chunks));});req.on('error',reject);});}
 function session(req){const token=String(req.headers.authorization||'').replace(/^Bearer /,'');return sessions.get(token);}
 function gmState(){return {testOnly:true,settings:config,state:engine.snapshot(),history:db.prepare('select * from rounds order by finished_at desc limit 20').all().map(r=>({...r,rank:JSON.parse(r.rank)}))};}
 function validFile(file,parser){try{const stat=fs.lstatSync(file);if(!stat.isFile())return null;const old=checked.get(file);if(old&&old.size===stat.size&&old.mtime===stat.mtimeMs)return old.info;const info=parser(fs.readFileSync(file));checked.set(file,{size:stat.size,mtime:stat.mtimeMs,info});return info;}catch{return null;}}
 function listArt(){const result=[];for(const name of artNames.slice(0,2)){const info=validFile(path.join(source,name),webpInfo);if(info)result.push({name,url:'/source/'+encodeURIComponent(name),kind:'background',width:info.width,height:info.height,formal:name===artNames[0]&&info.width===map.pixelWidth&&info.height===map.pixelHeight});}
  for(const o of objectives){const name=o.id+'.png',info=validFile(path.join(crystalDir,name),pngAlphaInfo);if(info&&info.transparentRatio>.06&&info.opaquePixels+info.partialPixels>1000){result.push({id:o.id,name,url:'/crystals/'+name,kind:'cutout',width:info.width,height:info.height,bounds:info.bounds,transparent:true});continue;}const original=validFile(path.join(source,o.asset),webpInfo);if(original)result.push({id:o.id,name:o.asset,url:'/source/'+encodeURIComponent(o.asset),kind:'original',width:original.width,height:original.height,alphaChannel:original.alphaChannel});}return result;
 }
 function serveImage(res,file,type){let stat;try{stat=fs.lstatSync(file);}catch{throw error(404,'尚未放入圖檔');}if(!stat.isFile())throw error(404,'不存在');res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Length':stat.size});const stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());return stream.pipe(res);}
 const server=http.createServer(async(req,res)=>{
  try{
   const host=String(req.headers.host||'');if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))throw error(403,'只允許本機測試');
   if(req.headers.origin&&req.headers.origin!==`http://${host}`)throw error(403,'禁止跨站操作');
   const url=new URL(req.url,`http://${host}`),route=url.pathname;
   if(req.method==='GET'&&route==='/data/invasion-active-layout.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end('globalThis.InvasionActiveLayout=globalThis.'+(useRegions?'InvasionRegionNavigation':'InvasionMapLayout')+';');}
   if(req.method==='GET'&&assets.has(route)){const [file,type]=assets.get(route);res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"});return res.end(fs.readFileSync(path.join(ROOT,file)));}
   if(req.method==='GET'&&route==='/api/region-navigation')return json(res,200,regionAssets?.manifest||null);
   if(req.method==='GET'&&route.startsWith('/region-pages/')){const parts=route.split('/'),file=parts.length===4&&regionAssets?.locate(parts[2],parts[3]);if(!file)throw error(404,'不存在');return serveImage(res,file,'image/webp');}
   if(req.method==='GET'&&route.startsWith('/assets/invasion-map/region-draft/')){const parts=route.split('/'),file=parts.length===7&&parts[5]==='9900'&&regionAssets?.locate(parts[4],parts[6]);if(!file)throw error(404,'不存在');return serveImage(res,file,'image/webp');}
   if(req.method==='GET'&&route.startsWith('/assets/invasion-map/crystals/')){const name=route.split('/').at(-1);if(!objectives.some(o=>name===o.id+'.png'))throw error(404,'不存在');return serveImage(res,path.join(crystalDir,name),'image/png');}
   if(req.method==='GET'&&route.startsWith('/assets/character-actions/')){const m=decodeURIComponent(route).match(/^\/assets\/character-actions\/(男騎士)\/(N|NE|E|SE|S|SW|W|NW)\/([a-z0-9_]+\.png)$/);if(!m)throw error(404,'不存在');return serveImage(res,path.join(ROOT,'assets/character-actions',m[1],m[2],m[3]),'image/png');}
   if(req.method==='GET'&&route==='/api/art')return json(res,200,listArt());
   if(req.method==='GET'&&route==='/api/region-art')return json(res,200,regionLayout.regions.map(r=>{const info=validFile(path.join(source,r.file),webpInfo);return {id:r.id,name:r.file,available:!!info,...(info?{width:info.width,height:info.height,url:'/source/'+encodeURIComponent(r.file)}:{})};}));
   if(req.method==='GET'&&route.startsWith('/source/')){const name=decodeURIComponent(route.slice('/source/'.length));if(!artNames.includes(name)&&!regionNames.includes(name))throw error(404,'不存在');return serveImage(res,path.join(source,name),'image/webp');}
   if(req.method==='GET'&&route.startsWith('/crystals/')){const name=decodeURIComponent(route.slice('/crystals/'.length));if(!objectives.some(o=>name===o.id+'.png'))throw error(404,'不存在');return serveImage(res,path.join(crystalDir,name),'image/png');}
   if(req.method==='GET'&&(route==='/api/concept-pages'||route==='/api/formal-pages'))return json(res,200,(route.includes('formal-')?formal:concept).manifest());
   if(req.method==='GET'&&(route.startsWith('/concept-pages/')||route.startsWith('/formal-pages/'))){const parts=route.split('/'),builder=parts[1]==='formal-pages'?formal:concept;const file=parts.length===4&&builder.locate(parts[2],parts[3]);if(!file)throw error(404,'不存在');return serveImage(res,file,'image/png');}
   if(req.method==='GET'&&route==='/api/state')return json(res,200,engine.snapshot(session(req)?.id));
   if(req.method==='GET'&&route==='/api/gm'){if(!secret(req.headers['x-gm-key']))throw error(403,'GM 驗證失敗');return json(res,200,gmState());}
   if(req.method!=='POST')throw error(404,'不存在');
   if(route.startsWith('/api/concept-pages/')||route.startsWith('/api/formal-pages/')){if(!secret(req.headers['x-gm-key']))throw error(403,'GM 驗證失敗');const builder=route.startsWith('/api/formal-pages/')?formal:concept,op=route.split('/').at(-1);if(op==='begin')return json(res,200,builder.begin());if(op==='page'){const row=Number(url.searchParams.get('row')),col=Number(url.searchParams.get('col'));return json(res,200,builder.stage(url.searchParams.get('build'),row,col,await binary(req)));}if(op==='commit'){const data=await body(req);return json(res,200,builder.commit(data.id));}throw error(404,'不存在');}
   const data=await body(req);
   if(route==='/api/join'){
    const current=session(req);if(current)return json(res,200,{state:engine.snapshot(current.id)});
    const token=crypto.randomBytes(24).toString('hex'),id=crypto.randomUUID();
    const demo=data.mode==='stage5'&&useRegions?{maxHP:2500,maxMP:400,attack:130,attackRange:4,damageTakenPermille:800,appearance:{role:'騎士',gender:0,weapon:'sword1'},skills:[{id:'demo-strike',name:'測試・破軍斬',kind:'damage',power:160,mp:20,cooldown:4,range:5},{id:'demo-heal',name:'測試・回復',kind:'heal',power:240,mp:30,cooldown:6,range:5}]}:undefined;
    const state=engine.join(id,data.name,demo);sessions.set(token,{id,lastAt:0});return json(res,200,{token,state});
   }
   if(route==='/api/action'){
    const current=session(req);if(!current)throw error(401,'請先加入測試戰場');const t=now();if(t-current.lastAt<100)throw error(429,'操作太快');
    const state=engine.issue(current.id,data);current.lastAt=t;return json(res,200,state);
   }
   if(route==='/api/gm'){
    if(!secret(req.headers['x-gm-key']))throw error(403,'GM 驗證失敗');
    if(data.action==='save'){const next=validateSettings(data.settings);db.prepare('insert into config values(1,?) on conflict(id) do update set data=excluded.data').run(JSON.stringify(next));config=next;}
    else if(data.action==='open')start(data.difficulty);
    else if(data.action==='close'){if(!active())throw Error('目前沒有活動');engine.stop();persistFinished();}
    else if(data.action==='advance'){if(!active())throw Error('目前沒有活動');if(!Number.isSafeInteger(data.seconds)||data.seconds<1||data.seconds>300)throw Error('每次加速最多 300 秒');advance(data.seconds);}
    else throw error(400,'GM 指令錯誤');return json(res,200,gmState());
   }
   throw error(404,'不存在');
  }catch(e){json(res,e.status||400,{error:e.message||'請求失敗'});}
 });
 const timer=options.autoTick===false?null:setInterval(()=>{try{schedule();if(active())advance(1);}catch(e){console.error('invasion test tick:',e.message);}},1000);timer?.unref();
 server.once('close',()=>{if(timer)clearInterval(timer);persistFinished();db.close();});
 return {server,key,advance,schedule,getState:()=>engine.snapshot(),getSettings:()=>config,map:navigation.map};
}
if(require.main===module){fs.mkdirSync(path.join(ROOT,'assets/invasion-map'),{recursive:true});const app=createPlaytestServer({gmKey:process.env.INVASION_TEST_GM_KEY||undefined,geometry:process.env.INVASION_TEST_GEOMETRY==='concept'?'concept':'regions'});const port=Number(process.env.INVASION_TEST_PORT||8791);
 app.server.listen(port,'127.0.0.1',()=>{console.log(`本機異界入侵實戰測試：http://127.0.0.1:${port}/`);console.log(`本次 GM 測試密碼：${app.key}`);console.log('只在本機測試，絕不發放正式道具或修改正式玩家資料。');});}
module.exports={createPlaytestServer,timeSlot};
