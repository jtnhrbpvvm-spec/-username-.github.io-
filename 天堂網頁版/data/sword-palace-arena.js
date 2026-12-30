// Approved world-BOSS difficulty profiles. Never mutate the original map NPCs.
window.SwordPalaceArena=(()=>{
 const rows=[
  [148338,'劍尊・劍寧兒',110,3000000,6000,-150,145],
  [148339,'劍尊・隱風',110,3000000,5000,-150,130],
  [148340,'劍尊・皇甫破天',120,5000000,5000,-170,120],
  [148341,'劍尊・司徒薙',115,3000000,8000,-170,150],
  [148345,'劍神・劍天辰',150,10000000,8000,-180,155],
  [990943,'劍帝・軒轅無敵',180,20000000,8000,-200,160]
 ];
 const profiles=Object.freeze(Object.fromEntries(rows.map(([id,name,level,hp,mp,ac,mr])=>[id,Object.freeze({name,level,hp,mp,ac,mr})])));
 // Independently enable each boss only after its exact sprite assets and combat pass QA.
 const enabled=id=>id===990943?window.SWORD_EMPEROR_RELEASE?.enabled===true:window.SWORD_EMPEROR_RELEASE?.arenaReadyIds?.includes(id)===true;
 const entries=()=>rows.map(r=>r.slice(0,4));
 const apply=(id,base)=>{
  const p=profiles[id];
  if(!base||!p)return base;
  const {level,hp,mp,ac,mr}=p;
  return {...base,level,hp,mp,ac,mr};
 };
 return Object.freeze({profiles,entries,enabled,menu:()=>entries().filter(([id])=>enabled(id)),pending:()=>entries().filter(([id])=>!enabled(id)),apply});
})();
