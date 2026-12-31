// 王族、騎士、戰士、法師的攻擊觸發 BUFF（使用者 2026-12-31）：每次攻擊 3% 機率觸發，每個職業只有一個 BUFF。
//  其他職業不做：黑妖已有破壞盔甲，妖精、龍騎士、幻術師也已有攻擊觸發的被動技能。
//  一般數值寫在 buff，由 class-buffs.js 加總；effect 的 damage（傷害 %，含隊友）、attackSpeed、halfMana 在 class-buffs.js 處理。
// 載入順序：interface-catalog.js、item-use-rules、oil-parasol-rules.js 之後，extra-class-skills.js 之前。gm.html 也要載入。
const ClassAttackBuffs=(()=>{
 const RATE=.03,LEVEL=50;
 const rows=[
  ['王族','君臨天下','#c9a227','#5b1a1a','臨',10,'自己和隊友的傷害 +10%',{},{damage:10}],
  ['騎士','破陣','#7f9fc4','#1c2d4a','破',10,'命中 +5、傷害 +15',{hit:5,bowHit:5,dmg:15,bow:15},{}],
  ['戰士','狂戰','#d0552b','#4a1408','狂',8,'攻擊速度 +20%、傷害 +20',{dmg:20,bow:20},{attackSpeed:20}],
  ['法師','奧術湧動','#5f7de0','#1a1f58','湧',10,'魔攻 +5，技能消耗的 MP 減半',{sp:5},{halfMana:true}]
 ];
 const svg=(light,dark,body)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><radialGradient id="g" cy=".4"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+dark+'"/></radialGradient></defs>'+body+'</svg>');
 const glyph=(char,size,y,fill)=>'<text x="48" y="'+y+'" text-anchor="middle" font-family="Noto Serif TC,Songti TC,PMingLiU,serif" font-size="'+size+'" font-weight="700" fill="'+fill+'" stroke="#120a06" stroke-width="3" paint-order="stroke">'+char+'</text>';
 const buffIcon=(l,d,c)=>svg(l,d,'<rect width="96" height="96" fill="url(#g)"/><path d="M10 86 86 10M10 10l76 76" stroke="#fff" stroke-opacity=".28" stroke-width="7"/><rect x="3" y="3" width="90" height="90" fill="none" stroke="#e8a33c" stroke-width="5"/>'+glyph(c,58,69,'#fff'));
 const bookIcon=(l,d,c)=>svg(l,d,'<path d="M16 12q0-6 6-6h56v72H22q-6 0-6 7Z" fill="url(#g)" stroke="#e8c66a" stroke-width="4"/><path d="M16 85q0-7 6-7h56v12H22q-6 0-6-5Z" fill="#efe2bd" stroke="#8a6a35" stroke-width="3"/>'+glyph(c,40,57,'#ffe9a8'));
 const roles={},skills={},books={},bookItems=[],itemRules={};
 rows.forEach(([role,name,light,dark,char,seconds,text,buff,effect],index)=>{
  const id=980101+index,bookId=980055+index;
  roles[role]=id;
  skills[id]={id,name,icon:(typeof window!=='undefined'&&window.BuffStatusIcons?.[id])||buffIcon(light,dark,char),circle:31,mp:0,fixedMp:true,hp:0,material:0,materialCount:0,reuse:0,duration:seconds,target:'none',range:0,damage:[0,0,0],gfx:0,buff,effect,
   description:'被動。每次攻擊有 3% 機率觸發：'+text+'，持續 '+seconds+' 秒。'};
  bookItems.push({id:bookId,kind:'etcitem',type:'spellbook',name:'技能書（'+name+'）',icon:bookIcon(light,dark,char),weight:1000,allowed:[role],bonuses:{},sourceRules:{},bookSkill:id,minLevel:LEVEL,tier:6});
  books[bookId]={skill:id,min:{[role]:LEVEL},element:''};
  itemRules['etcitem:'+bookId]={kind:'etcitem',type:'spellbook',handler:'skill.Skill_ClassAttackBuff',useType:'book',delayId:3,delayMs:500,stackable:true,minLevel:LEVEL,maxLevel:0,bless:1};
 });
 return {RATE,LEVEL,roles,skills,books,bookItems,itemRules};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=ClassAttackBuffs;
else{
 window.ClassAttackBuffs=ClassAttackBuffs;
 INTERFACE_CATALOG.items.push(...ClassAttackBuffs.bookItems);
 INTERFACE_CATALOG.skills.push(...Object.values(ClassAttackBuffs.skills).map(skill=>({...skill,level:ClassAttackBuffs.LEVEL})));
 Object.assign(ITEM_USE_RULES.definitions,ClassAttackBuffs.itemRules);
}
