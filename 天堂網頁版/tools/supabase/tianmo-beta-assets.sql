-- 天堂測試服資產：每個帳號的角色背包、收藏與共用倉庫同次寫入。
begin;

create table if not exists public.tm_beta_account_assets (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 1 check (revision>0),
 snapshot jsonb not null,
 updated_at timestamptz not null default now()
);
alter table public.tm_beta_account_assets enable row level security;
revoke all on public.tm_beta_account_assets from public,anon,authenticated;

create or replace function public.tm_sync_beta_account_assets(p_revision bigint,p_snapshot jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 roster jsonb;
 assets public.tm_beta_account_assets%rowtype;
 cid text;
 entry jsonb;
 bag jsonb;
 stale boolean;
 item_count integer;
 distinct_count integer;
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_revision<0 or jsonb_typeof(p_snapshot) is distinct from 'object' or pg_column_size(p_snapshot)>2097152
  or not (p_snapshot ?& array['characters','warehouse'])
  or p_snapshot-array['characters','warehouse'] <> '{}'::jsonb
  or jsonb_typeof(p_snapshot->'characters') is distinct from 'object'
  or jsonb_typeof(p_snapshot->'warehouse') is distinct from 'array'
  then raise exception 'TM_FORMAT'; end if;

 select characters into roster from public.tm_player_rosters where user_id=actor for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 if (select count(*) from jsonb_each(p_snapshot->'characters')) <>
  (select count(*) from jsonb_array_elements(roster) slot where slot<>'null'::jsonb)
  then raise exception 'TM_CHARACTER'; end if;

 bag:=p_snapshot->'warehouse';
 if jsonb_array_length(bag)>250 or exists(
  select 1 from jsonb_array_elements(bag) item where item->>'slot' is not null
 ) then raise exception 'TM_FORMAT'; end if;
 for cid,entry in select key,value from jsonb_each(p_snapshot->'characters') loop
  if not exists(select 1 from jsonb_array_elements(roster) slot where slot->>'id'=cid)
   then raise exception 'TM_CHARACTER'; end if;
  if jsonb_typeof(entry) is distinct from 'object'
   or not (entry ?& array['inventory','diamonds','collection','cards','tdj','bossEnchant'])
   or entry-array['inventory','diamonds','collection','cards','tdj','bossEnchant'] <> '{}'::jsonb
   or jsonb_typeof(entry->'inventory') is distinct from 'array'
   or jsonb_typeof(entry->'collection') is distinct from 'array'
   or jsonb_typeof(entry->'diamonds') is distinct from 'number'
   or (entry->>'diamonds') !~ '^[0-9]{1,10}$'
   or (entry->>'diamonds')::numeric>2147483647
   or jsonb_typeof(entry->'cards') not in ('object','null')
   or jsonb_typeof(entry->'tdj') not in ('object','null')
   or jsonb_typeof(entry->'bossEnchant') not in ('object','null')
   then raise exception 'TM_FORMAT'; end if;
  if jsonb_array_length(entry->'inventory')>200 then raise exception 'TM_FORMAT'; end if;
  bag:=bag||(entry->'inventory');
 end loop;
 -- 同一件裝備不能同時出現在兩個角色背包或共用倉庫。
 select count(*),count(distinct item->>'uid') into item_count,distinct_count
 from jsonb_array_elements(bag) item;
 if item_count<>distinct_count or exists(
  select 1 from jsonb_array_elements(bag) item where
   jsonb_typeof(item->'uid') is distinct from 'string'
   or char_length(item->>'uid') not between 1 and 80
 ) then raise exception 'TM_DUPLICATE_ITEM'; end if;

 insert into public.tm_beta_account_assets(user_id,snapshot) values(actor,p_snapshot) on conflict do nothing;
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 stale:=assets.snapshot<>p_snapshot and p_revision is distinct from assets.revision;
 if not stale and assets.snapshot<>p_snapshot then
  update public.tm_beta_account_assets set snapshot=p_snapshot,revision=revision+1,updated_at=now()
  where user_id=actor returning * into assets;
 end if;
 return jsonb_build_object('revision',assets.revision,'snapshot',assets.snapshot,'conflict',stale);
end; $$;

revoke all on function public.tm_sync_beta_account_assets(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.tm_sync_beta_account_assets(bigint,jsonb) to authenticated;

commit;
