const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),ID=990942;
const g={islandMonsterFrames:{},islandMonsterTemplates:{},islandMonsterSpawns:[],nativeMonsterFiles:new Set(),combatSoundData:{3180:{1:[],30:[[.2,[1]]]}}};
g.window=g;vm.createContext(g);for(const f of ['duel-bosses-frames','duel-skill-art','duel-skill-effects','magician-girl-frames','magician-girl','world-boss-list'])vm.runInContext(read('data/'+f+'.js'),g);
const n=g.islandMonsterTemplates[ID],f=g.islandMonsterFrames[ID],D=g.DuelSkills,KI=['girl-heart','girl-circle','girl-tornado','girl-blast','girl-orb'];
test('八個方向的走路、待機、施法、攻擊、倒下都有 8 格，座標在圖集內，腳踩地',()=>{
 for(let d=0;d<8;d++)for(const clip of ['walk','idle','cast','attack','death']){const l=f['d'+d+'/'+clip];assert.equal(l?.length,8,d+clip);
  for(const q of l){assert.equal(q.length,10);assert.equal(q[0],'magician-girl.webp');assert.ok(q.slice(1,8).every(Number.isFinite)&&q[3]>5&&q[4]>5&&(q[6]+q[3])*q[9][0]<=4097);if(clip==='walk'||clip==='idle')assert.ok(Math.abs(q[2]+q[4]-3)<4,d+clip+' 腳底');}}
 for(const [a,b]of [[0,2],[7,3]]){const p=f['d'+a+'/walk'][0],q=f['d'+b+'/walk'][0];assert.equal(q[1],-p[1]-p[3]);assert.ok(!p[9][1]&&q[9][1]);}
 assert.deepEqual([0,1,2,3,4,5,6,7].filter(d=>f['d'+d+'/cast'][0][9][1]),[0,6,7],'施法原圖面右，朝左時鏡射');
});
test('五招齊全、命中時點一致，可當 BOSS 也可當小怪，沒有野外生怪點',()=>{
 assert.equal(n.name,'魔導少女');assert.deepEqual([...n.skills].map(k=>k.ki),KI);
 for(const k of n.skills){assert.ok(D.kinds.includes(k.ki)&&k.hit===D.HIT[k.ki]&&k.hit>0&&k.ms===1600&&k.spell.mp<=n.mp&&k.spell.damage.some(Boolean));assert.ok(f['d0/'+k.clip]);}
 for(const list of ['boss','minion']){const r=g.WORLD_BOSS_LIST[list].filter(r=>r[0]===ID);assert.equal(r.length,1);assert.deepEqual([...r[0]],[ID,n.name,n.level,n.hp]);}
 assert.equal(g.islandMonsterSpawns.length,0);assert.ok(g.combatSoundData[ID][19].length);
});
test('特效圖檔名與產生器一致；整段播放都畫得出來',()=>{
 const py=read('tools/dark-magician-girl/build.py');for(const ki of KI)assert.ok(py.includes("'"+ki.slice(5)+"'"),ki);
 const seen=new Set();g.Image=class{constructor(){this.complete=true;this.naturalWidth=1;}set src(v){seen.add(v.match(/duel-([\w-]+)\.webp/)[1]);}};let drawn=0;
 const pen=new Proxy({},{get:(o,k)=>k==='drawImage'?(i,sx,sy,...a)=>{drawn++;assert.ok([sx,sy,...a].every(Number.isFinite)&&sx<=1200&&sy<=400);}:k in o?o[k]:()=>{},set:(o,k,v)=>{if(k==='globalAlpha')assert.ok(v>=0&&v<=1);o[k]=v;return true;}});
 for(const ki of KI)for(let h=0;h<8;h++)for(let ms=0;ms<D.duration(1600);ms+=33){const b=drawn;D.draw(pen,{ki,cast:1600,heading:h},ms,300,300,420,380,1);if(ms>1600*.28&&ms<1600*1.3)assert.ok(drawn>b,ki+ms);}
 assert.deepEqual([...seen].sort(),[...KI].sort());
});
test('載入順序；旁觀者先轉向再播招式',()=>{
 const h=read('index.html'),at=x=>{const i=h.indexOf('src="data/'+x);assert.ok(i>0,x);return i;};
 for(const x of ['duel-skill-effects.js','magician-girl-frames.js','combat-sound-data.js','dungeon-monster-data.js'])assert.ok(at(x)<at('magician-girl.js?'),x);
 assert.match(read('data/arena-battle.js'),/mob\.heading=dir;play\(mob,act,t\)/);
});
