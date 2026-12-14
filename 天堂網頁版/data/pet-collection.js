window.PetCollection=(()=>{
 let panel=null;
 const el=(tag,cls,text)=>uiElement(tag,cls,text);
 function open(){
  if(window.gameFlowState!=='playing'||panel?.open)return;
  const box=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','寵物欄');
  const heading=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉寵物欄');close.onclick=()=>box.close();
  heading.append(el('strong','','寵物欄'),close);
  const body=el('div','dc-body'),list=el('div','dc-products');
  const render=()=>{
   const pets=[...MonsterPetCollars.byNpc.values()].filter(pet=>Summons.registeredPet(pet.npcId));
   list.replaceChildren();
   if(!pets.length){list.append(el('p','dc-empty','尚未登記寵物。使用背包裡的寵物項圈即可登記。'));return;}
   for(const pet of pets){
    const active=Summons.activeRegisteredPet===pet.npcId;
    const reserved=AccountCollections.reserved('pets',pet.npcId);
    const card=el('article','dc-product'),action=el('button','dc-button',reserved?'使用中':active?'收回':'召喚');
    action.type='button';action.disabled=reserved;
    action.setAttribute('aria-label',action.textContent+' '+pet.name);
    action.onclick=()=>{if(Summons.toggleRegisteredPet(pet.npcId))render();};
    card.append(el('h3','',pet.name),action);
    list.append(card);
   }
  };
  body.append(list);box.append(heading,body);game.append(box);panel=box;
  box.addEventListener('close',()=>{box.remove();if(panel===box)panel=null;},{once:true});
  render();box.showModal();
 }
 return {open};
})();
