-- 自行配點上限 35 不再計入萬能藥，加上萬能藥最高 45。須在 tianmo-online-vitals.sql 之後執行。
-- 只更新能力值規則，不改玩家資料；可重複執行。要先於遊戲更新執行。
do $patch$
declare
 old_def text:=pg_get_functiondef('public.tm_character_vital_rules(jsonb,bigint,jsonb)'::regprocedure);
 new_def text;
begin
 if strpos(old_def,$q$jsonb_array_elements(elixirs) e where$q$)>0 then return;end if;
 new_def:=replace(old_def,$q$(attrs->>k)::int>=35$q$,$q$(attrs->>k)::int-(select count(*) from jsonb_array_elements(elixirs) e where e->>'key'=k)>=35$q$);
 if new_def=old_def then raise exception '找不到能力值上限規則，沒有變更';end if;
 execute new_def;
end $patch$;
