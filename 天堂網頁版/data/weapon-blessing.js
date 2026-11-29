// 賦予祝福：獨立於原本的祝福／詛咒及強化值，狀態跟著每一把武器保存。
window.WeaponBlessing=(()=>{
 const id=990201,key='etcitem:'+id;
 const template=INTERFACE_CATALOG.items.find(i=>i.kind==='etcitem'&&i.id===40087);
 const rule=ITEM_USE_RULES.definitions['etcitem:40087'];
 if(!template||!rule)throw Error('賦予祝福卷軸缺少基礎道具資料');
 if(INTERFACE_CATALOG.items.some(i=>i.id===id))throw Error('賦予祝福卷軸道具編號重複');
 INTERFACE_CATALOG.items.push({...template,id,name:'賦予祝福卷軸',type:'scroll',weight:0,
  sourceRules:{},description:'指定一把武器，成功、不變、毀損各為 1/3。成功獲得額外傷害 +3、命中 +1，每把武器限祝福一次。已經精煉過的武器也能使用，精煉值不變。毀損的武器強制卸下，無法再使用。暫不開放取得。'});
 ITEM_USE_RULES.definitions[key]={...rule,handler:'custom.WeaponBlessing',stackable:true,useType:'normal',minLevel:0,maxLevel:0,bless:1};
 function present(item,entry){
  if(item?.kind!=='weapon'||!entry.weaponBlessing)return item;
  if(entry.weaponBlessing==='damaged')return {...item,name:item.name+'(毀損)'};
  if(entry.weaponBlessing!=='blessed')return item;
  const ranged=['bow','singlebow'].includes(item.type),old=ItemProperties.attackModifiers(item,ranged);
  const sourceRules={...item.sourceRules};
  if(ranged){sourceRules.bow_hit_modifier=old.hit+1;sourceRules.bow_dmg_modifier=old.damage+3;}
  else{sourceRules.hitmodifier=old.hit+1;sourceRules.dmgmodifier=old.damage+3;}
  return {...item,name:'祝福的 '+item.name,sourceRules};
 }
 function error(entry){
  if(entry?.item?.kind!=='weapon'||entry.count!==1)return '請選擇一把武器。';
  if(entry.weaponBlessing==='damaged')return '武器已毀損，無法再使用。';
  return entry.weaponBlessing==='blessed'?'這把武器已賦予祝福，不能重複祝福。':'';
 }
 function apply(scrollUid,targetUid){
  if(window.gameFlowState!=='playing'||CharacterActions.dead)return false;
  const items=OwnedInventory.items,scroll=items.find(e=>e.uid===scrollUid),target=items.find(e=>e.uid===targetUid);
  const reason=!scroll||scroll.key!==key||scroll.slot?'找不到可用的賦予祝福卷軸。':error(target);
  if(reason){toast(reason);return false;}
  const next=OwnedInventory.snapshot,row=next.find(e=>e.uid===targetUid),used=next.find(e=>e.uid===scrollUid);
  const outcome=Math.floor(Math.random()*3);
  if(--used.count===0)next.splice(next.indexOf(used),1);
  if(outcome===0)row.weaponBlessing='blessed';
  else if(outcome===2){row.weaponBlessing='damaged';row.slot=null;}
  if(!OwnedInventory.applyChange(next))return false;
  toast(outcome===0?'賦予祝福成功：'+(target.enchant?(target.enchant>0?'+':'')+target.enchant+' ':'')+present(target.item,row).name+'，額外傷害 +3、命中 +1。':outcome===1?'賦予祝福結果：武器維持不變。':'賦予祝福失敗：'+target.item.name+' 已毀損，已卸下且無法再使用。');
  return true;
 }
 function use(uid){
  const scroll=OwnedInventory.items.find(e=>e.uid===uid);
  if(scroll?.key!==key)return null;
  if(window.gameFlowState!=='playing'||CharacterActions.dead||scroll.slot)return false;
  const items=OwnedInventory.items.filter(e=>!error(e));
  if(!items.length){toast('背包裡沒有可賦予祝福的武器。');return false;}
  cancelPointerGesture({preserveNavigation:true});
  const overlay=document.querySelector('#panel'),content=document.querySelector('#panelContent');
  overlay.classList.remove('classic-panel','reference-menu-panel','game-catalog-panel','npc-shop-panel','map-overview-panel','bookmark-panel');
  overlay.classList.add('native-dialog-panel');overlay.setAttribute('aria-label','賦予祝福');
  overlay.querySelector('#close').hidden=false;overlay.hidden=false;
  const dialog=uiElement('div','native-dialog enchant-scroll-dialog'),select=uiElement('select'),submit=uiElement('button','','確認賦予祝福');
  select.setAttribute('aria-label','選擇祝福武器');select.append(new Option('選擇武器',''));
  for(const entry of items)select.append(new Option((entry.enchant?'+'+entry.enchant+' ':'')+entry.item.name+(entry.slot?'（已穿戴）':''),entry.uid));
  submit.type='button';submit.disabled=true;select.onchange=()=>{submit.disabled=!select.value;};
  submit.onclick=()=>{if(apply(uid,select.value))overlay.hidden=true;};
  dialog.append(uiElement('p','','每次消耗 1 張卷軸。成功、不變、毀損各為 1/3。'),uiElement('p','','已經精煉過的武器也能使用，精煉值不變。成功：額外傷害 +3、命中 +1，僅能祝福一次。不變：可再次嘗試。毀損：強制卸下並永久無法使用。'),select,submit);
  content.replaceChildren(uiElement('h2','','賦予祝福'),dialog);overlay.scrollTop=0;return true;
 }
 return {id,key,present,use,apply,error};
})();
