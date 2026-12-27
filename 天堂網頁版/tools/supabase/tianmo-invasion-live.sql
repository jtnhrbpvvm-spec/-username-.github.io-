-- Eternal Crystal battlefield: authoritative worker only; no browser can submit combat results.
-- Prerequisites: tianmo-invasion-settings.sql, tianmo-gm-inbox.sql, tianmo-phase1.sql.
-- Deployment alone NEVER opens the event. Keep gate disabled until art, collisions, worker and secure world presence are validated.
begin;
create table if not exists public.tm_invasion_live_gate(
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 asset_sha text check(asset_sha is null or asset_sha ~ '^[0-9a-f]{64}$'),
 rift_sites jsonb not null default '[]' check(jsonb_typeof(rift_sites)='array'),
 check(not enabled or (asset_sha is not null and jsonb_array_length(rift_sites)>0))
);
insert into public.tm_invasion_live_gate(singleton) values(true) on conflict do nothing;
create table if not exists public.tm_invasion_rounds(
 id uuid primary key, slot text unique, phase text not null check(phase in ('active','ended')),
 settings jsonb not null, revision integer not null, difficulty text not null check(difficulty in ('normal','rare','heroic','legendary')),
 operator_id uuid not null, asset_sha text not null, rift jsonb not null, starts_at timestamptz not null default clock_timestamp(),
 ends_at timestamptz not null, finished_at timestamptz, result text check(result in ('victory','defeat','timeout','cancelled')),
 settlement jsonb, check((phase='active' and result is null and finished_at is null) or (phase='ended' and result is not null and finished_at is not null))
);
-- One battlefield across the entire server, regardless of worker requests.
create unique index if not exists tm_invasion_one_active on public.tm_invasion_rounds((true)) where phase='active';
create table if not exists public.tm_invasion_participants(
 round_id uuid not null references public.tm_invasion_rounds(id), user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null, name text not null, joined_at timestamptz not null default clock_timestamp(),
 score bigint not null default 0 check(score>=0), kills integer not null default 0 check(kills>=0),
 captures integer not null default 0 check(captures>=0), damage bigint not null default 0 check(damage>=0),
 place integer, gifts jsonb not null default '[]', primary key(round_id,user_id)
);
create index if not exists tm_invasion_finished_week on public.tm_invasion_rounds(finished_at) where phase='ended';
do $$declare t text;begin foreach t in array array['tm_invasion_live_gate','tm_invasion_rounds','tm_invasion_participants'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);
end loop;end$$;

create or replace function public.tm_invasion_worker_config() returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('enabled',g.enabled,'assetSha',g.asset_sha,'sites',g.rift_sites,'revision',s.revision,'settings',s.settings,
 'operator',s.changed_by,'active',(select id from public.tm_invasion_rounds where phase='active'))
 from public.tm_invasion_live_gate g cross join public.tm_invasion_settings s where g.singleton and s.singleton
$$;

-- Only a trusted worker can create a round. Snapshot GM config in the same transaction.
create or replace function public.tm_invasion_worker_open(p_id uuid,p_revision integer,p_slot text,p_difficulty text,p_asset_sha text,p_rift jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.tm_invasion_live_gate%rowtype; s public.tm_invasion_settings%rowtype; b public.tm_invasion_rounds%rowtype;
begin
 select * into g from public.tm_invasion_live_gate where singleton for update;
 select * into s from public.tm_invasion_settings where singleton for update;
 if not g.enabled or g.asset_sha is distinct from p_asset_sha or s.changed_by is null then raise exception 'TM_INVASION_NOT_READY';end if;
 if p_id is null or p_revision is distinct from s.revision or p_difficulty is null or p_difficulty not in ('normal','rare','heroic','legendary')
 or p_rift is null or not exists(select 1 from jsonb_array_elements(g.rift_sites) v where v=p_rift)
 or (p_slot is not null and (char_length(p_slot)>40 or p_slot !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$')) then raise exception 'TM_INVASION_FORMAT';end if;
 if exists(select 1 from public.tm_invasion_rounds where phase='active') then raise exception 'TM_INVASION_ACTIVE';end if;
 insert into public.tm_invasion_rounds(id,slot,phase,settings,revision,difficulty,operator_id,asset_sha,rift,ends_at)
 values(p_id,p_slot,'active',s.settings,s.revision,p_difficulty,s.changed_by,p_asset_sha,p_rift,clock_timestamp()+make_interval(mins=>(s.settings->>'minutes')::integer)) returning * into b;
 return jsonb_build_object('id',b.id,'settings',b.settings,'difficulty',b.difficulty,'rift',b.rift,'startsAt',b.starts_at,'endsAt',b.ends_at);
end$$;

-- The external worker must verify the authenticated user and continuous presence at the approved rift.
-- Roster name and ownership are resolved from database, never from the client request.
create or replace function public.tm_invasion_worker_join(p_round uuid,p_user uuid,p_character text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.tm_invasion_rounds%rowtype; p public.tm_invasion_participants%rowtype; n text; roster_role text; roster_gender jsonb;
begin
 select * into b from public.tm_invasion_rounds where id=p_round for update;
 if not found or b.phase<>'active' or b.ends_at<=clock_timestamp() or not exists(select 1 from public.tm_invasion_live_gate where singleton and enabled) then raise exception 'TM_INVASION_CLOSED';end if;
 select v->>'name',v->>'role',v->'gender' into n,roster_role,roster_gender from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) v where r.user_id=p_user and v->>'id'=p_character;
 if n is null or char_length(n) not between 1 and 24 then raise exception 'TM_INVASION_CHARACTER';end if;
 select * into p from public.tm_invasion_participants where round_id=p_round and user_id=p_user;
 if found then if p.character_id is distinct from p_character then raise exception 'TM_INVASION_CHARACTER_LOCK';end if;
 else
  if (select count(*) from public.tm_invasion_participants where round_id=p_round)>=200 then raise exception 'TM_INVASION_FULL';end if;
  insert into public.tm_invasion_participants(round_id,user_id,character_id,name) values(p_round,p_user,p_character,n) returning * into p;
 end if;
 return jsonb_build_object('characterId',p.character_id,'name',p.name,'role',roster_role,'gender',roster_gender);
end$$;

-- Final score comes only from authoritative engine. Lock the round, reject unknown/duplicate accounts,
-- freeze final rankings and send each victory reward exactly once via the existing inbox.
-- A retry with the same round ID returns the saved result. Defeat/timeout/cancel never issue mail.
create or replace function public.tm_invasion_worker_finish(p_round uuid,p_result text,p_stats jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b public.tm_invasion_rounds%rowtype; e jsonb; u uuid; seen uuid[]:='{}'; d bigint; k integer; c integer; points bigint;
 gift jsonb; item text; amount integer; mail uuid; stackable boolean; result_data jsonb; eligible integer;
begin
 select * into b from public.tm_invasion_rounds where id=p_round for update;
 if not found then raise exception 'TM_INVASION_ROUND';end if;
 if b.phase='ended' then return b.settlement;end if;
 if p_result is null or p_result not in ('victory','defeat','timeout','cancelled') or jsonb_typeof(p_stats) is distinct from 'array' then raise exception 'TM_INVASION_FORMAT';end if;
 if jsonb_array_length(p_stats)>200 then raise exception 'TM_INVASION_FORMAT';end if;
 -- Opening and joining are gated. A trusted final snapshot must remain payable after
 -- temporary outages or later gate shutdown; cancellation is separately irreversible.
 for e in select v from jsonb_array_elements(p_stats) v loop
  if jsonb_typeof(e) is distinct from 'object' or coalesce(e->>'userId','') !~ '^[0-9a-fA-F-]{36}$'
    or coalesce(e->>'damage','') !~ '^[0-9]{1,9}$' or coalesce(e->>'kills','') !~ '^[0-9]{1,5}$' or coalesce(e->>'captures','') !~ '^[0-9]{1,5}$'
    or coalesce(e->>'score','') !~ '^[0-9]{1,10}$' then raise exception 'TM_INVASION_FORMAT';end if;
  u:=(e->>'userId')::uuid;d:=(e->>'damage')::bigint;k:=(e->>'kills')::integer;c:=(e->>'captures')::integer;points:=(e->>'score')::bigint;
  if u=any(seen) or points not in (d+50::bigint*k+300::bigint*c,d+50::bigint*k+300::bigint*c+1000) then raise exception 'TM_INVASION_STATS';end if;
  seen:=seen||u;update public.tm_invasion_participants set score=points,kills=k,captures=c,damage=d where round_id=p_round and user_id=u;
  if not found then raise exception 'TM_INVASION_PARTICIPANT';end if;
 end loop;
 if p_result<>'cancelled' and cardinality(seen)<>(select count(*) from public.tm_invasion_participants where round_id=p_round) then raise exception 'TM_INVASION_PARTICIPANT';end if;
 update public.tm_invasion_participants p set place=q.place from (select user_id,row_number() over(order by score desc,joined_at,user_id)::integer place from public.tm_invasion_participants where round_id=p_round and score>0) q where p.round_id=p_round and p.user_id=q.user_id;
 select count(*) into eligible from public.tm_invasion_participants where round_id=p_round and score>0;
 if p_result='victory' and eligible=0 then raise exception 'TM_INVASION_STATS';end if;
 if p_result='victory' then
  for gift in select v from jsonb_array_elements(b.settings->'rewards') v loop
   item:=gift->>'key';amount:=(gift->>'count')::integer;stackable:=public.tm_gm_item_stackable(item);
   if stackable is null or amount<1 or amount>(case when stackable then 10000 else 10 end) then raise exception 'TM_INVASION_REWARD';end if;
   mail:=md5('tm-invasion:'||p_round::text||':'||item)::uuid;
   insert into public.tm_gm_actions(request_id,operator_id,kind,payload,result) values(mail,b.operator_id,'gift',
    jsonb_build_object('scope','invasion','item',item,'quantity',amount::text,'reason','異界入侵・永恆水晶戰場勝利獎勵'),jsonb_build_object('invasion',true,'round',p_round));
   insert into public.tm_gm_warehouse_deliveries(request_id,user_id,item_key,quantity,delivered,claim_by_mail)
    select mail,user_id,item,amount,false,true from public.tm_invasion_participants where round_id=p_round and score>0;
   update public.tm_invasion_participants set gifts=gifts||jsonb_build_array(jsonb_build_array(item,amount)) where round_id=p_round and score>0;
  end loop;
 end if;
 result_data:=jsonb_build_object('id',p_round,'result',p_result,'contributors',eligible,'rewardRecipients',case when p_result='victory' and jsonb_array_length(b.settings->'rewards')>0 then eligible else 0 end);
 update public.tm_invasion_rounds set phase='ended',result=p_result,finished_at=clock_timestamp(),settlement=result_data where id=p_round;
 return result_data;
end$$;

-- Taiwan calendar weeks, Monday through Sunday. Only finished non-cancelled battles count.
-- Do not expose user IDs or character IDs, only names and aggregate participation.
create or replace function public.tm_invasion_week_rank(p_week date default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare monday date:=date_trunc('week',coalesce(p_week,(now() at time zone 'Asia/Taipei')::date))::date; result jsonb;
begin
 if auth.uid() is null then raise exception 'TM_AUTH';end if;
 select coalesce(jsonb_agg(jsonb_build_object('rank',q.place,'name',q.name,'score',q.score,'battles',q.battles,'victories',q.victories) order by q.place),'[]') into result
 from (select row_number() over(order by sum(p.score) desc,p.user_id) place,(array_agg(p.name order by r.finished_at desc))[1] name,sum(p.score) score,count(*) battles,count(*) filter(where r.result='victory') victories
 from public.tm_invasion_participants p join public.tm_invasion_rounds r on r.id=p.round_id where r.phase='ended' and r.result<>'cancelled' and p.score>0
 and r.finished_at>=monday::timestamp at time zone 'Asia/Taipei' and r.finished_at<(monday+7)::timestamp at time zone 'Asia/Taipei'
 group by p.user_id order by sum(p.score) desc,p.user_id limit 100) q;
 return jsonb_build_object('week',monday,'rank',result);
end$$;

-- Announcement source for the game UI. Only a currently active, approved round is shown.
create or replace function public.tm_invasion_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b public.tm_invasion_rounds%rowtype;
begin
 if auth.uid() is null then raise exception 'TM_AUTH';end if;
 select r.* into b from public.tm_invasion_rounds r join public.tm_invasion_live_gate g on g.singleton and g.enabled and g.asset_sha=r.asset_sha where r.phase='active' and r.ends_at>now();
 if not found then return jsonb_build_object('phase','closed','mapId',9900);end if;
 return jsonb_build_object('phase',case when b.starts_at+make_interval(mins=>(b.settings->>'prepMinutes')::integer)>now() then 'prep' else 'battle' end,'id',b.id,'mapId',9900,'rift',b.rift,'difficulty',b.difficulty,'startsAt',b.starts_at,'endsAt',b.ends_at);
end$$;

revoke all on function public.tm_invasion_worker_config(),public.tm_invasion_worker_open(uuid,integer,text,text,text,jsonb),public.tm_invasion_worker_join(uuid,uuid,text),public.tm_invasion_worker_finish(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.tm_invasion_worker_config(),public.tm_invasion_worker_open(uuid,integer,text,text,text,jsonb),public.tm_invasion_worker_join(uuid,uuid,text),public.tm_invasion_worker_finish(uuid,text,jsonb) to service_role;
revoke all on function public.tm_invasion_week_rank(date),public.tm_invasion_status() from public,anon,authenticated;
grant execute on function public.tm_invasion_week_rank(date),public.tm_invasion_status() to authenticated;
commit;
