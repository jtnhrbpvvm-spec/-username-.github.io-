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
revoke all on public.tm_merc_listings,public.tm_paid_merc_contracts from public,anon,authenticated;

create or replace function public.tm_register_paid_merc(p_character_id text,p_hourly_price integer)
returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_economy_actor(p_character_id);
begin
 if p_hourly_price is null or p_hourly_price not between 1 and 500 then raise exception 'TM_FORMAT'; end if;
 insert into public.tm_merc_listings values(actor,p_character_id,p_hourly_price)
 on conflict(user_id,character_id) do update set hourly_price=excluded.hourly_price;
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
  select hourly_price into price from public.tm_merc_listings
  where user_id=p_merc_user_id and character_id=p_merc_character_id for share;
  if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;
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
   started,started+make_interval(hours=>p_hours)) returning * into receipt;
  if exists(select 1 from public.tm_daily_gameplay_goals g where g.user_id=actor
   and g.character_id=p_character_id and g.task_day=contract_day) then
   perform public.tm_record_gameplay_wallet_event(actor,p_character_id,p_request_id,'merc','{}'::jsonb);
  end if;
 end if;
 return jsonb_build_object('contractId',receipt.contract_id,'cost',receipt.cost,'fee',receipt.fee,
  'mercPointsAwarded',receipt.points_awarded,'endsAt',receipt.ends_at,'replayed',replayed);
end; $$;

revoke all on function public.tm_register_paid_merc(text,integer),
 public.tm_hire_paid_merc(text,uuid,text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.tm_register_paid_merc(text,integer),
 public.tm_hire_paid_merc(text,uuid,text,integer,integer,uuid) to authenticated;

commit;
