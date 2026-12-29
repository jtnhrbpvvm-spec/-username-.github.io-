const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
test('護身符共用三格，向左補齊，拒絕不同強化值的同款護身符，未開放道具仍不能穿',()=>{
 const bell={kind:'armor',id:21230,name:'耶誕鈴鐺',type:'talisman3',ac:0,allowed:['騎士'],bonuses:{},sourceRules:{safenchant:-1,dmg_modifier:5,add_sp:4}},other={...bell,id:340009,type:'talisman',name:'六芒星魔法符H'},rune={...bell,id:9,type:'runeword_middle'};
 const moon={...bell,id:600368,name:'月亮女神的祈禱',bonuses:{hp:30,mp:30},sourceRules:{safenchant:-1,dmg_modifier:2,bow_dmg_modifier:2,add_sp:1}};
 const items=[bell,moon,other,rune],toasts=[];
 const c={DBGameRules:{automaticSkills:()=>[],syncVitals(){}},CreationRules:{canEquip:()=>true},PlayerProgression:{experienceCurveVersion:2,maxExperience:9},OilParasolRules:{weaponKey:'x'},INTERFACE_CATALOG:{items},ITEM_USE_RULES:{maxSizeExclusive:201,warehouseCapacity:300,handlers:{},definitions:Object.fromEntries(items.map(i=>['armor:'+i.id,{handler:'0',stackable:false,minLevel:0,maxLevel:0,bless:1}]))},
  CharacterActions:{reset(){},setWeapon(){},available:{weapons:[]},weapon:'unarmed'},document:{querySelector:()=>({}),querySelectorAll:()=>[]},toast:t=>toasts.push(t),characterMovementBlocked:()=>false,movementAnimating:()=>false,movementTime:()=>0,
  gameFlowState:'playing',activeCharacterId:'a',activeCharacterLevel:50,job:'騎士',hp:1,mp:1,maxHp:1,maxMp:1,worldX:0,worldY:0,stats(){},addEventListener(){},setTimeout(){},setInterval(){},GameEntry:{saveActive:()=>true}};
 c.window=c;vm.createContext(c);vm.runInContext(read('../data/owned-inventory.js'),c);const O=c.OwnedInventory;
 assert.equal(O.slotFor(bell),'talisman');assert.equal(O.slotFor(moon),'talisman');assert.equal(O.slotFor(other),null);assert.equal(O.slotFor(rune),null);
 const row=(uid,id,slot=null)=>({uid,key:'armor:'+id,count:1,slot});
 for(const slot of ['talisman','talisman2','talisman3']){
  assert.equal(O.validate([row('a',21230,slot)],'騎士',50),null);
  assert.equal(O.validate([row('m',600368,slot)],'騎士',50),null);
 }
 for(const bad of [[row('a',21230,'necklace')],[row('a',340009,'talisman')],[row('a',21230,'talisman3'),row('b',600368,'talisman3')],[row('a',21230,'talisman'),{...row('b',21230,'talisman2'),enchant:9}]])assert.ok(O.validate(bad,'騎士',50));
 // 舊存檔最右格的 +9 鈴鐺自動左移，強化維持。
 O.activate([{...row('a',21230,'talisman3'),enchant:9},row('b',21230),row('c',340009),row('m',600368)]);
 assert.equal(O.snapshot[0].slot,'talisman');assert.equal(O.snapshot[0].enchant,9);
 assert.equal(O.equip('b'),false);assert.match(toasts.at(-1),/相同護身符/);assert.equal(O.equip('c'),false);
 assert.ok(O.equip('m'));assert.deepEqual(plain(O.snapshot).map(r=>[r.uid,r.slot,r.socketCount]),[['a','talisman',undefined],['b',null,undefined],['c',null,undefined],['m','talisman2',undefined]]);
 assert.ok(O.unequip('a'));assert.equal(O.snapshot.find(r=>r.uid==='m').slot,'talisman');
 assert.ok(O.equip('b'));assert.equal(O.snapshot.find(r=>r.uid==='b').slot,'talisman2');
 assert.ok(O.unequip('m'));assert.equal(O.snapshot.find(r=>r.uid==='b').slot,'talisman');
 // 原本背包順序和穿戴順序不同，仍按原欄位左右順序補齊。
 O.activate([row('b',21230,'talisman3'),row('m',600368,'talisman2')]);
 assert.deepEqual(plain(O.snapshot).map(r=>[r.uid,r.slot]),[['b','talisman2'],['m','talisman']]);
 // 直接套入存檔也不能繞過重複檢查。
 assert.equal(O.applyChange([row('a',21230,'talisman'),row('b',21230,'talisman2')]),false);
 assert.equal(O.applyChange([row('a',21230,'talisman'),row('m',600368,'talisman')]),false);
 assert.equal(O.snapshot.length,2);
});
test('SQL：戴護身符可登錄傭兵，可重複執行；重複欄位仍拒絕',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite(),src=read('supabase/tianmo-account-trade-safety.sql'),patch=read('supabase/tianmo-talisman-slots.sql');
 const from=src.indexOf('create or replace function public.tm_merc_equipment_snapshot'),made=src.slice(from,src.indexOf('end; $$;',from)+8),old=made.replace(/  -- TM_SHARED_TALISMAN:[^\n]*\n[^]*?then return null; end if;\r?\n/,'').replace("'talisman','talisman2','talisman3',",'');assert.notEqual(old,made);
 const snap=rows=>db.query('select tm_merc_equipment_snapshot($1,true) r',[JSON.stringify(rows)]).then(x=>x.rows[0].r),worn=['weapon','ring4','talisman3'].map((slot,i)=>({uid:String(i),key:slot==='weapon'?'weapon:1':slot==='ring4'?'armor:20031':'armor:21230',count:1,slot}));
 try{
  await assert.rejects(db.exec(patch),/trade-safety/);await db.exec('rollback');
  await db.exec(old);assert.equal(await snap(worn),null);
  await db.exec(patch);await db.exec(patch);assert.deepEqual((await snap(worn)).map(e=>e.slot),['ring4','talisman3','weapon']);
  assert.equal(await snap([worn[2],worn[2]]),null);assert.equal(await snap([{...worn[2],slot:'talisman4'}]),null);
  await db.exec(made);await db.exec(patch);assert.equal((await snap(worn)).length,3);
 }finally{await db.close()}
});
test('SQL 共用護身符欄位：同角色重複道具或重複欄位拒絕，其他角色可各自裝備',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite(),src=read('supabase/tianmo-account-trade-safety.sql');
 const from=src.indexOf('create or replace function public.tm_merc_equipment_snapshot'),made=src.slice(from,src.indexOf('end; $$;',from)+8);
 const old=made.replace(/  -- TM_SHARED_TALISMAN:[^\n]*\n[^]*?then return null; end if;\r?\n/,'');
 const patch=read('supabase/tianmo-talisman-shared-slots.sql');
 const u='00000000-0000-0000-0000-000000000001';
 const row=(uid,id,slot,enchant=0)=>({uid,key:'armor:'+id,count:1,slot,enchant});
 const one=row('1',21230,'talisman3',9),two=row('2',600368,'talisman');
 const valid=[one,two],duplicate=[one,row('2',21230,'talisman',0)],duplicateSlot=[one,row('2',600368,'talisman3')];
 const save=(a,b=[])=>db.query('insert into tm_beta_account_assets values($1,$2) on conflict(user_id) do update set snapshot=excluded.snapshot',[u,JSON.stringify({characters:{a:{inventory:a},b:{inventory:b}}})]);
 const snap=rows=>db.query('select tm_merc_equipment_snapshot($1,true) r',[JSON.stringify(rows)]).then(x=>x.rows[0].r);
 try{
  await db.exec('create role anon;create role authenticated;create table tm_beta_account_assets(user_id uuid primary key,snapshot jsonb)');
  await db.exec(old);await save([one]);await db.exec(patch);await db.exec(patch);
  await save(valid,[row('3',21230,'talisman')]);
  for(const bad of [duplicate,duplicateSlot,[row('4',340009,'talisman')],[row('5',600368,'necklace')]]){
   await assert.rejects(save(bad),/TM_TALISMAN_SLOTS/);assert.equal(await snap(bad),null);
  }
  assert.deepEqual((await snap(valid)).map(e=>e.slot),['talisman','talisman3']);
  assert.deepEqual((await db.query("select snapshot#>'{characters,a,inventory}' r from tm_beta_account_assets")).rows[0].r,valid);
  await db.exec(made);await db.exec(patch);assert.equal(await snap(duplicate),null);
 }finally{await db.close()}
});
