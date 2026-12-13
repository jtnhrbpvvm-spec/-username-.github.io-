-- Apply after tianmo-phase2.sql. Only changes new draws.
begin;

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

  for draw_index in 1..p_count loop
   award:=public.tm_pick_gacha(p_kind,0);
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

commit;
