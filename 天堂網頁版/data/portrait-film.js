// 立繪影片：CreationRules 職業的 film:[男,女] 有值時，選角格與建角預覽播放 assets/entry/<film>.mp4（靜音循環）。
// 底下的圖片換成同名 .jpg（影片第一格），影片真的開始播放才蓋掉；瀏覽器擋自動播放或下載失敗就停在圖片。
(()=>{
 const films=new Map();
 const shown=video=>!video.closest('.entry-screen')?.hidden;
 const play=video=>{if(shown(video))video.play()?.catch?.(()=>{});else video.pause();};
 function drop(image){const old=films.get(image);if(!old)return;films.delete(image);image.classList.remove('film-on');old.pause();old.removeAttribute('src');old.load();old.remove();}
 function set(image,name){
  const src=name?'assets/entry/'+name+'.mp4?v=1':'';
  const old=films.get(image);
  if(old&&old.getAttribute('src')===src){play(old);return;}
  drop(image);if(!src)return;
  const video=document.createElement('video');video.className='portrait-film';video.muted=true;video.loop=true;video.playsInline=true;video.preload='auto';video.hidden=true;
  for(const name of ['muted','playsinline','disablepictureinpicture'])video.setAttribute(name,'');video.setAttribute('aria-hidden','true');
  video.addEventListener('playing',()=>{if(films.get(image)!==video)return;video.hidden=false;image.classList.add('film-on');});
  video.addEventListener('error',()=>{if(films.get(image)===video)drop(image);});
  video.src=src;films.set(image,video);image.after(video);play(video);
 }
 // 切換畫面時呼叫：離開選角／建角就暫停，進遊戲後不佔效能
 const sync=()=>{for(const video of films.values())play(video);};
 const file=(rule,gender)=>rule?.film?.[gender]||null;
 window.PortraitFilm={set,sync,file};
})();
