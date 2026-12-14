window.PetCollection=(()=>{
 let panel=null,refresh=null;
 const el=(tag,cls,text)=>uiElement(tag,cls,text);
 function open(){
  if(window.gameFlowState!=='playing'||panel?.open)return;
  const box=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','寵物欄');
  const heading=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉寵物欄');close.onclick=()=>box.close();
  heading.append(el('strong','','寵物欄'),close);
  const body=el('div','dc-body'),list=el('div','dc-products');
  const updateButtons=[];
  let loading=Boolean(window.TmCloud?.signedIn),shopError='',busy=false;
  const render=()=>{
   updateButtons.length=0;
   const pets=[...MonsterPetCollars.byNpc.values()].filter(pet=>Summons.registeredPet(pet.npcId));
   for(const profile of Summons.shopPets){
    const pet=MythicPets.byId.get(profile.id);
    pets.push({...pet,npcId:pet.id,shop:true});
   }
   list.replaceChildren();
   if(loading)list.append(el('p','dc-muted','讀取商城寵物中…'));
   if(shopError){
    const retry=el('button','dc-button','重新讀取商城寵物');retry.type='button';retry.onclick=load;
    list.append(el('p','dc-muted',shopError),retry);
   }
   if(!pets.length&&!loading&&!shopError)list.append(el('p','dc-empty','尚未登記寵物。使用背包裡的寵物項圈即可登記。'));
   for(const pet of pets){
    const card=el('article','dc-product'),action=el('button','dc-button');
    action.type='button';
    const updateButton=()=>{
     const profile=pet.shop?Summons.shopPets.find(row=>row.id===pet.id):null;
     const cooldown=pet.shop?MonsterPetCollars.remainingCooldown(profile):Summons.petCooldown(pet.npcId);
     const remaining=Math.ceil(cooldown/1000);
     const active=(pet.shop?Summons.activeShopPet:Summons.activeRegisteredPet)===pet.npcId;
     const reserved=pet.shop?profile?.characterId&&profile.characterId!==window.activeCharacterId:AccountCollections.reserved('pets',pet.npcId);
     const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
     const label=remaining?'冷卻中 '+time:reserved?'使用中':active?'收回':'召喚';
     action.disabled=Boolean(busy||remaining||reserved);
     if(action.textContent===label)return;
     action.textContent=label;
     action.setAttribute('aria-label',label+' '+pet.name);
    };
    updateButtons.push(updateButton);
    updateButton();
    action.onclick=async()=>{
     if(!pet.shop){if(Summons.toggleRegisteredPet(pet.npcId))render();return;}
     busy=true;updateButton();
     try{await Summons.toggleShopPet(pet.id);}
     catch(error){toast(error.message);await load();}
     finally{busy=false;if(box.open)render();}
    };
    const stats=pet.shop?MythicPets.stats(pet.id,Summons.shopPets.find(row=>row.id===pet.id)):
     MonsterPetCollars.stats(pet.npcId,TdjSystems.petProfile(pet.npcId));
    const labels=(hp,attack,hit)=>'最大 HP +'+hp+' ／ 普攻 +'+attack+' ／ 命中 +'+hit;
    card.style.gap='6px';
    card.append(MythicPets.portrait(pet.npcId,pet.name),el('h3','',pet.name+(pet.shop?'（商城）':'')),el('p','', 'Lv.'+stats.level+'　資質 '+stats.aptitude+'／100'),
     el('p','', (stats.required?'經驗 '+stats.progress+'／'+stats.required:'已達最高等級')+'　成長倍率 '+(stats.multiplier*100).toFixed(1).replace(/\.0$/,'')+'%'),
     el('p','', '最大 HP '+stats.maxHp+' ／ 普攻 '+stats.physicalAttack+' ／ 命中 '+stats.accuracy),
     el('p','dc-muted','升級累計 '+labels(stats.hp,stats.attack,stats.hit)));
    if(stats.next)card.append(el('p','dc-muted','下次升級 '+labels(...stats.next)));
    for(const line of card.querySelectorAll("p,h3"))line.style.margin="2px 0";
    card.append(action);
    list.append(card);
   }
  };
  async function load(){
   loading=true;shopError='';if(box.open)render();
   try{await Summons.loadShopPets();}
   catch(error){shopError=error.message;}
   finally{loading=false;if(box.open)render();}
  }
  body.append(list);box.append(heading,body);game.append(box);panel=box;
  refresh=render;
  const timer=setInterval(()=>{
   if(window.gameFlowState!=='playing'){box.close();return;}
   for(const update of updateButtons)update();
  },250);
  box.addEventListener('close',()=>{
   clearInterval(timer);
   box.remove();
   if(panel===box){panel=null;refresh=null;}
  },{once:true});
  render();box.showModal();
  if(loading)load();
 }
 return {open,refresh:()=>refresh?.()};
})();
