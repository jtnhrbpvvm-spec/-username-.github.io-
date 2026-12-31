const PlayerGrowth = (() => {
  function roll(id,level,channel,size){
    let hash=2166136261;
    for(const char of id+'/'+level+'/'+channel)hash=Math.imul(hash^char.charCodeAt(0),16777619);
    hash=(Math.imul(hash>>>0,1664525)+1013904223)>>>0;
    return Math.floor(hash/4294967296*size);
  }
  const statNames={str:'力量',dex:'敏捷',con:'體質',int:'智力',wis:'精神',cha:'魅力'};
  // 自行分配的屬性點最高到 35（不計萬能藥），萬能藥可再疊加到 45。須與伺服器 tm_character_vital_rules 一致。
  const elixirLimit=10,allocationLimit=35,statLimit=45;
  function elixirs(value,level){
    if(!Array.isArray(value))return [];
    return value.filter(point=>point&&Object.hasOwn(statNames,point.key)&&Number.isInteger(point.level)&&point.level>=5&&point.level<=level)
      .slice(0,elixirLimit).map(({key,level})=>({key,level}));
  }
  const earned=level=>Math.max(0,level-50);
  function allocations(value,level,base){
    if(!Array.isArray(value))return [];
    const valid=value.filter(point=>point&&Object.hasOwn(statNames,point.key)&&Number.isInteger(point.level)&&point.level>=50&&point.level<=level);
    const result=[],attributes={...base};
    for(const {key,level:allocatedLevel} of valid.sort((a,b)=>a.level-b.level)){
      // 舊版多給的一點延到有合法點數的等級，保留仍可成立的分配。
      const effectiveLevel=Math.max(allocatedLevel,51+result.length);
      if(effectiveLevel>level||attributes[key]>=allocationLimit)continue;
      result.push({key,level:effectiveLevel});
      attributes[key]++;
    }
    return result;
  }
  function attributesWithPoints(base,points){
    const result={...base};
    for(const {key} of points)result[key]++;
    return result;
  }
  function available(){
    return earned(window.activeCharacterLevel||1)-(window.activeStatAllocations?.length||0);
  }
  // 創角值加自行分配的點數，不含萬能藥
  const manualStat=key=>attributesWithPoints(window.initialPlayerAttributes||{},window.activeStatAllocations||[])[key];
  const canAllocate=key=>manualStat(key)<allocationLimit;
  function allocate(key){
    if(window.gameFlowState!=='playing'||!window.activeCharacterId||!Object.hasOwn(statNames,key)||available()<1||!canAllocate(key))return false;
    const previous=window.activeStatAllocations,attributes=window.playerAttributes;
    window.activeStatAllocations=[...previous,{key,level:window.activeCharacterLevel}];
    window.playerAttributes={...attributes,[key]:attributes[key]+1};
    if(!GameEntry.saveActive()){
      window.activeStatAllocations=previous;
      window.playerAttributes=attributes;
      return false;
    }
    return true;
  }
  function grow(record,role,base,id,target,points=[],random=roll){
    const config=playerGrowthData[role],next={...record};
    if(!config)return next;
    const attributes={...base};
    let pointIndex=0;
    for(let level=next.level+1;level<=target;level++){
      while(pointIndex<points.length&&points[pointIndex].level<level){
        const {key}=points[pointIndex++];
        attributes[key]++;
      }
      const con=attributes.con||0,wis=Math.max(0,Math.min(45,attributes.wis||0));
      const hpGain=Math.max(0,con-15)+config.hpBase+random(id,level,'hp',2);
      const [min,max]=config.mp[wis];
      const mpGain=min+random(id,level,'mp',max-min+1);
      next.maxHp=Math.min(config.hpCap,next.maxHp+hpGain);
      next.maxMp=Math.min(config.mpCap,next.maxMp+mpGain);
      next.level=level;
    }
    return next;
  }
  function fromCharacter(character,base,target){
    const saved=character.vitalGrowth;
    const valid=saved&&Number.isInteger(saved.level)&&saved.level>=1&&saved.level<=target&&Number.isInteger(saved.maxHp)&&Number.isInteger(saved.maxMp);
    let initial=valid?{...saved}:{level:1,maxHp:base.hp,maxMp:base.mp};delete initial.repairedHp;delete initial.repairedMp;
    const elixirPoints=elixirs(character.elixirStats,target);
    const points=[...allocations(character.statAllocations,target,character.stats),...elixirPoints].sort((a,b)=>a.level-b.level);
    if(valid){
      const start={level:1,maxHp:base.hp,maxMp:base.mp};
      const growToSaved=random=>grow(start,character.role,character.stats,character.id,saved.level,points,random);
      const minimum=growToSaved(()=>0),maximum=growToSaved((id,level,channel,size)=>size-1);
      const repairHp=saved.maxHp<minimum.maxHp||saved.maxHp>maximum.maxHp;
      const repairMp=saved.maxMp<minimum.maxMp||saved.maxMp>maximum.maxMp;
      if(repairHp||repairMp){
        const expected=growToSaved(roll);
        if(repairHp){initial.maxHp=expected.maxHp;initial.repairedHp=true;}
        if(repairMp){initial.maxMp=expected.maxMp;initial.repairedMp=true;}
      }
    }
    return grow(initial,character.role,character.stats,character.id,target,points);
  }
  // 回憶蠟燭重新配點（memory-reset.js）：檢查點數剛好用完，再排成存檔格式。體質、精神先計入成長，結果與配點順序無關。
  const planOrder=['con','wis','str','dex','int','cha'];
  function plan(levelCounts,elixirCounts){
    const level=window.activeCharacterLevel||1,used=(window.activeElixirStats||[]).map(point=>point.level).sort((a,b)=>a-b);
    const list=counts=>planOrder.flatMap(key=>Array(counts[key]).fill(key)),valid=n=>Number.isInteger(n)&&n>=0;
    if(!planOrder.every(key=>valid(levelCounts[key])&&valid(elixirCounts[key])&&(!levelCounts[key]||window.initialPlayerAttributes[key]+levelCounts[key]<=allocationLimit)))return null;
    const allocated=list(levelCounts),elixir=list(elixirCounts);
    if(allocated.length!==earned(level)||elixir.length!==used.length)return null;
    return {statAllocations:allocated.map((key,index)=>({key,level:51+index})),elixirStats:elixir.map((key,index)=>({key,level:used[index]}))};
  }
  function rebuild({statAllocations,elixirStats}){
    const stats=window.initialPlayerAttributes;
    const {level,maxHp,maxMp}=fromCharacter({id:window.activeCharacterId,role:job,stats,statAllocations,elixirStats,vitalGrowth:window.activeVitalGrowth},CreationRules.vitals(job,stats),window.activeCharacterLevel);
    return {level,maxHp,maxMp};
  }
  function advance(target){
    const old=window.activeVitalGrowth||{level:1,maxHp,maxMp};
    const next=grow(old,job,window.playerAttributes||{},window.activeCharacterId,target);
    const hpGear=maxHp-old.maxHp,mpGear=maxMp-old.maxMp;
    if(hp>0)hp+=next.maxHp-old.maxHp;
    mp+=next.maxMp-old.maxMp;
    maxHp=next.maxHp+hpGear;maxMp=next.maxMp+mpGear;
    window.activeVitalGrowth=next;
  }
  return {fromCharacter,advance,allocations,elixirs,elixirLimit,allocationLimit,statLimit,canAllocate,attributesWithPoints,available,earned,plan,rebuild,allocate,statNames};
})();
window.PlayerGrowth=PlayerGrowth;
