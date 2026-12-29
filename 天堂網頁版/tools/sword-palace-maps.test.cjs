'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
let c={window:{SWORD_PALACE_RELEASE:{draft:true}},console};vm.createContext(c);
vm.runInContext(read('data/sword-palace-maps.js'),c);
const p=c.window.SwordPalaceMaps;
assert.equal(p.areas.length,8);assert.equal(p.enabled,false);assert.equal(p.portals.length,15);
let rows;vm.runInNewContext(read('data/database/table-078.js'),{GameDatabase:{register:(n,col,r)=>rows=r}});
assert.deepEqual(Array.from(rows.filter(r=>r[0]>=4001&&r[0]<=4008),r=>r[0]),[4001]);
const mapGraph=new Set([4001]);
for(let i=0;i<8;i++)for(const portal of p.portals)if(mapGraph.has(portal.mapId)&&portal.targets[0][0]!==4)mapGraph.add(portal.targets[0][0]);
assert.equal(mapGraph.size,8);
const keys=new Set();
for(const portal of p.portals){
 const k=portal.mapId+':'+portal.point.join(',');assert(!keys.has(k),'重複傳送格');keys.add(k);
 const [m,x,y]=portal.targets[0];if(m!==4){assert(p.walk(m,x,y));assert(!p.portals.some(q=>q.mapId===m&&q.point[0]===x&&q.point[1]===y),'落點不可與傳送格重疊');}
}
function unpack(runs){const bytes=[];for(let i=0;i<runs.length;i+=2)for(let j=0;j<runs[i+1];j++)bytes.push(runs[i]);return bytes;}
for(const area of p.areas){
 const m=p.maps[area.id],q=[[m.spawn.x,m.spawn.y]],visited=new Set([q[0].join(',')]),t=unpack(m.terrain),collision=unpack(m.collision);
 assert.equal(t.length,192*192);assert.equal(collision.length,t.length);
 for(let i=0;i<q.length;i++){
  const [x,y]=q[i],key=(y-m.startY)*m.width+x-m.startX;
  assert.equal(t[key],area.safe?31:15);
  assert(collision[key]&128);
  for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
   const next=[x+dx,y+dy],k=next.join(',');
   if(p.walk(area.id,...next)&&!visited.has(k)){visited.add(k);q.push(next);}
  }
 }
 assert.equal(visited.size,t.filter(Boolean).length,'每張地圖沒有不可抵達的地面');
 assert(visited.size>2000,'活動空間太小');
 for(const portal of p.portals.filter(s=>s.mapId===area.id))assert(visited.has(portal.point.join(',')),'傳送點不可抵達');
 for(const spawn of p.spawns.filter(s=>s.mapId===area.id))assert(visited.has(spawn.point.join(',')),'怪物生成位置不可抵達');
 console.log(area.id,area.name,visited.size+' 可行走格');
}
assert.equal(p.spawns.filter(s=>s.boss).length,4);
assert.deepEqual(Array.from(p.spawns.filter(s=>s.boss),s=>s.npcId),[148338,148339,148340,148341]);
const index=read('index.html');assert(index.indexOf('sword-palace-release.js')<index.indexOf('sword-palace-maps.js'));assert(index.indexOf('sword-palace-maps.js')<index.indexOf('native-collision.js'));
assert(index.indexOf('dungeon-monster-data.js')<index.indexOf('sword-palace-maps.js'));
assert(read('data/region-background.js').includes('palace.regions[id]'));assert(read('data/dungeon-portals.js').includes('SwordPalaceMaps.portals'));
assert(read('data/portable-teleport.js').includes('id:94001'));assert(read('data/dungeon-minimap.js').includes('SwordPalaceMaps.imageUrl(id)'));
// Production flag must not silently register unfinished maps.
const off={window:{NATIVE_DUNGEON_MAPS:{}}};vm.runInNewContext(read('data/sword-palace-release.js'),off);vm.runInNewContext(read('data/sword-palace-maps.js'),off);assert.equal(off.window.SwordPalaceMaps.enabled,false);assert.equal(Object.keys(off.window.NATIVE_DUNGEON_MAPS).length,0);
// 在隔離 VM 開啟測試旗標（不寫入正式檔案），以真實的原有怪物索引驗證登記。
const on={window:{SWORD_PALACE_RELEASE:{enabled:true},NATIVE_DUNGEON_MAPS:{}},NATIVE_COLLISION_DATA:{},console};vm.createContext(on);
for(const file of ['monster-action-index','island-monster-data','dungeon-monster-data','custom-monster-frames','sword-palace-maps','native-collision'])vm.runInContext(read('data/'+file+'.js'),on);
assert.equal(Object.keys(on.window.NATIVE_DUNGEON_MAPS).length,8);
const actual=on.window.SwordPalaceMaps;
for(const a of actual.areas){
 const {spawn}=actual.maps[a.id];
 assert([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>on.window.NativeCollision.canTraverse(spawn.x,spawn.y,dx,dy,a.id)));
 assert.equal(on.window.NativeCollision.canTraverse(32704,32768,1,0,a.id),false);
}
const registered=vm.runInContext('islandMonsterSpawns.filter(s=>s.spawnId>=944001&&s.spawnId<=944008).map(s=>({id:s.npcId,map:s.mapId,gfx:s.npc.gfx,files:[...new Set(Object.values(islandMonsterFrames[s.npc.gfx]).flat().map(f=>f[0]))]}))',on);
for(const id of [148339,148340,148341]){
 const s=registered.find(r=>r.id===id);assert(s,'已有動作圖的首領未登記');
 for(const file of s.files)assert(fs.existsSync(path.resolve(root,'assets/island-monsters',file)),'首領本機動作圖缺失 '+file);
}
console.log('劍神宮八區連通性、碰撞、出口、首領點位、正式版開關：通過。');
