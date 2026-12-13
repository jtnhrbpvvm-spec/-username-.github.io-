-- Apply after tianmo-gm.sql. Uses the existing account warehouse delivery records.
begin;

create index if not exists tm_gm_warehouse_deliveries_user_idx
 on public.tm_gm_warehouse_deliveries(user_id);

create or replace function public.tm_get_gm_inbox()
returns jsonb
language sql stable security definer set search_path=''
as $$
 select coalesce(jsonb_agg(to_jsonb(m) order by m."sentAt" desc,m.id desc),'[]'::jsonb)
 from (
  select d.request_id as id,d.item_key as "itemKey",d.quantity,d.delivered,
         a.created_at as "sentAt",a.payload->>'reason' as reason
  from public.tm_gm_warehouse_deliveries d
  join public.tm_gm_actions a on a.request_id=d.request_id
  where d.user_id=(select auth.uid()) and a.kind='gift'
  order by a.created_at desc,d.request_id desc
  limit 50
 ) m;
$$;

revoke all on function public.tm_get_gm_inbox() from public,anon,authenticated;
grant execute on function public.tm_get_gm_inbox() to authenticated;
notify pgrst,'reload schema';
commit;
