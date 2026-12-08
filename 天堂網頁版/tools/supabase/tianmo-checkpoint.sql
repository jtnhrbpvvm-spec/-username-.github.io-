-- 天堂雲端角色狀態與最後位置。需先安裝 tianmo-progress.sql。
begin;
alter table public.tm_character_progress add column if not exists checkpoint jsonb;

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
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_experience is null or p_experience not between 0 and 49136130653 or p_revision<0
  then raise exception 'TM_FORMAT'; end if;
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
   then raise exception 'TM_FORMAT'; end if;
  if (p_checkpoint->>'hp')::integer>(p_checkpoint->>'maxHp')::integer
   or (p_checkpoint->>'mp')::integer>(p_checkpoint->>'maxMp')::integer
   then raise exception 'TM_FORMAT'; end if;
 end if;
 perform 1 from public.tm_player_rosters r
 where r.user_id=actor and exists(
  select 1 from jsonb_array_elements(r.characters) slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;

 insert into public.tm_character_progress(user_id,character_id) values(actor,p_character_id) on conflict do nothing;
 select * into progress from public.tm_character_progress where user_id=actor and character_id=p_character_id for update;
 stale:=p_revision is not null and p_revision<>progress.revision and (p_experience<>progress.experience or (p_checkpoint is not null and p_checkpoint is distinct from progress.checkpoint));
 if not stale then
  -- 首次匯入取較高經驗；版本一致時也保存遊戲本身的死亡扣經驗。
  next_experience:=case when p_revision is null then greatest(p_experience,progress.experience) else p_experience end;
  next_checkpoint:=case when p_revision is null then coalesce(progress.checkpoint,p_checkpoint) else coalesce(p_checkpoint,progress.checkpoint) end;
  if next_experience<>progress.experience or next_checkpoint is distinct from progress.checkpoint then
   update public.tm_character_progress set experience=next_experience,checkpoint=next_checkpoint,revision=revision+1,updated_at=now()
   where user_id=actor and character_id=p_character_id returning * into progress;
  end if;
 end if;
 return jsonb_build_object('experience',progress.experience,'revision',progress.revision,'conflict',stale,'checkpoint',progress.checkpoint);
end; $$;

revoke all on function public.tm_sync_character_checkpoint(text,bigint,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.tm_sync_character_checkpoint(text,bigint,bigint,jsonb) to authenticated;

commit;
