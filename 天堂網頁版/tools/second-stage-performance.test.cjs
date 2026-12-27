const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,'data',f+'.js'),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('首次載入移除 NPC 對話全文，所有 9369 筆仍完整且商店、路線與 NPC 設定一致',()=>{
 const source=read('native-npc-dialog-data'),runtime=read('native-npc-dialog-index');
 const full=vm.runInNewContext(source+'\nJSON.stringify(NATIVE_NPC_DIALOGS)'),original=JSON.parse(full);
 const {metadata,index,versions}=JSON.parse(vm.runInNewContext(runtime+'\nJSON.stringify({metadata:NATIVE_NPC_DIALOGS,...NATIVE_NPC_DIALOG_PAGE_INDEX})'));
 assert.equal(Object.keys(metadata.html).length,0);assert.deepEqual(metadata,{...original,html:{}});
 assert.equal(Object.keys(index).length,Object.keys(original.html).length);
 const pages=versions.map((version,i)=>{const s=fs.readFileSync(path.join(root,'data','npc-dialog-pages',i+'.json'),'utf8');assert.equal(require('node:crypto').createHash('sha256').update(s).digest('hex').slice(0,16),version);return JSON.parse(s);});
 assert.deepEqual(Object.assign({},...pages),original.html);
 for(const [key,id]of Object.entries(index))assert.equal(pages[id][key],original.html[key]);
 assert.ok(Buffer.byteLength(source)-Buffer.byteLength(runtime)>4500000);
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');assert.match(html,/src="data\/native-npc-dialog-index\.js\?v=/);assert.doesNotMatch(html,/src="data\/native-npc-dialog-data\.js\?v=/);
});

test('NPC 對話頁只在請求時載入、同頁合併請求，失敗後可再試，活動覆寫優先',async()=>{
 const source=read('native-npc-dialogs'),start=source.indexOf(' const pageIndex='),end=source.indexOf(' const npc=',start);let requests=0,fail=false;
 const c={data:{html:{local:'活動內容'}},NATIVE_NPC_DIALOG_PAGE_INDEX:{index:{a:0,b:0,c:1},versions:['v1','v2']},fetch:async url=>{requests++;await settle();return {ok:!fail,json:async()=>url.includes('/0.json')?{a:'A',b:'B'}:{c:'C'}};}};
 vm.createContext(c);vm.runInContext(source.slice(start,end)+'\nthis.api={hasDialog,cachedDialog,loadDialog};',c);
 assert.equal(requests,0);assert.equal(c.api.hasDialog('a'),true);assert.equal(c.api.hasDialog('toString'),false);
 assert.equal(await c.api.loadDialog('local'),'活動內容');assert.equal(requests,0);
 assert.deepEqual(await Promise.all([c.api.loadDialog('a'),c.api.loadDialog('b')]),['A','B']);assert.equal(requests,1);
 assert.equal(await c.api.loadDialog('b'),'B');assert.equal(requests,1);c.data.html.a='更新';assert.equal(await c.api.loadDialog('a'),'更新');
 fail=true;await assert.rejects(c.api.loadDialog('c'));fail=false;assert.equal(await c.api.loadDialog('c'),'C');assert.equal(requests,3);
});

test('技能圖片共用下載、手機最多四個並行，實際施法只載入指定方向及附加圖層',async()=>{
 let clock=0,active=0,peak=0,requests=[],pending=[],composed=0,painted=0;
 class ImageMock{set src(value){requests.push(value);active++;peak=Math.max(peak,active);pending.push(()=>{active--;this.naturalWidth=this.naturalHeight=256;this.onload();});}decode(){return Promise.resolve();}}
 const frames=n=>Array.from({length:n},(_,i)=>['frame'+i+'.png',-20,-30,256,256,80]);
 const c={window:{PowerSaving:{mobile:true}},performance:{now:()=>clock},Image:ImageMock,NPC_EFFECT_DATA:{1:{attribute:8,parts:[2],directions:{'d0/idle':[['unused.png',0,0,256,256,100]],'d1/idle':frames(9)}},2:{attribute:128,parts:[],directions:{'d0/idle':[['child.png',0,0,256,256,100]]}},3:{attribute:8,parts:[],directions:{'d0/idle':[['off.png',0,0,256,256,100]]}}},document:{createElement:()=>({width:0,height:0,getContext(){return {fillRect(){},drawImage(){},getImageData(){composed++;return {data:new Uint8ClampedArray(4)};},putImageData(){}};}})}};
 vm.createContext(c);vm.runInContext(read('npc-effect-renderer'),c);const api=c.window.NpcEffectRenderer;
 const a=api.preload(1,1),b=api.preload(1,1);assert.equal(requests.length,4);while(pending.length){pending.shift()();await settle();}assert.deepEqual(await Promise.all([a,b]),[true,true]);assert.equal(peak,4);assert.equal(requests.length,10);assert.ok(!requests.some(s=>s.includes('unused')));
 const pen={drawImage(){painted++;}},view={width:640,height:480};api.draw(pen,{gfx:3},10,1000,1000,1,view);assert.equal(requests.length,10);assert.equal(composed,0);
 api.draw(pen,{gfx:1,heading:1},10,100,100,1,view);api.draw(pen,{gfx:1,heading:1},15,100,100,1,view);assert.equal(painted,2);assert.equal(composed,1);assert.ok(api.stats.compositeBytes>0);assert.equal(api.stats.pending,0);
});

test('地圖名稱、存在與類別查詢不解壓地形，真正讀格時才解壓',()=>{
 let allocations=0;class Counted extends Uint8Array{constructor(...args){super(...args);allocations++;}}
 const c={window:{TALKING_ISLAND:{id:0,name:'Start',tiles:'AQ=='},ISLAND_SCENE:{},MAINLAND_MAP:{id:4,name:'Field',tiles:'AQ=='},MAINLAND_SCENE:{preview:{file:'preview'}},NATIVE_DUNGEON_MAPS:{3:{name:'Dungeon',width:2,height:2,startX:10,startY:20,terrain:[7,4]}}},Uint8Array:Counted,atob};
 vm.createContext(c);vm.runInContext(read('world-maps'),c);const m=c.window.WorldMaps,before=allocations;
 assert.equal(m.name(3),'Dungeon');assert.equal(m.has(3),true);assert.equal(m.isDungeon(3),true);assert.equal(m.isDungeon(0),false);assert.equal(m.has(100),false);assert.equal(allocations,before);
 assert.equal(m.cell(3,10,20),7);assert.equal(allocations,before+1);assert.equal(m.cell(3,11,21),7);assert.equal(allocations,before+1);
});

test('單人靜止同步減量，移動會提早恢復；隱藏分頁不持續發送',async()=>{
 let now=1000,tick;const sent=[];
 const c={document:{createElement:()=>({style:{},replaceChildren(){}}),querySelector:()=>({append(){}}),addEventListener(){}},window:null,setInterval(fn){tick=fn;},addEventListener(){},TmCloud:{signedIn:true,async nearby(owner,id,scene){sent.push(scene);return [];}},crypto,performance:{now:()=>now},worldX:300,worldY:400,activeMapId:4,activeCharacterId:'A',gameFlowState:'playing',nativeClassAppearance:()=>null,characterHeading:'S',characterLastAction:'idle',activeCharacterWeapon:()=>'unarmed'};c.window=c;
 vm.createContext(c);vm.runInContext(read('nearby-players'),c);await tick();now=4000;await tick();assert.equal(sent.length,2);now=7000;await tick();assert.equal(sent.length,2);now=8000;await tick();assert.equal(sent.length,3);
 now=9300;c.worldX++;c.characterLastAction='walk';await tick();assert.equal(sent.length,4);assert.equal(sent.at(-1).x,301);c.document.hidden=true;await tick();assert.equal(sent.at(-1),null);now+=30000;await tick();assert.equal(sent.length,5);
});

test('普通自動存檔只跳過已確認的相同進度；登入、切角、道具驗證仍向後台請求',async()=>{
 const source=read('cloud-account'),start=source.indexOf(' function unchangedProgress('),end=source.indexOf(' async function flushProgress(',start);let calls=0,proof=null;
 const checkpoint={mapId:4,x:11,y:23,hp:50};const character={id:'A',experience:42,cloudProgress:{revision:6,experience:42,checkpointStamp:JSON.stringify(checkpoint)}};
 const c={accountKey:()=> 'account',CharacterStore:{load:()=>[character]},PlayerProgression:{initialExperience:c=>c.experience},checkpointEnabled:true,checkpointOf:()=>checkpoint,vitalAssetProof:()=>proof,verifiedVitalStamp:'verified',rpc:async()=>{calls++;return {error:'TM_CHARACTER_DISABLED'};},user:{id:'account'},window:{gameFlowState:'selection'},entryCharacters:[],entrySelectedSlot:-1};
 vm.createContext(c);vm.runInContext(source.slice(start,end)+'\nthis.sync=syncCharacterProgress;',c);
 await c.sync('A');assert.equal(calls,0);await c.sync('A',true);assert.equal(calls,1);proof={stamp:'new',revision:7};await c.sync('A');assert.equal(calls,2);proof=null;character.experience++;await c.sync('A');assert.equal(calls,3);character.experience--;checkpoint.x++;await c.sync('A');assert.equal(calls,4);
});
