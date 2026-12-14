-- Apply after tianmo-account-trade-safety.sql and the online account checks.
begin;

create or replace function public.tm_get_gacha_economy(p_character_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_economy_actor(p_character_id);
begin
 return jsonb_build_object(
  'wallet',coalesce((select jsonb_build_object('diamonds',diamonds,'tickets',tickets)
   from public.tm_wallets where user_id=actor and character_id=p_character_id),
   jsonb_build_object('diamonds',0,'tickets',0)),
  'prizes',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'id',item_id,'tier',tier,'quantity',quantity)
   order by kind,tier,item_id) from (
    select kind,item_id,max(tier) as tier,sum(quantity) as quantity from public.tm_gacha_prizes
    where user_id=actor group by kind,item_id
   ) owned),'[]'::jsonb)
 );
end; $$;

create or replace function public.tm_get_random_merc_board(p_character_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_merc_actor(p_character_id);
begin
 return jsonb_build_object(
  'registeredCount',(select count(*) from public.tm_merc_listings
    where verified and public.tm_merc_listing_allowed(user_id,character_id)),
  'availableCount',(select count(*) from public.tm_merc_listings l
    join public.tm_beta_account_assets a on a.user_id=l.user_id
    where l.user_id<>actor and l.verified and public.tm_merc_listing_allowed(l.user_id,l.character_id)
     and jsonb_typeof(a.snapshot #> array['characters',l.character_id,'inventory'])='array'
     and not exists(select 1 from public.tm_paid_merc_contracts c where c.merc_user_id=l.user_id
       and c.merc_character_id=l.character_id and c.ends_at>now())),
  'activeCount',(select count(*) from public.tm_paid_merc_contracts where hirer_user_id=actor and ends_at>now()),
  'mine',exists(select 1 from public.tm_merc_listings where user_id=actor and character_id=p_character_id and verified),
  'contracts',(select coalesce(jsonb_agg(jsonb_build_object(
    'contractId',c.contract_id,'endsAt',c.ends_at,'snapshot',c.snapshot,'playerId',c.merc_character_id
   ) order by c.started_at),'[]'::jsonb)
   from public.tm_paid_merc_contracts c where c.hirer_user_id=actor
    and c.ends_at>now()
    and public.tm_merc_listing_allowed(c.merc_user_id,c.merc_character_id)));
end; $$;

create or replace function public.tm_merc_mission(p_character_id text,p_action text,p_id uuid default null,
 p_mission text default null,p_use_token boolean default false,p_assets_revision bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_merc_actor(p_character_id);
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
  select * into job from public.tm_merc_missions where id=p_id and user_id=actor;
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
    where user_id<>actor and verified and public.tm_merc_listing_allowed(user_id,character_id) order by random() limit 1;
   if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;
   minutes:=case p_mission when 'patrol' then 30 when 'escort' then 180 else 120 end;
   factor:=case p_mission when 'patrol' then 1 when 'escort' then 1.2 else 1.5 end;
   insert into public.tm_merc_missions values(p_id,actor,p_character_id,p_mission,today,p_use_token,
    round(assigned_level*assigned_level*minutes*factor),round(assigned_level*500*minutes*factor/60),
    clock_timestamp()+make_interval(mins=>minutes),'active') returning * into job;
   changed:=p_use_token;
  end if;
 elsif p_action in ('claim','abandon') then
  if job.id is null or (p_action='claim' and job.state='claimed' and job.character_id<>p_character_id) or (job.state<>'active' and job.state<>case p_action when 'claim' then 'claimed' else 'abandoned' end)
   then raise exception 'TM_MISSION_MISSING'; end if;
  if job.state='active' then
   if p_action='claim' and job.ends_at>clock_timestamp() then raise exception 'TM_MISSION_WAIT'; end if;
   update public.tm_merc_missions set state=case p_action when 'claim' then 'claimed' else 'abandoned' end,
    character_id=case when p_action='claim' then p_character_id else job.character_id end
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

create or replace function public.tm_get_merc_shop_points(p_character_id text) returns bigint
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_merc_actor(p_character_id);
begin
 return coalesce((select sum(points) from public.tm_merc_points
  where user_id=actor),0);
end; $$;

create or replace function public.tm_redeem_merc_raffle_ticket(p_character_id text,p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_merc_actor(p_character_id);
 balance bigint;
 receipt public.tm_wallet_credits%rowtype;
 credit jsonb;
 remaining bigint:=300;
 row_balance record;
 debit bigint;
begin
 if p_request_id is null then raise exception 'TM_FORMAT'; end if;
 perform 1 from public.tm_merc_points where user_id=actor order by character_id for update;
 select coalesce(sum(points),0) into balance from public.tm_merc_points where user_id=actor;
 select * into receipt from public.tm_wallet_credits where source='merc_shop' and source_id=p_request_id;
 if found then
  if (receipt.user_id,receipt.character_id,receipt.diamonds_added,receipt.tickets_added)
   is distinct from (actor,p_character_id,0,1) then raise exception 'TM_REQUEST_MISMATCH'; end if;
  return jsonb_build_object('points',coalesce(balance,0),'replayed',true);
 end if;
 if coalesce(balance,0)<300 then raise exception 'TM_NO_MERC_POINTS'; end if;
 credit:=public.tm_credit_wallet(actor,p_character_id,'merc_shop',p_request_id,0,1);
 if not (credit->>'replayed')::boolean then
  for row_balance in select character_id,points from public.tm_merc_points
   where user_id=actor and points>0 order by character_id
  loop
   debit:=least(row_balance.points,remaining);
   update public.tm_merc_points set points=points-debit
    where user_id=actor and character_id=row_balance.character_id;
   remaining:=remaining-debit;
   exit when remaining=0;
  end loop;
  if remaining<>0 then raise exception 'TM_NO_MERC_POINTS'; end if;
  select coalesce(sum(points),0) into balance from public.tm_merc_points where user_id=actor;
 end if;
 return jsonb_build_object('points',balance,'replayed',(credit->>'replayed')::boolean);
end; $$;


-- Preserve shared collections if the account temporarily has no characters.
create table if not exists public.tm_account_collection_archive (
 user_id uuid primary key references auth.users(id) on delete cascade,
 snapshot jsonb not null
);
alter table public.tm_account_collection_archive enable row level security;
revoke all on public.tm_account_collection_archive from public,anon,authenticated;

create or replace function public.tm_preserve_account_collections() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 stored jsonb;
 entry jsonb;
 cid text;
begin
 if new.snapshot->'characters'='{}'::jsonb and old.snapshot->'characters'<>'{}'::jsonb then
  select value into entry from jsonb_each(old.snapshot->'characters') order by key limit 1;
  insert into public.tm_account_collection_archive(user_id,snapshot)
   values(new.user_id,jsonb_build_object(
    'collection',coalesce(entry->'collection','[]'::jsonb),
    'cards',jsonb_build_object('owned',entry#>'{cards,owned}'),
    'tdj',jsonb_build_object(
     'pets',coalesce(entry#>'{tdj,pets}','{}'::jsonb),
     'dolls',coalesce(entry#>'{tdj,dolls}','{}'::jsonb)-array['active','until','magicBarrierSpent'],
     'wuhun',coalesce(entry#>'{tdj,wuhun}','{}'::jsonb)-'active')))
  on conflict(user_id) do update set snapshot=excluded.snapshot;
 elsif old.snapshot->'characters'='{}'::jsonb and new.snapshot->'characters'<>'{}'::jsonb then
  delete from public.tm_account_collection_archive where user_id=new.user_id returning snapshot into stored;
  if stored is not null then
   for cid,entry in select key,value from jsonb_each(new.snapshot->'characters') loop
    new.snapshot:=jsonb_set(new.snapshot,array['characters',cid],
     entry||jsonb_build_object('collection',stored->'collection','cards',stored->'cards','tdj',
       (stored->'tdj')||jsonb_build_object('enchant',entry#>'{tdj,enchant}')));
   end loop;
  end if;
 end if;
 return new;
end; $$;
revoke all on function public.tm_preserve_account_collections() from public,anon,authenticated;
drop trigger if exists tm_preserve_account_collections on public.tm_beta_account_assets;
create trigger tm_preserve_account_collections before update of snapshot on public.tm_beta_account_assets
for each row execute function public.tm_preserve_account_collections();

notify pgrst,'reload schema';
commit;
