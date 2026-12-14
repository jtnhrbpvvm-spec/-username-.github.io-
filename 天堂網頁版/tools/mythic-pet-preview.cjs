const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname,'..');
const desktop = process.argv[2];
const output = process.argv[3];
const motionList = process.argv[4];
if (!desktop || !output || !motionList) throw new Error('Provide image directory, output directory and the supplemental sprite list');
const motions = JSON.parse(fs.readFileSync(motionList,'utf8'));
if (!Array.isArray(motions)||motions.length!==8)throw new Error('Expected eight supplemental sprite sheets');
const files = ["exec-94c92b27-86d0-4a65-baac-0a3967e97d00.png","exec-c35d4497-69bf-48e4-ba93-20e13fe4bc38.png","exec-e2dcd3b7-4763-4d43-a73a-411c8f63194f.png","exec-50bb996a-d587-4f33-ac7d-09b30b8f27b5.png","exec-e3ae0347-767c-492c-8767-f8933bb56226.png","exec-cf366384-516a-407e-b737-676a95a7e68e.png","exec-c1f8dea3-5a82-4ce4-9385-9f0debbd0b9b.png","exec-49cd8624-7e2d-4ca9-a6e5-4881501075a4.png"];
const assets = path.join(root,'assets','native-monsters');
fs.mkdirSync(assets,{recursive:true});
const server = http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url,'http://127.0.0.1');
    const match = url.pathname.match(/^\/(source|motion|atlas)\/([1-8])$/);
    if (match) {
      const index = Number(match[2]);
      if (match[1] === 'source' && req.method === 'GET') {
        const file = files[index-1];
        res.setHeader('Content-Type',file.endsWith('.webp')?'image/webp':'image/png');
        return res.end(fs.readFileSync(path.join(desktop,file)));
      }
      if (match[1] === 'motion' && req.method === 'GET') {
        res.setHeader('Content-Type','image/png');
        return res.end(fs.readFileSync(path.join(desktop,path.basename(motions[index-1]))));
      }
      if (match[1] === 'atlas' && req.method === 'POST') {
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 512000) throw new Error('Atlas exceeds preview asset budget');
          chunks.push(chunk);
        }
        const data = Buffer.concat(chunks);
        if (data.toString('ascii',8,12) !== 'WEBP') throw new Error('Expected WebP atlas');
        fs.writeFileSync(path.join(assets,'mythic-pet-motion-'+index+'.webp'),data);
        return res.end('OK');
      }
    }
    if (url.pathname === '/capture' && req.method === 'POST') {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 4000000) throw new Error('Screenshot exceeds size limit');
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      if (data.toString('ascii',1,4) !== 'PNG') throw new Error('Expected PNG');
      fs.writeFileSync(path.join(output,'mythic-pets-preview.png'),data);
      return res.end('OK');
    }
    const paths = {
      '/':'tools/mythic-pet-preview.html',
      '/preview.js':'tools/mythic-pet-preview.js',
      '/pets.js':'data/mythic-pets.js',
      '/summons.js':'data/summons.js',
      '/combat.js':'data/native-combat-rules.js'
    };
    const source = paths[url.pathname];
    if (!source || req.method !== 'GET') return res.writeHead(404).end();
    res.setHeader('Content-Type',source.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8');
    res.end(fs.readFileSync(path.join(root,source)));
  } catch (error) {
    res.writeHead(500).end(error.message);
  }
});
server.listen(41867,'127.0.0.1',()=>console.log('http://127.0.0.1:41867/'));
