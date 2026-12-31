-- Apply after tianmo-checkpoint.sql and tianmo-gm.sql.
begin;

-- Constants copied from class-creation-data.js, player-growth-data.js and kill-reward-data.js.
create or replace function public.tm_base_growth_rules(p_role text)
returns jsonb language sql immutable set search_path='' as $$
 select '{"騎士":{"hpBase":21,"hpCap":32767,"mpCap":1000,"mp":[[0,2],[0,2],[0,2],[0,2],[0,2],[0,2],[0,2],[0,2],[0,2],[0,2],[1,2],[1,2],[1,2],[1,2],[1,2],[2,3],[2,3],[2,3],[2,4],[2,4],[2,4],[2,4],[2,4],[2,4],[2,5],[3,5],[3,5],[3,6],[3,6],[3,6],[4,6],[4,6],[4,6],[4,7],[4,7],[4,7],[4,8],[4,8],[4,8],[4,8],[5,8],[5,8],[5,9],[5,9],[5,9],[6,10]],"hp":16,"initialMp":[1,1,1,1,1,1,1,1,1,1,1,1,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"min":{"str":16,"dex":12,"con":14,"wis":9,"cha":12,"int":8},"points":4},"法師":{"hpBase":7,"hpCap":32767,"mpCap":2000,"mp":[[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[6,10],[8,12],[8,12],[8,12],[8,14],[8,14],[10,14],[10,16],[10,16],[10,16],[10,18],[12,18],[12,18],[12,20],[12,20],[12,20],[14,22],[14,22],[14,22],[14,24],[14,24],[16,24],[16,26],[16,26],[16,26],[16,28],[18,28],[18,28],[18,30],[18,30],[18,30],[20,32]],"hp":12,"initialMp":[6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,8,8,8,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6],"min":{"str":8,"dex":7,"con":12,"wis":12,"cha":8,"int":12},"points":16},"王族":{"hpBase":12,"hpCap":32767,"mpCap":1000,"mp":[[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,5],[3,5],[3,5],[4,6],[4,6],[4,6],[4,7],[4,7],[5,7],[5,8],[5,8],[5,8],[5,9],[6,9],[6,9],[6,10],[6,10],[6,10],[7,11],[7,11],[7,11],[7,12],[7,12],[8,12],[8,13],[8,13],[8,13],[8,14],[9,14],[9,14],[9,15],[9,15],[9,15],[10,16]],"hp":14,"initialMp":[2,2,2,2,2,2,2,2,2,2,2,2,3,3,3,3,4,4,4,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],"min":{"str":13,"dex":10,"con":10,"wis":11,"cha":13,"int":10},"points":8},"妖精":{"hpBase":10,"hpCap":32767,"mpCap":2000,"mp":[[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[5,8],[5,8],[5,8],[5,10],[5,10],[7,10],[7,11],[7,11],[7,11],[7,13],[8,13],[8,13],[8,14],[8,14],[8,14],[10,16],[10,16],[10,16],[10,17],[10,17],[11,17],[11,19],[11,19],[11,19],[11,20],[13,20],[13,20],[13,22],[13,22],[13,22],[14,23]],"hp":15,"initialMp":[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,6,6,6,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4],"min":{"str":11,"dex":12,"con":12,"wis":12,"cha":9,"int":12},"points":7},"黑妖":{"hpBase":11,"hpCap":32767,"mpCap":2000,"mp":[[0,1],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,7],[4,7],[4,7],[5,8],[5,8],[5,8],[5,10],[5,10],[7,10],[7,11],[7,11],[7,11],[7,13],[8,13],[8,13],[8,14],[8,14],[8,14],[10,16],[10,16],[10,16],[10,17],[10,17],[11,17],[11,19],[11,19],[11,19],[11,20],[13,20],[13,20],[13,22],[13,22],[13,22],[14,23]],"hp":12,"initialMp":[3,3,3,3,3,3,3,3,3,3,3,3,4,4,4,4,6,6,6,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],"min":{"str":12,"dex":15,"con":8,"wis":10,"cha":9,"int":11},"points":10},"龍騎士":{"hpBase":15,"hpCap":32767,"mpCap":1000,"mp":[[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[3,4],[3,4],[3,4],[3,5],[3,5],[3,5],[3,5],[3,5],[3,5],[3,6],[4,6],[4,6],[4,7],[4,7],[4,7],[5,8],[5,8],[5,8],[5,8],[5,8],[5,8],[5,9],[5,9],[5,9],[5,10],[6,10],[6,10],[6,10],[6,10],[6,10],[7,11]],"hp":16,"initialMp":[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,6,6,6,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4],"min":{"str":13,"dex":11,"con":14,"wis":12,"cha":8,"int":11},"points":6},"幻術師":{"hpBase":9,"hpCap":32767,"mpCap":2000,"mp":[[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[4,7],[6,9],[6,9],[6,9],[6,11],[6,11],[7,11],[7,12],[7,12],[7,12],[7,14],[9,14],[9,14],[9,16],[9,16],[9,16],[11,18],[11,18],[11,18],[11,19],[11,19],[12,19],[12,21],[12,21],[12,21],[12,23],[14,23],[14,23],[14,24],[14,24],[14,24],[16,26]],"hp":14,"initialMp":[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,6,6,6,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4],"min":{"str":11,"dex":10,"con":12,"wis":12,"cha":8,"int":12},"points":10},"戰士":{"hpBase":21,"hpCap":32767,"mpCap":2000,"mp":[[0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,1],[0,2],[1,2],[1,2],[1,2],[1,2],[1,2],[2,3],[2,3],[2,3],[2,4],[2,4],[2,4],[2,4],[2,4],[2,4],[2,5],[3,5],[3,5],[3,6],[3,6],[3,6],[4,6],[4,6],[4,6],[4,7],[4,7],[4,7],[4,8],[4,8],[4,8],[4,8],[5,8],[5,8],[5,9],[5,9],[5,9],[6,10]],"hp":16,"initialMp":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],"min":{"str":16,"dex":13,"con":16,"wis":7,"cha":9,"int":10},"points":4},"油傘女":{"hpBase":10,"hpCap":32767,"mpCap":900,"mp":[[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[2,3],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[3,4],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[4,5],[5,6],[5,6],[5,6],[5,6],[5,6],[5,6],[5,6],[5,6],[6,7],[6,7],[6,7],[6,7]],"hp":14,"initialMp":[5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5,5],"min":{"str":11,"dex":17,"con":12,"wis":10,"cha":7,"int":8},"points":10}}'::jsonb -> p_role;
$$;
create or replace function public.tm_level_for_experience(p_xp bigint)
returns integer language sql immutable set search_path='' as $$
 select count(*)::integer from unnest(array[0,125,300,500,750,1296,2401,4096,6581,10000,14661,20756,28581,38436,50645,65556,83541,104996,130341,160020,194501,234276,279861,331792,390641,456992,531457,614672,707297,810016,923537,1048592,1185937,1336352,1500641,1679632,1874177,2085152,2313457,2560016,2825777,3111713,3418818,3748113,4100642,4830002,6338418,9833681,19745870,64810962,109876054,154941146,200006238,245071330,290136422,335201514,380266606,425331698,470396790,515461882,580526974,645592066,710657158,775722250,840787342,905852434,970917526,1035982618,1101047710,1166112802,2021177894,2876242986,3731308078,4586373170,5441438262,6296503354,7151568446,8006633538,8861698630,9716763722,10921828814,12126893906,13331958998,14537024090,15742089182,16947154274,18152219366,19357284458,20562349550,21767414642,24255479734,26743544826,29231609918,31719675010,34207740102,36695805194,39183870286,41671935378,44160000470,46648065562,49136130654]::bigint[]) xp where xp<=p_xp;
$$;

-- Same deterministic roll as PlayerGrowth.roll. JS charCodeAt(0) uses the high surrogate.
create or replace function public.tm_growth_roll(p_seed text,p_size integer)
returns integer language plpgsql immutable set search_path='' as $$
declare h bigint:=2166136261; cp integer; c text;
begin
 foreach c in array string_to_array(p_seed,null) loop
  cp:=ascii(c);
  if cp>65535 then
   h:=((h # (55296+((cp-65536)>>10)))*16777619)&4294967295;
  else
   h:=((h # cp)*16777619)&4294967295;
  end if;
 end loop;
 h:=(h*1664525+1013904223)&4294967295;
 return (h*p_size/4294967296)::integer;
end; $$;

create or replace function public.tm_character_base_vitals(p_character jsonb,p_xp bigint,p_state jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
 keys text[]:=array['str','dex','con','wis','cha','int'];
 config jsonb:=public.tm_base_growth_rules(p_character->>'role');
 base jsonb:=p_character->'stats';
 attrs jsonb:=base;
 growth_attrs jsonb:=base;
 saved jsonb:=p_state->'vitalGrowth';
 point jsonb;
 allocations jsonb:='[]';
 elixirs jsonb:='[]';
 points jsonb;
 k text;
 point_level integer;
 char_level integer:=public.tm_level_for_experience(p_xp);
 growth_level integer:=char_level;
 hp_cap integer:=(config->>'hpCap')::int;
 mp_cap integer:=(config->>'mpCap')::int;
 hp_value integer:=(config->>'hp')::int;
 mp_value integer:=(config->'initialMp'->>((base->>'wis')::int))::int;
 hp_low integer:=hp_value;
 hp_high integer:=hp_value;
 mp_low integer:=mp_value;
 mp_high integer:=mp_value;
 hp_gain integer; mp_min integer; mp_max integer; wis integer; lv integer;
 seed text:=p_character->>'id';
begin
 if config is null or jsonb_typeof(base) is distinct from 'object' or char_level<1 then return null; end if;
 foreach k in array keys loop
  if jsonb_typeof(base->k) is distinct from 'number' or (base->>k)!~'^[0-9]{1,2}$' then return null; end if;
 end loop;
 if not ((select bool_and((base->>key)::int between 7 and 20) from unnest(keys) key)
  or (select bool_and((base->>key)::int between (config->'min'->>key)::int and
   (config->'min'->>key)::int+(config->>'points')::int) from unnest(keys) key)) then return null; end if;
 if (select sum((base->>key)::int) from unnest(keys) key)<>75 then return null; end if;
 for point in select value from jsonb_array_elements(coalesce(p_state->'elixirStats','[]')) loop
  k:=point->>'key';
  if jsonb_array_length(elixirs)>=10 then exit; end if;
  if k is null or not(k=any(keys)) or jsonb_typeof(point->'level') is distinct from 'number'
   or (point->>'level')!~'^[0-9]{1,3}$' then continue; end if;
  point_level:=(point->>'level')::int;
  if point_level not between 5 and char_level then continue; end if;
  attrs:=jsonb_set(attrs,array[k],to_jsonb((attrs->>k)::int+1));
  elixirs:=elixirs||jsonb_build_array(jsonb_build_object('key',k,'level',point_level));
 end loop;
 for point in select value from jsonb_array_elements(coalesce(p_state->'statAllocations','[]')) with ordinality as a(value,n)
  order by case when value->>'level'~'^[0-9]{1,3}$' then (value->>'level')::int end,n loop
  k:=point->>'key';
  if k is null or not(k=any(keys)) or jsonb_typeof(point->'level') is distinct from 'number'
   or (point->>'level')!~'^[0-9]{1,3}$' then continue; end if;
  point_level:=(point->>'level')::int;
  if point_level not between 50 and char_level then continue; end if;
  point_level:=greatest(point_level,51+jsonb_array_length(allocations));
  if point_level>char_level or (attrs->>k)::int-(select count(*) from jsonb_array_elements(elixirs) e where e->>'key'=k)>=35 then continue; end if;
  attrs:=jsonb_set(attrs,array[k],to_jsonb((attrs->>k)::int+1));
  allocations:=allocations||jsonb_build_array(jsonb_build_object('key',k,'level',point_level));
 end loop;
 if jsonb_typeof(saved)='object' and saved->>'level'~'^[0-9]{1,3}$' and (saved->>'level')::int between 1 and char_level then
  growth_level:=(saved->>'level')::int;
 end if;
 points:=allocations||elixirs;
 for lv in 1..char_level loop
  if lv>1 then
   for point in select value from jsonb_array_elements(points) where (value->>'level')::int=lv-1 loop
    k:=point->>'key';
    growth_attrs:=jsonb_set(growth_attrs,array[k],to_jsonb((growth_attrs->>k)::int+1));
   end loop;
   wis:=least(45,greatest(0,(growth_attrs->>'wis')::int));
   hp_gain:=greatest(0,(growth_attrs->>'con')::int-15)+(config->>'hpBase')::int;
   mp_min:=(config->'mp'->wis->>0)::int;
   mp_max:=(config->'mp'->wis->>1)::int;
   hp_value:=least(hp_cap,hp_value+hp_gain+public.tm_growth_roll(seed||'/'||lv||'/hp',2));
   mp_value:=least(mp_cap,mp_value+mp_min+public.tm_growth_roll(seed||'/'||lv||'/mp',mp_max-mp_min+1));
   hp_low:=least(hp_cap,hp_low+hp_gain);
   hp_high:=least(hp_cap,hp_high+hp_gain+1);
   mp_low:=least(mp_cap,mp_low+mp_min);
   mp_high:=least(mp_cap,mp_high+mp_max);
  end if;
  -- Preserve legitimate legacy rolls; repair values outside the role's possible range.
  if lv=growth_level and (saved->>'level')=lv::text then
   if jsonb_typeof(saved->'maxHp')='number' and saved->>'maxHp'~'^[0-9]{1,5}$'
    and (saved->>'maxHp')::int between hp_low and hp_high then hp_value:=(saved->>'maxHp')::int; end if;
   if jsonb_typeof(saved->'maxMp')='number' and saved->>'maxMp'~'^[0-9]{1,5}$'
    and (saved->>'maxMp')::int between mp_low and mp_high then mp_value:=(saved->>'maxMp')::int; end if;
  end if;
 end loop;
 return jsonb_build_object('attributes',attrs,'statAllocations',allocations,'elixirStats',elixirs,
  'vitalGrowth',jsonb_build_object('level',char_level,'maxHp',hp_value,'maxMp',mp_value));
end; $$;

create or replace function public.tm_sync_character_checkpoint(
 p_character_id text,p_experience bigint,p_revision bigint,p_checkpoint jsonb
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 progress public.tm_character_progress%rowtype;
 next_experience bigint;
 next_checkpoint jsonb;
 stale boolean;
 character_data jsonb;
 validated jsonb;
 corrected boolean:=false;
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_experience is null or p_experience not between 0 and 49136130653 or p_revision<0
  then raise exception 'TM_FORMAT'; end if;
 if p_checkpoint is not null then
  if jsonb_typeof(p_checkpoint) is distinct from 'object' or pg_column_size(p_checkpoint)>8192
   or not (p_checkpoint ?& array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats'])
   or p_checkpoint-array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats'] <> '{}'::jsonb
   or exists(
    select 1 from unnest(array['mapId','x','y','hp','mp','maxHp','maxMp']) as field
    where jsonb_typeof(p_checkpoint->field) is distinct from 'number'
      or (p_checkpoint->>field) !~ '^[0-9]{1,7}$'
   )
   or jsonb_typeof(p_checkpoint->'vitalGrowth') not in ('object','null')
   or jsonb_typeof(p_checkpoint->'statAllocations') is distinct from 'array'
   or jsonb_typeof(p_checkpoint->'elixirStats') is distinct from 'array'
   then raise exception 'TM_FORMAT'; end if;
  if (p_checkpoint->>'hp')::integer>(p_checkpoint->>'maxHp')::integer
   or (p_checkpoint->>'mp')::integer>(p_checkpoint->>'maxMp')::integer
   then raise exception 'TM_FORMAT'; end if;
 end if;
 select slot into character_data from public.tm_player_rosters r
 cross join lateral jsonb_array_elements(r.characters) slot
 where r.user_id=actor and slot->>'id'=p_character_id for share of r;
 if not found then raise exception 'TM_CHARACTER'; end if;

 insert into public.tm_character_progress(user_id,character_id) values(actor,p_character_id) on conflict do nothing;
 select * into progress from public.tm_character_progress where user_id=actor and character_id=p_character_id for update;
 stale:=p_revision is not null and p_revision<>progress.revision and (p_experience<>progress.experience or (p_checkpoint is not null and p_checkpoint is distinct from progress.checkpoint));
 if not stale then
  -- 首次匯入取較高經驗；版本一致時也保存遊戲本身的死亡扣經驗。
  next_experience:=case when p_revision is null then greatest(p_experience,progress.experience) else p_experience end;
  next_checkpoint:=case when p_revision is null then coalesce(progress.checkpoint,p_checkpoint) else coalesce(p_checkpoint,progress.checkpoint) end;
  if p_checkpoint is not null and (p_revision is not null or progress.checkpoint is null) then
   validated:=public.tm_character_base_vitals(character_data,next_experience,
    jsonb_set(next_checkpoint,'{vitalGrowth}',coalesce(progress.checkpoint->'vitalGrowth','null'::jsonb)));
   if validated is null then raise exception 'TM_FORMAT'; end if;
   next_checkpoint:=next_checkpoint||(validated-'attributes');
   corrected:=next_checkpoint is distinct from p_checkpoint;
  end if;
  if next_experience<>progress.experience or next_checkpoint is distinct from progress.checkpoint then
   update public.tm_character_progress set experience=next_experience,checkpoint=next_checkpoint,revision=revision+1,updated_at=now()
   where user_id=actor and character_id=p_character_id returning * into progress;
  end if;
 end if;
 return jsonb_build_object('experience',progress.experience,'revision',progress.revision,'conflict',stale or corrected,'checkpoint',progress.checkpoint);
end; $$;

create or replace function public.tm_gm_find_players(p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return (select coalesce(jsonb_agg(matches),'[]'::jsonb) from (
  select r.user_id as "userId",c->>'id' as "characterId",c->>'name' as name,c->>'role' as role,
   v.base->'attributes' as attributes,
   v.base#>'{vitalGrowth,maxHp}' as "baseMaxHp",v.base#>'{vitalGrowth,maxMp}' as "baseMaxMp",
   p.checkpoint->'hp' as hp,p.checkpoint->'mp' as mp,
   p.checkpoint->'maxHp' as "maxHp",p.checkpoint->'maxMp' as "maxMp",
   coalesce((select jsonb_agg(e) from jsonb_array_elements(
    coalesce(a.snapshot->'characters'->(c->>'id')->'inventory','[]'::jsonb)) e
    where coalesce(e->>'slot','')<>''),'[]'::jsonb) as equipment
  from public.tm_player_rosters r left join public.tm_beta_account_assets a on a.user_id=r.user_id
  cross join lateral jsonb_array_elements(r.characters) c
  left join public.tm_character_progress p on p.user_id=r.user_id and p.character_id=c->>'id'
  cross join lateral (select public.tm_character_base_vitals(c,coalesce(p.experience,0),p.checkpoint) as base) v
  where c->>'id' is not null and strpos(lower(c->>'name'),lower(btrim(coalesce(p_name,''))))>0
  order by c->>'name',r.user_id limit 50) matches);
end; $$;

revoke all on function public.tm_base_growth_rules(text),public.tm_level_for_experience(bigint),
 public.tm_growth_roll(text,integer),public.tm_character_base_vitals(jsonb,bigint,jsonb) from public,anon,authenticated;
revoke all on function public.tm_gm_find_players(text) from public,anon,authenticated;
grant execute on function public.tm_gm_find_players(text) to authenticated;
notify pgrst, 'reload schema';
commit;
