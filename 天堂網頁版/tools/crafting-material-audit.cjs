// Read-only audit of the recipes actually listed by CraftingWindow.
// Run: node tools/crafting-material-audit.cjs [--json]
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=n=>fs.readFileSync(path.join(root,'data',n),'utf8');
const c={console:{log(){},warn(){},error(){}},crypto:require('node:crypto'),document:{addEventListener(){},head:{append(){}},createElement(){return {style:{},append(){},setAttribute(){}};}},panel(){},setInterval(){},setTimeout(){},clearInterval(){}};
c.window=c;vm.createContext(c);
const load=n=>vm.runInContext(read(n),c,{filename:n}),get=code=>vm.runInContext(code,c);
for(const n of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','extra-doll-items.js','daily-items.js','card-pack-data.js','blessed-item-names.js','db-active-settings.js','level10-potion-data.js','awakening.js','weapon-blessing.js','oil-parasol-rules.js','monster-pet-collars.js','transform-cards-data.js','monster-action-index.js','morph-weapon-data.js','death-knight-layer-data.js','death-knight-original-data.js','original-polymorph-extra-data.js','island-monster-data.js','removed-npcs.js','dungeon-monster-data.js','custom-monster-frames.js','extra-transform-cards-data.js','aden-castle-bosses.js','native-npc-dialog-index.js','island-npc-service-data.js','player-skill-data.js','extra-class-skills.js','darkelf-skills.js','elf-skills-6.js','kill-reward-data.js','class-skill-drops.js','removed-items.js','player-progression.js','db-game-rules.js','item-effects.js','level-quest-data.js','native-dungeon-maps.js','portable-teleport-data.js','tower-scrolls.js','christmas-event.js','diamond-shop-data.js'])load(n);
const rules=get('DBGameRules'),items=new Map(c.INTERFACE_CATALOG.items.map(x=>[x.id,x])),defs=c.ITEM_USE_RULES.definitions,removed=get('REMOVED_ITEM_IDS'),dropRemoved=get('DROP_ONLY_REMOVED_IDS');
const key=id=>{const item=items.get(+id);return item&&item.kind+':'+item.id;},itemId=k=>Number(k?.split(':')[1]);
const named=id=>items.get(+id)?.name||String(id),mapName=id=>id===0?'說話之島':id===4?'亞丁大陸':c.NATIVE_DUNGEON_MAPS[id]?.name||String(id);
const shops=get('NATIVE_NPC_DIALOGS'),templates=get('islandMonsterTemplates'),frames=get('islandMonsterFrames'),groups=get('islandMonsterGroups'),quest=get('LEVEL_QUESTS');
load('level-quest-frames.js');
const rawSpawns=get('islandMonsterSpawns'),maps=new Set([0,4,...Object.keys(c.NATIVE_DUNGEON_MAPS).map(Number)]);
const validSpawns=rawSpawns.filter(s=>maps.has(s.mapId||0)&&s.count>0&&s.npc&&frames[s.npc.gfx]&&![50027,70089].includes(+s.npcId));
const npcs=new Set(validSpawns.filter(s=>s.resident&&!s.quest).map(s=>s.npcId));
const monsters=validSpawns.filter(s=>s.npc.kind==='L1Monster'&&!s.resident&&!s.ally&&!s.bot&&!s.decoration&&!s.quest);
const seen=new Set(),unique=[];
for(const spawn of monsters){for(const s of [spawn,...(groups[spawn.group]?.members||[]).filter(([id,n])=>n>0&&templates[id]&&frames[templates[id].gfx]).map(([id])=>({...spawn,npcId:id,npc:templates[id]}))]){
 if(s.npc.kind!=='L1Monster')continue;
 const k=JSON.stringify([s.mapId,s.npcId,!!s.boss,!!s.adenPair,s.mapId===4?s.point:null]);if(seen.has(k))continue;seen.add(k);unique.push(s);
}}
// Same visibility and de-duplication as the actual crafting list.
const signatures=new Set(),recipes=[];
for(const r of rules.craftRecipes()){
 const ids=String(r.materials??'').split(',').filter(Boolean).map(Number);
 if(!items.has(r.new_item)||!ids.length||ids.some(id=>!items.has(id)))continue;
 const sig=JSON.stringify(Object.keys(r).sort().filter(k=>!['id','action','note','npcname'].includes(k)).map(k=>[k,r[k]]));
 if(signatures.has(sig))continue;signatures.add(sig);recipes.push({...r,requirements:rules.craftMaterials(r)});
}
// Obtainability is a fixed point. A box or recipe is not itself a root source.
const sources=new Map(),knownIds=new Set(),direct=new Map(),details=new Map();
const add=(id,enchant,why,rootSource=false)=>{
 const k=key(id);if(!k||!defs[k]||id===39288)return false;
 const e=Number(enchant)||0,tag=k+'@'+e;
 if(rootSource){if(!direct.has(+id))direct.set(+id,new Set());direct.get(+id).add(why);}
 if(!details.has(+id))details.set(+id,new Set());details.get(+id).add(why);
 if(sources.has(tag))return false;sources.set(tag,why);knownIds.add(+id);return true;
};
const present=id=>knownIds.has(+id);
const allowedDrop=d=>d.chance>0&&d.max>0&&!removed.has(d.id)&&!dropRemoved.has(d.id);
for(const s of unique){const mob={spawn:s,killedAt:Date.parse('2026-12-28T12:00:00+08:00')};
 for(const d of get('PlayerProgression').dropInfo(mob))if(allowedDrop(d))add(d.id,0,`${mapName(s.mapId||0)}／${s.npc.name}(${s.npcId})`,true);
 for(const d of rules.killRewards(mob))if(d.count>0)add(itemId(d.key),0,`擊殺獎勵：${s.npc.name}(${s.npcId})`,true);
}
for(const [npc,rows]of Object.entries(shops.shops))if(npcs.has(+npc)&&(shops.actions[npc]?.currency||40308)===40308)
 for(const [id,,price,, ,enchant]of rows)if(price>=0&&!enchant&&!removed.has(id))add(id,0,`NPC 販售：${templates[npc]?.name||npc}(${npc})`,true);
// AssistSystem.stoneSupplyRows uses the cheapest price across all legacy
// adena merchants and islandNpcServiceData, regardless of spawn availability.
const assistOffers=[...Object.entries(shops.shops).filter(([id])=>id!=='70089'&&(shops.actions[id]?.currency||40308)===40308).flatMap(([,rows])=>rows),...get('islandNpcServiceData.shop')];
if(assistOffers.some(([id,,price,,,enchant])=>id===40321&&price>=0&&!enchant))add(40321,0,'黑妖輔助系統：購買二級黑魔石',true);
// Starter inventory is the actual runtime kit, not obsolete DB beginner rows.
for(const role of ['王族','騎士','法師','妖精','黑妖','戰士','龍騎士','幻術師','油傘女'])for(const row of rules.starter(role,[]))add(itemId(row.key),row.enchant,`新角色：${role}`,true);
// Daily rewards are implemented independently from the legacy DB loot tables.
for(const id of [990101,49138,44104,990102,990105,40087,40074,140074,140087,40733,40308])add(id,0,'每日任務／每日簽到（須符合領取條件）',true);
for(const p of c.DIAMOND_SHOP_PRODUCTS)add(p.itemId,0,'鑽石商店（受後台上架狀態約束）',true);
if(unique.length)add(60219,0,'魔法娃娃成長藥劑：一般怪及 BOSS 擊殺獎勵',true);
// Potion drops and tower-scrolls use their own award paths rather than dropInfo().
for(const s of unique){if(s.mapId>=3301&&s.mapId<=3310)add(84000+Math.min(10,s.mapId-3300+1),0,'傲慢之塔卷軸掉落',true);
 else if(s.mapId===101||s.mapId>=110&&s.mapId<=200&&s.mapId%10===0){let n=s.mapId===101?1:(s.mapId-100)/10;add(n<10?40103+n:40113,0,'舊傲慢之塔卷軸掉落',true);}}
// Exact enchant gates are evaluated with the same public ItemEffects checks.
const upgrade=get('ItemEffects'),scrollIds=[40087,140087,240087,40074,140074,240074,49147,49148];
const hasMat=m=>[m.key,m.alternate].filter(Boolean).some(k=>m.enchant===null?present(itemId(k)):sources.has(k+'@'+m.enchant));
const randomBoxes=new Map(),fixedBoxes=rules.rows('etcitem_boxs');
for(const r of rules.rows('etcitem_box'))if(!removed.has(r.get_item_id)){const arr=randomBoxes.get(r.box_item_id)||[];arr.push(r);randomBoxes.set(r.box_item_id,arr);}
let change=true,round=0;const reachableRecipes=new Set();
while(change&&round++<100){change=false;
 // Black elf skill 100, OwnedInventory.bringStone, success rates 70/50/30/15%.
 for(let id=40320;id<40324;id++)if(present(id))change=add(id+1,0,`黑妖提煉魔石：${named(id)}（需學會技能100）`)||change;
 // Conditional quests: actual targets must be obtainable, including active quest-only spawns.
 for(const q of quest){let all=true;for(const t of q.targets){let possible=present(t.item);if(!possible){for(const id of t.mobs){const candidates=[...unique.filter(s=>s.npcId===id),...(q.spawns||[]).filter(s=>s.npcId===id&&maps.has(s.mapId)&&templates[id]&&frames[templates[id].gfx]).map(s=>({...s,npc:templates[id],quest:q.id}))];for(const s of candidates){const d=get('PlayerProgression').dropInfo({spawn:s}).find(d=>d.id===t.item&&allowedDrop(d));if((d||t.drop>0)&&!removed.has(t.item)){change=add(t.item,0,`任務限定掉落：${q.name}／${s.npc.name}`,true)||change;possible=true;}}}}if(!possible)all=false;}
  if(all)for(const [id,count]of q.reward)if(count>0)change=add(id,0,`等級任務：${q.name}（一次性）`,true)||change;
 }
 for(const [box,rs]of randomBoxes)if(present(box)&&!removed.has(box)){
  let weight=0;for(const r of rs){if(weight<rs[0].randomint&&r.random>0&&r.max_count>0)change=add(r.get_item_id,r.enchant,`寶箱：${named(box)}(${box})`)||change;weight+=r.random;}
 }
 for(const r of fixedBoxes)if(present(r.box_item_id)&&!removed.has(r.box_item_id)&&!removed.has(r.get_item_id)&&r.count>0&&r.use_type>0)change=add(r.get_item_id,r.enchant,`寶箱：${named(r.box_item_id)}(${r.box_item_id})`)||change;
 for(const box of [49095,49099,49274,49275])if(present(box)&&present(49092))change=add(rules.unlockedChest(box),0,`以龜裂之核開啟${named(box)}`)||change;
 for(const r of recipes){
  if(!r.requirements.every(hasMat))continue;
  const outputs=[];
  if(r.rnd>0){outputs.push([r.new_item,r.new_item_Enchantlvl,r.new_item_counts]);if(r.bonus_item)outputs.push([r.bonus_item,r.bonus_item_enchant,r.bonus_item_count]);}
  if(r.rnd<100&&r.residue_item)outputs.push([r.residue_item,r.residue_enchant,r.residue_count]);
  if(outputs.some(([id,,count])=>!key(id)||!defs[key(id)]||count<=0))continue;
  if(r.rnd>0)reachableRecipes.add(r.npcid+':'+r.id);
  for(const [id,e,count]of outputs)if(count>0)change=add(id,e,`製作：${r.npcname}／配方 ${r.id}`)||change;
 }
 for(const [tag]of [...sources]){const [k,e0]=tag.split('@'),e=Number(e0),item=items.get(itemId(k));if(!['weapon','armor'].includes(item?.kind))continue;
  for(const sid of scrollIds){if(!present(sid))continue;const scroll={key:key(sid)},target={item,enchant:e,key:k,count:1};if(upgrade.upgradeError(scroll,target))continue;
   const bless=defs[key(sid)]?.bless,limit=upgrade.equipmentEnchantLimit(item);
   if(bless===2){if(e>-7)change=add(item.id,e-1,`強化：${named(sid)}`)||change;}
   else if(e<Math.min(15,limit))change=add(item.id,e+1,`強化：${named(sid)}`)||change;
  }
 }
}
const materialIds=new Set(recipes.flatMap(r=>r.requirements.map(m=>itemId(m.key))));
const failed=recipes.filter(r=>!reachableRecipes.has(r.npcid+':'+r.id)).map(r=>({recipeId:r.id,npcId:r.npcid,npc:r.npcname,productId:r.new_item,product:named(r.new_item),productEnchant:r.new_item_Enchantlvl,successRate:r.rnd,missing:r.requirements.filter(m=>!hasMat(m)).map(m=>({id:itemId(m.key),name:named(itemId(m.key)),count:m.count,enchant:m.enchant,alternate:m.alternate,retired:removed.has(itemId(m.key)),dropOnlyRemoved:dropRemoved.has(itemId(m.key)),direct:[...(direct.get(itemId(m.key))||[])],possibleRecipes:recipes.filter(x=>x.new_item===itemId(m.key)).map(x=>x.id)}))}));
const nativeDrops=get('killRewardData.drops');
const blockedMaterials=[...new Set(failed.flatMap(r=>r.missing.map(m=>m.id)))].map(id=>({id,name:named(id),retired:removed.has(id),dropOnlyRemoved:dropRemoved.has(id),direct:[...(direct.get(id)||[])],recipes:recipes.filter(r=>r.new_item===id).map(r=>({recipeId:r.id,product:named(id),missing:r.requirements.filter(m=>!hasMat(m)).map(m=>({id:itemId(m.key),name:named(itemId(m.key)),enchant:m.enchant}))})),
 rawDropNpcs:Object.entries(nativeDrops).filter(([,list])=>list.some(d=>d.id===id&&d.chance>0&&d.max>0)).map(([npc])=>({npcId:+npc,name:templates[npc]?.name,spawned:unique.some(s=>s.npcId===+npc)})),
 rawMapDrops:rules.rows('droplist_map').filter(d=>d.itemid===id&&d.chance>0&&d.max>0).map(d=>({mapId:d.mapid,map:mapName(d.mapid),hasMonsters:unique.some(s=>s.mapId===d.mapid)})),
 rawShopOffers:Object.entries(shops.shops).flatMap(([npc,list])=>list.filter(row=>row[0]===id&&row[2]>=0).map(row=>({npcId:+npc,name:templates[npc]?.name,price:row[2],currency:shops.actions[npc]?.currency||40308,spawned:npcs.has(+npc),enchant:row[5]}))),
 rawBoxes:[...rules.rows('etcitem_box'),...fixedBoxes].filter(r=>r.get_item_id===id).map(r=>({boxId:r.box_item_id,box:named(r.box_item_id),reachable:present(r.box_item_id)})),
 affectedRecipes:failed.filter(r=>r.missing.some(m=>m.id===id)).length}));
const blockedUniqueProducts=[...new Set(failed.map(r=>r.productId))],allRoutesBlocked=blockedUniqueProducts.filter(id=>!recipes.some(r=>r.new_item===id&&reachableRecipes.has(r.npcid+':'+r.id)));
const retiredRecipeCount=failed.filter(r=>r.missing.some(m=>m.retired)).length;
const result={visibleRecipes:recipes.length,distinctProducts:new Set(recipes.map(r=>r.new_item)).size,distinctMaterials:materialIds.size,spawnRows:monsters.length,spawnCombinations:unique.length,maps:maps.size,activeShopNpcs:npcs.size,reachableRecipes:reachableRecipes.size,blockedRecipes:failed.length,blockedProductCount:blockedUniqueProducts.length,allRecipesBlockedProductCount:allRoutesBlocked.length,retiredRecipeCount,blockedMaterials,failed};
if(process.argv.includes('--write')){
 fs.writeFileSync(path.join(__dirname,'crafting-material-audit-report.json'),JSON.stringify(result,null,2)+'\n','utf8');
 const cell=v=>String(v??'').replace(/\|/g,'／').replace(/[\r\n]/g,' ');
 const row=(...v)=>'| '+v.map(cell).join(' | ')+' |';
 const materialStatus=m=>{
  if(m.retired)return '材料已停用';
  if(m.direct.length)return '有基本物品來源，但指定強化等條件未滿足';
  const reasons=[];
  if(m.rawDropNpcs.length&&!m.rawDropNpcs.some(n=>n.spawned))reasons.push('原掉落怪物未出現');
  if(m.rawMapDrops.length&&!m.rawMapDrops.some(n=>n.hasMonsters))reasons.push('原掉落地圖無有效怪物');
  if(m.rawShopOffers.length&&!m.rawShopOffers.some(n=>n.spawned))reasons.push('原商店 NPC 未出現');
  if(m.rawBoxes.length&&!m.rawBoxes.some(b=>b.reachable))reasons.push('上游寶箱無取得來源');
  if(m.recipes.length)reasons.push('上游配方無法完成');
  if(m.dropOnlyRemoved)reasons.push('掉落已停用');
  return reasons.join('、')||'未找到有效來源';
 };
 const lines=['# 製作材料可取得性稽核','',
  '依本機現有遊戲資料、玩家可見配方、怪物生成、有效掉落、販售、任務、寶箱、強化及製作依賴推導。未驗證線上後台庫存、GM 發放、實際地圖通行或每條配方的實機操作。舊玩家可能仍持有停用材料。','',
  '## 統計','',row('項目','數量'),row('---','---'),
  row('可見配方',result.visibleRecipes),row('不同產物',result.distinctProducts),row('不同材料',result.distinctMaterials),
  row('材料均有可追蹤來源的配方',result.reachableRecipes),row('材料取得受阻的配方',result.blockedRecipes),
  row('受影響產物',result.blockedProductCount),row('全部可見製作途徑受阻的產物',result.allRecipesBlockedProductCount),
  row('含明確停用材料的配方',result.retiredRecipeCount),row('受阻材料種類',blockedMaterials.length),'',
  '## 受阻材料','','同一材料可能影響多條配方；原因按目前本機資料判定。','',
  row('材料編號','名稱','影響配方數','目前問題'),row('---','---','---','---'),
  ...[...blockedMaterials].sort((a,b)=>b.affectedRecipes-a.affectedRecipes||a.id-b.id).map(m=>row(m.id,m.name,m.affectedRecipes,materialStatus(m))),'',
  '## 受影響的完整配方清單','',row('配方編號','NPC 編號','產物編號','產物','成功率','缺少的材料'),row('---','---','---','---','---','---'),
  ...failed.map(r=>row(r.recipeId,r.npcId,r.productId,`${r.product}${r.productEnchant?` +${r.productEnchant}`:''}`,`${r.successRate}%`,r.missing.map(m=>`${m.name} (${m.id}) ×${m.count}${m.enchant===null?'':` [強化 ${m.enchant}]`}${m.retired?' [已停用]':''}`).join('、')||'配方成功率或產物設定異常')),'',
  '本次僅稽核，未更改任何遊戲配方、掉落、物品或商店。',''];
 fs.writeFileSync(path.join(__dirname,'crafting-material-audit-report.md'),lines.join('\n'),'utf8');
}
if(process.argv.includes('--json'))console.log(JSON.stringify(result,null,2));else{console.log(JSON.stringify({...result,failed:undefined},null,2));for(const r of failed)console.log(`${r.recipeId} ${r.product}(${r.productId}) +${r.productEnchant||0}: ${r.missing.map(m=>`${m.name}(${m.id}) ×${m.count}${m.enchant?` +${m.enchant}`:''}`).join('、')||'配方成功率／成品設定異常'}`);}
