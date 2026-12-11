(() => {
 const menu = document.querySelector('.entry-install');
 const mobile = menu.querySelector('.entry-install-mobile');
 const windows = menu.querySelector('.entry-install-windows');
 const button = menu.querySelector('.entry-install-prompt');
 const guidance = menu.querySelector('.entry-install-guidance');
 const installed = window.matchMedia('(display-mode: standalone)');
 const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 let promptEvent = null;
 function update() {
  mobile.hidden = installed.matches || navigator.standalone === true;
  windows.hidden = apple || /Android/.test(navigator.userAgent);
  menu.hidden = mobile.hidden && windows.hidden;
  button.hidden = !promptEvent;
  guidance.hidden = !!promptEvent;
  guidance.textContent = apple
   ? '在 Safari 開啟遊戲，點「分享」→「加入主畫面」。'
   : '在 Chrome 開啟遊戲，點右上角選單 →「安裝應用程式」或「加入主畫面」。';
 }
 window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  update();
 });
 window.addEventListener('appinstalled', () => {
  promptEvent = null;
  mobile.hidden = true;
  menu.hidden = windows.hidden;
 });
 installed.addEventListener?.('change', update);
 button.addEventListener('click', async () => {
  const pending = promptEvent;
  if (!pending) return;
  promptEvent = null;
  try { await pending.prompt(); } finally { update(); }
 });
 update();
})();
