// 同一物品的 NPC／自動販賣回收價，不得高於天幣商店最低單件售價。
window.ShopEconomy=(()=>{
 const cheapest=new Map(),changes=[],skillBookResale=new Map(),beltResale=new Map(),items=new Map(INTERFACE_CATALOG.items.map(i=>[i.id,i]));
 for(const [npc,rows] of Object.entries(NATIVE_NPC_DIALOGS.shops)){
  if((NATIVE_NPC_DIALOGS.actions[npc]?.currency||40308)!==40308)continue;
  for(const [id,,price,pack,,enchant] of rows){if(enchant||!Number.isSafeInteger(price)||price<0)continue;const unit=price/Math.max(1,Number(pack)||1);if(!cheapest.has(id)||unit<cheapest.get(id))cheapest.set(id,unit);}
 }
 for(const [npc,rows] of Object.entries(NATIVE_NPC_DIALOGS.shops)){
  if((NATIVE_NPC_DIALOGS.actions[npc]?.currency||40308)!==40308)continue;
  for(const row of rows){if(row[5]||!cheapest.has(row[0]))continue;const cap=Math.floor(cheapest.get(row[0]));if(row[4]>cap){changes.push({npc:+npc,item:row[0],old:row[4],price:cap});row[4]=cap;}}
 }
 for(const [id,price] of cheapest){const item=items.get(id);if(!item)continue;const key=item.kind+':'+id,cap=Math.floor(price);if(AUTO_SELL_DATA.prices[key]>cap)AUTO_SELL_DATA.prices[key]=cap;}
 const pricedBooks=new Set(),classBookRoles=['幻術師','戰士','龍騎士'];
 for(const [npc,rows] of Object.entries(NATIVE_NPC_DIALOGS.shops)){
  if((NATIVE_NPC_DIALOGS.actions[npc]?.currency||40308)!==40308)continue;
  for(const [id,,,,price,enchant] of rows)if(!enchant&&price>0)pricedBooks.add(id);
 }
 for(const item of INTERFACE_CATALOG.items){
  const {kind,id,type}=item,key=kind+':'+id;
  if(RETIRED_GOLD_IDS.has(id)){
   delete AUTO_SELL_DATA.prices[key];
   continue;
  }
  const moonPrayer=key==='armor:600368'; // 月亮女神的祈禱：可刪除，商店收購價與腰帶相同
  if(moonPrayer&&item.sourceRules)delete item.sourceRules.cant_delete;
  if(kind==='armor'&&type==='belt'||moonPrayer){
   beltResale.set(id,6000);
   AUTO_SELL_DATA.prices[key]=6000;
   continue;
  }
  const rule=ITEM_USE_RULES.definitions[key];
  if(kind!=='etcitem'||(type!=='spellbook'&&!(rule?.useType==='book'&&rule.handler?.startsWith('skill.'))))continue;
  if((cheapest.get(id)??Infinity)<5000)continue;
  const hasPrice=AUTO_SELL_DATA.prices[key]>0||pricedBooks.has(id);
  const book=playerSkillData.books[id];
  const isClassBook=book&&classBookRoles.some(role=>Object.hasOwn(book.min,role));
  if(!hasPrice||isClassBook)skillBookResale.set(id,5000);
  if(!hasPrice)AUTO_SELL_DATA.prices[key]=5000;
 }
 return {changes,skillBookResale,beltResale,minimumBuy:id=>cheapest.get(Number(id))??null};
})();
