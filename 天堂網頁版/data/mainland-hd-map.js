// 亞丁大陸高解析地圖圖塊：小地圖與「目前區域」共用。圖塊由 tools/native-map/mainland-hd.py 產生。
// 每塊代表原始 6144×3072 像素（檔案 768×384）；沒載入或讀不到的圖塊不畫，由呼叫端先畫好的舊縮圖補上。
const MainlandHdMap=(()=>{
 const W=6144,H=3072,COLS=13,ROWS=13,LIMIT=16,cache=new Map();
 function tile(key,onLoad){
  let t=cache.get(key);
  if(t){cache.delete(key);cache.set(key,t);} // 最近用過的排最後
  else{
   const img=new Image();t={img,ready:false,waiting:new Set()};cache.set(key,t);img.decoding='async';
   img.onload=()=>{t.ready=true;const list=[...t.waiting];t.waiting.clear();for(const fn of list)fn();};
   img.onerror=()=>t.waiting.clear();
   img.src='assets/maps/mainland_hd/'+key+'.webp';
   for(const old of cache.keys()){if(cache.size<=LIMIT)break;cache.delete(old);}
  }
  if(!t.ready&&onLoad)t.waiting.add(onLoad);
  return t;
 }
 // 把原始像素 (x,y) 起、範圍 w×h 的地圖畫滿 pen 的 cw×ch
 function draw(pen,x,y,w,h,cw,ch,onLoad){
  const sx=cw/w,sy=ch/h;pen.imageSmoothingEnabled=true;pen.imageSmoothingQuality='high';
  for(let r=Math.max(0,Math.floor(y/H));r<ROWS&&r*H<y+h;r++)for(let c=Math.max(0,Math.floor(x/W));c<COLS&&c*W<x+w;c++){
   const t=tile(r+'_'+c,onLoad);if(!t.ready)continue;
   const left=Math.round((c*W-x)*sx),top=Math.round((r*H-y)*sy);
   pen.drawImage(t.img,left,top,Math.round(((c+1)*W-x)*sx)-left,Math.round(((r+1)*H-y)*sy)-top);
  }
 }
 return {draw,size:()=>cache.size};
})();window.MainlandHdMap=MainlandHdMap;
