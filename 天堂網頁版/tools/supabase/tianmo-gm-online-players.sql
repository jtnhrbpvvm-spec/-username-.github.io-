-- Apply after tianmo-gm.sql.
begin;

create table if not exists public.tm_player_presence (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 session_id uuid not null,
 seen_at timestamptz not null,
 primary key(user_id,character_id)
);
create index if not exists tm_player_presence_seen_at_idx on public.tm_player_presence(seen_at);
alter table public.tm_player_presence enable row level security;
revoke all on public.tm_player_presence from public,anon,authenticated;

create or replace function public.tm_update_player_presence(p_character text,p_session uuid,p_online boolean)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or p_session is null or char_length(coalesce(p_character,'')) not between 1 and 100 then
  raise exception 'TM_PRESENCE_INVALID';
 end if;
 if p_online is true then
  if not exists(select 1 from public.tm_player_rosters r, jsonb_array_elements(r.characters) c
    where r.user_id=actor and c->>'id'=p_character) then return; end if;
  insert into public.tm_player_presence(user_id,character_id,session_id,seen_at)
   values(actor,p_character,p_session,statement_timestamp())
   on conflict(user_id,character_id) do update set session_id=excluded.session_id,seen_at=excluded.seen_at;
 else
  delete from public.tm_player_presence where user_id=actor and character_id=p_character and session_id=p_session;
 end if;
end; $$;

create or replace function public.tm_gm_online_players()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return (select coalesce(jsonb_agg(jsonb_build_object(
  'characterId',p.character_id,'name',c->>'name','role',c->>'role',
  'gm',exists(select 1 from public.tm_staff_roles s where s.user_id=p.user_id and s.role in ('gm','admin'))
 ) order by c->>'name',p.character_id),'[]'::jsonb)
 from public.tm_player_presence p join public.tm_player_rosters r on r.user_id=p.user_id
 cross join lateral jsonb_array_elements(r.characters) c
 where p.seen_at>statement_timestamp()-interval '3 minutes' and c->>'id'=p.character_id);
end; $$;

revoke all on function public.tm_update_player_presence(text,uuid,boolean),public.tm_gm_online_players() from public,anon,authenticated;
grant execute on function public.tm_update_player_presence(text,uuid,boolean),public.tm_gm_online_players() to authenticated;
notify pgrst, 'reload schema';
commit;
