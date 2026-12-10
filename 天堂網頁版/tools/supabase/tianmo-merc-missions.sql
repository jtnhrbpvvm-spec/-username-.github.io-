-- Apply after tianmo-merc-gold.sql.
begin;

create table if not exists public.tm_merc_missions (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 mission text not null check (mission in ('patrol','escort','hunt')),
 task_day date not null,
 used_token boolean not null,
 experience integer not null,
 gold integer not null,
 ends_at timestamptz not null,
 state text not null default 'active' check (state in ('active','claimed','abandoned'))
);
create unique index if not exists tm_merc_mission_one_active on public.tm_merc_missions(user_id) where state='active';
create index if not exists tm_merc_mission_daily on public.tm_merc_missions(user_id,task_day) where not used_token;
alter table public.tm_merc_missions enable row level security;
revoke all on public.tm_merc_missions from public,anon,authenticated;

create or replace function public.tm_merc_mission(p_character_id text,p_action text,p_id uuid default null,
 p_mission text default null,p_use_token boolean default false,p_assets_revision bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 today date;
 used integer;
 job public.tm_merc_missions%rowtype;
 assets public.tm_beta_account_assets%rowtype;
 path text[] := array['characters',p_character_id,'inventory'];
 bag jsonb;
 item_index integer;
 item_count bigint;
 minutes integer;
 factor numeric;
 assigned_level integer;
 changed boolean := false;
begin
 if p_action is null or p_action not in ('status','start','claim','abandon') then raise exception 'TM_FORMAT'; end if;
 if p_action<>'status' then
  if p_id is null then raise exception 'TM_FORMAT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('tm_merc_mission:'||actor::text,0));
  select * into job from public.tm_merc_missions where id=p_id and user_id=actor and character_id=p_character_id;
 end if;
 today:=(clock_timestamp()+interval '3 hours') at time zone 'UTC';
 select count(*) into used from public.tm_merc_missions where user_id=actor and task_day=today and not used_token;
 if p_action='start' then
  if p_mission is null or p_mission not in ('patrol','escort','hunt') or p_use_token is null then raise exception 'TM_FORMAT'; end if;
  if job.id is not null and (job.mission<>p_mission or job.used_token<>p_use_token) then raise exception 'TM_FORMAT'; end if;
  if job.id is null then
   if exists(select 1 from public.tm_merc_missions where user_id=actor and state='active') then raise exception 'TM_MISSION_ACTIVE'; end if;
   if p_use_token<>(used>=10) then raise exception 'TM_MISSION_QUOTA'; end if;
   select (snapshot->>'level')::int into assigned_level from public.tm_merc_listings
    where user_id<>actor and (snapshot->>'level')::int between 30 and 100 order by random() limit 1;
   if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;
   minutes:=case p_mission when 'patrol' then 30 when 'escort' then 180 else 120 end;
   factor:=case p_mission when 'patrol' then 1 when 'escort' then 1.2 else 1.5 end;
   insert into public.tm_merc_missions values(p_id,actor,p_character_id,p_mission,today,p_use_token,
    round(assigned_level*assigned_level*minutes*factor),round(assigned_level*500*minutes*factor/60),
    clock_timestamp()+make_interval(mins=>minutes),'active') returning * into job;
   changed:=p_use_token;
  end if;
 elsif p_action in ('claim','abandon') then
  if job.id is null or (job.state<>'active' and job.state<>case p_action when 'claim' then 'claimed' else 'abandoned' end)
   then raise exception 'TM_MISSION_MISSING'; end if;
  if job.state='active' then
   if p_action='claim' and job.ends_at>clock_timestamp() then raise exception 'TM_MISSION_WAIT'; end if;
   update public.tm_merc_missions set state=case p_action when 'claim' then 'claimed' else 'abandoned' end
    where id=p_id returning * into job;
   changed:=p_action='claim';
  end if;
 end if;
 if changed then
  select * into assets from public.tm_beta_account_assets where user_id=actor for update;
  bag:=assets.snapshot #> path;
  if assets.revision is null or assets.revision is distinct from p_assets_revision or jsonb_typeof(bag) is distinct from 'array'
   then raise exception 'TM_MERC_SYNC'; end if;
  select (n-1)::int,(e->>'count')::bigint into item_index,item_count
   from jsonb_array_elements(bag) with ordinality s(e,n)
   where e->>'slot' is null and e->>'key'=case p_action when 'start' then 'etcitem:990102' else 'etcitem:40308' end
    and (e->>'count')::bigint between 1 and case p_action when 'start' then 2147483647 else 2147483647-job.gold end
   order by n limit 1;
  if p_action='start' then
   if not found then raise exception 'TM_MISSION_TOKEN'; end if;
   if item_count=1 then bag:=bag-item_index;
   else bag:=jsonb_set(bag,array[item_index::text,'count'],to_jsonb(item_count-1)); end if;
  else
   if found then bag:=jsonb_set(bag,array[item_index::text,'count'],to_jsonb(item_count+job.gold));
   else
    if jsonb_array_length(bag)>=200 then raise exception 'TM_MISSION_BAG'; end if;
    bag:=bag||jsonb_build_array(jsonb_build_object('uid',gen_random_uuid(),'key','etcitem:40308','count',job.gold,'slot',null));
   end if;
   insert into public.tm_character_progress(user_id,character_id,experience,revision) values(actor,p_character_id,job.experience,1)
   on conflict(user_id,character_id) do update set
    experience=least(49136130653,tm_character_progress.experience+excluded.experience),
    revision=tm_character_progress.revision+1,updated_at=now();
  end if;
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,path,bag),revision=revision+1,updated_at=now()
   where user_id=actor returning * into assets;
 end if;
 return jsonb_build_object(
  'freeLeft',greatest(0,10-(select count(*) from public.tm_merc_missions where user_id=actor and task_day=today and not used_token)),
  'active',(select to_jsonb(m)-'user_id' from public.tm_merc_missions m where user_id=actor and state='active'),
  'result',case when job.id is not null then to_jsonb(job)-'user_id' end,
  'inventory',bag,'assetsRevision',assets.revision);
end; $$;

revoke all on function public.tm_merc_mission(text,text,uuid,text,boolean,bigint) from public,anon,authenticated;
grant execute on function public.tm_merc_mission(text,text,uuid,text,boolean,bigint) to authenticated;
notify pgrst, 'reload schema';
commit;
