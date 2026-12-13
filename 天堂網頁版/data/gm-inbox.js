window.GMInbox=(()=>{
 const el=(tag,cls,text)=>uiElement(tag,cls,text);
 const formatDate=new Intl.DateTimeFormat('zh-TW',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Taipei'});
 let dialog=null,reload=null;
 function open(){
  if(window.gameFlowState!=='playing'||dialog?.open)return;
  const box=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','信件');
  const head=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉信件');close.onclick=()=>box.close();
  head.append(el('strong','','信件'),close);
  const body=el('div','dc-body'),list=el('div','dc-products');
  list.style.gridTemplateColumns='minmax(0,1fr)';
  const refresh=el('button','dc-button','重新整理');
  refresh.type='button';
  const status=el('p','dc-notice');status.setAttribute('role','status');
  body.append(refresh,status,list);
  box.append(head,body);
  dialog=box;game.append(box);box.showModal();
  const account=entryAccount;
  async function load(){
   if(!box.open||refresh.disabled)return;
   if(!window.TmCloud?.signedIn||window.TmCloud.offlineOnly){
    status.textContent='請登入雲端帳號後查看信件。';
    return;
   }
   refresh.disabled=true;status.textContent='讀取信件中…';
   try{
    const messages=await window.TmCloud.getGMInbox();
    if(!box.open||entryAccount!==account)return;
    list.replaceChildren();
    for(const mail of messages){
     const item=INTERFACE_CATALOG.items.find(row=>row.kind+':'+row.id===mail.itemKey);
     const card=el('article','dc-product');
     card.style.cssText='min-height:0;align-items:flex-start;text-align:left;gap:5px;padding:12px;overflow-wrap:anywhere';
     const time=Date.parse(mail.sentAt);
     card.append(el('h3','','GM 道具通知'),
      el('span','',(item?.name||mail.itemKey)+' × '+mail.quantity.toLocaleString('zh-TW')),
      el('span','dc-muted',mail.delivered?'已送達帳號倉庫':'等待送入帳號倉庫'));
     if(mail.reason)card.append(el('span','','發放原因：'+mail.reason));
     if(Number.isFinite(time))card.append(el('small','',formatDate.format(time)));
     list.append(card);
    }
    status.textContent=messages.length?'':'目前沒有信件。';
   }catch(error){
    if(box.open&&entryAccount===account)status.textContent=error.code==='PGRST202'?'信件功能尚未部署。':'信件無法讀取，請重新整理。';
   }finally{refresh.disabled=false;}
  }
  refresh.onclick=reload=load;
  box.addEventListener('close',()=>{
   box.remove();
   if(dialog===box){dialog=null;reload=null;}
  },{once:true});
  load();
 }
 window.addEventListener('tianmo-gm-warehouse-delivered',()=>reload?.());
 return {open};
})();
