'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const L=require('../data/invasion-map-layout.js');
const {inventory}=require('./invasion-assets-check.cjs');
const {createConceptBuilder,pngDimensions}=require('../data/server/invasion-concept-pages.cjs');
const root=path.resolve(__dirname,'../assets/invasion-map');
test('原尺寸分區覆蓋整張概念圖，無漏像素、重疊或放大',()=>{
 const w=2240,h=1120,pages=L.sourcePages(w,h);assert.equal(pages.length,32);
 const covered=new Uint8Array(w*h);for(const p of pages){assert.ok(p.sw>0&&p.sh>0);for(let y=p.sy;y<p.sy+p.sh;y++)for(let x=p.sx;x<p.sx+p.sw;x++)assert.equal(++covered[y*w+x],1);}
 assert.ok(covered.every(v=>v===1));assert.equal(pages.reduce((n,p)=>n+p.sw*p.sh,0),w*h);
 for(const p of L.sourcePages(L.map.pixelWidth,L.map.pixelHeight))assert.deepEqual([p.sx,p.sy,p.sw,p.sh],[p.x,p.y,p.w,p.h]);
 assert.throws(()=>L.sourcePages(1024,768));
});
test('本機實際五座去背圖具透明背景、接近不透明的主體及有效錨點',t=>{
 if(!fs.existsSync(path.join(root,'source','永恆水晶戰場概念圖.webp'))||!L.objectives.every(o=>fs.existsSync(path.join(root,'crystals',o.id+'.png'))))return t.skip('此工作區未同步本機素材備份');
 const a=inventory(root);assert.equal(a.crystals.length,5);assert.equal(a.readyForRelease,false);
 for(const c of a.crystals){assert.ok(c.original,c.id);assert.ok(c.cutout.transparentRatio>.1,c.id);assert.ok(c.cutout.solidPixels/c.cutout.visiblePixels>.9,c.id);assert.ok(c.cutout.bounds.w>0&&c.cutout.bounds.h>0,c.id);}
});
test('本機實際 32 張分區尺寸、來源雜湊與檔案完整性',t=>{
 const builder=createConceptBuilder(path.join(root,'source'),path.join(root,'concept-pages')),m=builder.manifest();if(!m)return t.skip('尚未產生本機概念分區');
 assert.equal(m.readyForRelease,false);assert.equal(m.pages.length,32);assert.equal(m.kind,'concept-native-resolution');
 const source=fs.readFileSync(path.join(root,'source','永恆水晶戰場概念圖.webp'));const digest=b=>crypto.createHash('sha256').update(b).digest('hex');assert.equal(m.sha,digest(source));
 for(const p of m.pages){const file=builder.locate(m.sha,p.file);assert.ok(file);const b=fs.readFileSync(file);assert.equal(digest(b),p.sha256);assert.equal(b.length,p.bytes);assert.deepEqual(pngDimensions(b),{w:p.sw,h:p.sh});}
 assert.equal(builder.locate(m.sha,'../source/永恆水晶戰場概念圖.webp'),null);assert.equal(builder.locate('invalid',m.pages[0].file),null);assert.equal(builder.begin().existing,true);
});
