-- Cloud shop ledger. Apply after tianmo-phase2.sql.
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

create table if not exists public.tm_diamond_shop_items (
 user_id uuid not null,
 character_id text not null,
 item_id integer not null,
 quantity integer not null check (quantity>=0),
 primary key(user_id,character_id,item_id),
 foreign key(user_id,character_id) references public.tm_wallets(user_id,character_id) on delete cascade
);

alter table public.tm_diamond_shop_receipts enable row level security;
alter table public.tm_diamond_shop_items enable row level security;
revoke all on public.tm_diamond_shop_receipts,public.tm_diamond_shop_items from public,anon,authenticated;

create or replace function public.tm_buy_diamond_shop_item(
 p_character_id text,p_item_id integer,p_request_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 receipt public.tm_diamond_shop_receipts%rowtype;
 price integer := case p_item_id when 990202 then 300 end;
 remaining integer;
 replayed boolean;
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
  update public.tm_wallets set diamonds=diamonds-price
   where user_id=actor and character_id=p_character_id and diamonds>=price
   returning diamonds into remaining;
  if not found then raise exception 'TM_NO_DIAMONDS'; end if;
  insert into public.tm_diamond_shop_items as items(user_id,character_id,item_id,quantity)
   values(actor,p_character_id,p_item_id,1)
   on conflict(user_id,character_id,item_id) do update set quantity=items.quantity+excluded.quantity;
  insert into public.tm_diamond_shop_receipts(user_id,character_id,request_id,item_id,quantity,cost,diamonds_after)
   values(actor,p_character_id,p_request_id,p_item_id,1,price,remaining) returning * into receipt;
 end if;
 return jsonb_build_object('itemId',receipt.item_id,'quantity',receipt.quantity,'cost',receipt.cost,
  'diamondsAfter',receipt.diamonds_after,'replayed',replayed);
end; $$;

-- Enable player access together with in-game consumption of the cloud item stock.
revoke all on function public.tm_buy_diamond_shop_item(text,integer,uuid) from public,anon,authenticated;

commit;
