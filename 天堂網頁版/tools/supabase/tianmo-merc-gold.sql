-- Apply after tianmo-merc-contracts.sql and tianmo-beta-assets.sql.
begin;

alter table public.tm_paid_merc_contracts
 add column if not exists currency text not null default 'diamonds'
 check (currency in ('diamonds','gold'));

create or replace function public.tm_get_random_merc_board(p_character_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_economy_actor(p_character_id);
begin
 return jsonb_build_object(
  'registeredCount',(select count(*) from public.tm_merc_listings
    where coalesce((snapshot->>'level')::int,0)>=30),
  'availableCount',(select count(*) from public.tm_merc_listings l
    join public.tm_beta_account_assets a on a.user_id=l.user_id
    where l.user_id<>actor and coalesce((l.snapshot->>'level')::int,0)>=30
     and jsonb_typeof(a.snapshot #> array['characters',l.character_id,'inventory'])='array'
     and not exists(select 1 from public.tm_paid_merc_contracts c where c.merc_user_id=l.user_id
       and c.merc_character_id=l.character_id and c.ends_at>now())),
  'activeCount',(select count(*) from public.tm_paid_merc_contracts where hirer_user_id=actor and ends_at>now()),
  'mine',exists(select 1 from public.tm_merc_listings where user_id=actor and character_id=p_character_id),
  'contracts',(select coalesce(jsonb_agg(jsonb_build_object(
    'contractId',c.contract_id,'endsAt',c.ends_at,'snapshot',c.snapshot,'playerId',c.merc_character_id
   ) order by c.started_at),'[]'::jsonb)
   from public.tm_paid_merc_contracts c where c.hirer_user_id=actor
    and c.hirer_character_id=p_character_id and c.ends_at>now()));
end; $$;

create or replace function public.tm_hire_random_merc(
 p_character_id text,p_hours integer,p_request_id uuid,p_assets_revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 receipt public.tm_paid_merc_contracts%rowtype;
 listing public.tm_merc_listings%rowtype;
 buyer public.tm_beta_account_assets%rowtype;
 recipient public.tm_beta_account_assets%rowtype;
 buyer_path text[];
 recipient_path text[];
 bag jsonb;
 recipient_bag jsonb;
 new_bag jsonb := '[]'::jsonb;
 item jsonb;
 stack_count bigint;
 stack_index integer;
 remaining bigint;
 cost integer;
 fee integer;
 points integer := case p_hours when 1 then 10 when 2 then 25 when 4 then 60 when 8 then 150 end;
 started timestamptz;
 contract_day date := public.tm_wallet_task_day();
begin
 if points is null or p_request_id is null then raise exception 'TM_FORMAT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('tm_hire_paid_merc',0));
 select * into receipt from public.tm_paid_merc_contracts where contract_id=p_request_id;
 if found then
  if (receipt.hirer_user_id,receipt.hirer_character_id,receipt.hours,receipt.currency)
   is distinct from (actor,p_character_id,p_hours,'gold') then raise exception 'TM_REQUEST_MISMATCH'; end if;
  return jsonb_build_object('contractId',receipt.contract_id,'snapshot',receipt.snapshot,'playerId',receipt.merc_character_id,
   'endsAt',receipt.ends_at,'replayed',true);
 end if;
 started:=clock_timestamp();
 if (select count(*) from public.tm_paid_merc_contracts where hirer_user_id=actor and ends_at>started)>=3
 then raise exception 'TM_MERC_LIMIT'; end if;
 select l.* into listing from public.tm_merc_listings l join public.tm_beta_account_assets a on a.user_id=l.user_id
 where l.user_id<>actor and coalesce((l.snapshot->>'level')::int,0)>=30
  and jsonb_typeof(a.snapshot #> array['characters',l.character_id,'inventory'])='array'
  and not exists(select 1 from public.tm_paid_merc_contracts c where c.merc_user_id=l.user_id
   and c.merc_character_id=l.character_id and c.ends_at>started)
 order by random() limit 1 for share of l;
 if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;

 perform 1 from public.tm_beta_account_assets where user_id in (actor,listing.user_id) order by user_id for update;
 select * into buyer from public.tm_beta_account_assets where user_id=actor;
 if buyer.revision is distinct from p_assets_revision or buyer.revision is null then raise exception 'TM_MERC_SYNC'; end if;
 select * into recipient from public.tm_beta_account_assets where user_id=listing.user_id;
 buyer_path:=array['characters',p_character_id,'inventory'];
 recipient_path:=array['characters',listing.character_id,'inventory'];
 bag:=buyer.snapshot #> buyer_path;
 recipient_bag:=recipient.snapshot #> recipient_path;
 if jsonb_typeof(bag) is distinct from 'array' or jsonb_typeof(recipient_bag) is distinct from 'array'
  then raise exception 'TM_MERC_SYNC'; end if;
 cost:=100000*p_hours;
 fee:=cost/5;
 remaining:=cost;
 for item in select value from jsonb_array_elements(bag) loop
  if remaining>0 and item->>'key'='etcitem:40308' and item->>'slot' is null then
   stack_count:=(item->>'count')::bigint;
   if stack_count<=remaining then remaining:=remaining-stack_count;continue;end if;
   item:=jsonb_set(item,'{count}',to_jsonb(stack_count-remaining));
   remaining:=0;
  end if;
  new_bag:=new_bag||jsonb_build_array(item);
 end loop;
 if remaining>0 then raise exception 'TM_NO_GOLD'; end if;
 select (n-1)::int,(e->>'count')::bigint into stack_index,stack_count
 from jsonb_array_elements(recipient_bag) with ordinality s(e,n)
 where e->>'key'='etcitem:40308' and e->>'slot' is null and (e->>'count')::bigint<=2147483647-(cost-fee)
 order by n limit 1;
 if found then
  recipient_bag:=jsonb_set(recipient_bag,array[stack_index::text,'count'],to_jsonb(stack_count+cost-fee));
 else
  if jsonb_array_length(recipient_bag)>=200 then raise exception 'TM_MERC_RECIPIENT_BAG'; end if;
  recipient_bag:=recipient_bag||jsonb_build_array(jsonb_build_object(
   'uid',gen_random_uuid(),'key','etcitem:40308','count',cost-fee,'slot',null));
 end if;
 perform public.tm_record_merc_contract_points(listing.user_id,listing.character_id,p_request_id,p_hours);
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,buyer_path,new_bag),
  revision=revision+1,updated_at=now() where user_id=actor returning * into buyer;
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,recipient_path,recipient_bag),
  revision=revision+1,updated_at=now() where user_id=listing.user_id;
 insert into public.tm_paid_merc_contracts(contract_id,hirer_user_id,hirer_character_id,merc_user_id,
  merc_character_id,hours,cost,fee,points_awarded,started_at,ends_at,snapshot,currency)
 values(p_request_id,actor,p_character_id,listing.user_id,listing.character_id,p_hours,cost,fee,points,
  started,started+make_interval(hours=>p_hours),listing.snapshot,'gold') returning * into receipt;
 if exists(select 1 from public.tm_daily_gameplay_goals g where g.user_id=actor
  and g.character_id=p_character_id and g.task_day=contract_day) then
  perform public.tm_record_gameplay_wallet_event(actor,p_character_id,p_request_id,'merc','{}'::jsonb);
 else
  perform public.tm_record_daily_wallet_task(actor,p_character_id,contract_day,5,p_request_id);
 end if;
 return jsonb_build_object('contractId',receipt.contract_id,'snapshot',receipt.snapshot,'playerId',receipt.merc_character_id,
  'endsAt',receipt.ends_at,'replayed',false,'assetsRevision',buyer.revision,'inventory',new_bag,'cost',cost);
end; $$;

revoke all on function public.tm_get_random_merc_board(text),public.tm_hire_random_merc(text,integer,uuid,bigint)
 from public,anon,authenticated;
grant execute on function public.tm_get_random_merc_board(text),public.tm_hire_random_merc(text,integer,uuid,bigint) to authenticated;
do $$
declare legacy regprocedure;
begin
 for legacy in select oid::regprocedure from pg_proc
  where pronamespace='public'::regnamespace and proname in ('tm_hire_merc_listing','tm_hire_paid_merc')
 loop
  execute format('revoke execute on function %s from public,anon,authenticated',legacy);
 end loop;
end; $$;
notify pgrst, 'reload schema';
commit;
