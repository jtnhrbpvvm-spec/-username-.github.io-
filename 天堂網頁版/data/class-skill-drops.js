// 職業技能書全部改由打怪取得（使用者 2026-11-17：取消技能商人，職業技能都用打怪取得）。
//  職業技能＝各職業專屬技能（技能階級 11 以上：騎士、王族、黑妖、精靈魔法、龍騎士、幻術師、戰士）。
//  原版掉寶表已有掉落的保留不動；沒有任何怪物會掉的書，補到遊戲裡有出現的怪物身上：
//   挑等級在「學習等級～學習等級+20」之間、最接近的 6 種怪（不夠就取等級最高的怪），機率 1%（學習等級 30 以上 0.5%、50 以上 0.3%）。
//  RARE：使用者標記的稀有技能，機率再乘 RARE_RATE（之後依使用者標記填入書的道具編號）。
//  載入順序：kill-reward-data.js、dungeon-monster-data.js、darkelf-skills.js 之後。
(()=>{
 const {skills,books}=playerSkillData,drops=killRewardData.drops,RARE=new Set([]),RARE_RATE=.2;
 // 使用者 2026-11-17 指定的稀有技能：每隻怪的掉落機率上限（百萬分比，10000＝1%）。
 //  增幅防禦 3%、尖刺盔甲 3%、鋼鐵防護 10%、破壞盔甲 0.05%、疼痛的歡愉 0.5%
 const CAP={40165:30000,40166:30000,40251:100000,80038:500,49134:5000};
 for(const list of Object.values(drops))for(const d of list)if(CAP[d.id])d.chance=Math.min(d.chance,CAP[d.id]);
 const dropped=new Set();for(const list of Object.values(drops))for(const d of list)dropped.add(d.id);
 const mobs=new Map();for(const s of islandMonsterSpawns){const n=s.npc||islandMonsterTemplates[s.npcId];if(n?.kind==='L1Monster'&&!s.resident&&n.level>0)mobs.set(s.npcId,n.level);}
 const pool=[...mobs].sort((a,b)=>a[1]-b[1]);
 const spawnedWarriorDrops=new Set();
 for(const [npcId] of pool)for(const drop of drops[npcId]||[])if(drop.chance>0&&drop.max>0)spawnedWarriorDrops.add(drop.id);
 for(const [id,b] of Object.entries(books)){
  const sk=skills[b.skill];if(!sk||sk.circle<=10)continue;
  if(+id===980054)continue; // 千磯無雙只由四大龍掉落
  if(+id>=980055&&+id<=980058)continue; // 王族、騎士、戰士、法師的攻擊觸發 BUFF 技能書只由四大龍掉落
  const item=+id,lv=Math.min(...Object.values(b.min));
  let chance=lv>=50?3000:lv>=30?5000:10000;if(RARE.has(item))chance=Math.max(1,Math.round(chance*RARE_RATE));
  for(const list of Object.values(drops))for(const d of list)if(d.id===item&&RARE.has(item))d.chance=Math.min(d.chance,chance);
  // A warrior seal listed only on monsters absent from the world cannot be earned.
  if((b.min.戰士!==undefined?spawnedWarriorDrops:dropped).has(item))continue;
  let pick=pool.filter(([,l])=>l>=lv&&l<=lv+20).sort((a,c)=>a[1]-c[1]).slice(0,6);if(!pick.length)pick=pool.slice(-6);
  for(const [mob] of pick)(drops[mob]??=[]).push({id:item,min:1,max:1,chance});
 }
 // 輕足秘笈改由說話之島與亞丁大陸的低等狩獵怪掉落。
 const lightfootBook=980044;
 for(const npcId of [70984,81159]){
  if(drops[npcId])drops[npcId]=drops[npcId].filter(drop=>drop.id!==lightfootBook);
 }
 for(const npcId of [45019,45033,45041,45060,45065,45064,45082,45079]){
  const list=drops[npcId]??=[];
  if(!list.some(drop=>drop.id===lightfootBook))list.push({id:lightfootBook,min:1,max:1,chance:10000});
 }
 // 使用者 2026-12-31：改為攻擊被動的技能書比照破壞盔甲，不分首領與一般怪一律 0.05%。
 const HARD_BOOKS=new Set([40241,40242,49104,49109,49114,49133]);
 window.SkillBookDrops={chance:drop=>HARD_BOOKS.has(drop.id)&&drop.chance>0?500:drop.chance};
 // 千磯無雙秘笈、王族／騎士／戰士／法師的攻擊觸發 BUFF 技能書：四大龍，機率同破壞盔甲，不受週末倍率影響。
 for(const npcId of [45681,45682,45683,45684])for(const id of [980054,980055,980056,980057,980058])if(books[id])(drops[npcId]??=[]).push({id,min:1,max:1,chance:500,fixedRate:true});
})();
