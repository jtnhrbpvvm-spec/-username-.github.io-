-- 傭兵能力計算加入墮落套裝。只更新套裝目錄，不動玩家資料；可重複執行。
do $patch$
declare
 old_def text:=pg_get_functiondef('public.tm_collection_rules()'::regprocedure);
 new_def text;
begin
 if public.tm_collection_rules()->'sets' @> '[[["armor:20076","armor:20152","armor:20186","armor:20216"]]]' then return;end if;
 new_def:=replace(old_def,$q$],"tiers":$q$,$q$,[["armor:20076","armor:20152","armor:20186","armor:20216"],["armor:20076","armor:20152","armor:20186","armor:20216"],{"ac":-5,"hp":200,"mp":100,"hpr":15,"mpr":10},true]],"tiers":$q$);
 if new_def=old_def then raise exception '找不到套裝目錄，沒有變更';end if;
 execute new_def;
end $patch$;
select jsonb_array_length(public.tm_collection_rules()->'sets') as set_count,public.tm_collection_rules()->'sets'->-1 as last_set;
