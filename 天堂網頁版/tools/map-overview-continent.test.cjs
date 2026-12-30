const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('大陸全地圖用新圖，讀不到退回舊圖一次，再失敗才顯示錯誤；目前區域不受影響',()=>{
 const imgs=[],all=[];
 function el(tag,cls,text){const n={tag,textContent:text||'',style:{},dataset:{},classList:{add(){},remove(){}},append(){},replaceChildren(){},setAttribute(){},contains:()=>true,querySelector:()=>null,remove(){}};all.push(n);return n;}
 const c={document:{querySelector:()=>el(),createElement:()=>el(),head:el()},uiElement:el,Image:function(){imgs.push(this);},MutationObserver:function(){this.observe=()=>{};},
  cancelPointerGesture(){},WorldMaps:{isDungeon:()=>false},MAP_REGION_LABELS:{},MAINLAND_SCENE:{preview:{file:'p.webp'}},activeMapId:4};
 c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(__dirname+'/../data/map-overview.js','utf8'),c);
 c.MapOverview.open('continent');const img=imgs[0],failed=()=>all.some(n=>n.textContent==='地圖圖片讀取失敗。');
 assert.equal(img.src,'assets/maps/aden-continent-v2.webp');
 img.onerror();assert.equal(img.src,'assets/maps/aden-continent.webp');assert.equal(failed(),false);
 img.onerror();assert.equal(failed(),true);
 c.MapOverview.open('region');assert.equal(imgs[1].src,'assets/maps/mainland_south/p.webp');
});
