const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
function load(){const imgs=[],c={Image:function(){imgs.push(this);}};c.window=c;vm.createContext(c);vm.runInContext(read('data/mainland-hd-map.js'),c);
 const drawn=[],pen={drawImage:(img,...a)=>drawn.push([img.src,...a])};return {hd:c.MainlandHdMap,imgs,drawn,pen};}
test('只載入畫面內的圖塊，載入後重畫一次，位置對齊且相鄰圖塊沒有縫',()=>{
 const {hd,imgs,drawn,pen}=load();let calls=0;const again=()=>calls++;
 hd.draw(pen,3072,0,6144,3072,1000,500,again);hd.draw(pen,3072,0,6144,3072,1000,500,again);
 assert.deepEqual(imgs.map(i=>i.src),['assets/maps/mainland_hd/0_0.webp','assets/maps/mainland_hd/0_1.webp']);assert.equal(drawn.length,0);
 imgs[0].onload();assert.equal(calls,1);imgs[1].onload();
 hd.draw(pen,3072,0,6144,3072,1000,500,again);
 assert.deepEqual(drawn.map(d=>d.slice(1)),[[-500,0,1000,500],[500,0,1000,500]]);
});
test('讀不到的圖塊不畫、不重複要求，保留舊縮圖；超出地圖不要求',()=>{
 const {hd,imgs,drawn,pen}=load();hd.draw(pen,-9000,-9000,9100,9100,100,100);assert.equal(imgs.length,1);
 imgs[0].onerror();hd.draw(pen,0,0,100,100,10,10);assert.equal(imgs.length,1);assert.equal(drawn.length,0);
 hd.draw(pen,79872,39936,9000,9000,10,10);assert.equal(imgs.length,1);
});
test('走遍整塊大陸時，記憶體內的圖塊有上限',()=>{
 const {hd,pen}=load();for(let y=0;y<13;y++)for(let x=0;x<13;x++)hd.draw(pen,x*6144+10,y*3072+10,100,100,10,10);assert.equal(hd.size(),16);
});
