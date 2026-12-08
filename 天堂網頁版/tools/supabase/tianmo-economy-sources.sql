begin;

create table if not exists public.tm_daily_wallet_tasks (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 task_day date not null,
 task_slot integer not null check (task_slot between 0 and 9),
 event_id uuid not null unique,
 primary key (user_id, character_id, task_day, task_slot)
);

create table if not exists public.tm_daily_wallet_chests (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 task_day date not null,
 chest_id uuid not null unique default gen_random_uuid(),
 opened_at timestamptz,
 primary key (user_id, character_id, task_day)
);

create table if not exists public.tm_boss_wallet_drops (
 kill_id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 awarded boolean not null
);

alter table public.tm_daily_wallet_tasks enable row level security;
alter table public.tm_daily_wallet_chests enable row level security;
alter table public.tm_boss_wallet_drops enable row level security;
revoke all on public.tm_daily_wallet_tasks, public.tm_daily_wallet_chests,
 public.tm_boss_wallet_drops from public, anon, authenticated;

create or replace function public.tm_wallet_task_day() returns date
language sql stable set search_path='' as $$
 select ((now() at time zone 'Asia/Taipei') - interval '5 hours')::date;
$$;

create or replace function public.tm_record_daily_wallet_task(
 p_user_id uuid, p_character_id text, p_day date, p_slot integer, p_event_id uuid
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 completed integer;
 inserted boolean := false;
 prior public.tm_daily_wallet_tasks%rowtype;
begin
 if p_user_id is null or p_character_id is null or p_day is null or p_event_id is null
  or p_slot is null or p_slot not between 0 and 9 then raise exception 'TM_FORMAT'; end if;

 -- Serialize completions for the same character and day before counting them.
 perform pg_advisory_xact_lock(hashtextextended(
  jsonb_build_array(p_user_id,p_character_id,p_day)::text, 0));
 select * into prior from public.tm_daily_wallet_tasks where event_id=p_event_id;
 if found then
  if (prior.user_id,prior.character_id,prior.task_day,prior.task_slot)
   is distinct from (p_user_id,p_character_id,p_day,p_slot) then
   raise exception 'TM_REQUEST_MISMATCH';
  end if;
 else
  if p_day<>public.tm_wallet_task_day() then raise exception 'TM_TASK_DAY'; end if;
  insert into public.tm_daily_wallet_tasks values(p_user_id,p_character_id,p_day,p_slot,p_event_id)
   on conflict(user_id,character_id,task_day,task_slot) do nothing;
  inserted:=found;
  if inserted then
   perform public.tm_credit_wallet(p_user_id,p_character_id,'daily_task',p_event_id,10,0);
  end if;
 end if;

 select count(*) into completed from public.tm_daily_wallet_tasks
 where user_id=p_user_id and character_id=p_character_id and task_day=p_day;
 if completed=10 then
  insert into public.tm_daily_wallet_chests(user_id,character_id,task_day)
  values(p_user_id,p_character_id,p_day) on conflict do nothing;
 end if;
 return jsonb_build_object('completed',completed,'diamondsAdded',case when inserted then 10 else 0 end);
end; $$;

create or replace function public.tm_get_daily_wallet_status(p_character_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 today date := public.tm_wallet_task_day();
begin
 return jsonb_build_object(
  'day',today,
  'completedSlots',(select coalesce(jsonb_agg(task_slot order by task_slot),'[]'::jsonb)
   from public.tm_daily_wallet_tasks where user_id=actor and character_id=p_character_id and task_day=today),
  'unopenedDays',(select coalesce(jsonb_agg(task_day order by task_day),'[]'::jsonb)
   from public.tm_daily_wallet_chests where user_id=actor and character_id=p_character_id and opened_at is null));
end; $$;

create or replace function public.tm_open_daily_wallet_chest(p_character_id text,p_day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 chest public.tm_daily_wallet_chests%rowtype;
 credit jsonb;
begin
 select * into chest from public.tm_daily_wallet_chests
 where user_id=actor and character_id=p_character_id and task_day=p_day for update;
 if not found then raise exception 'TM_DAILY_CHEST'; end if;
 credit:=public.tm_credit_wallet(actor,p_character_id,'daily_chest',chest.chest_id,0,2);
 if chest.opened_at is null then
  update public.tm_daily_wallet_chests set opened_at=now() where chest_id=chest.chest_id;
 end if;
 return credit;
end; $$;

create or replace function public.tm_record_boss_wallet_drop(
 p_user_id uuid,p_character_id text,p_kill_id uuid
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 drop_row public.tm_boss_wallet_drops%rowtype;
 inserted boolean;
begin
 perform 1 from public.tm_player_rosters r where r.user_id=p_user_id and exists(
  select 1 from jsonb_array_elements(r.characters) as slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 insert into public.tm_boss_wallet_drops values(p_kill_id,p_user_id,p_character_id,public.tm_gacha_random()<0.01)
 on conflict(kill_id) do nothing returning * into drop_row;
 inserted:=found;
 if not inserted then
  select * into drop_row from public.tm_boss_wallet_drops where kill_id=p_kill_id;
  if (drop_row.user_id,drop_row.character_id) is distinct from (p_user_id,p_character_id) then
   raise exception 'TM_REQUEST_MISMATCH';
  end if;
 elsif drop_row.awarded then
  perform public.tm_credit_wallet(p_user_id,p_character_id,'boss_drop',p_kill_id,0,1);
 end if;
 return jsonb_build_object('awarded',drop_row.awarded,'replayed',not inserted);
end; $$;

revoke all on function public.tm_wallet_task_day(),
 public.tm_record_daily_wallet_task(uuid,text,date,integer,uuid),
 public.tm_get_daily_wallet_status(text), public.tm_open_daily_wallet_chest(text,date),
 public.tm_record_boss_wallet_drop(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.tm_record_daily_wallet_task(uuid,text,date,integer,uuid),
 public.tm_record_boss_wallet_drop(uuid,text,uuid) to service_role;
grant execute on function public.tm_get_daily_wallet_status(text),
 public.tm_open_daily_wallet_chest(text,date) to authenticated;

commit;
