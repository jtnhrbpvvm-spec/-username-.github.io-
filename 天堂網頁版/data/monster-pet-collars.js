// Collar IDs are tied to the summon template IDs so new entries do not change older items.
const MonsterPetCollars=(()=>{
 const pets=[
  [45034,'牧羊犬'],[45042,'杜賓狗'],[45046,'小獵犬'],[45047,'聖伯納犬'],[45053,'哈士奇'],
  [45039,'貓'],[45048,'狐狸'],[45049,'暴走兔'],[46042,'袋鼠'],[45101,'鱷魚'],
  [45237,'魔狼'],[45252,'魔熊'],[45267,'冰原老虎'],[45243,'奇岩冰原老虎'],[46127,'歐熊'],
  [45068,'漂浮之眼'],[45115,'巨蟻'],[45325,'奇岩奇美拉'],[45381,'邪惡蜥蜴'],[45024,'狼人'],
  [45144,'蜥蜴人'],[45079,'冰原狼人'],[45192,'鼠人'],[45284,'火焰戰士'],[45291,'火焰弓箭手'],
  [45122,'骷髏弓箭手'],[45294,'雪怪'],[46129,'雪人'],[46133,'高崙冰石人'],[45416,'地之牙'],
  [45419,'水之牙'],[45418,'風之牙'],[45549,'閃電球'],[45259,'毒蠍'],[45482,'炎魔的小惡魔'],
  [45322,'活鎧甲'],[45174,'鬼魂'],[45223,'食人妖精'],[45276,'強盜'],[97096,'海洋飛龍'],[45313,'虎男']
 ];
 const normalize=name=>String(name||'').replace(/\s+/g,'');
 const byKey=new Map(),byNpc=new Map(),byName=new Map();
 for(const [npcId,name] of pets){
  const id=1000000+npcId,key='etcitem:'+id;
  const pet={id,key,npcId,name};
  byKey.set(key,pet);byNpc.set(npcId,pet);byName.set(normalize(name),pet);
  INTERFACE_CATALOG.items.push({id,kind:'etcitem',name:name+'寵物項圈',type:'petcollar',
   icon:'assets/interface/client-icons/487.png',weight:0,sourceRules:{trade:1}});
  ITEM_USE_RULES.definitions[key]={handler:'0',useType:'petcollar',stackable:true,minLevel:0,maxLevel:0,bless:1};
 }
 function eligiblePet(spawn){
  if(!spawn?.npc||spawn.npc.kind!=='L1Monster'||spawn.resident||spawn.ally||spawn.bot||spawn.boss||spawn.quest||spawn.decoration||/BOSS/i.test(spawn.npc.name))return null;
  return byNpc.get(spawn.npcId)||byName.get(normalize(spawn.npc.name))||null;
 }
 function drop(spawn){
  const pet=eligiblePet(spawn);
  return pet?[{id:pet.id,min:1,max:1,chance:500,fixedRate:true}]:[];
 }
 return {byKey,byNpc,eligiblePet,drop};
})();window.MonsterPetCollars=MonsterPetCollars;
