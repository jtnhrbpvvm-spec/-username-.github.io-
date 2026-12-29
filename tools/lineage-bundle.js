// 天堂網頁版發佈用的檔案合併（使用者 2026-12-29：開一次遊戲約 280 個請求，會被 GitHub Pages 以「Rate limit exceeded」暫時擋下）。
// 只改發佈的 game.html；原始碼、index.html 與測試都不變，個別檔案也照樣發佈（給更新前就開著的頁面使用）。
// 合併檔裡每支程式仍是獨立的 <script>：依原順序同步執行、頂層 const／let 與函式的可見範圍不變，一支出錯也不會中斷後面的程式。
// 不合併的檔案：超過 1 MB 的資料檔（避免改一行程式就重抓）、沒有 defer 的、會用 document.currentScript 找路徑的。
const crypto = require('crypto');
const LIMIT = 1024 * 1024, MIN_TAGS = 21; // data/app-update.js 要看到 20 個以上的版本號才會提示更新
const hash = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 10);
const js = files => '(()=>{const run=(name,code)=>{const s=document.createElement("script");s.textContent=code+"\\n//# sourceURL="+name;document.head.append(s);s.remove();};\n' +
    files.map(f => `run(${JSON.stringify('data/' + f.name)},${JSON.stringify(f.text)});`).join('\n') + '\n})();\n';
const css = files => files.map(f => `/* ${f.name} */\n${f.text}`).join('\n');

// 把標籤依序分段：連續可合併的成一組，遇到不可合併的就斷開；放到該組第一個標籤的位置
function merge(html, pattern, usable, build, tag, ext, out) {
    let group = [];
    const groups = [], edits = [];
    const close = () => { if (group.length > 1) groups.push(group); group = []; };
    for (const m of html.matchAll(pattern)) {
        const file = usable(m);
        if (file) group.push({ ...file, at: m.index, end: m.index + m[0].length }); else close();
    }
    close();
    for (const g of groups) {
        const name = `bundle-${g[0].name.replace(/\.\w+$/, '')}.${ext}`, text = build(g);
        out.push({ name, text, files: g.map(f => f.name) });
        g.forEach((f, i) => edits.push([f.at, f.end, i ? '' : tag(`data/${name}?v=${hash(text)}`)]));
    }
    for (const [at, end, text] of edits.sort((a, b) => b[0] - a[0])) html = html.slice(0, at) + text + html.slice(end);
    return html;
}

// read(檔名) 回傳 data/ 下檔案的內容
function bundleLineage(html, read) {
    const out = [];
    html = merge(html, /<script\b([^>]*)><\/script>/g, m => {
        const hit = /^ defer src="data\/([\w-]+\.js)(?:\?[^"]*)?"$/.exec(m[1]);
        if (!hit) return null;
        const text = read(hit[1]);
        return Buffer.byteLength(text) > LIMIT || /\bcurrentScript\b/.test(text) ? null : { name: hit[1], text };
    }, js, src => `<script defer src="${src}"></script>`, 'js', out);
    // 有其他屬性的樣式（例如 data-hud-style）程式會另外尋找或搬動，維持單獨載入，前後順序也不跨越它
    html = merge(html, /<link\b[^>]*\brel="stylesheet"[^>]*>|<style\b/g, m => {
        const hit = /^<link rel="stylesheet" href="data\/([\w-]+\.css)(?:\?[^"]*)?">$/.exec(m[0]);
        if (!hit) return null;
        const text = read(hit[1]);
        if (/@import|@charset/i.test(text)) return null;
        return { name: hit[1], text };
    }, css, href => `<link rel="stylesheet" href="${href}">`, 'css', out);
    const versions = html.match(/data\/[\w-]+\.(?:js|css)\?v=/g)?.length || 0;
    if (versions < MIN_TAGS) throw Error(`天堂網頁版合併後只剩 ${versions} 個版本號，data/app-update.js 不會提示更新`);
    return { html, bundles: out };
}
module.exports = { bundleLineage, LIMIT };
