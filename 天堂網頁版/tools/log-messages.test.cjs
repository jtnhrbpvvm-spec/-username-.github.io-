// 狀態與自動購買提示只寫進系統對話框，不跳畫面中央（使用者 2026-12-28）
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
test('logMessage 只寫紀錄，toast 才會跳出畫面中央提示',()=>{
 const src=read('notifications').split('\n').filter(l=>/^function (toast|logMessage)/.test(l)).join('\n'),nodes={'#toast':{style:{}},'#log':{}};
 const c={$:s=>nodes[s],timer:0,setTimeout(){},clearTimeout(){}};vm.createContext(c);vm.runInContext(src,c);
 c.logMessage('自動購買');assert.equal(nodes['#log'].textContent,'自動購買');assert.equal(nodes['#toast'].textContent,undefined);c.toast('重要');assert.equal(nodes['#toast'].textContent,'重要');
});
test('張傘護身、輔助隊友、自動購買與藥水補貨都用 logMessage',()=>{
 for(const [file,text,n]of [['class-buffs',"skill.name+'可吸收 '",1],['class-buffs',"'對 '+(ally.fp?.name",1],['assist-system',"'自動購買 '+catalog",2]]){
  const s=read(file),at=[];for(let i=-1;(i=s.indexOf(text,i+1))>=0;)at.push(s.slice(Math.max(0,i-14),i));
  assert.equal(at.length,n,text);for(const before of at)assert.match(before,/logMessage(\?\.)?\($/,text);
 }
 const potion=read('auto-potion');assert.match(potion,/return \(error\?'補血藥水補貨失敗/);assert.match(potion,/logMessage\(bought\.join\('；'\)\)/,'兩種藥水同時補貨合併成一則');assert.equal(potion.match(/logMessage\(bought/g).length,2);
});
