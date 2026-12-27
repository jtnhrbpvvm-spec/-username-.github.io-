'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const L=require('../data/invasion-region-navigation.js'),Base=require('../data/invasion-map-layout.js'),{makeEngine}=require('../data/server/invasion-engine.cjs'),{createRegionAssets}=require('../data/server/invasion-region-assets.cjs'),{createPlaytestServer}=require('../data/server/invasion-playtest.cjs');
const root=path.resolve(__dirname,'../assets/invasion-map/region-draft'),withArt=fs.existsSync(path.join(root,L.fingerprint,'draft-manifest.json'));
test('五區碰撞獨立於概念圖、五水晶底座禁止穿越、全部通行格連通',()=>{
 assert.equal(L.map.releaseReady,false);assert.notEqual(L.map.geometryStatus,Base.map.geometryStatus);assert.equal(L.objectives.length,5);let count=0;
 for(const n of L.objectives){assert.equal(L.canStand(n.x,n.y),false,n.id);const a=L.approach(n.id);assert.equal(L.regionAt(a.x,a.y),n.region);assert.ok(L.findPath(L.approach('entry'),a));}
 for(let y=L.map.startY;y<L.map.startY+L.map.height;y++)for(let x=L.map.startX;x<L.map.startX+L.map.width;x++)if(L.canStand(x,y)){count++;assert.ok(Number.isFinite(L.distance({x,y},L.approach('entry'))),`孤立格 ${x},${y}`);}
 assert.equal(count,Object.values(L.stats).reduce((a,b)=>a+b,0));assert.ok(count>1000);assert.equal(L.canStand(32000,32000),false);assert.equal(L.canStand(31999,32100),false);
});
test('六組雙向通道只能由指定入口跨區、不能攻擊或占領另一浮島',()=>{
 assert.equal(L.portals.length,6);assert.equal(new Set(L.portals.flatMap(p=>[p.from,p.to])).size,12);
 for(const p of L.portals){assert.notEqual(L.regionAt(p.a.x,p.a.y),L.regionAt(p.b.x,p.b.y));assert.equal(L.canStep(p.a.x,p.a.y,p.b.x,p.b.y),false);assert.equal(L.canTraverse(p.a.x,p.a.y,p.b.x,p.b.y),true);assert.equal(L.canTraverse(p.b.x,p.b.y,p.a.x,p.a.y),true);assert.equal(L.canInteract(p.a,p.b,100),false);assert.deepEqual(L.findPath(p.a,p.b),[p.a,p.b]);}
 assert.equal(L.canTraverse(L.approach('entry').x,L.approach('entry').y,L.approach('red').x,L.approach('red').y),false);
 for(const route of Object.values(L.lanes)){const p=L.pathVia(route);assert.ok(p&&p.length>60);for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i];assert.ok(L.canTraverse(a.x,a.y,b.x,b.y));if(L.regionAt(a.x,a.y)===L.regionAt(b.x,b.y))assert.ok(L.canStep(a.x,a.y,b.x,b.y));}for(const id of route)assert.ok(p.some(q=>q.x===L.approach(id).x&&q.y===L.approach(id).y));}
 const e=makeEngine({prepMinutes:2},{layout:L});e.begin();const initial=e.join('p','通道測試').me;assert.throws(()=>e.issue('p',{type:'channel',id:'blue'}));e.issue('p',{type:'channel',id:'southWest'});assert.deepEqual(e.snapshot('p').me,initial);e.tick(1);assert.equal(L.regionAt(e.snapshot('p').me.x,e.snapshot('p').me.y),'south');e.tick(45);const p=e.snapshot('p').me;assert.deepEqual({x:p.x,y:p.y},L.approach('purpleSouth'));
});
test('新地圖實際伺服器讓玩家與軍團跨區、分兵、占領，拒絕傳送指令與虛空',()=>{
 const e=makeEngine({prepMinutes:1,bossAfterMinutes:1,captureSeconds:5,baseWave:12,maxMonsters:60},{layout:L,random:()=>0});e.begin();const start=e.join('p','測試玩家').me;e.join('q','生命守衛');e.join('r','幽冥守衛');
 assert.throws(()=>e.issue('p',{type:'teleport',x:32130,y:32128}));assert.throws(()=>e.issue('p',{type:'move',x:32000,y:32000}));assert.throws(()=>e.issue('p',{type:'move',...L.nodes.blue}));
 e.issue('p',{type:'objective',id:'blue'});e.issue('q',{type:'objective',id:'green'});e.issue('r',{type:'objective',id:'purple'});assert.deepEqual(e.snapshot('p').me,start);
 e.tick(60);const first=e.snapshot('p');assert.equal(first.geometry,L.map.geometryStatus);assert.deepEqual({x:first.me.x,y:first.me.y},L.approach('blue'));e.tick(6);const capture=e.snapshot();assert.equal(capture.crystals.blue.owner,'players');assert.equal(capture.crystals.green.owner,'players');assert.equal(capture.crystals.purple.owner,'players');
 const visited=new Set();let roles=new Set(),targets=new Set();for(let i=0;i<180;i++){e.tick(1);const s=e.snapshot();for(const m of s.monsters){assert.ok(L.canStand(m.x,m.y));visited.add(L.regionAt(m.x,m.y));roles.add(m.role);if(m.target)targets.add(m.target);}for(const p of s.players)assert.ok(L.canStand(p.x,p.y));if(s.result)break;}
 assert.ok(visited.size>=3,[...visited].join(','));assert.equal(roles.size,6);assert.ok(targets.size>=3);assert.ok(targets.has('core')||targets.has('green'));
});
test('200 名模擬玩家與最多 200 隻軍團、240 個戰鬥秒皆在有效地形',t=>{
 const e=makeEngine({prepMinutes:1,bossAfterMinutes:1,baseWave:30,maxMonsters:200,waveSeconds:15,bossKills:9999,captureSeconds:8,coreHP:1000000},{layout:L,random:()=>0});e.begin({difficulty:'legendary'});
 const ids=['red','purple','blue','green','core'];for(let i=0;i<200;i++){e.join('p'+i,'測試'+i);e.issue('p'+i,{type:'objective',id:ids[i%ids.length]});}
 let peak=0,total=0,max=0;for(let i=0;i<240;i++){const started=performance.now(),s=e.tick(1),elapsed=performance.now()-started;total+=elapsed;max=Math.max(max,elapsed);peak=Math.max(peak,s.monsters.length);assert.equal(s.players.length,200);assert.ok(s.players.concat(s.monsters).every(p=>L.canStand(p.x,p.y)));}
 assert.equal(peak,200);t.diagnostic(`本機純引擎模擬平均 ${(total/240).toFixed(2)}ms/tick，最大 ${max.toFixed(2)}ms；不含真實網路或畫面。`);
});
test('本機底圖 SHA 與 32 區正確，伺服器選取新地圖而非概念圖', {skip:!withArt?'本機素材未同步至此環境':false},async()=>{
 const manifest=createRegionAssets(root).manifest;assert.equal(manifest.pages.length,32);assert.equal(manifest.readyForRelease,false);assert.throws(()=>createRegionAssets(path.join(root,'invalid')));
 const app=createPlaytestServer({geometry:'regions',regionRoot:root,database:':memory:',gmKey:'nav-test',autoTick:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const addr='http://127.0.0.1:'+app.server.address().port;
 try{const response=await fetch(addr+'/api/state');assert.equal((await response.json()).geometry,L.map.geometryStatus);const active=await (await fetch(addr+'/data/invasion-active-layout.js')).text();assert.match(active,/InvasionRegionNavigation/);const art=await (await fetch(addr+'/api/region-navigation')).json();assert.equal(art.sha,L.fingerprint);const page=await fetch(addr+'/region-pages/'+art.sha+'/'+art.pages[0].file);assert.equal(page.status,200);assert.equal(page.headers.get('content-type'),'image/webp');await page.arrayBuffer();assert.equal((await fetch(addr+'/region-pages/incorrect/'+art.pages[0].file)).status,404);assert.equal((await fetch(addr+'/region-pages/'+art.sha+'/draft-manifest.json')).status,404);
 const gm=await fetch(addr+'/api/gm',{method:'POST',headers:{'Content-Type':'application/json','X-GM-Key':'nav-test'},body:JSON.stringify({action:'open'})});assert.equal(gm.status,200);assert.equal((await gm.json()).state.geometry,L.map.geometryStatus);
 }finally{await new Promise(r=>app.server.close(r));}
});
test('五區前端繪製通道、讀取正確分區、停用舊底圖切換',async()=>{
 const html=fs.readFileSync(path.join(__dirname,'invasion-playtest.html'),'utf8'),js=fs.readFileSync(path.join(__dirname,'invasion-playtest.js'),'utf8');
 const ctx=new Proxy({},{get:(o,k)=>o[k]||(()=>{}),set:(o,k,v)=>{o[k]=v;return true;}});function node(){return {style:{},children:[],value:'',textContent:'',checked:false,append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;},getContext:()=>ctx};}
 const nodes=Object.fromEntries([...html.matchAll(/id="([\w]+)"/g)].map(([,id])=>[id,node()]));Object.assign(nodes.battle,{width:1280,height:640});const fields=Object.fromEntries([...html.matchAll(/name="([\w]+)"/g)].map(([,id])=>[id,node()]));nodes.gmForm.elements={namedItem:k=>fields[k]};
 const m={kind:'five-region-navigation',readyForRelease:false,sha:L.fingerprint,width:7680,height:3840,pages:L.pages.map(p=>({...p,file:path.basename(p.file),sx:p.x,sy:p.y,sw:p.w,sh:p.h}))},urls=[];
 const e=makeEngine({}, {layout:L});e.begin();e.join('p','測試');class Image{set src(u){urls.push(u);this.naturalWidth=this.naturalHeight=1024;queueMicrotask(()=>this.onload());}}
 const c={InvasionMapLayout:Base,InvasionActiveLayout:L,document:{getElementById:id=>nodes[id],createElement:node},fetch:async u=>({ok:true,json:async()=>u==='/api/art'?[]:u==='/api/region-navigation'?m:e.snapshot('p')}),Image,setInterval(){},URL,console};vm.createContext(c);vm.runInContext(js,c);await new Promise(r=>setImmediate(r));
 assert.equal(nodes.gmTiles.disabled,true);assert.equal(nodes.gmFormalTiles.disabled,true);assert.match(nodes.artStatus.textContent,/五區通行草案/);assert.equal(nodes.objectives.children.length,6);assert.equal(urls.length,32);assert.ok(urls.every(u=>u.startsWith('/region-pages/'+L.fingerprint+'/')));nodes.walkable.checked=true;nodes.walkable.onchange();
});
