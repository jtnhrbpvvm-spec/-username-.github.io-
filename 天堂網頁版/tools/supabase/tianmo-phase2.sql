-- 天堂第二階段 A：角色錢包、鑽石百貨及雲端獎品。
begin;

create table if not exists public.tm_gacha_pool (
 kind text not null check (kind in ('doll','wuhun','style')),
 rank smallint not null check (rank>=0),
 tier text not null,
 weight integer not null check (weight>0),
 items jsonb not null check (jsonb_typeof(items)='array' and jsonb_array_length(items)>0),
 primary key (kind,rank)
);
create table if not exists public.tm_wallets (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 diamonds integer not null default 0 check (diamonds>=0),
 tickets integer not null default 0 check (tickets>=0),
 primary key (user_id,character_id)
);
create table if not exists public.tm_gacha_prizes (
 user_id uuid not null,
 character_id text not null,
 kind text not null check (kind in ('doll','wuhun','style')),
 item_id text not null,
 tier text not null,
 quantity integer not null check (quantity>0),
 primary key (user_id,character_id,kind,item_id),
 foreign key (user_id,character_id) references public.tm_wallets(user_id,character_id) on delete cascade
);
create table if not exists public.tm_gacha_receipts (
 user_id uuid not null,
 character_id text not null,
 request_id uuid not null,
 kind text not null check (kind in ('doll','wuhun','style')),
 draws smallint not null check (draws in (1,10)),
 tickets_spent integer not null check (tickets_spent between 0 and draws),
 diamonds_spent integer not null check (diamonds_spent>=0),
 tickets_after integer not null check (tickets_after>=0),
 diamonds_after integer not null check (diamonds_after>=0),
 results jsonb not null,
 created_at timestamptz not null default now(),
 primary key (user_id,character_id,request_id),
 foreign key (user_id,character_id) references public.tm_wallets(user_id,character_id) on delete cascade
);

alter table public.tm_gacha_pool enable row level security;
alter table public.tm_wallets enable row level security;
alter table public.tm_gacha_prizes enable row level security;
alter table public.tm_gacha_receipts enable row level security;
revoke all on public.tm_gacha_pool,public.tm_wallets,public.tm_gacha_prizes,public.tm_gacha_receipts from public,anon,authenticated;

create or replace function public.tm_economy_actor(p_character_id text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 perform 1 from public.tm_player_rosters r
 where r.user_id=actor and exists(
  select 1 from jsonb_array_elements(r.characters) as slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 return actor;
end; $$;

-- 使用 PostgreSQL 的加密 UUID 亂數，取不含版本及變體位的 28 位元。
create or replace function public.tm_gacha_random() returns double precision
language sql volatile set search_path='' as $$
 select (('x'||substr(gen_random_uuid()::text,1,7))::bit(28)::integer)::double precision / 268435456;
$$;
create or replace function public.tm_pick_gacha(p_kind text,p_min_rank integer) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 selected record;
 cutoff double precision;
begin
 select public.tm_gacha_random()*sum(weight) into cutoff
 from public.tm_gacha_pool where kind=p_kind and rank>=p_min_rank;
 select p.rank,p.tier,p.items into selected
 from (
  select rank,tier,items,sum(weight) over (order by rank) as ceiling
  from public.tm_gacha_pool where kind=p_kind and rank>=p_min_rank
 ) p where p.ceiling>cutoff order by p.rank limit 1;
 if not found then raise exception 'TM_POOL'; end if;
 return jsonb_build_object('rank',selected.rank,'tier',selected.tier,
  'id',selected.items -> floor(public.tm_gacha_random()*jsonb_array_length(selected.items))::integer);
end; $$;

create or replace function public.tm_get_gacha_economy(p_character_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_economy_actor(p_character_id);
begin
 return jsonb_build_object(
  'wallet',coalesce((select jsonb_build_object('diamonds',diamonds,'tickets',tickets)
   from public.tm_wallets where user_id=actor and character_id=p_character_id),
   jsonb_build_object('diamonds',0,'tickets',0)),
  'prizes',coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'id',item_id,'tier',tier,'quantity',quantity)
   order by kind,tier,item_id) from public.tm_gacha_prizes where user_id=actor and character_id=p_character_id),'[]'::jsonb)
 );
end; $$;

create or replace function public.tm_draw_gacha(
 p_character_id text,p_request_id uuid,p_kind text,p_count integer,p_expected_tickets integer
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 wallet public.tm_wallets%rowtype;
 receipt public.tm_gacha_receipts%rowtype;
 use_tickets integer;
 use_diamonds integer;
 awards jsonb := '[]'::jsonb;
 award jsonb;
 rank_floor integer;
begin
 if p_request_id is null or p_kind is null or p_kind not in ('doll','wuhun','style')
  or p_count is null or p_count not in (1,10)
  or p_expected_tickets is null or p_expected_tickets not between 0 and p_count
  then raise exception 'TM_FORMAT'; end if;

 insert into public.tm_wallets(user_id,character_id) values(actor,p_character_id) on conflict do nothing;
 select * into wallet from public.tm_wallets where user_id=actor and character_id=p_character_id for update;
 select * into receipt from public.tm_gacha_receipts
 where user_id=actor and character_id=p_character_id and request_id=p_request_id;
 if found then
  if receipt.kind<>p_kind or receipt.draws<>p_count or receipt.tickets_spent<>p_expected_tickets
   then raise exception 'TM_REQUEST_MISMATCH'; end if;
 else
  use_tickets:=least(wallet.tickets,p_count);
  if use_tickets<>p_expected_tickets then raise exception 'TM_QUOTE_CHANGED'; end if;
  use_diamonds:=(p_count-use_tickets)*case when p_count=1 then 300 else 280 end;
  if wallet.diamonds<use_diamonds then raise exception 'TM_NO_DIAMONDS'; end if;

  rank_floor:=0;
  for draw_index in 1..p_count loop
   award:=public.tm_pick_gacha(p_kind,0);
   if draw_index=10 and p_kind<>'style' and rank_floor=0 and (award->>'rank')::integer=0 then
    award:=public.tm_pick_gacha(p_kind,1);
   end if;
   rank_floor:=greatest(rank_floor,(award->>'rank')::integer);
   insert into public.tm_gacha_prizes(user_id,character_id,kind,item_id,tier,quantity)
   values(actor,p_character_id,p_kind,award->>'id',award->>'tier',1)
   on conflict(user_id,character_id,kind,item_id)
   do update set quantity=tm_gacha_prizes.quantity+1,tier=excluded.tier;
   awards:=awards||jsonb_build_array(award-'rank');
  end loop;

  update public.tm_wallets set diamonds=diamonds-use_diamonds,tickets=tickets-use_tickets
  where user_id=actor and character_id=p_character_id returning * into wallet;
  insert into public.tm_gacha_receipts(user_id,character_id,request_id,kind,draws,tickets_spent,diamonds_spent,
   tickets_after,diamonds_after,results)
  values(actor,p_character_id,p_request_id,p_kind,p_count,use_tickets,use_diamonds,wallet.tickets,wallet.diamonds,awards)
  returning * into receipt;
 end if;
 return public.tm_get_gacha_economy(p_character_id)||jsonb_build_object(
  'receipt',jsonb_build_object('requestId',receipt.request_id,'results',receipt.results,
   'ticketsSpent',receipt.tickets_spent,'diamondsSpent',receipt.diamonds_spent));
end; $$;

revoke all on function public.tm_economy_actor(text),public.tm_gacha_random(),public.tm_pick_gacha(text,integer),
 public.tm_get_gacha_economy(text),public.tm_draw_gacha(text,uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.tm_get_gacha_economy(text),public.tm_draw_gacha(text,uuid,text,integer,integer) to authenticated;

commit;
