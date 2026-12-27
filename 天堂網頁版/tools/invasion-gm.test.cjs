'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {attach,parseForm}=require('../data/gm-invasion-settings.js'),{validateSettings}=require('../data/server/invasion-engine.cjs');
const keys=['minutes','prepMinutes','waveSeconds','baseWave','maxMonsters','crystalHP','coreHP','captureSeconds','bossAfterMinutes','bossKills','normal','rare','heroic','legendary','schedule','rewards'];
function mock(){const field=Object.fromEntries(keys.map(k=>[k,{value:''}]));const listeners={};const fields={disabled:false},form={elements:{namedItem:k=>field[k]},querySelector:()=>fields,reset(){for(const k of keys)field[k].value='';},addEventListener(k,f){listeners[k]=f;}};const drawer={open:true,addEventListener(k,f){listeners[k]=f;}},reload={},status={};const nodes={'#invasion-settings':drawer,'#invasion-settings-form':form,'#invasion-settings-reload':reload,'#invasion-settings-status':status};return {field,listeners,fields,form,drawer,reload,status,document:{querySelector:k=>nodes[k]}};}
test('正式 GM 設定表讀取、儲存修訂版本、部署未就緒時不提供開場',async()=>{
 const m=mock(),requests=[];let logged=true;const settings=validateSettings({rewards:[{key:'etcitem:40087',count:2}]});const ui=attach({document:m.document,loggedIn:()=>logged,rpc:async(name,data)=>{requests.push({name,data});return {mapId:9900,ready:false,revision:requests.length,settings:data.p_settings||settings};}});
 assert.equal(m.fields.disabled,true);await m.reload.onclick();assert.equal(m.fields.disabled,false);assert.equal(m.field.minutes.value,60);assert.equal(m.field.rewards.value,'etcitem:40087,2');
 m.field.minutes.value='80';m.field.schedule.value='6,20:00';m.listeners.submit({preventDefault(){}});await Promise.resolve();await Promise.resolve();assert.equal(requests.at(-1).name,'tm_gm_invasion_settings');assert.equal(requests.at(-1).data.p_revision,1);assert.equal(requests.at(-1).data.p_settings.minutes,80);assert.deepEqual(requests.at(-1).data.p_settings.schedule,[{day:6,time:'20:00'}]);
 m.field.normal.value=100;assert.throws(()=>parseForm(k=>m.field[k]),/100%/);logged=false;ui.reset();await m.reload.onclick();assert.equal(requests.length,2);assert.equal(m.fields.disabled,true);
});
test('正式 GM 讀寫未部署時欄位鎖定，不偽造成功狀態',async()=>{
 const m=mock();attach({document:m.document,loggedIn:()=>true,rpc:async()=>{throw Error('PGRST202 could not find tm_gm_invasion_settings');}});await m.reload.onclick();assert.equal(m.fields.disabled,true);assert.match(m.status.textContent,/尚未部署/);
});
test('正式入口有 GM 場次控制且預設停用；SQL 限制表權限與 RPC 行為',()=>{
 const root=path.resolve(__dirname,'..'),gm=fs.readFileSync(path.join(root,'gm.html'),'utf8'),sql=fs.readFileSync(path.join(__dirname,'supabase/tianmo-invasion-settings.sql'),'utf8');
 const section=gm.match(/<details class="gm-drawer" id="invasion-settings"[\s\S]*?<\/details>/)[0];assert.match(section,/尚未開放/);assert.match(section,/儲存活動設定/);assert.match(section,/id="invasion-live-open" disabled/);assert.match(section,/id="invasion-live-close" disabled/);assert.match(gm,/data\/gm-invasion-settings\.js\?v=2/);
 assert.match(sql,/public\.tm_require_gm\(\)/);assert.match(sql,/enable row level security/);assert.match(sql,/revoke all on public\.tm_invasion_settings from public,anon,authenticated/);assert.match(sql,/p_revision is distinct from b\.revision/);assert.match(sql,/p_action not in \('read','save'\)/);assert.match(sql,/'ready',false/);assert.match(sql,/public\.tm_gm_item_stackable\(item_key\)/);
});
let PGlite;try{PGlite=require('@electric-sql/pglite').PGlite;}catch{}
test('PostgreSQL migration：GM 權限、重複安裝、修訂衝突、獎勵白名單', {skip:!PGlite?'未安裝專案既有 PGlite 測試套件；待資料庫環境驗證':false}, async()=>{
 const db=new PGlite(),sql=fs.readFileSync(path.join(__dirname,'supabase/tianmo-invasion-settings.sql'),'utf8');try{
  await db.exec(`create role anon;create role authenticated;create function public.tm_require_gm() returns uuid language plpgsql as $$begin if current_setting('test.gm',true) is distinct from 'yes' then raise exception 'TM_GM';end if;return '00000000-0000-0000-0000-000000000001'::uuid;end $$;create function public.tm_gm_item_stackable(text) returns boolean language sql as $$select case when $1='etcitem:40087' then true else null end$$;`);await db.exec(sql);await db.exec(sql);
  await assert.rejects(db.query(`select public.tm_gm_invasion_settings('read')`),/TM_GM/);await db.exec(`set test.gm='yes'`);
  const call=async(action,rev=null,s=null)=>(await db.query('select public.tm_gm_invasion_settings($1,$2,$3) r',[action,rev,s===null?null:JSON.stringify(s)])).rows[0].r;
  const state=await call('read');assert.equal(state.revision,0);assert.equal(state.ready,false);const config=validateSettings({minutes:80,rewards:[{key:'etcitem:40087',count:3}],schedule:[{day:6,time:'20:00'}]});assert.equal((await call('save',0,config)).settings.minutes,80);await assert.rejects(call('save',0,config),/TM_INVASION_CONFLICT/);await assert.rejects(call('open',1,config),/TM_FORMAT/);await assert.rejects(call('save',1,{...config,rewards:[{key:'etcitem:123',count:1}]}),/TM_INVASION_REWARD/);
 }finally{await db.close();}
});
