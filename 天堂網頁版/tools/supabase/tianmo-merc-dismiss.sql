-- Apply after tianmo-account-trade-safety.sql.
begin;

create or replace function public.tm_dismiss_merc_contract(p_character_id text,p_contract_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_merc_actor(p_character_id);
 dismissed_at timestamptz;
begin
 if p_contract_id is null then raise exception 'TM_FORMAT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('tm_hire_paid_merc',0));
 dismissed_at:=clock_timestamp();
 update public.tm_paid_merc_contracts
 set ends_at=least(ends_at,dismissed_at)
 where contract_id=p_contract_id and hirer_user_id=actor and hirer_character_id=p_character_id
  and ends_at>dismissed_at;
 if not found and not exists (
  select 1 from public.tm_paid_merc_contracts
  where contract_id=p_contract_id and hirer_user_id=actor and hirer_character_id=p_character_id
 ) then raise exception 'TM_MERC_CONTRACT'; end if;
end;
$$;

revoke all on function public.tm_dismiss_merc_contract(text,uuid) from public,anon,authenticated;
grant execute on function public.tm_dismiss_merc_contract(text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
