-- Apply after the account assets, account safety and GM migrations.
begin;

create table if not exists public.tm_account_check_ins (
 user_id uuid not null references auth.users(id) on delete cascade,
 check_day date not null,
 reward_day integer not null check (reward_day between 1 and 30),
 character_id text not null,
 item_id integer not null,
 quantity integer not null check (quantity > 0),
 claimed_at timestamptz not null default now(),
 primary key (user_id,check_day),
 unique (user_id,reward_day)
);
alter table public.tm_account_check_ins enable row level security;
revoke all on public.tm_account_check_ins from public,anon,authenticated;

create or replace function public.tm_account_check_in_state(p_user uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'days',count(*)::integer,
  'lastDay',coalesce(max(check_day)::text,''),
  'today',((now() at time zone 'Asia/Taipei')::date)::text,
  'available',count(*)<30 and coalesce(max(check_day)<(now() at time zone 'Asia/Taipei')::date,true)
 )
 from public.tm_account_check_ins where user_id=p_user;
$$;

create or replace function public.tm_get_account_check_in()
returns jsonb language sql stable security definer set search_path='' as $$
 select public.tm_account_check_in_state((select auth.uid()));
$$;

create or replace function public.tm_claim_account_check_in(p_character_id text,p_assets_revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 assets public.tm_beta_account_assets%rowtype;
 state jsonb;
 day date:=(now() at time zone 'Asia/Taipei')::date;
 ordinal integer;
 item integer;
 amount integer;
 item_key text;
 bag_path text[]:=array['characters',p_character_id,'inventory'];
 bag jsonb;
 stack_index integer;
 reward_items integer[]:=array[
  990105,44104,40087,40074,140074,40733,49138,44104,40074,140087,
  40087,40733,49138,44104,990105,40074,40087,40733,49138,990105,
  44104,40087,40074,40733,40308,49138,44104,40074,40087,990105
 ];
 reward_counts integer[]:=array[
  1,1,1,1,1,5,5,1,1,1,1,5,5,1,3,1,1,5,5,5,1,1,1,5,10000000,5,1,1,1,10
 ];
begin
 -- This row is shared by all characters on the account, including two simultaneous devices.
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 if not found then raise exception 'TM_CHECK_IN_SYNC'; end if;
 state:=public.tm_account_check_in_state(actor);
 if not (state->>'available')::boolean then return jsonb_build_object('progress',state,'granted',false); end if;
 bag:=assets.snapshot#>bag_path;
 if assets.revision is distinct from p_assets_revision or jsonb_typeof(bag) is distinct from 'array' then
  raise exception 'TM_CHECK_IN_SYNC';
 end if;

 ordinal:=(state->>'days')::integer+1;
 item:=reward_items[ordinal];
 amount:=reward_counts[ordinal];
 item_key:='etcitem:'||item;
 select (n-1)::integer into stack_index
 from jsonb_array_elements(bag) with ordinality s(entry,n)
 where entry->>'key'=item_key and entry->>'slot' is null and not (entry ? 'locked')
  and coalesce(entry->>'enchant','0')='0' and coalesce(entry->>'bless','1')='1'
  and (entry->>'count')::bigint between 1 and 2147483647-amount
 order by n limit 1;
 if stack_index is null then
  if jsonb_array_length(bag)>=200 then raise exception 'TM_CHECK_IN_BAG_FULL'; end if;
  bag:=bag||jsonb_build_array(jsonb_build_object('uid',gen_random_uuid(),'key',item_key,'count',amount,'slot',null));
 else
  bag:=jsonb_set(bag,array[stack_index::text,'count'],to_jsonb((bag->stack_index->>'count')::bigint+amount));
 end if;
 insert into public.tm_account_check_ins(user_id,check_day,reward_day,character_id,item_id,quantity)
 values(actor,day,ordinal,p_character_id,item,amount);
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,bag_path,bag),revision=revision+1,updated_at=now()
 where user_id=actor returning * into assets;
 return jsonb_build_object('progress',jsonb_build_object('days',ordinal,'lastDay',day,'today',day,'available',false),
  'granted',true,'itemId',item,'quantity',amount,'inventory',bag,'assetsRevision',assets.revision);
end;
$$;

create or replace function public.tm_gm_account_check_in(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return public.tm_account_check_in_state(p_user)||jsonb_build_object('history',(
  select coalesce(jsonb_agg(jsonb_build_object('date',check_day,'day',reward_day,'characterId',character_id,
   'itemId',item_id,'quantity',quantity) order by reward_day desc),'[]'::jsonb)
  from public.tm_account_check_ins where user_id=p_user
 ));
end;
$$;

revoke all on function public.tm_account_check_in_state(uuid),public.tm_get_account_check_in(),
 public.tm_claim_account_check_in(text,bigint),public.tm_gm_account_check_in(uuid) from public,anon,authenticated;
grant execute on function public.tm_get_account_check_in(),public.tm_claim_account_check_in(text,bigint),
 public.tm_gm_account_check_in(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
