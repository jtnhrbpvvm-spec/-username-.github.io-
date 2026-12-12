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
 const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
 const today=()=>clock.format(Date.now());
 const el=(tag,cls,text)=>uiElement(tag,cls,text);
 const itemOf=id=>INTERFACE_CATALOG.items.find(item=>item.kind==='etcitem'&&item.id===id);
 const labelOf=item=>names[item.id]||item.name;
 let dialog=null,busy=false,notice='';
 function progress(account){
  const saved=CharacterStore.checkIn(account);
  // 舊版離頁事件被序列化時，瀏覽器可能留下 isTrusted 欄位。
  const legacyEvent=saved&&typeof saved==='object'&&!Array.isArray(saved)&&
   Object.keys(saved).every(key=>key==='isTrusted'&&typeof saved[key]==='boolean');
  if(saved==null||saved.days===0&&saved.lastDay===''||
     legacyEvent)return {days:0,lastDay:''};
  if(!Number.isInteger(saved.days)||saved.days<1||saved.days>rewards.length||
     typeof saved.lastDay!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(saved.lastDay))throw Error('Invalid check-in progress');
  return saved;
 }
 function claim(account,character){
  if(window.gameFlowState!=='playing'||entryAccount!==account||window.activeCharacterId!==character)return '';
  const current=progress(account),day=today();
  if(current.days>=rewards.length||current.lastDay>=day)return '';
  const [id,count]=rewards[current.days],item=itemOf(id);
  if(!item||!OwnedInventory.receiveCheckIn(id,count,{days:current.days+1,lastDay:day}))
   return '領取未完成，請確認背包空間與存檔後再試。';
  return '已領取 '+labelOf(item)+' × '+count.toLocaleString('zh-TW');
 }
 async function signIn(){
  if(busy)return;
  const account=entryAccount,character=window.activeCharacterId,opened=dialog;
  busy=true;render();
  try{
   const grant=()=>claim(account,character);
   const message=navigator.locks?await navigator.locks.request('tianmo-check-in:'+account,grant):grant();
   if(dialog===opened)notice=message;
  }catch{
   if(dialog===opened)notice='無法讀取或儲存簽到資料，請再試一次。';
  }finally{busy=false;render();}
 }
 function render(){
  if(!dialog)return;
  let state;
  try{state=progress(entryAccount);}catch{state=null;}
  const days=state?.days||0,completed=days===rewards.length;
  const available=!!state&&!completed&&state.lastDay<today();
  const head=el('div','dc-heading');
  const close=el('button','dc-close','✕');close.type='button';close.setAttribute('aria-label','關閉每日簽到');
  close.onclick=()=>dialog?.close();
  head.append(el('strong','','每日簽到'),el('span','dc-muted',state?'累計簽到 '+days+' / '+rewards.length+' 天':'簽到進度無法讀取'),close);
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
  const button=el('button','dc-button selected',completed?'30 天已簽完':busy?'領取中…':available?'立即簽到':state?'今日已簽到':'重新讀取');
  button.type='button';button.disabled=busy||!!state&&!available;
  button.onclick=state?signIn:()=>{notice='';render();};
  const status=el('p','dc-notice',notice||(!state?'簽到資料無法讀取。':''));
  status.setAttribute('role','status');status.hidden=!status.textContent;
  footer.append(button,status);
  const scroll=dialog.querySelector('.dc-body')?.scrollTop||0;
  dialog.replaceChildren(head,body,footer);
  body.scrollTop=scroll;
 }
 function open(){
  if(window.gameFlowState!=='playing'||!entryAccount||dialog?.open)return;
  dialog?.remove();
  notice='';
  const panel=el('dialog','diamond-commerce daily-check-in');
  panel.setAttribute('aria-label','每日簽到');
  panel.addEventListener('close',()=>{panel.remove();if(dialog===panel)dialog=null;},{once:true});
  dialog=panel;game.append(panel);
  render();panel.showModal();
 }
 return {open};
})();
