-- Cloud shop ledger. Apply after tianmo-phase2.sql and tianmo-beta-assets.sql.
begin;

create table if not exists public.tm_diamond_shop_receipts (
 user_id uuid not null,
 character_id text not null,
 request_id uuid not null,
 item_id integer not null,
 quantity integer not null check (quantity>0),
 cost integer not null check (cost>0),
 diamonds_after integer not null check (diamonds_after>=0),
 created_at timestamptz not null default now(),
 primary key(user_id,character_id,request_id),
 foreign key(user_id,character_id) references public.tm_wallets(user_id,character_id) on delete cascade
);

alter table public.tm_diamond_shop_receipts enable row level security;
revoke all on public.tm_diamond_shop_receipts from public,anon,authenticated;

create or replace function public.tm_buy_diamond_shop_item(
 p_character_id text,p_item_id integer,p_request_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 receipt public.tm_diamond_shop_receipts%rowtype;
 price integer := case p_item_id when 990202 then 300 end;
 remaining integer;
 replayed boolean;
 assets public.tm_beta_account_assets%rowtype;
 inventory jsonb;
begin
 if price is null or p_request_id is null then raise exception 'TM_FORMAT'; end if;
 perform 1 from public.tm_wallets where user_id=actor and character_id=p_character_id for update;
 if not found then raise exception 'TM_NO_DIAMONDS'; end if;
 select * into receipt from public.tm_diamond_shop_receipts where user_id=actor
  and character_id=p_character_id and request_id=p_request_id;
 replayed:=found;
 if replayed then
  if receipt.item_id<>p_item_id then raise exception 'TM_REQUEST_MISMATCH'; end if;
 else
  select * into assets from public.tm_beta_account_assets where user_id=actor for update;
  inventory:=assets.snapshot #> array['characters',p_character_id,'inventory'];
  if jsonb_typeof(inventory) is distinct from 'array' then raise exception 'TM_SHOP_SYNC'; end if;
  if jsonb_array_length(inventory)>=200 then raise exception 'TM_SHOP_BAG_FULL'; end if;
  update public.tm_wallets set diamonds=diamonds-price
   where user_id=actor and character_id=p_character_id and diamonds>=price
   returning diamonds into remaining;
  if not found then raise exception 'TM_NO_DIAMONDS'; end if;
  inventory:=inventory||jsonb_build_array(jsonb_build_object(
   'uid',gen_random_uuid(),'key','etcitem:'||p_item_id,'count',1,'slot',null));
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,array['characters',p_character_id,'inventory'],inventory),
   revision=revision+1,updated_at=now() where user_id=actor;
  insert into public.tm_diamond_shop_receipts(user_id,character_id,request_id,item_id,quantity,cost,diamonds_after)
   values(actor,p_character_id,p_request_id,p_item_id,1,price,remaining) returning * into receipt;
 end if;
 return jsonb_build_object('itemId',receipt.item_id,'quantity',receipt.quantity,'cost',receipt.cost,
  'diamondsAfter',receipt.diamonds_after,'replayed',replayed);
end; $$;

revoke all on function public.tm_buy_diamond_shop_item(text,integer,uuid) from public,anon,authenticated;
grant execute on function public.tm_buy_diamond_shop_item(text,integer,uuid) to authenticated;
notify pgrst, 'reload schema';

commit;
