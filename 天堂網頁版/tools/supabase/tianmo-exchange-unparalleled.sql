-- 鑽石賣場放行油傘秘笈（千磯無雙）etcitem:980054。只更新可交易清單，可重複執行。
do $patch$
declare
 old_def text:=pg_get_functiondef('public.tm_exchange_stackable(text)'::regprocedure);
 new_def text;
begin
 if public.tm_exchange_stackable('etcitem:980054') is not null then return;end if;
 new_def:=replace(old_def,$q$) as ranges($q$,$q$,('etcitem',980054,980054,true)) as ranges($q$);
 if new_def=old_def then raise exception '找不到可交易清單，沒有變更';end if;
 execute new_def;
end $patch$;
select public.tm_exchange_stackable('etcitem:980054') as book,public.tm_exchange_stackable('weapon:980020') as parasol,public.tm_exchange_stackable('etcitem:980043') as other_book,public.tm_exchange_stackable('etcitem:40010') as potion;
