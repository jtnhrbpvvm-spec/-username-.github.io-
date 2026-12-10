-- Apply after tianmo-gameplay-events.sql.
begin;

create table if not exists public.tm_merc_listings (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 hourly_price integer not null check (hourly_price between 1 and 500),
 primary key (user_id,character_id)
);

create table if not exists public.tm_paid_merc_contracts (
 contract_id uuid primary key,
 hirer_user_id uuid not null references auth.users(id) on delete cascade,
 hirer_character_id text not null,
 merc_user_id uuid not null references auth.users(id) on delete cascade,
 merc_character_id text not null,
 hours integer not null check (hours in (1,2,4,8)),
 cost integer not null check (cost>0),
 fee integer not null check (fee>=0 and fee<=cost),
 points_awarded integer not null check (points_awarded>0),
 started_at timestamptz not null,
 ends_at timestamptz not null
);

alter table public.tm_merc_listings enable row level security;
alter table public.tm_paid_merc_contracts enable row level security;
alter table public.tm_merc_listings add column if not exists snapshot jsonb;
alter table public.tm_merc_listings add column if not exists listing_id uuid not null default gen_random_uuid();
create unique index if not exists tm_merc_listing_id_unique on public.tm_merc_listings(listing_id);
alter table public.tm_paid_merc_contracts add column if not exists snapshot jsonb;
revoke all on public.tm_merc_listings,public.tm_paid_merc_contracts from public,anon,authenticated;

create or replace function public.tm_register_paid_merc(p_character_id text,p_hourly_price integer,p_snapshot jsonb)
returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_economy_actor(p_character_id);
declare profile jsonb;
begin
 if p_hourly_price is null or p_hourly_price not between 1 and 500 then raise exception 'TM_FORMAT'; end if;
 -- Level 30 begins at 810016 experience in data/kill-reward-data.js.
 if not exists(select 1 from public.tm_character_progress where user_id=actor and character_id=p_character_id
  and experience>=810016) then raise exception 'TM_MERC_LEVEL'; end if;
 if jsonb_typeof(p_snapshot) is distinct from 'object' or pg_column_size(p_snapshot)>8192
  or jsonb_typeof(p_snapshot->'equipment') is distinct from 'array' then raise exception 'TM_FORMAT'; end if;
 if jsonb_array_length(p_snapshot->'equipment')>16
  or coalesce((p_snapshot->>'level')::int,0) not between 30 and 100
  or coalesce((p_snapshot->>'maxHp')::int,0) not between 1 and 100000
  or coalesce((p_snapshot->>'maxMp')::int,-1) not between 0 and 100000
  or exists(select 1 from unnest(array['ac','meleeBonus','meleeHitBonus','rangedBonus','rangedHitBonus']) k
   where coalesce(abs((p_snapshot->'combat'->>k)::numeric),1001)>1000)
  or exists(select 1 from jsonb_array_elements(p_snapshot->'equipment') e
   where coalesce(e->>'key','') !~ '^(weapon|armor):[0-9]+$'
    or coalesce(e->>'slot','') not in ('weapon','weapon2','helm','armor','tshirt','pants','cloak','glove','boots','shield','necklace','belt','earring','ring1','ring2','ring3','ring4')
    or abs(coalesce((e->>'enchant')::numeric,0))>100) then raise exception 'TM_FORMAT'; end if;
 select entry into profile from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) entry
 where r.user_id=actor and entry->>'id'=p_character_id;
 insert into public.tm_merc_listings(user_id,character_id,hourly_price,snapshot)
 values(actor,p_character_id,p_hourly_price,jsonb_build_object('name',profile->'name','role',profile->'role','gender',profile->'gender',
  'level',(p_snapshot->>'level')::int,'maxHp',(p_snapshot->>'maxHp')::int,'maxMp',(p_snapshot->>'maxMp')::int,
  'combat',p_snapshot->'combat','equipment',p_snapshot->'equipment'))
 on conflict(user_id,character_id) do update set hourly_price=excluded.hourly_price,snapshot=excluded.snapshot;
end; $$;

create or replace function public.tm_hire_paid_merc(
 p_character_id text,p_merc_user_id uuid,p_merc_character_id text,p_hours integer,
 p_hourly_price integer,p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 receipt public.tm_paid_merc_contracts%rowtype;
 price integer;
 frozen jsonb;
 cost integer;
 fee integer;
 award integer := case p_hours when 1 then 10 when 2 then 25 when 4 then 60 when 8 then 150 end;
 started timestamptz;
 contract_day date := public.tm_wallet_task_day();
 replayed boolean;
begin
 if p_request_id is null or p_merc_user_id is null or p_merc_character_id is null or p_merc_user_id=actor
  or award is null or p_hourly_price is null or p_hourly_price not between 1 and 500 then
  raise exception 'TM_FORMAT';
 end if;

 -- Serialize creation of contracts so neither party can be booked twice.
 perform pg_advisory_xact_lock(hashtextextended('tm_hire_paid_merc',0));
 select * into receipt from public.tm_paid_merc_contracts where contract_id=p_request_id;
 replayed:=found;
 if replayed then
  if (receipt.hirer_user_id,receipt.hirer_character_id,receipt.merc_user_id,receipt.merc_character_id,
      receipt.hours,receipt.cost)
   is distinct from (actor,p_character_id,p_merc_user_id,p_merc_character_id,p_hours,p_hours*p_hourly_price) then
   raise exception 'TM_REQUEST_MISMATCH';
  end if;
 else
  started:=clock_timestamp();
  select hourly_price,snapshot into price,frozen from public.tm_merc_listings
  where user_id=p_merc_user_id and character_id=p_merc_character_id for share;
  if not found or coalesce((frozen->>'level')::int,0)<30 then raise exception 'TM_MERC_UNAVAILABLE'; end if;
  if price<>p_hourly_price then raise exception 'TM_QUOTE_CHANGED'; end if;
  if exists(select 1 from public.tm_paid_merc_contracts c where c.ends_at>started and (
   (c.hirer_user_id=actor and c.hirer_character_id=p_character_id)
   or (c.merc_user_id=p_merc_user_id and c.merc_character_id=p_merc_character_id))) then
   raise exception 'TM_MERC_BUSY';
  end if;
  cost:=price*p_hours;
  fee:=cost/5;

  perform pg_advisory_xact_lock(hashtextextended(jsonb_build_array(actor,p_character_id,contract_day)::text,0));
  -- The point lock precedes wallet locks, as it does during ticket redemption.
  perform public.tm_record_merc_contract_points(p_merc_user_id,p_merc_character_id,p_request_id,p_hours);
  update public.tm_wallets set diamonds=diamonds-cost
  where user_id=actor and character_id=p_character_id and diamonds>=cost;
  if not found then raise exception 'TM_NO_DIAMONDS'; end if;
  insert into public.tm_wallets as w(user_id,character_id,diamonds)
  values(p_merc_user_id,p_merc_character_id,cost-fee)
  on conflict(user_id,character_id) do update set diamonds=w.diamonds+excluded.diamonds;

  insert into public.tm_paid_merc_contracts values(
   p_request_id,actor,p_character_id,p_merc_user_id,p_merc_character_id,p_hours,cost,fee,award,
   started,started+make_interval(hours=>p_hours),frozen) returning * into receipt;
  if exists(select 1 from public.tm_daily_gameplay_goals g where g.user_id=actor
   and g.character_id=p_character_id and g.task_day=contract_day) then
   perform public.tm_record_gameplay_wallet_event(actor,p_character_id,p_request_id,'merc','{}'::jsonb);
  else
   -- The first online hire is the server-verified daily mercenary task in slot 5.
   perform public.tm_record_daily_wallet_task(actor,p_character_id,contract_day,5,p_request_id);
  end if;
 end if;
 return jsonb_build_object('contractId',receipt.contract_id,'cost',receipt.cost,'fee',receipt.fee,'snapshot',receipt.snapshot,
  'mercPointsAwarded',receipt.points_awarded,'endsAt',receipt.ends_at,'replayed',replayed);
end; $$;

drop function if exists public.tm_register_paid_merc(text,integer);
revoke all on function public.tm_register_paid_merc(text,integer,jsonb),
 public.tm_hire_paid_merc(text,uuid,text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.tm_register_paid_merc(text,integer,jsonb) to authenticated;

create or replace function public.tm_hire_merc_listing(
 p_character_id text,p_listing_id uuid,p_hours integer,p_hourly_price integer,p_request_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare listing public.tm_merc_listings%rowtype;
begin
 perform public.tm_economy_actor(p_character_id);
 select * into listing from public.tm_merc_listings where listing_id=p_listing_id;
 if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;
 return public.tm_hire_paid_merc(p_character_id,listing.user_id,listing.character_id,p_hours,p_hourly_price,p_request_id);
end; $$;
revoke all on function public.tm_hire_merc_listing(text,uuid,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.tm_hire_merc_listing(text,uuid,integer,integer,uuid) to authenticated;

create or replace function public.tm_get_paid_merc_board(p_character_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_economy_actor(p_character_id);
begin
 return jsonb_build_object(
  'diamonds',coalesce((select diamonds from public.tm_wallets where user_id=actor and character_id=p_character_id),0),
  'board',(select coalesce(jsonb_agg(jsonb_build_object('listingId',l.listing_id,'price',l.hourly_price)
   order by l.listing_id),'[]'::jsonb)
   from public.tm_merc_listings l where l.user_id<>actor and coalesce((l.snapshot->>'level')::int,0)>=30 and not exists(
    select 1 from public.tm_paid_merc_contracts c where c.merc_user_id=l.user_id
     and c.merc_character_id=l.character_id and c.ends_at>now())),
  'mine',(select hourly_price from public.tm_merc_listings where user_id=actor and character_id=p_character_id),
  'contract',(select jsonb_build_object('contractId',contract_id,'endsAt',ends_at,'snapshot',snapshot)
   from public.tm_paid_merc_contracts where hirer_user_id=actor and hirer_character_id=p_character_id
    and ends_at>now() order by ends_at desc limit 1));
end; $$;
revoke all on function public.tm_get_paid_merc_board(text) from public,anon,authenticated;
grant execute on function public.tm_get_paid_merc_board(text) to authenticated;
notify pgrst, 'reload schema';

commit;
