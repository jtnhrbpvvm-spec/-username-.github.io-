-- GM 封鎖名單（唯讀）。在 tianmo-online-account-safety.sql 之後執行，可重複執行，不更動任何封鎖資料。
begin;

create or replace function public.tm_gm_blocked_players()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return jsonb_build_object(
  -- 帳號永久停用網路功能：同帳號所有角色都受影響
  'accounts',(select coalesce(jsonb_agg(jsonb_build_object(
    'characterId',t.character_id,'reason',t.reason,'at',t.created_at,'auto',t.operator_id is null,
    'characters',coalesce((select jsonb_agg(jsonb_build_object('id',c->>'id','name',c->>'name','role',c->>'role') order by n)
     from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) with ordinality e(c,n)
     where r.user_id=t.user_id and jsonb_typeof(c)='object'),'[]'::jsonb)
   ) order by t.created_at desc,t.user_id),'[]'::jsonb) from public.tm_account_trade_restrictions t),
  -- GM 停用的單一角色；角色已刪除時 name 為 null
  'characters',(select coalesce(jsonb_agg(jsonb_build_object(
    'characterId',s.character_id,'reason',s.reason,'at',s.updated_at,'name',p.c->>'name','role',p.c->>'role'
   ) order by s.updated_at desc,s.character_id),'[]'::jsonb)
   from public.tm_character_safety s left join lateral (
    select c from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) c
    where r.user_id=s.user_id and c->>'id'=s.character_id limit 1) p on true
   where s.disabled)
 );
end; $$;

revoke all on function public.tm_gm_blocked_players() from public,anon,authenticated;
grant execute on function public.tm_gm_blocked_players() to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_GM_BLOCKED_PLAYERS_V1' as status;
