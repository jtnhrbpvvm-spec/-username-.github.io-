const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),{bundleLineage,LIMIT}=require('../../tools/lineage-bundle.js');
const read=f=>fs.readFileSync(path.join(root,'data',f),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),made=bundleLineage(html,read);
const tags=h=>[...h.matchAll(/<script\b[^>]*src="data\/([^"?]+)|<link rel="stylesheet" href="([^"?]+)/g)].map(m=>m[1]||m[2].replace('data/',''));
test('發佈頁面的請求數大幅減少，每支程式與樣式都在、順序不變、沒有重複',()=>{
 const by=new Map(made.bundles.map(b=>[b.name,b.files]));
 for(const ext of ['.js','.css']){const pick=l=>l.filter(f=>f.endsWith(ext));assert.deepEqual(pick(tags(made.html)).flatMap(f=>by.get(f)||[f]),pick(tags(html)));}
 assert.ok(tags(made.html).length<=60,'請求數 '+tags(made.html).length);
 assert.equal(made.html.replace(/<script\b[^>]*><\/script>|<link\b[^>]*>/g,'').replace(/\s/g,''),html.replace(/<script\b[^>]*><\/script>|<link\b[^>]*>/g,'').replace(/\s/g,''),'其他內容不變');
});
test('大檔與會找自己路徑的程式不合併；內容改變時版本號跟著變',()=>{
 for(const f of made.bundles.flatMap(b=>b.files))if(f.endsWith('.js'))assert.ok(Buffer.byteLength(read(f))<=LIMIT&&!read(f).includes('currentScript'),f);
 const target=made.bundles.find(b=>b.name.endsWith('.js')),next=bundleLineage(html,f=>read(f)+(f===target.files[1]?'\n//x':''));
 const version=(h,n)=>h.match(new RegExp(n.replace('.','\\.')+'\\?v=(\\w+)'))[1];
 for(const b of made.bundles)assert.equal(version(made.html,b.name)!==version(next.html,b.name),b===target,b.name);
});
test('合併檔逐支獨立執行：順序正確，一支出錯後面照樣執行',()=>{
 const src={'a.js':"'use strict';const first=1;order.push('a');",'b.js':"order.push('b'+first+typeof late);throw Error('x');",'c.js':"function late(){return '</script>\\u2028'}order.push('c'+late().length);"};
 const page='<script src="data/z.js?v=1"></script>'+Object.keys(src).map(f=>`<script defer src="data/${f}?v=1"></script>`).join('')+Array.from({length:21},(_,i)=>`<script src="data/k${i}.js?v=1"></script>`).join('');
 const {bundles:[b]}=bundleLineage(page,f=>src[f]);assert.deepEqual(b.files,Object.keys(src));
 const order=[],errors=[],ctx=vm.createContext({order});ctx.document={head:{append(s){try{vm.runInContext(s.textContent,ctx);}catch(e){errors.push(e.message);}}},createElement:()=>({remove(){}})};
 vm.runInContext(b.text,ctx);assert.deepEqual(order,['a','b1undefined','c10']);assert.deepEqual(errors,['x']);
});
