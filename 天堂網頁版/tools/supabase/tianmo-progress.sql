-- 天堂測試服的角色經驗同步。需先執行 tianmo-phase1.sql。
begin;

create table if not exists public.tm_character_progress (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 experience bigint not null default 0 check (experience between 0 and 49136130653),
 revision bigint not null default 0 check (revision>=0),
 updated_at timestamptz not null default now(),
 primary key (user_id,character_id)
);
alter table public.tm_character_progress enable row level security;
revoke all on public.tm_character_progress from public,anon,authenticated;

create or replace function public.tm_sync_experience(
 p_character_id text,p_experience bigint,p_revision bigint
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 progress public.tm_character_progress%rowtype;
 next_experience bigint;
 stale boolean;
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_experience is null or p_experience not between 0 and 49136130653 or p_revision<0
  then raise exception 'TM_FORMAT'; end if;
 perform 1 from public.tm_player_rosters r
 where r.user_id=actor and exists(
  select 1 from jsonb_array_elements(r.characters) slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;

 insert into public.tm_character_progress(user_id,character_id) values(actor,p_character_id) on conflict do nothing;
 select * into progress from public.tm_character_progress where user_id=actor and character_id=p_character_id for update;
 stale:=p_revision is not null and p_revision<>progress.revision and p_experience<>progress.experience;
 if not stale then
  -- 首次匯入取較高經驗；版本一致時也保存遊戲本身的死亡扣經驗。
  next_experience:=case when p_revision is null then greatest(p_experience,progress.experience) else p_experience end;
  if next_experience<>progress.experience then
   update public.tm_character_progress set experience=next_experience,revision=revision+1,updated_at=now()
   where user_id=actor and character_id=p_character_id returning * into progress;
  end if;
 end if;
 return jsonb_build_object('experience',progress.experience,'revision',progress.revision,'conflict',stale);
end; $$;

revoke all on function public.tm_sync_experience(text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.tm_sync_experience(text,bigint,bigint) to authenticated;

commit;
