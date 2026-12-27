const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..','data',p+'.js'),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function mapFixture(automatic=true){
 let now=1000,active=0,maxActive=0;const requests=[],downloads=[];
 function element(tag){return {tag,dataset:{},style:{setProperty(k,v){this[k]=v;}},children:[],setAttribute(k,v){this[k]=v;},append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}},replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes);},remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;},before(){},getContext(){return {setTransform(){},clearRect(){},save(){},beginPath(){},rect(){},clip(){},restore(){},drawImage(){}};}};}
 class FakeImage{constructor(){Object.assign(this,element('img'));this.naturalWidth=this.naturalHeight=1024;}set src(value){this._src=value;if(!value)return;requests.push(value);active++;maxActive=Math.max(maxActive,active);const done=()=>{active--;this.onload?.();};if(automatic)queueMicrotask(done);else downloads.push(done);}get src(){return this._src;}decode(){return Promise.resolve();}}
 const game=element('game');game.getBoundingClientRect=()=>({width:640,height:480});const actor=element('actor');
 const maps=Object.fromEntries([1,2,3,4].map(id=>[id,{file:id+'/map.json'}]));
 const map=id=>({id,startX:0,startY:0,width:64,height:64,size:1024,pages:{'0,0':{x:0,y:0,w:1024,h:1024,groups:[],variants:{'':'outside.webp'},coverFiles:Array.from({length:15},(_,i)=>'cover-'+i+'.webp')}},groups:{},cells:{}});
 const c={window:{REGION_BACKGROUND_INDEX:{maps},gameFlowState:'playing',activeMapId:1,PowerSaving:{mobile:true}},document:{createElement:element,querySelector:()=>null,head:element('head')},game,actor,canvas:element('canvas'),Image:FakeImage,location:{protocol:'http:'},fetch:async file=>({ok:true,json:async()=>map(Number(/\/(\d+)\/map\.json$/.exec(file)[1]))}),schedule(){},movementTime:()=>now,terrainRaster:{},terrainForegroundRoot:{},sceneStarted:false,terrainDirty:true,status:{},worldX:10,worldY:10,visualWorldPosition:()=>({x:10,y:10}),tile:()=>1,viewportLayout:()=>({anchorY:.48,defaultZoom:1}),refreshCharacter(){},devicePixelRatio:1,characterBody:{style:{left:'-60',top:'-80',width:'120',height:'100'}},characterCurrentPath:'idle0'};
 vm.createContext(c);vm.runInContext(read('region-background'),c);const api=c.window.RegionBackground,view={width:640,height:480,anchorY:.48,zoom:1,px:512,py:512,ox:-192,oy:-272};
 async function enter(id){now+=5000;c.window.activeMapId=id;api.render(view,1,now);await settle();api.render(view,1,now);await settle();api.render(view,1,now);}
 async function drain(){while(downloads.length){const done=downloads.shift();done();await settle();}}
 return {api,requests,enter,drain,get peak(){return maxActive;}};
}

test('手機地圖解碼最多四個並行，離開多張地圖後超出預算的冷圖片會被回收',async()=>{
 const f=mapFixture();for(const map of [1,2,3])await f.enter(map);
 assert.equal(f.api.loading,false);assert.equal(f.api.stats.mapId,3);assert.ok(f.peak<=4);
 assert.ok(f.requests.length>=48,'模擬解碼三張地圖的背景與遮擋圖');
 assert.ok(f.api.stats.decodedBytes<=96*1024*1024,`解碼快取 ${f.api.stats.decodedBytes} 超出 96 MiB`);assert.ok(f.api.stats.images<=48);
});
test('手機換圖保留正在下載及必要頁面，只丟棄未開始的舊地圖預載',async()=>{
 const f=mapFixture(false);await f.enter(1);assert.equal(f.requests.length,4);await f.enter(2);await f.drain();await f.enter(2);await f.drain();
 assert.equal(f.requests.filter(s=>s.includes('/1/')).length,4,'換圖後不可再啟動舊地圖的非必要預載');
 assert.ok(f.requests.some(s=>s.includes('/2/outside.webp')));assert.equal(f.api.loading,false);assert.ok(f.peak<=4);
});
test('怪物圖片記憶體預算保留活躍畫面，僅清除過期的繪圖參照，不改 HP 或重生時間',()=>{
 const source=read('island-monsters'),start=source.indexOf('  const lastUse=new WeakMap()'),end=source.indexOf('  // 功夫聖誕老人',start);
 assert.ok(start>=0&&end>start);let now=0;const sheets=new Map(),decodedSheets=new WeakSet(),mobs=[],hitboxes=[];
 const c={sheets,decodedSheets,mobs,hitboxes,window:{PowerSaving:{mobile:true}},bitmaps:new Map(),releaseArt(){},performance:{now:()=>now}};
 vm.createContext(c);vm.runInContext(source.slice(start,end)+'\nthis.api={touch,trimSheets,discardFrame};',c);
 for(let i=0;i<20;i++){const img={complete:true,naturalWidth:2048,naturalHeight:2048};decodedSheets.add(img);sheets.set('s'+i,c.api.touch(img));}
 const visible={hp:812,respawnAt:777,lastDrawn:{sheet:sheets.get('s0')},lastDrawnAt:39990},old={hp:42,respawnAt:555,lastDrawn:{sheet:sheets.get('s1')},lastDrawnAt:100};mobs.push(visible,old);hitboxes.push({sheet:sheets.get('s2')});
 now=40000;c.api.trimSheets(now);assert.equal(sheets.size,4);assert.ok(sheets.has('s0'));assert.ok(sheets.has('s2'));assert.ok(visible.lastDrawn);assert.equal(old.lastDrawn,null);assert.equal(old.hp,42);assert.equal(old.respawnAt,555);
});
