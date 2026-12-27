-- 永恆水晶戰場：正式 GM 設定儲存層。先執行 tianmo-gm.sql 和 tianmo-gm-items.sql。
-- 只允許 GM 設定讀寫，不會開啟戰場、排程任務、發放物品或接受戰鬥數值。
begin;
create table if not exists public.tm_invasion_settings(
 singleton boolean primary key default true check(singleton),revision integer not null default 0,
 settings jsonb not null default '{"minutes":60,"prepMinutes":3,"waveSeconds":60,"baseWave":6,"maxMonsters":100,"crystalHP":2400,"coreHP":12000,"captureSeconds":18,"bossAfterMinutes":20,"bossKills":35,"weights":{"normal":55,"rare":30,"heroic":12,"legendary":3},"rewards":[],"schedule":[]}',
 changed_at timestamptz,changed_by uuid
);
insert into public.tm_invasion_settings(singleton) values(true) on conflict do nothing;
alter table public.tm_invasion_settings enable row level security;
revoke all on public.tm_invasion_settings from public,anon,authenticated;

create or replace function public.tm_gm_invasion_settings(p_action text,p_revision integer default null,p_settings jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $inv$
declare actor uuid:=public.tm_require_gm(); b public.tm_invasion_settings%rowtype; s jsonb; k text; low numeric; high numeric; v numeric;
 w jsonb:='{}'; total integer:=0; entry jsonb; schedule jsonb:='[]'; rewards jsonb:='[]'; seen text[]:='{}'; day_no integer; slot text; item_key text; amount integer; stackable boolean;
begin
 if p_action is null or p_action not in ('read','save') then raise exception 'TM_FORMAT'; end if;
 select * into b from public.tm_invasion_settings where singleton for update;
 if p_action='save' then
  if p_revision is distinct from b.revision then raise exception 'TM_INVASION_CONFLICT'; end if;
  if jsonb_typeof(p_settings) is distinct from 'object' then raise exception 'TM_FORMAT'; end if;
  s:='{}';
  for k,low,high in select * from (values('minutes',30,180),('prepMinutes',1,10),('waveSeconds',15,300),('baseWave',3,30),('maxMonsters',15,200),('crystalHP',100,1000000),('coreHP',1000,10000000),('captureSeconds',5,120),('bossAfterMinutes',1,170),('bossKills',1,10000)) as ranges(field,lo,hi) loop
   if jsonb_typeof(p_settings->k) is distinct from 'number' then raise exception 'TM_FORMAT'; end if;
   v:=(p_settings->>k)::numeric;if v<low or v>high or v<>trunc(v) then raise exception 'TM_FORMAT'; end if;
   s:=s||jsonb_build_object(k,v::integer);
  end loop;
  if (s->>'prepMinutes')::integer>=(s->>'minutes')::integer or (s->>'bossAfterMinutes')::integer>=(s->>'minutes')::integer-(s->>'prepMinutes')::integer or (s->>'maxMonsters')::integer<(s->>'baseWave')::integer then raise exception 'TM_FORMAT'; end if;
  if jsonb_typeof(p_settings->'weights') is distinct from 'object' then raise exception 'TM_FORMAT'; end if;
  if (select count(*) from jsonb_object_keys(p_settings->'weights'))<>4 then raise exception 'TM_FORMAT'; end if;
  foreach k in array array['normal','rare','heroic','legendary'] loop
   if jsonb_typeof(p_settings->'weights'->k) is distinct from 'number' then raise exception 'TM_FORMAT'; end if;
   v:=(p_settings->'weights'->>k)::numeric;if v<0 or v>100 or v<>trunc(v) then raise exception 'TM_FORMAT'; end if;
   w:=w||jsonb_build_object(k,v::integer);total:=total+v::integer;
  end loop;
  if total<>100 then raise exception 'TM_INVASION_WEIGHTS'; end if;
  if jsonb_typeof(p_settings->'schedule') is distinct from 'array' then raise exception 'TM_FORMAT'; end if;
  if jsonb_array_length(p_settings->'schedule')>28 then raise exception 'TM_FORMAT'; end if;
  for entry in select q from jsonb_array_elements(p_settings->'schedule') q loop
   if jsonb_typeof(entry) is distinct from 'object' or jsonb_typeof(entry->'day') is distinct from 'number' or coalesce(entry->>'day','') !~ '^[0-6]$' or coalesce(entry->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'TM_FORMAT'; end if;
   day_no:=(entry->>'day')::integer;slot:=day_no::text||':'||(entry->>'time');if slot=any(seen) then raise exception 'TM_FORMAT'; end if;
   seen:=seen||slot;schedule:=schedule||jsonb_build_array(jsonb_build_object('day',day_no,'time',entry->>'time'));
  end loop;
  seen:='{}';
  if jsonb_typeof(p_settings->'rewards') is distinct from 'array' then raise exception 'TM_FORMAT'; end if;
  if jsonb_array_length(p_settings->'rewards')>10 then raise exception 'TM_FORMAT'; end if;
  for entry in select q from jsonb_array_elements(p_settings->'rewards') q loop
   if jsonb_typeof(entry) is distinct from 'object' or coalesce(entry->>'key','') !~ '^etcitem:[1-9][0-9]{0,9}$' or jsonb_typeof(entry->'count') is distinct from 'number' or coalesce(entry->>'count','') !~ '^[1-9][0-9]{0,4}$' then raise exception 'TM_INVASION_REWARD'; end if;
   item_key:=entry->>'key';amount:=(entry->>'count')::integer;stackable:=public.tm_gm_item_stackable(item_key);
   if stackable is null or item_key=any(seen) or amount>(case when stackable then 10000 else 10 end) then raise exception 'TM_INVASION_REWARD'; end if;
   seen:=seen||item_key;rewards:=rewards||jsonb_build_array(jsonb_build_object('key',item_key,'count',amount));
  end loop;
  s:=s||jsonb_build_object('weights',w,'schedule',schedule,'rewards',rewards);
  update public.tm_invasion_settings set settings=s,revision=revision+1,changed_at=clock_timestamp(),changed_by=actor where singleton returning * into b;
 end if;
 return jsonb_build_object('revision',b.revision,'settings',b.settings,'ready',false,'mapId',9900,'changedAt',b.changed_at);
end $inv$;
revoke all on function public.tm_gm_invasion_settings(text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.tm_gm_invasion_settings(text,integer,jsonb) to authenticated;
commit;
