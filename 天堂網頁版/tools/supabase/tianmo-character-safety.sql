-- Apply after tianmo-character-vitals.sql.
begin;
create table if not exists public.tm_character_safety (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 disabled boolean not null,
 reason text not null,
 operator_id uuid not null,
 updated_at timestamptz not null default now(),
 primary key(user_id,character_id)
);
create table if not exists public.tm_character_safety_log (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 kind text not null check(kind in ('rejected','corrected','disabled','unlocked')),
 reason text not null,
 operator_id uuid,
 created_at timestamptz not null default now()
);
create index if not exists tm_character_safety_log_character on public.tm_character_safety_log(user_id,character_id,id desc);
alter table public.tm_character_safety enable row level security;
alter table public.tm_character_safety_log enable row level security;
revoke all on public.tm_character_safety,public.tm_character_safety_log from public,anon,authenticated;

create or replace function public.tm_character_access(p_character_id text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.tm_player_rosters r where r.user_id=auth.uid()
  and exists(select 1 from jsonb_array_elements(r.characters) c where c->>'id'=p_character_id))
  and not exists(select 1 from public.tm_character_safety s where s.user_id=auth.uid()
   and s.character_id=p_character_id and s.disabled);
$$;

create or replace function public.tm_log_character_anomaly(p_user uuid,p_character text,p_kind text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.tm_character_safety_log where user_id=p_user and character_id=p_character
  and kind=p_kind and reason=p_reason and created_at>clock_timestamp()-interval '1 minute') then
  insert into public.tm_character_safety_log(user_id,character_id,kind,reason) values(p_user,p_character,p_kind,p_reason);
 end if;
end; $$;

create or replace function public.tm_gm_character_safety(p_user uuid,p_character text,p_action text,p_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare gm uuid:=public.tm_require_gm();
begin
 if p_action is null or p_action not in ('read','disable','unlock') then raise exception 'TM_FORMAT'; end if;
 perform 1 from public.tm_player_rosters r where r.user_id=p_user and exists(
  select 1 from jsonb_array_elements(r.characters) c where c->>'id'=p_character) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 if p_action<>'read' then
  if char_length(btrim(coalesce(p_reason,''))) not between 1 and 250 then raise exception 'TM_FORMAT'; end if;
  insert into public.tm_character_safety as s(user_id,character_id,disabled,reason,operator_id)
  values(p_user,p_character,p_action='disable',btrim(p_reason),gm)
  on conflict(user_id,character_id) do update set disabled=excluded.disabled,reason=excluded.reason,
   operator_id=excluded.operator_id,updated_at=now() where s.disabled is distinct from excluded.disabled;
  if found then
   insert into public.tm_character_safety_log(user_id,character_id,kind,reason,operator_id)
   values(p_user,p_character,case p_action when 'disable' then 'disabled' else 'unlocked' end,btrim(p_reason),gm);
  end if;
 end if;
 return jsonb_build_object('disabled',coalesce((select s.disabled from public.tm_character_safety s
  where s.user_id=p_user and s.character_id=p_character),false),'logs',
  (select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'reason',reason,'at',created_at) order by id desc),'[]')
   from (select id,kind,reason,created_at from public.tm_character_safety_log where user_id=p_user and character_id=p_character
    order by id desc limit 30) recent));
end; $$;

create or replace function public.tm_sync_character_checkpoint(
 p_character_id text,p_experience bigint,p_revision bigint,p_checkpoint jsonb
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 progress public.tm_character_progress%rowtype;
 next_experience bigint;
 next_checkpoint jsonb;
 stale boolean;
 character_data jsonb;
 validated jsonb;
 corrected boolean:=false;
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 select slot into character_data from public.tm_player_rosters r
 cross join lateral jsonb_array_elements(r.characters) slot
 where r.user_id=actor and slot->>'id'=p_character_id for share of r;
 if not found then raise exception 'TM_CHARACTER'; end if;

 if not public.tm_character_access(p_character_id) then return jsonb_build_object('error','TM_CHARACTER_DISABLED'); end if;
 if p_experience is null or p_experience not between 0 and 49136130653 or p_revision<0
  then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','經驗或存檔版本不合法'); return jsonb_build_object('error','TM_FORMAT'); end if;
 if p_checkpoint is not null then
  if jsonb_typeof(p_checkpoint) is distinct from 'object' or pg_column_size(p_checkpoint)>8192
   or not (p_checkpoint ?& array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats'])
   or p_checkpoint-array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats'] <> '{}'::jsonb
   or exists(
    select 1 from unnest(array['mapId','x','y','hp','mp','maxHp','maxMp']) as field
    where jsonb_typeof(p_checkpoint->field) is distinct from 'number'
      or (p_checkpoint->>field) !~ '^[0-9]{1,7}$'
   )
   or jsonb_typeof(p_checkpoint->'vitalGrowth') not in ('object','null')
   or jsonb_typeof(p_checkpoint->'statAllocations') is distinct from 'array'
   or jsonb_typeof(p_checkpoint->'elixirStats') is distinct from 'array'
   then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','角色狀態欄位格式錯誤'); return jsonb_build_object('error','TM_FORMAT'); end if;
  if (p_checkpoint->>'hp')::integer>(p_checkpoint->>'maxHp')::integer
   or (p_checkpoint->>'mp')::integer>(p_checkpoint->>'maxMp')::integer
   then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','目前 HP 或 MP 超過存檔上限'); return jsonb_build_object('error','TM_FORMAT'); end if;
 end if;
 insert into public.tm_character_progress(user_id,character_id) values(actor,p_character_id) on conflict do nothing;
 select * into progress from public.tm_character_progress where user_id=actor and character_id=p_character_id for update;
 stale:=p_revision is not null and p_revision<>progress.revision and (p_experience<>progress.experience or (p_checkpoint is not null and p_checkpoint is distinct from progress.checkpoint));
 if not stale then
  -- 首次匯入取較高經驗；版本一致時也保存遊戲本身的死亡扣經驗。
  next_experience:=case when p_revision is null then greatest(p_experience,progress.experience) else p_experience end;
  next_checkpoint:=case when p_revision is null then coalesce(progress.checkpoint,p_checkpoint) else coalesce(p_checkpoint,progress.checkpoint) end;
  if p_checkpoint is not null and (p_revision is not null or progress.checkpoint is null) then
   validated:=public.tm_character_base_vitals(character_data,next_experience,
    jsonb_set(next_checkpoint,'{vitalGrowth}',coalesce(progress.checkpoint->'vitalGrowth','null'::jsonb)));
   if validated is null then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','角色基礎屬性不符合規則'); return jsonb_build_object('error','TM_FORMAT'); end if;
   next_checkpoint:=next_checkpoint||(validated-'attributes');
   corrected:=next_checkpoint is distinct from p_checkpoint;
   if corrected and (
    (p_checkpoint->'statAllocations') is distinct from (next_checkpoint->'statAllocations')
    or (p_checkpoint->'elixirStats') is distinct from (next_checkpoint->'elixirStats')
    or (p_checkpoint#>>'{vitalGrowth,level}')=(next_checkpoint#>>'{vitalGrowth,level}')
   ) then
    perform public.tm_log_character_anomaly(actor,p_character_id,'corrected','校正超出規則的配點、萬能藥屬性或基礎 HP／MP');
   end if;
  end if;
  if next_experience<>progress.experience or next_checkpoint is distinct from progress.checkpoint then
   update public.tm_character_progress set experience=next_experience,checkpoint=next_checkpoint,revision=revision+1,updated_at=now()
   where user_id=actor and character_id=p_character_id returning * into progress;
  end if;
 end if;
 return jsonb_build_object('experience',progress.experience,'revision',progress.revision,'conflict',stale or corrected,'checkpoint',progress.checkpoint);
end; $$;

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
 if not public.tm_character_access(p_character_id) then raise exception 'TM_CHARACTER_DISABLED'; end if;
 return actor;
end; $$;

revoke all on function public.tm_character_access(text),public.tm_log_character_anomaly(uuid,text,text,text),
 public.tm_gm_character_safety(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.tm_character_access(text),public.tm_gm_character_safety(uuid,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
