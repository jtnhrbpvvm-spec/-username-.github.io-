-- 天堂測試服的本機遊戲資產存檔。有正式錢包及交易的環境應使用伺服器結算。
begin;

create table if not exists public.tm_beta_assets (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 revision bigint not null default 1 check (revision>0),
 snapshot jsonb not null,
 updated_at timestamptz not null default now(),
 primary key (user_id,character_id)
);
alter table public.tm_beta_assets enable row level security;
revoke all on public.tm_beta_assets from public,anon,authenticated;

create or replace function public.tm_sync_beta_assets(
 p_character_id text,p_revision bigint,p_snapshot jsonb
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 assets public.tm_beta_assets%rowtype;
 stale boolean;
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_revision<0 or jsonb_typeof(p_snapshot) is distinct from 'object' or pg_column_size(p_snapshot)>524288
  or not (p_snapshot ?& array['inventory','diamonds','collection','cards','tdj','bossEnchant'])
  or p_snapshot-array['inventory','diamonds','collection','cards','tdj','bossEnchant'] <> '{}'::jsonb
  or jsonb_typeof(p_snapshot->'inventory') is distinct from 'array'
  or jsonb_typeof(p_snapshot->'collection') is distinct from 'array'
  or jsonb_typeof(p_snapshot->'diamonds') is distinct from 'number'
  or (p_snapshot->>'diamonds') !~ '^[0-9]{1,10}$'
  or (p_snapshot->>'diamonds')::numeric>2147483647
  or jsonb_typeof(p_snapshot->'cards') not in ('object','null')
  or jsonb_typeof(p_snapshot->'tdj') not in ('object','null')
  or jsonb_typeof(p_snapshot->'bossEnchant') not in ('object','null')
  then raise exception 'TM_FORMAT'; end if;
 if jsonb_array_length(p_snapshot->'inventory')>200 then raise exception 'TM_FORMAT'; end if;

 perform 1 from public.tm_player_rosters r
 where r.user_id=actor and exists(
  select 1 from jsonb_array_elements(r.characters) slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;

 insert into public.tm_beta_assets(user_id,character_id,snapshot) values(actor,p_character_id,p_snapshot)
 on conflict do nothing;
 select * into assets from public.tm_beta_assets where user_id=actor and character_id=p_character_id for update;
 stale:=assets.snapshot<>p_snapshot and p_revision is distinct from assets.revision;
 if not stale and assets.snapshot<>p_snapshot then
  update public.tm_beta_assets set snapshot=p_snapshot,revision=revision+1,updated_at=now()
  where user_id=actor and character_id=p_character_id returning * into assets;
 end if;
 return jsonb_build_object('revision',assets.revision,'snapshot',assets.snapshot,'conflict',stale);
end; $$;

revoke all on function public.tm_sync_beta_assets(text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.tm_sync_beta_assets(text,bigint,jsonb) to authenticated;

commit;
