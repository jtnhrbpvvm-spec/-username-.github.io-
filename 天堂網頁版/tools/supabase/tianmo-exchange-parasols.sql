-- 鑽石賣場放行油傘女的傘（weapon:980020～980039，不含新手贈送的青楓油傘 980010）。
-- 只更新可交易清單，不影響既有的上架與鑽石；可重複執行。
do $patch$
declare
 old_def text:=pg_get_functiondef('public.tm_exchange_stackable(text)'::regprocedure);
 new_def text;
begin
 if public.tm_exchange_stackable('weapon:980020') is not null then return;end if;
 new_def:=replace(old_def,') as ranges(',',(''weapon'',980020,980039,false)) as ranges(');
 if new_def=old_def then raise exception '找不到可交易清單，沒有變更';end if;
 execute new_def;
end $patch$;
select case when public.tm_exchange_stackable('weapon:980020')=false
 and public.tm_exchange_stackable('weapon:980039')=false
 and public.tm_exchange_stackable('weapon:980010') is null
 then '完成：傘已可在鑽石賣場上架' else '尚未生效' end as result;
