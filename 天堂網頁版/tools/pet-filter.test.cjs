const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('使用中、類型與 1～6 星可同時篩選，再按取消，全部清除',()=>{
 const all=[];
 function el(tag,cls='',text=''){
  const n={tag,cls,textContent:text,style:{},attrs:{},children:[],append(...x){this.children.push(...x)},prepend(...x){this.children.unshift(...x)},setAttribute(k,v){this.attrs[k]=v},
   replaceChildren(...x){this.children=x},querySelectorAll:()=>[],addEventListener(){},showModal(){this.open=true},add(){this.length=1}};
  all.push(n);return n;
 }
 // [編號, 類型, 星級]
 const data={1:['戰鬥型',0],2:['補助型',3],3:['戰鬥型',3],4:['補助型',6]};
 const c={gameFlowState:'playing',activeCharacterId:'a',game:el('div'),uiElement:el,setInterval(){},toast(){},Option:function(){},
  AssistSystem:{snapshot:{petTeam:[2]}},AccountCollections:{reserved:()=>false},MythicPets:{portrait:()=>el('canvas')},
  MonsterPetCollars:{maxStar:6,byNpc:new Map(Object.keys(data).map(k=>[Number(k),{}])),template:id=>({id,name:'寵'+id}),species:id=>id,canPromote:()=>false,canSacrifice:()=>false,calculateStats:()=>({level:1}),
   stats:id=>({level:1,aptitude:50,multiplier:1,type:data[id][0],star:data[id][1]})},
  Summons:{registeredPet:()=>true,activePetIds:()=>[3],shopPets:[],petCooldown:()=>0},TdjSystems:{petIds:[],petProfile:()=>({aptitude:50,xp:0})}};
 c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(__dirname+'/../data/pet-collection.js','utf8'),c);c.PetCollection.open();
 const list=all.find(n=>n.cls==='dc-products'),rows=all.filter(n=>n.cls.startsWith('pet-types')),buttons=rows.flatMap(r=>r.children);
 const press=name=>buttons.find(b=>b.textContent.startsWith(name)).onclick();
 const names=()=>list.children.filter(n=>n.cls==='dc-product').map(n=>n.children.find(x=>x.tag==='h3').textContent);
 const pressed=()=>buttons.filter(b=>b.attrs['aria-pressed']==='true').map(b=>b.textContent);
 assert.deepEqual(buttons.map(b=>b.textContent),['全部','使用中（2）','戰鬥型','補助型','1 星（0）','2 星（0）','3 星（2）','4 星（0）','5 星（0）','6 星（1）']);
 assert.deepEqual(names(),['寵3','寵2','寵1','寵4']);assert.deepEqual(pressed(),['全部']);
 press('使用中');assert.deepEqual(names(),['寵3','寵2']);
 press('補助型');assert.deepEqual(names(),['寵2']);
 press('3 星');assert.deepEqual(names(),['寵2']);assert.equal(pressed().length,3);
 press('6 星');assert.deepEqual(names(),[]);assert.match(list.children[0].textContent,/沒有符合/);
 press('使用中');assert.deepEqual(names(),['寵4']);
 press('6 星');assert.deepEqual(names(),['寵2','寵4']);
 press('全部');assert.equal(names().length,4);assert.deepEqual(pressed(),['全部']);
});
