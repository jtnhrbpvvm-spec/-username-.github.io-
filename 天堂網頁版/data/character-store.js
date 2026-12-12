// 本機角色存檔，依測試帳號區分；不保存密碼、不代表正式帳號驗證。
window.CharacterStore=(()=>{
  const key=account=>'lineage-web-characters-v1:'+encodeURIComponent(account.trim());
  const clone=value=>JSON.parse(JSON.stringify(value));
  function valid(c){return !!c&&typeof c.id==='string'&&typeof c.name==='string'&&c.name.trim().length>0&&Array.from(c.name).length<=12&&CreationRules.validGender(c.role,c.gender)&&CreationRules.validStoredStats(c.role,c.stats)}
  function storedAccount(account){
    const raw=localStorage.getItem(key(account));
    if(!raw)return {characters:Array(4).fill(null),warehouse:[]};
    const stored=JSON.parse(raw);
    if(Array.isArray(stored))return {characters:stored,warehouse:[]};
    if(!stored||typeof stored!=='object')throw Error('本機帳號存檔格式有誤。');
    return stored;
  }
  function read(account){
    const data=storedAccount(account);
    if(!Array.isArray(data?.characters)||data.characters.length!==4||data.characters.some(c=>c!==null&&!valid(c))||!Array.isArray(data.warehouse))throw Error('本機角色存檔格式有誤，請勿覆蓋原存檔。');
    return data;
  }
  function save(account,characters,warehouse,checkIn){
    if(!Array.isArray(characters)||characters.length!==4||characters.some(c=>c!==null&&!valid(c)))throw Error('角色資料不完整。');
    let previous;
    try{previous=warehouse==null?read(account):storedAccount(account);}catch(error){if(warehouse==null)throw error;}
    const storage=warehouse??previous.warehouse;
    const progress=Number.isInteger(checkIn?.days)&&typeof checkIn.lastDay==='string'?checkIn:previous?.checkIn;
    localStorage.setItem(key(account),JSON.stringify({characters,warehouse:storage,checkIn:progress}));
    return clone(characters);
  }
  return {load:account=>read(account).characters,warehouse:account=>read(account).warehouse,checkIn:account=>storedAccount(account).checkIn,save,valid};
})();
