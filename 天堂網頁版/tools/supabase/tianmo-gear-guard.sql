-- 異常裝備自動刪除角色、世界 BOSS 同 IP 進場上限（使用者 2027-01-01）。
-- 在 tianmo-world-boss.sql、tianmo-gm-inbox.sql、tianmo-merc-contracts.sql 之後執行，可重複執行。裝備規則由 tools/build-gear-rules.cjs 產生。
--  1 安定值顯示「無法強化」的裝備卻有強化值（耶誕鈴鐺由活動系統強化，除外）  2 沒有任何取得方式的裝備  3 強化值超過上限（+15，耶誕鈴鐺 +9）
-- 玩家對世界 BOSS 造成傷害時檢查帳號的所有角色，每人最多每 60 秒一次；背包內有異常裝備的角色直接刪除，保留 30 天備份供 GM 恢復。
-- 除外：GM／admin 帳號；GM 發送過的裝備（規則 1 須為 GM 發送過的強化值）；規則清單沒有的新裝備；tm_gear_exemptions 列出的帳號與裝備（由 GM 個別排除）。
begin;

create table if not exists public.tm_gear_rules(
 item_key text primary key,no_enchant boolean not null,no_source boolean not null,allowed integer[] not null default '{}');
truncate public.tm_gear_rules;
insert into public.tm_gear_rules(item_key,no_enchant,no_source,allowed)
select case when t[1]='w' then 'weapon:' else 'armor:' end||t[2],t[3]<>'?',t[3]<>'',
 coalesce((select array_agg(n::integer) from unnest(string_to_array(t[4],'+')) n where n<>''),'{}')
from (
-- <rules>
select $list$a20018? a20019? a20025? a20026? a20031? a20037? a20038? a20041? a20045? a20046? a20047? a20048? a20064? a20066? a20068? a20069? a20075? a20078? a20079? a20080? a20081? a20083? a20086? a20087? a20088? a20090? a20092 a20093 a20094 a20095 a20120? a20131? a20133? a20144? a20145? a20148? a20150? a20157? a20158? a20161? a20167? a20179? a20183? a20184? a20190? a20209? a20212? a20214? a20219? a20221? a20240? a20241? a20243? a20245? a20247? a20249? a20251! a20258 a20259? a20261? a20265? a20270! a20286? a20290? a20291? a20293? a20294? a20295? a20296? a20297? a20299? a20301? a20305? a20315? a20342? a20343? a20344? a20345! a20346! a20347? a20348? a20349? a20350! a20351! a20352! a20353? a20354? a20355? a20356? a20357? a20358? a20359? a20360? a20361? a20362? a20363? a20364? a20365? a20366! a20367! a20368! a20369! a20370! a20371! a20372! a20373! a20374! a20375! a20376! a20377! a20378! a20379! a20380! a20381? a20382? a20384! a20385! a20386! a20387! a20388! a20389? a20390? a20391! a20392! a20393? a20394! a20395? a20396? a20397! a20398! a20399! a20400! a20401? a20402? a20403! a20404! a20405! a20406? a20407? a20408? a20409? a20410? a20411? a20412? a20413! a20414! a20415! a20416! a20417! a20418! a20419! a20420! a20421? a20426! a20427! a20428? a20429? a20430? a20431? a20432? a20433? a20434? a20435? a20436? a20437? a20438? a20439? a20440? a20441? a20442? a20443? a20444? a20445? a20446? a20447? a20448? a20449? a20450? a20451! a20452! a20453! a20454! a20455! a20456! a20457! a20458? a20459? a20460! a20461! a20462! a20463! a20464! a21000! a21001! a21002! a21003? a21004? a21005? a21006! a21007! a21008? a21009? a21010? a21011? a21012? a21013? a21014? a21015? a21016? a21017? a21018! a21020? a21021? a21022? a21023? a21024? a21025? a21026? a21027? a21028? a21029? a21030? a21031? a21032? a21033? a21034! a21035? a21036? a21037? a21038? a21039! a21040! a21041! a21042! a21043! a21044! a21045! a21046! a21047! a21048? a21049? a21050? a21057? a21058? a21059? a21060? a21061! a21062! a21063! a21064! a21065! a21066! a21067? a21068? a21070 a21071 a21072 a21073 a21074! a21075! a21076! a21077! a21078! a21079! a21080! a21082? a21083? a21084? a21085? a21086? a21087? a21088? a21089? a21090? a21091? a21092? a21096? a21097? a21098? a21099? a21107? a21108? a21135! a21136! a21137! a21156? a21157! a21158! a21159! a21160! a21161! a21162! a21163! a21164! a21165! a21166! a21167! a21168! a21169! a21170! a21171! a21172! a21173! a21174! a21175! a21176! a21177! a21178! a21200? a21201? a21202? a21203? a21204? a21205? a21206? a21207? a21208? a21209? a21210? a21211? a21212? a21213? a21214? a21215? a21220? a21223? a21228? a21229! a28010! a28011! a28012! a28013! a28014! a28015! a28016! a28017! a28018! a28019! a30074! a30075! a30076! a30077! a30078! a30079! a30080! a30081! a30082! a30083! a30208! a30209! a30210! a30211! a30320? a30321? a30322? a30323? a30324? a30325? a30326? a30327? a30328? a30329? a30330? a30331? a30332? a30333? a30334? a30335? a30336? a30421! a30422! a30423! a30424! a30425! a30426! a30427! a30428! a30429! a30430! a30471! a30472! a30473! a30474! a30475! a30476! a30477! a30478! a70034? a70220 a70221 a70222 a70223 a70224 a70225 a70226 a70227 a70228 a70229 a70230 a70231 a70232 a70233 a70234 a70235 a70236 a70237 a70238 a70239 a70240 a70241 a70242 a70243 a70244 a70245 a70246 a70247 a70248! a70249! a70250! a70251! a70252! a70253! a70254! a70255! a70256! a70257 a70258! a70259! a70260! a70261! a70262! a70263! a70264! a70265! a70266! a70267 a70268! a70269! a70270! a70271! a70272! a70273! a70274! a70275! a70276! a70277 a70278! a70279! a70280! a70281! a70282! a70283! a70284! a70285! a70286! a70287 a70288! a70289! a70290! a70291! a70292! a70293! a70294! a70295! a70296! a70297 a70298! a70299! a70300! a70301! a70302! a70303! a70304! a70305! a70306! a70307 a70308! a70309! a70310! a70311! a70312! a70313! a70314! a70315! a70316! a70317 a70318! a70319! a70320! a70321! a70322! a70323! a70324! a70325! a70326! a70327 a70328! a70329! a70330! a70331! a70332! a70333! a70334! a70335! a70336! a70337 a70338! a70339! a70340! a70341! a70342! a70343! a70344! a70345! a70346! a120013? a120014? a120015? a120017? a120020? a120030? a120049? a120050? a120054? a120058? a120059? a120061? a120063? a120067? a120071? a120085? a120107? a120113? a120129? a120137? a120160? a120168? a120172? a120176? a120177? a120181? a120187? a120189? a120201? a120208? a120218? a120228? a120233? a120260? a120298? a120314? a120317? a120320? a120381? a120411? a120412? a121220? a121222? a121223? a220034? a300034 a300035 a300036 a300037 a300426? a301000 a301001! a301002! a301003! a301004! a301005! a301006! a301007! a301008! a301009! a301010 a301011! a301012! a301013! a301014! a301015! a301016! a301017! a301018! a301019! a301020 a301021! a301022! a301023! a301024! a301025! a301026! a301027! a301028! a301029! a301030 a301031! a301032! a301033! a301034! a301035! a301036! a301037! a301038 a301039 a301040 a301041! a301042! a301043! a301044! a301045! a301046! a301047! a301048 a301049 a301050 a301051! a301052! a301053! a301054! a301055! a301056! a301057! a301058 a301059 a301060! a301061! a301062! a301063! a301064! a301065! a301066! a301067! a301068! a301069! a301070! a301071! a301072! a301073! a301074! a301075! a301076! a301077! a301078! a301079! a301080! a301081! a301082! a301083! a301084! a301085! a301086! a301087! a301088! a301089! a301090! a301091! a301092! a301093! a301094! a301095! a301096! a301097! a301098! a301099! a301100 a301101! a301102! a301103! a301104! a301105! a301106! a301107! a301108! a301109! a301110 a301111! a301112! a301113! a301114! a301115! a301116! a301117! a301118! a301119! a301120 a301121! a301122! a301123! a301124! a301125! a301126! a301127! a301128! a301129! a301130 a301131! a301132! a301133! a301134! a301135! a301136! a301137! a301138! a301139! a301140 a301141! a301142! a301143! a301144! a301145! a301146! a301147! a301148! a301149! a301150 a301151! a301152! a301153! a301154! a301155! a301156! a301157! a301158! a301159! a301160 a301161! a301162! a301163! a301164! a301165! a301166! a301167! a301168! a301169! a301170 a301171! a301172! a301173! a301174! a301175! a301176! a301177! a301178! a301179! a301180 a301181! a301182! a301183! a301184! a301185! a301186! a301187! a301188! a301189! a301190 a301191! a301192! a301193! a301194! a301195! a301196! a301197! a301198! a301199! a301200 a301201! a301202! a301203! a301204! a301205! a301206! a301207! a301208! a301209! a301210! a301211! a301212! a301213! a301214! a301215! a301216! a301217! a301218! a301219! a301220! a301221! a301222! a301223! a301224! a301225! a301226! a301227! a301228! a301229! a310113! a310114! a310115! a310116! a310117! a310118! a310119! a310127! a310128! a310129! a310130 a310133? a310134? a310135? a310136? a320000! a320001! a320002! a320003! a320004! a320005! a320010 a320011! a320012! a320013! a320014! a320015! a320016 a320017! a320018! a320019! a320020! a320021! a320022 a320023! a320024! a320025! a320026! a320027! a320030! a320031! a320032! a320033! a320034! a320035! a320036! a320037! a320038! a320039! a320040! a320041! a330006? a340000! a340001! a340002! a340003! a340004! a340005! a340006! a340007! a340008! a340009! a340010! a340011! a340012! a340013! a340015! a340016! a340017! a340018! a340019! a340020! a340021! a340022! a341000 a341001 a341002 a341003 a341004 a341005 a341006 a341007 a341008 a341009 a341010 a341011 a341012 a341013 a341014 a341015 a341016 a341017 a400020? a400021? a400022? a400023? a400024? a400025? a400026? a400027? a400028? a400029? a400030? a400031? a400032? a400042! a400044? a400045? a400046? a400047? a400052? a401004? a401005? a401006? a401007? a401008 a401009 a401010 a401011 a402008? a402009? a402010? a402011? a402012? a402013? a402014? a402015? a402016? a402019! a402020! a402021! a402022! a402023! a402024! a402025! a402026! a402027! a402028! a402029! a402030! a403000 a403001 a403002 a403003 a403004 a403005 a403006 a403007 a403008 a403009 a403010 a403011 a403012 a403013 a403014 a403015 a403016 a403017 a403018 a403019 a404000! a404001! a404002! a404003! a404004! a404005! a404006! a404007! a404008! a404050 a404051 a404052 a404053 a404054 a404055 a404056 a404057 a404058 a404059 a404060 a404061 a404062 a404063 a404064 a404065 a404066 a404067 a404100! a404101! a404102! a404103! a404104! a404105! a404106! a404107! a404108! a404109! a404110! a404111! a404112! a404113! a404114! a404115! a404116! a404117! a404118! a404119! a404120! a404121! a404122! a404123! a404124! a404125! a404126! a404127! a404128! a404129! a404130! a404131! a404132! a404147? a404148? a404149? a404150? a404151! a404152! a404153? a404160! a404161! a404162! a404163! a404164! a404165! a404166! a404167! a404168! a404169! a404170 a404171 a404172 a404173 a404174 a404175 a404176 a404177 a404178 a404179 a404180! a404181! a404182! a404183! a404184! a404185! a404186! a404187! a404188! a404189! a404190! a404191! a404192! a404193! a404194! a404195! a404196! a404197! a404198! a404199! a404200! a404201! a404202! a404203! a404204! a404205! a404206! a404207! a404208! a404209! a404210! a404211! a404212! a404213! a404214! a404215! a404216! a404217! a404218! a404219! a404220! a404221! a404222! a404223! a404224! a404225! a404226! a404227! a404228! a404229! a404230! a404231! a404232! a404233! a404234! a404235! a404236! a404237! a404238! a404239! a444444! a600000! a600001! a600002! a600003! a600004! a600005! a600006! a600007! a600008! a600009! a600010! a600011! a600012! a600013! a600014! a600015! a600016! a600017! a600018! a600019! a600020! a600021! a600022! a600023! a600024! a600025! a600026! a600027! a600028! a600029! a600030! a600031! a600032! a600033! a600034! a600035! a600036! a600037! a600038! a600039! a600041! a600042! a600043! a600044! a600045! a600046! a600047! a600048! a600049! a600050! a600051! a600052! a600053! a600054! a600055! a600056! a600057! a600058! a600059! a600060! a600061! a600062! a600063! a600064! a600065! a600066! a600067! a600068! a600069! a600070! a600071! a600072! a600073! a600074! a600075! a600076! a600077! a600078! a600079! a600080! a600091! a600092! a600093! a600094! a600095! a600096! a600097! a600098! a600099! a600100! a600201! a600202! a600203! a600204! a600205! a600206! a600207! a600208! a600209! a600210! a600211! a600212! a600213! a600214! a600215! a600216! a600217! a600218! a600219! a600220! a600221! a600222! a600223! a600224! a600225! a600226! a600227! a600228! a600229! a600230! a600231! a600232! a600233! a600234! a600235! a600236! a600237! a600238! a600239! a600314? a600315? a600316? a600350 a600351 a600352 a600353 a600354 a600355! a600356! a600357 a600358! a600359! a600360 a600361! a600362! a600363 a600364! a600365! a600366? a600367? a600368 a600369? a600370? a600371? a600374? a600375! a600376! a600377! a600378! a600379! a600380! a600381! a600382! a600383! a600384! a600385? a600400! w7 w12? w14? w15? w34? w35 w36? w45? w46? w47? w48! w54? w60? w61? w63? w65 w66? w67 w68 w72? w73 w77? w80? w83? w85? w86? w88? w105! w112? w113? w114? w120 w124? w133! w134? w147 w150? w154? w156! w159? w160? w161? w165? w173? w174! w175 w183? w185? w186? w191? w192! w193? w194? w195? w196? w197? w198? w199? w200? w201? w202? w203? w204? w206? w207? w208? w209? w210? w211? w213? w214? w215? w216? w217? w218? w219? w220? w223? w224! w225? w226? w228? w230? w231! w232! w233! w234! w235! w236! w237! w238! w239! w240! w241! w242! w243! w244! w245? w246? w247? w248? w249? w256? w257? w258? w261? w271? w274! w287? w288? w301? w302? w303? w304? w305? w306? w307? w308? w309? w310? w311? w312? w313? w314? w315? w338? w339? w340? w341? w342? w345? w346? w347? w348? w349? w350? w351? w352? w353? w354? w355? w359? w360? w361? w362? w363? w364? w365? w370? w371? w372? w373? w374? w375? w376? w377? w378? w379? w380? w381? w382? w501? w502? w510? w511? w800? w850! w900? w902? w904? w906? w907? w908? w909? w910? w911? w912? w913? w914? w915? w950! w951! w952! w953! w954! w955! w956! w957! w999? w1000 w1001 w1003? w1004? w1005? w1006? w1007? w1008? w1009? w100004? w100005? w100025? w100028? w100037? w100042? w100059? w100074? w100099? w100114? w100124? w100131? w100157? w100169? w100170? w100180? w100181? w100204? w100207? w100366? w100369? w100800? w410101! w410102! w410103! w410104! w410105? w410106? w410107? w410116? w410117? w410118? w410119? w410120? w410121? w410132? w410133? w410134? w410157? w410160? w410165? w410166? w410167? w410168? w410169? w410170? w410171? w410172? w410181? w410182? w410183? w410184? w410185? w410186? w410187? w410188? w410189? w410191? w410192? w410193? w410194? w410195? w410196? w410197? w410198? w410199? w410200? w410201? w410202? w410203? w410204? w410205? w410206? w410300? w410301? w410302? w410303? w410304? w410305? w410306? w410307? w410319?$list$::text as list
-- </rules>
) s cross join lateral regexp_split_to_table(s.list,' ') e cross join lateral regexp_match(e,'^([wa])(\d+)([!?]?)((?:\+\d+)*)$') t where e<>'';

create table if not exists public.tm_gear_checks(user_id uuid primary key references auth.users(id) on delete cascade,checked_at timestamptz not null);
-- 個別排除：這個帳號的這種裝備不算異常，其他異常裝備照常處理
create table if not exists public.tm_gear_exemptions(user_id uuid not null references auth.users(id) on delete cascade,item_key text not null,created_at timestamptz not null default now(),primary key(user_id,item_key));
create table if not exists public.tm_removed_characters(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,character_id text not null,
 slot integer not null,profile jsonb not null,assets jsonb,progress jsonb,violations jsonb not null,damage bigint,
 created_at timestamptz not null default clock_timestamp(),restored_at timestamptz,restored_by uuid);
create index if not exists tm_removed_characters_user on public.tm_removed_characters(user_id,created_at desc);
do $$declare t text;begin foreach t in array array['tm_gear_rules','tm_gear_checks','tm_gear_exemptions','tm_removed_characters'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);
end loop;end$$;

-- 回傳異常裝備：[{key,enchant,rules:[1,2,3]}]
create or replace function public.tm_gear_violations(p_items jsonb,p_user uuid) returns jsonb
language sql stable set search_path='' as $$
 with gear as (
  select i->>'uid' uid,i->>'key' k,case when i->>'enchant' ~ '^-?[0-9]{1,9}$' then (i->>'enchant')::integer else 0 end e
  from jsonb_array_elements(case when jsonb_typeof(p_items)='array' then p_items else '[]'::jsonb end) i where i->>'key' ~ '^(weapon|armor):[0-9]+$'
   and not exists(select 1 from public.tm_gear_exemptions x where x.user_id=p_user and x.item_key=i->>'key')
 ),found as (
  select g.uid,g.k,g.e,
   coalesce(r.no_enchant,false) and g.e>0 and not g.e=any(r.allowed)
    and not exists(select 1 from public.tm_gm_warehouse_deliveries d where d.item_key=g.k and d.enchant=g.e) a,
   coalesce(r.no_source,false) and not exists(select 1 from public.tm_gm_warehouse_deliveries d where d.item_key=g.k) b,
   g.e>case when g.k='armor:21230' then 9 else 15 end c
  from gear g left join public.tm_gear_rules r on r.item_key=g.k
 )
 select coalesce(jsonb_agg(jsonb_build_object('uid',uid,'key',k,'enchant',e,'rules',
  to_jsonb(array_remove(array[case when a then 1 end,case when b then 2 end,case when c then 3 end],null))) order by k,e desc),'[]'::jsonb) from found where a or b or c;
$$;

-- 檢查帳號所有角色，刪除背包有異常裝備的角色，回傳刪除數。其他作業正在使用同一份存檔時先跳過，下次再檢查。
create or replace function public.tm_remove_illegal_characters(p_user uuid,p_damage bigint) returns integer
language plpgsql security definer set search_path='' as $$
declare roster public.tm_player_rosters%rowtype; assets public.tm_beta_account_assets%rowtype; c record; bad jsonb; n integer:=0;
begin
 if exists(select 1 from public.tm_staff_roles where user_id=p_user and role in ('gm','admin')) then return 0; end if;
 select * into roster from public.tm_player_rosters where user_id=p_user for update nowait;
 select * into assets from public.tm_beta_account_assets where user_id=p_user for update nowait;
 if roster.user_id is null or assets.user_id is null then return 0; end if;
 for c in select e.v profile,e.n::integer-1 slot,e.v->>'id' id from jsonb_array_elements(roster.characters) with ordinality e(v,n) where jsonb_typeof(e.v)='object' loop
  bad:=public.tm_gear_violations(assets.snapshot#>array['characters',c.id,'inventory'],p_user);
  if bad='[]'::jsonb then continue; end if;
  insert into public.tm_removed_characters(user_id,character_id,slot,profile,assets,progress,violations,damage)
   values(p_user,c.id,c.slot,c.profile,assets.snapshot#>array['characters',c.id],
    (select to_jsonb(p) from public.tm_character_progress p where p.user_id=p_user and p.character_id=c.id),bad,p_damage);
  roster.characters:=jsonb_set(roster.characters,array[c.slot::text],'null'::jsonb);
  assets.snapshot:=assets.snapshot#-array['characters',c.id];
  delete from public.tm_character_progress where user_id=p_user and character_id=c.id;
  delete from public.tm_merc_listings where user_id=p_user and character_id=c.id;
  delete from public.tm_world_fighters where user_id=p_user and character_id=c.id;
  n:=n+1;
 end loop;
 if n>0 then
  update public.tm_player_rosters set characters=roster.characters,revision=revision+1,updated_at=now() where user_id=p_user;
  update public.tm_beta_account_assets set snapshot=assets.snapshot,revision=revision+1,updated_at=now() where user_id=p_user;
  delete from public.tm_removed_characters where created_at<now()-interval '30 days';
 end if;
 return n;
end; $$;

create or replace function public.tm_world_damage_check() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.damage<=0 or exists(select 1 from public.tm_gear_checks where user_id=new.user_id and checked_at>clock_timestamp()-interval '60 seconds') then return null; end if;
 begin
  perform public.tm_remove_illegal_characters(new.user_id,new.damage);
  insert into public.tm_gear_checks(user_id,checked_at) values(new.user_id,clock_timestamp()) on conflict(user_id) do update set checked_at=excluded.checked_at;
 exception when others then raise warning 'tm_gear_check: %',sqlerrm; -- 檢查失敗不可影響世界 BOSS
 end;
 return null;
end; $$;
drop trigger if exists tm_world_damage_check on public.tm_world_damage;
create trigger tm_world_damage_check after insert or update of damage on public.tm_world_damage for each row execute function public.tm_world_damage_check();

-- 已刪除的角色不能由玩家裝置上的舊存檔重新登記
create or replace function public.tm_block_removed_character() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.tm_removed_characters r where r.user_id=new.user_id and r.restored_at is null
  and exists(select 1 from jsonb_array_elements(new.characters) c where c->>'id'=r.character_id)) then raise exception 'TM_CONFLICT'; end if;
 return new;
end; $$;
drop trigger if exists tm_block_removed_character on public.tm_player_rosters;
create trigger tm_block_removed_character before insert or update of characters on public.tm_player_rosters for each row execute function public.tm_block_removed_character();

create or replace function public.tm_my_removed_characters() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',character_id,'name',profile->>'name') order by created_at desc),'[]'::jsonb)
 from public.tm_removed_characters where user_id=auth.uid() and restored_at is null;
$$;

create or replace function public.tm_gm_removed_characters() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'characterId',character_id,'name',profile->>'name','role',profile->>'role',
  'violations',(select jsonb_agg(v-'uid') from jsonb_array_elements(violations) v),'damage',damage,'at',created_at,'restoredAt',restored_at) order by created_at desc),'[]'::jsonb)
  from public.tm_removed_characters where created_at>now()-interval '30 days');
end; $$;

-- 恢復誤刪的角色：放回原欄位（已被占用則放第一個空欄），異常裝備不放回，否則下次檢查又會刪除
create or replace function public.tm_gm_restore_character(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare gm uuid:=public.tm_require_gm(); r public.tm_removed_characters%rowtype; roster jsonb; place integer; bag jsonb; p jsonb;
begin
 select * into r from public.tm_removed_characters where id=p_id for update;
 if not found or r.restored_at is not null then raise exception 'TM_RESTORE_GONE'; end if;
 select characters into roster from public.tm_player_rosters where user_id=r.user_id for update;
 if not found then raise exception 'TM_RESTORE_GONE'; end if;
 select n::integer-1 into place from jsonb_array_elements(roster) with ordinality e(v,n) where v='null'::jsonb order by (n-1=r.slot) desc,n limit 1;
 if place is null then raise exception 'TM_RESTORE_FULL'; end if;
 if exists(select 1 from jsonb_array_elements(roster) c where lower(c->>'name')=lower(r.profile->>'name')) then raise exception 'TM_RESTORE_NAME'; end if;
 update public.tm_removed_characters set restored_at=clock_timestamp(),restored_by=gm where id=p_id;
 update public.tm_player_rosters set characters=jsonb_set(characters,array[place::text],r.profile),revision=revision+1,updated_at=now() where user_id=r.user_id;
 if r.assets is not null then
  select coalesce(jsonb_agg(i order by n),'[]'::jsonb) into bag from jsonb_array_elements(coalesce(r.assets->'inventory','[]'::jsonb)) with ordinality e(i,n)
   where not exists(select 1 from jsonb_array_elements(r.violations) v where v->>'uid'=i->>'uid');
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,array['characters',r.character_id],jsonb_set(r.assets,'{inventory}',bag)),revision=revision+1,updated_at=now() where user_id=r.user_id;
 end if;
 p:=r.progress;
 if p is not null then
  insert into public.tm_character_progress select * from jsonb_populate_record(null::public.tm_character_progress,p) on conflict do nothing;
 end if;
 return jsonb_build_object('name',r.profile->>'name','removedItems',jsonb_array_length(r.violations));
end; $$;

-- 這次連線的 IP：Cloudflare 寫入的 cf-connecting-ip；沒有時用登入階段記錄的 IP。不採用玩家可以偽造的 x-forwarded-for。
create or replace function public.tm_client_ip() returns inet
language plpgsql stable security definer set search_path='' as $$
declare v inet;
begin
 v:=nullif(nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip','')::inet;
 if v is null then
  select s.ip into v from auth.sessions s where s.user_id=auth.uid() and s.id::text=nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id';
 end if;
 return case when family(v)=6 then network(set_masklen(v,64))::inet else host(v)::inet end;
exception when others then return null;
end; $$;

-- 同一個 IP 同時最多 2 個帳號在世界 BOSS 場內（所有房間合計）；查不到 IP 時不擋。60 秒沒有連線視為離場。
alter table public.tm_world_fighters add column if not exists ip inet;
create or replace function public.tm_world_ip_limit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.ip:=public.tm_client_ip();
 if new.ip is not null and (select count(*) from public.tm_world_fighters f where f.ip=new.ip and f.user_id<>new.user_id and f.seen>clock_timestamp()-interval '60 seconds')>=2 then
  raise exception 'TM_WORLD_IP';
 end if;
 return new;
end; $$;
drop trigger if exists tm_world_ip_limit on public.tm_world_fighters;
create trigger tm_world_ip_limit before insert on public.tm_world_fighters for each row execute function public.tm_world_ip_limit();

revoke all on function public.tm_gear_violations(jsonb,uuid),public.tm_remove_illegal_characters(uuid,bigint),public.tm_world_damage_check(),public.tm_block_removed_character(),
 public.tm_my_removed_characters(),public.tm_gm_removed_characters(),public.tm_gm_restore_character(uuid),public.tm_client_ip(),public.tm_world_ip_limit() from public,anon,authenticated;
grant execute on function public.tm_my_removed_characters(),public.tm_gm_removed_characters(),public.tm_gm_restore_character(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_GEAR_GUARD_V1' as status,(select count(*) from public.tm_gear_rules where no_enchant) as no_enchant,(select count(*) from public.tm_gear_rules where no_source) as no_source;
