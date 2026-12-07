-- 天堂網頁版第一階段。只建立天堂專用的 tm_ 表與 RPC。
begin;

create table if not exists public.tm_player_rosters (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 0 check (revision>=0),
 characters jsonb not null default '[null,null,null,null]'::jsonb,
 updated_at timestamptz not null default now()
);

-- 先保留管理權限的資料結構，第一階段沒有玩家可呼叫的 GM 操作。
create table if not exists public.tm_staff_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check (role in ('gm','admin')),
 granted_at timestamptz not null default now()
);

alter table public.tm_player_rosters enable row level security;
alter table public.tm_staff_roles enable row level security;
revoke all on public.tm_player_rosters,public.tm_staff_roles from public,anon,authenticated;

create or replace function public.tm_load_roster() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 roster public.tm_player_rosters%rowtype;
begin
 if actor is null or not exists (
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 select * into roster from public.tm_player_rosters where user_id=actor;
 return jsonb_build_object('revision',coalesce(roster.revision,0),
  'characters',coalesce(roster.characters,'[null,null,null,null]'::jsonb));
end; $$;

create or replace function public.tm_save_roster(p_revision bigint,p_characters jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 entry jsonb;
 stat text;
 attr jsonb;
 points integer;
 ids text[] := array[]::text[];
 names text[] := array[]::text[];
 character_id text;
 character_name text;
 role text;
 next_revision bigint;
begin
 if actor is null or not exists (
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_revision is null or p_revision<0 or jsonb_typeof(p_characters) is distinct from 'array'
    or pg_column_size(p_characters)>8192 then raise exception 'TM_FORMAT'; end if;
 if jsonb_array_length(p_characters)<>4 then raise exception 'TM_FORMAT'; end if;

 for entry in select value from jsonb_array_elements(p_characters) loop
  if entry='null'::jsonb then continue; end if;
  if jsonb_typeof(entry) is distinct from 'object' then raise exception 'TM_FORMAT'; end if;
  if not (entry ?& array['id','name','role','gender','stats'])
     or entry-array['id','name','role','gender','stats'] <> '{}'::jsonb
     or jsonb_typeof(entry->'id') is distinct from 'string'
     or jsonb_typeof(entry->'name') is distinct from 'string'
     or jsonb_typeof(entry->'role') is distinct from 'string'
     or jsonb_typeof(entry->'gender') is distinct from 'number'
     or jsonb_typeof(entry->'stats') is distinct from 'object'
     then raise exception 'TM_FORMAT'; end if;
  character_id := entry->>'id';
  character_name := entry->>'name';
  role := entry->>'role';
  if character_id !~ '^[a-z0-9-]{1,80}$'
     or char_length(character_name) not between 1 and 12
     or character_name ~ '[[:space:][:cntrl:]]'
     or role not in ('騎士','法師','王族','妖精','黑妖','龍騎士','幻術師','戰士','油傘女')
     or (entry->>'gender') not in ('0','1')
     or (role='油傘女' and entry->>'gender'<>'1')
     or character_id=any(ids) or lower(character_name)=any(names)
     then raise exception 'TM_FORMAT'; end if;
  if (entry->'stats')-array['str','dex','con','wis','cha','int'] <> '{}'::jsonb then
   raise exception 'TM_FORMAT';
  end if;
  points := 0;
  foreach stat in array array['str','dex','con','wis','cha','int'] loop
   attr := entry->'stats'->stat;
   if jsonb_typeof(attr) is distinct from 'number' or attr::text !~ '^([7-9]|1[0-9]|20)$' then
    raise exception 'TM_FORMAT';
   end if;
   points := points+attr::text::integer;
  end loop;
  if points<>75 then raise exception 'TM_FORMAT'; end if;
  ids := array_append(ids,character_id);
  names := array_append(names,lower(character_name));
 end loop;

 if p_revision=0 then
  insert into public.tm_player_rosters(user_id,revision,characters)
  values(actor,1,p_characters) on conflict(user_id) do nothing
  returning revision into next_revision;
 else
  update public.tm_player_rosters set revision=revision+1,characters=p_characters,updated_at=now()
  where user_id=actor and revision=p_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'TM_CONFLICT'; end if;
 return next_revision;
end; $$;

revoke all on function public.tm_load_roster(),public.tm_save_roster(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.tm_load_roster(),public.tm_save_roster(bigint,jsonb) to authenticated;

commit;
