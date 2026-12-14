-- Apply after the existing mercenary mission and account safety SQL.
begin;

create or replace function public.tm_recover_merc_mission(p_character_id text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_economy_actor(p_character_id);
begin
 perform pg_advisory_xact_lock(hashtextextended('tm_merc_mission:'||actor::text,0));
 update public.tm_merc_missions m set character_id=p_character_id
 where m.id=p_id and m.user_id=actor and m.state='active'
 and (m.character_id=p_character_id or not exists (
  select 1 from public.tm_player_rosters r
  cross join lateral jsonb_array_elements(r.characters) c
  where r.user_id=actor and c->>'id'=m.character_id
 ));
 if not found then raise exception 'TM_MISSION_NOT_RECOVERABLE'; end if;
 return public.tm_merc_mission(p_character_id,'status');
end; $$;

revoke all on function public.tm_recover_merc_mission(text,uuid) from public,anon,authenticated;
grant execute on function public.tm_recover_merc_mission(text,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
