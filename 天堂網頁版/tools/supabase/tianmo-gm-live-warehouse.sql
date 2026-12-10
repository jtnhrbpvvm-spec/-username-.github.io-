-- Apply after tianmo-gm-raffle-warehouse.sql.
begin;

-- A single receipt covers a lost response without applying the same gift twice.
create table if not exists public.tm_gm_live_warehouse_receipts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 before_revision bigint not null,
 after_revision bigint not null,
 before_warehouse jsonb not null,
 delivered_count integer not null
);
alter table public.tm_gm_live_warehouse_receipts enable row level security;
revoke all on public.tm_gm_live_warehouse_receipts from public,anon,authenticated;

create or replace function public.tm_sync_live_gm_warehouse(p_character_id text,p_revision bigint,p_warehouse jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 assets public.tm_beta_account_assets%rowtype;
 receipt public.tm_gm_live_warehouse_receipts%rowtype;
 gifts_delivered integer;
begin
 select * into assets from public.tm_beta_account_assets where user_id=actor;
 if not found then return null; end if;
 select * into receipt from public.tm_gm_live_warehouse_receipts where user_id=actor;
 if receipt.before_revision=p_revision and receipt.after_revision=assets.revision and receipt.before_warehouse=p_warehouse then
  return jsonb_build_object('warehouse',assets.snapshot->'warehouse','revision',assets.revision,'delivered',receipt.delivered_count);
 end if;
 if not exists(select 1 from public.tm_gm_warehouse_deliveries where user_id=actor and not delivered) then return null; end if;
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 if assets.revision is distinct from p_revision or assets.snapshot->'warehouse' is distinct from p_warehouse then return null; end if;
 gifts_delivered:=public.tm_deliver_gm_warehouse(actor);
 if gifts_delivered=0 then return null; end if;
 insert into public.tm_gm_live_warehouse_receipts values(actor,p_revision,p_revision+1,p_warehouse,gifts_delivered)
 on conflict(user_id) do update set before_revision=excluded.before_revision,after_revision=excluded.after_revision,
 before_warehouse=excluded.before_warehouse,delivered_count=excluded.delivered_count;
 select * into assets from public.tm_beta_account_assets where user_id=actor;
 return jsonb_build_object('warehouse',assets.snapshot->'warehouse','revision',assets.revision,'delivered',gifts_delivered);
end; $$;

create or replace function public.tm_gm_action(
 p_request_id uuid,p_kind text,p_payload jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_require_gm();
 prior public.tm_gm_actions%rowtype;
 target_user uuid;
 target_character text;
 selection record;
 item_key text;
 amount integer;
 processed integer := 0;
 pending integer := 0;
 action_result jsonb;
begin
 if p_request_id is null or p_kind is null or p_kind not in ('gift','broadcast','boss')
  or jsonb_typeof(p_payload) is distinct from 'object' or pg_column_size(p_payload)>4096
  or char_length(btrim(coalesce(p_payload->>'reason',''))) not between 1 and 250 then
  raise exception 'TM_FORMAT';
 end if;
 insert into public.tm_gm_actions(request_id,operator_id,kind,payload)
 values(p_request_id,actor,p_kind,p_payload) on conflict do nothing;
 if not found then
  select * into prior from public.tm_gm_actions where request_id=p_request_id;
  if (prior.operator_id,prior.kind,prior.payload) is distinct from (actor,p_kind,p_payload) then
   raise exception 'TM_REQUEST_MISMATCH';
  end if;
  return prior.result;
 end if;

 if p_kind='gift' then
  if coalesce(p_payload->>'scope','') not in ('one','all') then raise exception 'TM_FORMAT'; end if;
  if p_payload->>'scope'='one' then
   target_user:=(p_payload->>'userId')::uuid;
   target_character:=p_payload->>'characterId';
   if target_user is null or target_character is null then raise exception 'TM_CHARACTER'; end if;
  end if;
  item_key:=case p_payload->>'item' when 'raffle_tickets' then 'etcitem:990105' else p_payload->>'item' end;
  amount:=(p_payload->>'quantity')::integer;
  if amount is null or amount not between 1 and 1000000 or item_key is null
   or (item_key<>'diamonds' and public.tm_gm_item_stackable(item_key) is null)
   then raise exception 'TM_FORMAT'; end if;
  for selection in
   select r.user_id,c.id as character_id from public.tm_player_rosters r
   cross join lateral (select slot->>'id' as id from jsonb_array_elements(r.characters) with ordinality s(slot,n)
    where slot->>'id' is not null and (target_character is null or slot->>'id'=target_character) order by n limit 1) c
   where target_user is null or r.user_id=target_user order by r.user_id
  loop
   if item_key='diamonds' then
    perform public.tm_credit_wallet(selection.user_id,selection.character_id,'staff_grant',gen_random_uuid(),amount,0);
   else
    insert into public.tm_gm_warehouse_deliveries values(p_request_id,selection.user_id,item_key,amount,false);
    pending:=pending+1;
   end if;
   processed:=processed+1;
  end loop;
  if target_user is not null and processed=0 then raise exception 'TM_CHARACTER'; end if;
  action_result:=jsonb_build_object('recipients',processed,'pendingWarehouse',pending);
 elsif p_kind='broadcast' then
  if char_length(btrim(coalesce(p_payload->>'message',''))) not between 1 and 250 then raise exception 'TM_FORMAT'; end if;
  action_result:=jsonb_build_object('recorded',true);
 else
  if coalesce(p_payload->>'mapId','') !~ '^[0-9]{1,9}$'
   or coalesce(p_payload->>'npcId','') !~ '^[1-9][0-9]{0,8}$' then raise exception 'TM_FORMAT'; end if;
  action_result:=jsonb_build_object('queued',true);
 end if;
 update public.tm_gm_actions set result=action_result where request_id=p_request_id;
 return action_result;
end; $$;


revoke all on function public.tm_sync_live_gm_warehouse(text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.tm_sync_live_gm_warehouse(text,bigint,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
