const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
function setup(){
 const screen={hidden:false},made=[];
 const cls=()=>{const s=new Set();return {add:k=>s.add(k),remove:k=>s.delete(k),has:k=>s.has(k)};};
 const c={document:{createElement(){const v={attrs:{},on:{},playing:false,removed:false,classList:cls(),setAttribute(k,x){this.attrs[k]=x},removeAttribute(k){delete this.attrs[k]},getAttribute(k){return this.attrs[k]},addEventListener(k,f){this.on[k]=f},closest:()=>screen,play(){this.playing=true;return Promise.reject(Error('blocked'))},pause(){this.playing=false},load(){},remove(){this.removed=true}};Object.defineProperty(v,'src',{set(x){this.attrs.src=x}});made.push(v);return v;}}};
 c.window=c;vm.createContext(c);vm.runInContext(read('data/class-creation-data.js'),c);vm.runInContext(read('data/portrait-film.js'),c);
 return {c,screen,made,image:{classList:cls(),after(){}}};
}
test('只有女法師、女龍騎士與女妖精使用影片，靜態立繪保留給頭像與傭兵',()=>{
 const {c}=setup(),F=c.PortraitFilm,R=c.CreationRules.classes;
 assert.equal(F.file(R.法師,1),'mage-film-f');assert.equal(F.file(R.法師,0),null);assert.equal(R.法師.art[1],'mage-art-f.jpg');
 assert.equal(F.file(R.龍騎士,1),'dragonknight-film-f');assert.equal(F.file(R.龍騎士,0),null);assert.equal(R.龍騎士.art[1],'dragonknight-art-f-v2.jpg');
 assert.equal(F.file(R.妖精,1),'elf-film-f');assert.equal(F.file(R.妖精,0),null);assert.equal(R.妖精.art[1],'elf-f-black-gold.png');
 for(const [name,rule] of Object.entries(R))if(!['法師','龍騎士','妖精'].includes(name))for(const g of [0,1])assert.equal(F.file(rule,g),null);
});
test('開始播放才蓋掉圖片，重複設定不重載，離開畫面暫停，換職業移除',()=>{
 const {c,screen,made,image}=setup(),F=c.PortraitFilm;
 F.set(image,'mage-film-f');const v=made[0];assert(v.muted&&v.loop&&v.playing&&v.hidden);assert(!image.classList.has('film-on'));
 v.on.playing();assert(!v.hidden&&image.classList.has('film-on'));
 F.set(image,'mage-film-f');assert.equal(made.length,1);
 screen.hidden=true;F.sync();assert(!v.playing);screen.hidden=false;F.sync();assert(v.playing);
 F.set(image,null);assert(v.removed&&!v.playing&&!image.classList.has('film-on'));
});
test('影片下載失敗時退回圖片',()=>{const {c,made,image}=setup();c.PortraitFilm.set(image,'mage-film-f');made[0].on.playing();made[0].on.error();assert(made[0].removed&&!image.classList.has('film-on'));});
