begin;

create or replace function public.tm_get_my_merc_registration(p_character_id text)
-- The account guard takes a row share lock, which requires a VOLATILE function.
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare actor uuid := public.tm_merc_actor(p_character_id);
begin
 return (select jsonb_build_object(
   'name',l.snapshot->'name','role',l.snapshot->'role','gender',l.snapshot->'gender',
   'level',l.snapshot->'level','maxHp',l.snapshot->'maxHp','maxMp',l.snapshot->'maxMp',
   'combat',jsonb_build_object('ac',l.snapshot#>'{combat,ac}'))
  from public.tm_merc_listings l
  where l.user_id=actor and l.character_id=p_character_id);
end;
$$;

revoke all on function public.tm_get_my_merc_registration(text) from public,anon,authenticated;
grant execute on function public.tm_get_my_merc_registration(text) to authenticated;
notify pgrst,'reload schema';

commit;
