-- Apply after tianmo-gm.sql. Uses the existing account warehouse delivery records.
begin;

create index if not exists tm_gm_warehouse_deliveries_user_idx
 on public.tm_gm_warehouse_deliveries(user_id);

create table if not exists public.tm_gm_inbox_dismissals (
 request_id uuid not null,
 user_id uuid not null,
 primary key(request_id,user_id),
 foreign key(request_id,user_id) references public.tm_gm_warehouse_deliveries(request_id,user_id) on delete cascade
);
alter table public.tm_gm_inbox_dismissals enable row level security;
revoke all on public.tm_gm_inbox_dismissals from public,anon,authenticated;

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
   and not exists (
    select 1 from public.tm_gm_inbox_dismissals hidden
    where hidden.request_id=d.request_id and hidden.user_id=d.user_id
   )
  order by a.created_at desc,d.request_id desc
  limit 50
 ) m;
$$;

create or replace function public.tm_delete_gm_inbox_message(p_request_id uuid)
returns void
language sql security definer set search_path=''
as $$
 insert into public.tm_gm_inbox_dismissals(request_id,user_id)
 select d.request_id,d.user_id
 from public.tm_gm_warehouse_deliveries d
 where d.request_id=p_request_id and d.user_id=(select auth.uid())
 on conflict(request_id,user_id) do nothing;
$$;

revoke all on function public.tm_get_gm_inbox() from public,anon,authenticated;
grant execute on function public.tm_get_gm_inbox() to authenticated;
revoke all on function public.tm_delete_gm_inbox_message(uuid) from public,anon,authenticated;
grant execute on function public.tm_delete_gm_inbox_message(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
