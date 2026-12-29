-- Shared talisman slots: install after tianmo-talisman-slots.sql and the account asset schema.
-- Existing valid equipment is not rewritten. The client packs legacy slots left on login.
begin;
create or replace function public.tm_talisman_slots_valid(p_items jsonb)
returns boolean language sql immutable set search_path='' as $$
 select case when jsonb_typeof(p_items) is distinct from 'array' then false else
  not exists(
   select 1 from jsonb_array_elements(p_items) e where e->>'slot' is not null and (
    (e->>'slot' in ('talisman','talisman2','talisman3') and coalesce(e->>'key','') not in ('armor:21230','armor:600368'))
    or (e->>'key' in ('armor:21230','armor:600368') and e->>'slot' not in ('talisman','talisman2','talisman3'))
   )
  ) and not exists(
   select 1 from jsonb_array_elements(p_items) e where e->>'slot' in ('talisman','talisman2','talisman3')
   group by e->>'key' having count(*)>1
  ) and not exists(
   select 1 from jsonb_array_elements(p_items) e where e->>'slot' in ('talisman','talisman2','talisman3')
   group by e->>'slot' having count(*)>1
  )
 end;
$$;

create or replace function public.tm_check_shared_talisman_slots()
returns trigger language plpgsql security definer set search_path='' as $$
declare entry jsonb;
begin
 if jsonb_typeof(new.snapshot->'characters')='object' then
  for entry in select value from jsonb_each(new.snapshot->'characters') loop
   if jsonb_typeof(entry->'inventory')='array' and not public.tm_talisman_slots_valid(entry->'inventory') then
    raise exception 'TM_TALISMAN_SLOTS';
   end if;
  end loop;
 end if;
 return new;
end;
$$;

revoke all on function public.tm_talisman_slots_valid(jsonb),public.tm_check_shared_talisman_slots() from public,anon,authenticated;
drop trigger if exists tm_check_shared_talisman_slots on public.tm_beta_account_assets;
create trigger tm_check_shared_talisman_slots before insert or update of snapshot on public.tm_beta_account_assets
for each row execute function public.tm_check_shared_talisman_slots();

-- Update established mercenary functions in place, preserving any unrelated patches.
do $patch$
declare
 fn regprocedure:=to_regprocedure('public.tm_merc_equipment_snapshot(jsonb,boolean)');
 body text;
 anchor text:='  slots:=array_append(slots,slot_name);';
 guard text:=$guard$  -- TM_SHARED_TALISMAN: validate shared slots before creating a mercenary snapshot.
  if not public.tm_talisman_slots_valid(p_items) then return null; end if;
$guard$;
 old_rule text:=$old$    (slot in ('ring2','ring3','ring4') and g->>'slot'='ring1' or slot='weapon2' and g->>'axe'='true' and role_name='戰士'))$old$;
 new_rule text:=$new$    (slot in ('ring2','ring3','ring4') and g->>'slot'='ring1' or slot='weapon2' and g->>'axe'='true' and role_name='戰士'
     or slot in ('talisman','talisman2','talisman3') and g->>'slot' in ('talisman','talisman2','talisman3')))
   or (slot in ('talisman','talisman2','talisman3') and (k not in ('armor:21230','armor:600368') or k=any(equipped)))$new$;
begin
 if fn is not null then
  body:=pg_get_functiondef(fn);
  if position('TM_SHARED_TALISMAN' in body)=0 then
   if position('''talisman3''' in body)=0 then
    if position('''shield'',''necklace'',''belt''' in body)=0 then raise exception 'TM_MERC_SNAPSHOT_VERSION'; end if;
    body:=replace(body,'''shield'',''necklace'',''belt''','''shield'',''talisman'',''talisman2'',''talisman3'',''necklace'',''belt''');
   end if;
   if position(anchor in body)=0 then raise exception 'TM_MERC_SNAPSHOT_VERSION'; end if;
   execute replace(body,anchor,guard||anchor);
  end if;
 end if;
 fn:=to_regprocedure('public.tm_merc_recompute()');
 if fn is not null then
  body:=pg_get_functiondef(fn);
  if position(new_rule in body)=0 then
   if position(old_rule in body)=0 then raise exception 'TM_MERC_RECOMPUTE_VERSION'; end if;
   execute replace(body,old_rule,new_rule);
  end if;
 end if;
end $patch$;
notify pgrst,'reload schema';
commit;
select 'TM_TALISMAN_SHARED_SLOTS_V2' as feature;
