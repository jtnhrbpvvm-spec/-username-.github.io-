-- Apply after the GM warehouse migrations. Reapply this file if a warehouse migration is rerun.
begin;

alter table public.tm_gm_warehouse_deliveries
 add column if not exists claim_by_mail boolean not null default false,
 add column if not exists claimed_character_id text;
alter table public.tm_gm_warehouse_deliveries alter column claim_by_mail set default true;

create index if not exists tm_gm_warehouse_deliveries_user_idx
 on public.tm_gm_warehouse_deliveries(user_id);

create table if not exists public.tm_gm_inbox_dismissals (
 request_id uuid not null,
 user_id uuid not null,
 primary key(request_id,user_id),
 foreign key(request_id,user_id) references public.tm_gm_warehouse_deliveries(request_id,user_id) on delete cascade
);
alter table public.tm_gm_inbox_dismissals enable row level security;
revoke all on public.tm_gm_inbox_dismissals from public,anon,authenticated;

create or replace function public.tm_deliver_gm_warehouse(p_user uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare
 assets public.tm_beta_account_assets%rowtype;
 delivery public.tm_gm_warehouse_deliveries%rowtype;
 storage jsonb; stackable boolean; slot_index integer; amount integer;
 delivered_count integer:=0;
begin
 if not exists(select 1 from public.tm_gm_warehouse_deliveries where user_id=p_user and not delivered and not claim_by_mail) then return 0; end if;
 select * into assets from public.tm_beta_account_assets where user_id=p_user for update;
 if not found or jsonb_typeof(assets.snapshot->'warehouse') is distinct from 'array' then return 0; end if;
 storage:=assets.snapshot->'warehouse';
 for delivery in select d.* from public.tm_gm_warehouse_deliveries d join public.tm_gm_actions a using(request_id)
  where d.user_id=p_user and not d.delivered and not d.claim_by_mail order by a.created_at,d.request_id
 loop
  stackable:=public.tm_gm_item_stackable(delivery.item_key);
  if stackable is null then continue; end if;
  slot_index:=null;
  if stackable then
   select (n-1)::int into slot_index from jsonb_array_elements(storage) with ordinality s(e,n)
   where e->>'key'=delivery.item_key and e->>'slot' is null and not (e ? 'locked')
    and (e->>'count')::bigint<=2147483647-delivery.quantity order by n limit 1;
  end if;
  if slot_index is not null then
   storage:=jsonb_set(storage,array[slot_index::text,'count'],
    to_jsonb((storage->slot_index->>'count')::bigint+delivery.quantity));
  else
   amount:=case when stackable then 1 else delivery.quantity end;
   if jsonb_array_length(storage)+amount>250 then continue; end if;
   storage:=storage||(select jsonb_agg(jsonb_build_object('uid',gen_random_uuid(),'key',delivery.item_key,
    'count',case when stackable then delivery.quantity else 1 end,'slot',null)) from generate_series(1,amount));
  end if;
  update public.tm_gm_warehouse_deliveries set delivered=true where request_id=delivery.request_id and user_id=p_user;
  delivered_count:=delivered_count+1;
 end loop;
 if delivered_count>0 then
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{warehouse}',storage),
   revision=revision+1,updated_at=now() where user_id=p_user;
 end if;
 return delivered_count;
end; $$;

create or replace function public.tm_get_gm_inbox()
returns jsonb
language sql stable security definer set search_path=''
as $$
 select coalesce(jsonb_agg(to_jsonb(m) order by m.claimable desc,m."sentAt" desc,m.id desc),'[]'::jsonb)
 from (
  select d.request_id as id,d.item_key as "itemKey",d.quantity,d.delivered,
         d.claim_by_mail and not d.delivered as claimable,
         d.claimed_character_id is not null as claimed,
         a.created_at as "sentAt",a.payload->>'reason' as reason
  from public.tm_gm_warehouse_deliveries d
  join public.tm_gm_actions a on a.request_id=d.request_id
  where d.user_id=(select auth.uid()) and a.kind='gift'
   and not exists (
    select 1 from public.tm_gm_inbox_dismissals hidden
    where hidden.request_id=d.request_id and hidden.user_id=d.user_id
   )
  order by claimable desc,a.created_at desc,d.request_id desc
  limit 50
 ) m;
$$;

create or replace function public.tm_delete_gm_inbox_message(p_request_id uuid)
returns void
language sql security definer set search_path=''
as $$
 insert into public.tm_gm_inbox_dismissals(request_id,user_id)
 select d.request_id,d.user_id
 from public.tm_gm_warehouse_deliveries d
 where d.request_id=p_request_id and d.user_id=(select auth.uid()) and (not d.claim_by_mail or d.delivered)
 on conflict(request_id,user_id) do nothing;
$$;

create or replace function public.tm_claim_gm_inbox_message(p_character_id text,p_request_id uuid,p_assets_revision bigint)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 assets public.tm_beta_account_assets%rowtype;
 delivery public.tm_gm_warehouse_deliveries%rowtype;
 bag_path text[]:=array['characters',p_character_id,'inventory'];
 bag jsonb;
 stackable boolean;
 slot_index integer;
 slots_needed integer;
begin
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 select * into delivery from public.tm_gm_warehouse_deliveries
  where user_id=actor and request_id=p_request_id for update;
 if not found or not delivery.claim_by_mail then raise exception 'TM_MAIL_UNAVAILABLE'; end if;
 if delivery.delivered then return jsonb_build_object('alreadyClaimed',true); end if;
 bag:=assets.snapshot#>bag_path;
 if assets.revision is null or assets.revision is distinct from p_assets_revision
  or jsonb_typeof(bag) is distinct from 'array' then raise exception 'TM_MAIL_SYNC'; end if;
 stackable:=public.tm_gm_item_stackable(delivery.item_key);
 if stackable is null then raise exception 'TM_MAIL_UNAVAILABLE'; end if;
 if stackable then
  select (n-1)::integer into slot_index from jsonb_array_elements(bag) with ordinality s(item,n)
   where item->>'key'=delivery.item_key and item->>'slot' is null and not (item ? 'locked')
    and coalesce(item->>'enchant','0')='0' and coalesce(item->>'bless','1')='1'
    and (item->>'count')::bigint between 1 and 2147483647-delivery.quantity order by n limit 1;
 end if;
 if slot_index is not null then
  bag:=jsonb_set(bag,array[slot_index::text,'count'],to_jsonb((bag->slot_index->>'count')::bigint+delivery.quantity));
 else
  slots_needed:=case when stackable then 1 else delivery.quantity end;
  if jsonb_array_length(bag)+slots_needed>200 then raise exception 'TM_MAIL_BAG_FULL'; end if;
  bag:=bag||(select jsonb_agg(jsonb_build_object('uid',gen_random_uuid(),'key',delivery.item_key,
   'count',case when stackable then delivery.quantity else 1 end,'slot',null)) from generate_series(1,slots_needed));
 end if;
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,bag_path,bag),
  revision=revision+1,updated_at=now() where user_id=actor returning * into assets;
 update public.tm_gm_warehouse_deliveries set delivered=true,claimed_character_id=p_character_id
  where request_id=p_request_id and user_id=actor;
 return jsonb_build_object('inventory',bag,'assetsRevision',assets.revision);
end;
$$;

revoke all on function public.tm_get_gm_inbox() from public,anon,authenticated;
grant execute on function public.tm_get_gm_inbox() to authenticated;
revoke all on function public.tm_delete_gm_inbox_message(uuid) from public,anon,authenticated;
grant execute on function public.tm_delete_gm_inbox_message(uuid) to authenticated;
revoke all on function public.tm_claim_gm_inbox_message(text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.tm_claim_gm_inbox_message(text,uuid,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
