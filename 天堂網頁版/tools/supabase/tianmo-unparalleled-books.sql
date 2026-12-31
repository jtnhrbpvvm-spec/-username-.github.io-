-- 王族、騎士、戰士、法師攻擊觸發 BUFF 技能書 etcitem:980055～980058：放行鑽石賣場交易與 GM 贈送。只更新兩份道具清單，可重複執行。
do $patch$
declare
 old_def text;new_def text;
begin
 if public.tm_exchange_stackable('etcitem:980055') is null then
  old_def:=pg_get_functiondef('public.tm_exchange_stackable(text)'::regprocedure);
  new_def:=replace(old_def,$q$('etcitem',980054,980054,true)$q$,$q$('etcitem',980054,980058,true)$q$);
  if new_def=old_def then raise exception '找不到可交易清單，沒有變更';end if;
  execute new_def;
 end if;
 if public.tm_gm_item_stackable('etcitem:980055') is null then
  old_def:=pg_get_functiondef('public.tm_gm_item_stackable(text)'::regprocedure);
  new_def:=replace(old_def,'[980054,980055)','[980054,980059)');
  if new_def=old_def then raise exception '找不到 GM 道具清單，沒有變更';end if;
  execute new_def;
 end if;
 if exists(select 1 from generate_series(980054,980058) n where public.tm_exchange_stackable('etcitem:'||n) is not true or public.tm_gm_item_stackable('etcitem:'||n) is not true)
  or public.tm_exchange_stackable('etcitem:980059') is not null or public.tm_gm_item_stackable('etcitem:980059') is not null then
  raise exception '清單驗證失敗，全部還原';
 end if;
end $patch$;
select public.tm_exchange_stackable('etcitem:980058') as exchange_ok,public.tm_gm_item_stackable('etcitem:980058') as gm_ok;
