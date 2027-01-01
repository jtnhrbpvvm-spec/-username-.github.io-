// The six canonical Sword Palace boss NPC profiles. GM uses these same NPC IDs.
window.SwordPalaceArena=(()=>{
 const rows=[
  [148338,'劍尊・劍寧兒',110,3000000,6000,-150,145],
  [148339,'劍尊・隱風',110,3000000,5000,-150,130],
  [148340,'劍尊・皇甫破天',120,5000000,5000,-170,120],
  [148341,'劍尊・司徒薙',115,3000000,8000,-170,150],
  // 使用者 2027-01-01 暫時調成 140 級；原本劍天辰 150、劍帝 180，改回時只改這兩列的等級。
  [148345,'劍神・劍天辰',140,10000000,8000,-180,155],
  [990943,'劍帝・軒轅無敵',140,20000000,8000,-200,160]
 ];
 const profiles=Object.freeze(Object.fromEntries(rows.map(([id,name,level,hp,mp,ac,mr])=>[id,Object.freeze({name,level,hp,mp,ac,mr,bodyScale:id===148338?1:1.4})])));
 // The owner's GM selection is independent of the formal asset release.
 const verified=id=>id===990943?window.SWORD_EMPEROR_RELEASE?.enabled===true:window.SWORD_EMPEROR_RELEASE?.arenaReadyIds?.includes(id)===true;
 const enabled=id=>!!profiles[id]&&(verified(id)||window.SWORD_EMPEROR_RELEASE?.gmSelectableIds?.includes(id)===true);
 const entries=()=>rows.map(r=>r.slice(0,4));
 const apply=(id,base)=>{
  const p=profiles[id];
  if(!base||!p)return base;
  const {level,hp,mp,ac,mr,bodyScale}=p;
  const gfx=window.SWORD_PALACE_ARENA_ART?.[id]?id:base.gfx;
  return {...base,gfx,level,hp,mp,ac,mr,bodyScale};
 };
 // Register real NPC templates once, after all of their original body atlases
 // have been loaded. Do not create spawn points or open the palace map here.
 function register(templates,frames){
  const prepared=rows.map(([id,name])=>{
   const original=templates[id],p=profiles[id];
   if(!original||!frames[id]||!Array.from({length:8},(_,d)=>['idle','walk','attack','cast','hit','death'].every(a=>frames[id]['d'+d+'/'+a]?.length)).every(Boolean))
    throw Error('Sword Palace NPC body/template missing: '+id);
   const {level,hp,mp,ac,mr,bodyScale}=p;
   return [id,{...original,name:'[BOSS] '+name,gfx:id,level,hp,mp,ac,mr,bodyScale,kind:'L1Monster',
    raw:{...original.raw,npcid:id,name,nameid:name,impl:'L1Monster',gfxid:id,lvl:level,hp,mp,ac,mr,tamable:0,cant_resurrect:1}}];
  });
  for(const [id,npc]of prepared)templates[id]=npc;
  return prepared.map(([id])=>id);
 }
 return Object.freeze({profiles,entries,enabled,verified,menu:()=>entries().filter(([id])=>enabled(id)),pending:()=>entries().filter(([id])=>!enabled(id)),apply,register});
})();
