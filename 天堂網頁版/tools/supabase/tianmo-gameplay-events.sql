-- Requires tianmo-economy-sources.sql. Only the gameplay server may submit events.
begin;

create table if not exists public.tm_daily_gameplay_goals (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 task_day date not null,
 slot integer not null check (slot between 0 and 9),
 kind text not null check (kind in ('kill','hunt','dungeon','strong','merc','craft','doll','potion','food')),
 goal integer not null check (goal between 1 and 150),
 npc_id integer,
 map_id integer,
 boss_only boolean not null default false,
 progress integer not null default 0 check (progress between 0 and goal),
 completion_id uuid not null unique default gen_random_uuid(),
 check ((kind='hunt')=(npc_id is not null)),
 check (kind='hunt' or (map_id is null and not boss_only)),
 primary key (user_id,character_id,task_day,slot)
);

create table if not exists public.tm_gameplay_wallet_events (
 event_id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 event_type text not null,
 facts jsonb not null,
 recorded_at timestamptz not null default now()
);

alter table public.tm_daily_gameplay_goals enable row level security;
alter table public.tm_gameplay_wallet_events enable row level security;
revoke all on public.tm_daily_gameplay_goals,public.tm_gameplay_wallet_events from public,anon,authenticated;

create or replace function public.tm_assign_daily_gameplay_goals(
 p_user_id uuid,p_character_id text,p_goals jsonb
) returns date
language plpgsql security definer set search_path='' as $$
declare today date := public.tm_wallet_task_day();
begin
 if jsonb_typeof(p_goals) is distinct from 'array' then raise exception 'TM_FORMAT'; end if;
 if jsonb_array_length(p_goals)<>10 then raise exception 'TM_FORMAT'; end if;
 perform 1 from public.tm_player_rosters r where r.user_id=p_user_id and exists(
  select 1 from jsonb_array_elements(r.characters) as slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(p_user_id,p_character_id,today)::text,0));
 if not exists(select 1 from public.tm_daily_gameplay_goals
  where user_id=p_user_id and character_id=p_character_id and task_day=today) then
  insert into public.tm_daily_gameplay_goals(user_id,character_id,task_day,slot,kind,goal,npc_id,map_id,boss_only)
  select p_user_id,p_character_id,today,g.slot,g.kind,g.goal,g.npc_id,g.map_id,coalesce(g.boss_only,false)
  from jsonb_to_recordset(p_goals) as g(slot integer,kind text,goal integer,npc_id integer,map_id integer,boss_only boolean);
 end if;
 return today;
end; $$;

create or replace function public.tm_record_gameplay_wallet_event(
 p_user_id uuid,p_character_id text,p_event_id uuid,p_type text,p_facts jsonb
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 today date := public.tm_wallet_task_day();
 prior public.tm_gameplay_wallet_events%rowtype;
 task public.tm_daily_gameplay_goals%rowtype;
 boss boolean := false;
 npc integer;
 map integer;
 dungeon boolean := false;
 stronger boolean := false;
 hit_count integer := 0;
 ticket boolean := false;
begin
 if p_event_id is null or p_type is null or p_type not in ('kill','merc','craft','doll','potion','food')
  or jsonb_typeof(p_facts) is distinct from 'object' then raise exception 'TM_FORMAT'; end if;
 if p_type='kill' then
  npc:=(p_facts->>'npc_id')::integer;
  map:=(p_facts->>'map_id')::integer;
  if npc is null or map is null or jsonb_typeof(p_facts->'boss') is distinct from 'boolean'
   or jsonb_typeof(p_facts->'dungeon') is distinct from 'boolean'
   or jsonb_typeof(p_facts->'stronger') is distinct from 'boolean' then raise exception 'TM_FORMAT'; end if;
  boss:=(p_facts->>'boss')::boolean;
  dungeon:=(p_facts->>'dungeon')::boolean;
  stronger:=(p_facts->>'stronger')::boolean;
 elsif p_facts<>'{}'::jsonb then raise exception 'TM_FORMAT';
 end if;
 perform 1 from public.tm_player_rosters r where r.user_id=p_user_id and exists(
  select 1 from jsonb_array_elements(r.characters) as slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(p_user_id,p_character_id,today)::text,0));
 insert into public.tm_gameplay_wallet_events(event_id,user_id,character_id,event_type,facts)
 values(p_event_id,p_user_id,p_character_id,p_type,p_facts) on conflict(event_id) do nothing;
 if not found then
  select * into prior from public.tm_gameplay_wallet_events where event_id=p_event_id;
  if (prior.user_id,prior.character_id,prior.event_type,prior.facts)
   is distinct from (p_user_id,p_character_id,p_type,p_facts) then raise exception 'TM_REQUEST_MISMATCH'; end if;
  return jsonb_build_object('replayed',true);
 end if;
 if not exists(select 1 from public.tm_daily_gameplay_goals
  where user_id=p_user_id and character_id=p_character_id and task_day=today) then
  raise exception 'TM_DAILY_GOALS_REQUIRED';
 end if;

 for task in update public.tm_daily_gameplay_goals g set progress=g.progress+1
 where g.user_id=p_user_id and g.character_id=p_character_id and g.task_day=today and g.progress<g.goal
  and (g.kind=p_type or (p_type='kill' and (
   (g.kind='hunt' and g.npc_id=npc and (g.map_id is null or g.map_id=map) and (not g.boss_only or boss))
   or (g.kind='dungeon' and dungeon) or (g.kind='strong' and stronger))))
 returning g.* loop
  if task.progress=task.goal then
   perform public.tm_record_daily_wallet_task(p_user_id,p_character_id,today,task.slot,task.completion_id);
   hit_count:=hit_count+1;
  end if;
 end loop;
 if boss then
  ticket:=(public.tm_record_boss_wallet_drop(p_user_id,p_character_id,p_event_id)->>'awarded')::boolean;
 end if;
 return jsonb_build_object('replayed',false,'tasksCompleted',hit_count,'bossTicket',ticket);
end; $$;

-- Called with both parties from a successfully settled server-owned contract.
create or replace function public.tm_settle_merc_gameplay_contract(
 p_hirer_user_id uuid,p_hirer_character_id text,p_merc_user_id uuid,p_merc_character_id text,
 p_contract_id uuid,p_hours integer
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 event_result jsonb;
 points bigint;
begin
 if p_hirer_user_id is null or p_merc_user_id is null or p_hirer_user_id=p_merc_user_id then
  raise exception 'TM_FORMAT';
 end if;
 event_result:=public.tm_record_gameplay_wallet_event(
  p_hirer_user_id,p_hirer_character_id,p_contract_id,'merc','{}'::jsonb);
 points:=public.tm_record_merc_contract_points(p_merc_user_id,p_merc_character_id,p_contract_id,p_hours);
 return event_result||jsonb_build_object('mercPoints',points);
end; $$;

revoke all on function public.tm_assign_daily_gameplay_goals(uuid,text,jsonb),
 public.tm_record_gameplay_wallet_event(uuid,text,uuid,text,jsonb),
 public.tm_settle_merc_gameplay_contract(uuid,text,uuid,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.tm_assign_daily_gameplay_goals(uuid,text,jsonb),
 public.tm_record_gameplay_wallet_event(uuid,text,uuid,text,jsonb),
 public.tm_settle_merc_gameplay_contract(uuid,text,uuid,text,uuid,integer) to service_role;

create or replace function public.tm_get_daily_gameplay_status(p_character_id text)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 today date := public.tm_wallet_task_day();
 tasks jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_object(
  'slot',g.slot,'kind',g.kind,'npcId',g.npc_id,'mapId',g.map_id,'bossOnly',g.boss_only,
  'goal',g.goal,'progress',g.progress) order by g.slot),'[]'::jsonb)
 into tasks from public.tm_daily_gameplay_goals g
 where g.user_id=actor and g.character_id=p_character_id and g.task_day=today;
 return public.tm_get_daily_wallet_status(p_character_id)||jsonb_build_object('tasks',tasks);
end; $$;

revoke all on function public.tm_get_daily_gameplay_status(text) from public,anon,authenticated;
grant execute on function public.tm_get_daily_gameplay_status(text) to authenticated;

commit;
