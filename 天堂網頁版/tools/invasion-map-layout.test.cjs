'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const L=require('../data/invasion-map-layout.js');
test('保持獨立地圖 ID 且概念階段不登錄正式地圖',()=>{
 const root=path.resolve(__dirname,'..');const native={window:{}};vm.createContext(native);
 vm.runInContext(fs.readFileSync(path.join(root,'data/native-dungeon-maps.js'),'utf8'),native);
 assert.ok(!Object.hasOwn(native.window.NATIVE_DUNGEON_MAPS,L.map.id));
 assert.equal(L.map.releaseReady,false);assert.equal(L.map.geometryStatus,'concept-draft');
 assert.equal(L.map.pixelWidth,(L.map.width+L.map.height)*24);
 assert.equal(L.map.pixelHeight,(L.map.width+L.map.height)*12);
 assert.equal(L.objectives.filter(n=>n.kind==='region').length,4);assert.equal(L.objectives.filter(n=>n.kind==='core').length,1);
});
test('參考圖、正式像素、世界座標往返，五個祭壇保留同一比例位置',()=>{
 for(const n of Object.values(L.nodes)){
  const w=L.referenceToWorld(n.refX,n.refY),r=L.worldToReference(w.x,w.y);
  assert.ok(Math.abs(r.x-n.refX)<1e-8);assert.ok(Math.abs(r.y-n.refY)<1e-8);
  assert.ok(Math.abs(n.x-w.x)<=.5);assert.ok(Math.abs(n.y-w.y)<=.5);
  assert.ok(n.x>=L.map.startX&&n.x<L.map.startX+L.map.width&&n.y>=L.map.startY&&n.y<L.map.startY+L.map.height);
 }
 const {red,purple,blue,green,core,enemyGate,entry}=L.nodes;
 assert.ok(purple.refX<red.refX&&blue.refX>red.refX);
 assert.ok(enemyGate.refY<red.refY&&red.refY<green.refY&&green.refY<core.refY&&core.refY<entry.refY);
});
test('水晶底座本身不可通行，兩軍皆能從各自入口走到水晶外圍',()=>{
 for(const n of L.objectives){assert.equal(L.canStand(n.x,n.y),false);assert.ok(L.approach(n.id));}
 for(const start of ['entry','enemyGate'])for(const n of Object.values(L.nodes)){
  const a=L.approach(start),b=L.approach(n.id);assert.ok(a&&b,n.id);
  const route=L.findPath(a,b);assert.ok(route,`${start}→${n.id}`);
  assert.deepEqual(route[0],a);assert.deepEqual(route.at(-1),b);
  assert.ok(route.every((p,i)=>L.canStand(p.x,p.y)&&(!i||L.canStep(route[i-1].x,route[i-1].y,p.x,p.y))));
 }
});
test('草案尋路拒絕峭壁、熔岩、地圖外座標與斜向穿角',()=>{
 for(const [refX,refY] of [[755,188],[1890,720],[255,670],[1520,210],[1024,90]]){
  const p=L.referenceToWorld(refX,refY);assert.equal(L.canStand(Math.round(p.x),Math.round(p.y)),false);
 }
 assert.equal(L.canStand(31999,32000),false);assert.equal(L.canStand(32160,32000),false);
 assert.equal(L.canStand(32000.5,32000),false);assert.equal(L.findPath(null,L.approach('red')),null);
 let checked=0;for(let y=32000;y<32159;y++)for(let x=32000;x<32159;x++){
  if(L.canStand(x,y)&&L.canStand(x+1,y+1)&&(!L.canStand(x+1,y)||!L.canStand(x,y+1))){assert.equal(L.canStep(x,y,x+1,y+1),false);checked++;}
 }assert.ok(checked>0);
});
test('32 個分區無重疊或缺像素，按視窗選擇分區且邊緣尺寸正確',()=>{
 assert.equal(L.pages.length,32);assert.equal(new Set(L.pages.map(p=>p.file)).size,32);
 assert.equal(L.pages.reduce((n,p)=>n+p.w*p.h,0),7680*3840);
 const {w,h}=L.pages.at(-1);assert.deepEqual([w,h],[512,768]);
 for(let i=0;i<L.pages.length;i++)for(let j=i+1;j<L.pages.length;j++){
  const a=L.pages[i],b=L.pages[j];assert.ok(a.x+a.w<=b.x||a.y+a.h<=b.y||b.x+b.w<=a.x||b.y+b.h<=a.y);
 }
 assert.deepEqual(L.visiblePages({x:0,y:0,w:1024,h:1024}).map(p=>[p.col,p.row]),[[0,0]]);
 assert.equal(L.visiblePages({x:1000,y:1000,w:100,h:100}).length,4);
 assert.equal(L.visiblePages({x:0,y:0,w:1024,h:1024},20).length,4);
 assert.equal(L.visiblePages({x:8000,y:0,w:500,h:1000}).length,0);
 assert.equal(L.visiblePages({x:0,y:0,w:-1,h:100}).length,0);
});
test('切圖工具要求正式原始解析度，不會自動放大概念圖',()=>{
 const {assertDimensions,build}=require('./invasion-map-pages.cjs');
 assert.doesNotThrow(()=>assertDimensions(7680,3840));
 assert.throws(()=>assertDimensions(2048,1024),/禁止把概念圖/);
 assert.throws(()=>assertDimensions(7680,3800),/原始底圖必須/);
 assert.equal(typeof build,'function');
});
test('軍團正面、東翼、西翼路線可演練，經過指定據點且不能跨牆',()=>{
 for(const [name,ids] of Object.entries(L.lanes)){
  const route=L.pathVia(ids);assert.ok(route,name);
  let from=0;for(const id of ids){const p=L.approach(id);const i=route.findIndex((r,i)=>i>=from&&r.x===p.x&&r.y===p.y);assert.ok(i>=from,`${name}: ${id}`);from=i;}
  assert.deepEqual(route.at(-1),L.approach('core'));
  assert.ok(route.every((p,i)=>!i||L.canStep(route[i-1].x,route[i-1].y,p.x,p.y)));
 }
 assert.ok(L.pathVia(L.lanes.west).length>L.pathVia(L.lanes.direct).length);
 assert.ok(L.pathVia(L.lanes.east).length>L.pathVia(L.lanes.direct).length);
 assert.equal(L.pathVia(['unknown']),null);
});
test('開發預覽可離線讀取 layout，沒有在正式入口載入草案',()=>{
 const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(__dirname,'invasion-preview.html'),'utf8');
 assert.match(html,/\.\.\/data\/invasion-map-layout\.js/);assert.match(html,/type="file"/);
 assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('invasion-map-layout.js'),false);
 for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script[1]);
});
test('預覽首次繪製、切換軍團戰術、清除路線與通行格開關均可執行',()=>{
 const html=fs.readFileSync(path.join(__dirname,'invasion-preview.html'),'utf8');
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const fakeCtx=new Proxy({},{get:(o,key)=>o[key]||(()=>{}),set:(o,key,v)=>{o[key]=v;return true;}});
 function node(){return {style:{},children:[],events:{},value:'',textContent:'',checked:false,append(...n){this.children.push(...n);},replaceChildren(){this.children=[];},addEventListener(k,v){this.events[k]=v;},getContext:()=>fakeCtx};}
 const nodes=Object.fromEntries([...html.matchAll(/id="([\w]+)"/g)].map(([,id])=>[id,node()]));
 Object.assign(nodes.battlefield,{width:2048,height:1024});nodes.from.value='entry';nodes.to.value='red';nodes.roads.checked=true;nodes.sprites.checked=true;
 const c={InvasionMapLayout:L,document:{querySelector:q=>nodes[q.slice(1)],getElementById:id=>nodes[id],createElement:node}};
 vm.createContext(c);vm.runInContext(script,c);
 assert.equal(nodes.anchors.children.length,5);assert.equal(nodes.to.children.length,8);
 nodes.from.events.change();assert.match(nodes.pathInfo.textContent,/路線可達/);
 nodes.lane.value='west';nodes.lane.events.change();assert.equal(nodes.from.value,'enemyGate');assert.equal(nodes.to.value,'core');assert.match(nodes.pathInfo.textContent,/路線可達/);
 nodes.cells.checked=true;nodes.cells.events.change();nodes.pages.checked=true;nodes.pages.events.change();
 nodes.clear.events.click();assert.equal(nodes.pathInfo.textContent,'');assert.equal(nodes.lane.value,'');
});
