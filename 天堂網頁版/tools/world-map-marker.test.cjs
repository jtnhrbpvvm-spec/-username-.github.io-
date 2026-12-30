const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function load(extra={}){const el=()=>({append(){}});const c={document:{createElement:el,head:el()},...extra};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(__dirname+'/../data/world-map-marker.js','utf8'),c);return c.WorldMapMarker;}
const portals=links=>({ready:true,sources:m=>links.filter(l=>l[0]===m).map(l=>[l[1],l[2]]),portalAt:(m,x,y)=>({targets:links.filter(l=>l[0]===m&&l[1]===x&&l[2]===y).map(l=>[l[3],0,0])})});
test('已知地點對準圖上位置；拿掉任一點仍能由附近地點推得接近',()=>{
 const m=load(),off=[];
 for(const p of m.POINTS){
  const at=m.locate(4,p[0],p[1]);assert.ok(Math.hypot(at.u-p[2],at.v-p[3])<2,p.join());assert.equal(at.inside,false);
  const [u,v]=m.build(m.POINTS.filter(q=>q!==p))(p[0],p[1]);off.push(Math.hypot(u-p[2],v-p[3]));
 }
 assert.ok(Math.max(...off)<80);assert.ok(off.sort((a,b)=>a-b)[off.length>>1]<25);
});
test('島嶼位置落在各自的島上，超出範圍也不會跑出地圖',()=>{
 const m=load(),v=m.locate(0,32574,32941);assert.ok(v.u>100&&v.u<230&&v.v>860&&v.v<940);
 assert.ok(m.locate(70,32800,32860).u>1500);assert.ok(m.locate(440,32500,33000).v>990);
 const far=m.locate(4,40000,20000);assert.ok(far.u>=0&&far.u<=2000&&far.v>=0&&far.v<=1125);
});
test('地監標在地面入口（多層也往外找），圖上沒有的地區不標',()=>{
 const m=load({DungeonPortals:portals([[4,32728,32929,7],[7,1,1,8],[8,2,2,7],[8,3,3,4],[0,5,5,14],[14,6,6,13]]),SwordPalaceMaps:{maps:{4001:{}}}});
 const gate=m.locate(4,32728,32929);
 for(const id of [7,8,13,807]){const at=m.locate(id,1,1);assert.equal(at.u,gate.u);assert.equal(at.v,gate.v);assert.equal(at.inside,true);}
 assert.equal(m.locate(140,1,1).u,1915);assert.equal(m.locate(4001,1,1).u,1640);assert.equal(m.locate(780,1,1),null);
});
