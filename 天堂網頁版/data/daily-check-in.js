window.DailyCheckIn=(()=>{
 const ticket=990105,potion=44104,weapon=40087,armor=40074,honor=40733,cake=49138;
 const rewards=[
  [ticket,1],[potion,1],[weapon,1],[armor,1],[140074,1],[honor,5],
  [cake,5],[potion,1],[armor,1],[140087,1],[weapon,1],[honor,5],
  [cake,5],[potion,1],[ticket,3],[armor,1],[weapon,1],[honor,5],
  [cake,5],[ticket,5],[potion,1],[weapon,1],[armor,1],[honor,5],
  [40308,10000000],[cake,5],[potion,1],[armor,1],[weapon,1],[ticket,10]
 ];
 const names={140074:'祝福盔甲卷軸',140087:'祝福武器施法卷軸',40308:'金幣'};
 const el=(tag,cls,text)=>uiElement(tag,cls,text);
 const itemOf=id=>INTERFACE_CATALOG.items.find(item=>item.kind==='etcitem'&&item.id===id);
 const labelOf=item=>names[item.id]||item.name;
 let dialog=null,busy=false,notice='',state=null,loading=false;
 function install(progress){
  if(!Number.isInteger(progress?.days)||progress.days<0||progress.days>rewards.length||
   typeof progress.available!=='boolean'||!/^\d{4}-\d{2}-\d{2}$/.test(progress.today))throw Error('簽到資料格式有誤。');
  state=progress;
 }
 async function load(){
  const opened=dialog;
  if(!opened||busy||loading)return;
  loading=true;notice='';state=null;render();
  try{
   const progress=await window.TmCloud?.getAccountCheckIn?.();
   if(dialog===opened)install(progress);
  }catch(error){
   if(dialog===opened)notice=error.message;
  }finally{loading=false;render();}
 }
 async function signIn(){
  if(busy||loading||!state?.available)return;
  const opened=dialog;
  busy=true;notice='';render();
  try{
   const result=await window.TmCloud.claimAccountCheckIn();
   if(dialog!==opened)return;
   install(result.progress);
   const item=itemOf(result.itemId);
   notice=result.granted&&item?'已領取 '+labelOf(item)+' × '+result.quantity.toLocaleString('zh-TW'):'今日已簽到，帳號進度已更新。';
  }catch(error){
   if(dialog===opened)notice=error.message||'簽到未完成，請稍後再試。';
  }finally{busy=false;render();}
 }
 function render(){
  if(!dialog)return;
  const days=state?.days||0,completed=days===rewards.length;
  const available=!!state&&!completed&&state.available;
  const head=el('div','dc-heading');
  const close=el('button','dc-close','✕');close.type='button';close.setAttribute('aria-label','關閉每日簽到');
  close.onclick=()=>dialog?.close();
  head.append(el('strong','','每日簽到'),el('span','dc-muted',state?'累計簽到 '+days+' / '+rewards.length+' 天':loading?'正在讀取簽到進度…':'簽到進度未載入'),close);
  const body=el('div','dc-body'),grid=el('div','daily-check-in-grid');
  for(const [index,[id,count]] of rewards.entries()){
   const day=index+1,item=itemOf(id),claimed=day<=days,current=available&&day===days+1;
   const card=el('article','dc-product daily-check-in-card');
   card.classList.toggle('milestone',day%5===0);
   card.classList.toggle('today',current);
   const header=el('div','daily-check-in-day','第 '+day+' 天');
   if(claimed||current)header.append(el('b',claimed?'claimed':'',' '+(claimed?'✓ 已簽到':'今日可簽到')));
   const reward=el('div','daily-check-in-reward'),icon=el('span','daily-check-in-icon'),detail=el('div','');
   if(item)icon.append(itemIcon(item));
   detail.append(el('strong','',item?labelOf(item):'道具 '+id),el('small','','× '+count.toLocaleString('zh-TW')));
   reward.append(icon,detail);card.append(header,reward);grid.append(card);
  }
  body.append(grid);
  const footer=el('div','daily-check-in-footer');
  const button=el('button','dc-button selected',completed?'30 天已簽完':loading?'讀取中…':busy?'領取中…':available?'立即簽到':state?'今日已簽到':'重新讀取');
  button.type='button';button.disabled=busy||loading||!!state&&!available;
  button.onclick=state?signIn:load;
  const status=el('p','dc-notice',notice||(!state&&!loading?'請登入雲端帳號後讀取簽到進度。':''));
  status.setAttribute('role','status');status.hidden=!status.textContent;
  footer.append(button,status);
  const scroll=dialog.querySelector('.dc-body');
  dialog.replaceChildren(head,body,footer);
  body.scrollTop=scroll?.scrollTop||0;body.scrollLeft=scroll?.scrollLeft||0;
 }
 function open(){
  if(window.gameFlowState!=='playing'||!entryAccount||dialog?.open)return;
  dialog?.remove();
  state=null;notice='';
  const panel=el('dialog','diamond-commerce daily-check-in');
  panel.setAttribute('aria-label','每日簽到');
  panel.addEventListener('close',()=>{panel.remove();if(dialog===panel)dialog=null;},{once:true});
  dialog=panel;game.append(panel);
  render();panel.showModal();load();
 }
 return {open};
})();
