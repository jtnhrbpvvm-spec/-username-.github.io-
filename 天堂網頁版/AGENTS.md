# 天堂網頁版更新日誌

修改玩家可見的遊戲內容時，同步更新 `data/entry-updates.json`。登入畫面的「更新內容」直接顯示此檔案的 `version` 與 `notes`。

同一批尚未發布的修改合併到當前版本的說明。開始下一批更新時依臺灣日期更新版本號。內容記錄實際生效的玩家可見變更，以及尚未開放的地圖或功能。

## NPC 對話按需載入

編輯 `data/native-npc-dialog-data.js` 後執行 `node tools/build-npc-dialog-pages.cjs`，同步產生 `data/native-npc-dialog-index.js` 與 `data/npc-dialog-pages/`；前端載入索引，對話全文在開啟 NPC 時按需讀取。完成後執行 `node tools/build-npc-dialog-pages.cjs --check`，並更新入口的索引版本參數。

## GitHub 本機資料夾

更新後的檔案直接存放到 GitHub 專案的本機主 checkout，保留專案內的相對路徑。若從 Codex 工作樹開工，完成後同步到主 checkout，並保留該處既有的變更。

## 天堂遊戲圖片

新增或更新的遊戲圖片存放在 `dragon-slayer` 專案的 Supabase Storage `tianmo-assets` bucket。以素材搬移工具的路徑轉換保持遊戲網址一致，並驗證新版圖片可讀後再發布引用它的程式。GitHub Pages 只發布遊戲執行檔與必要設定。素材原檔保留在本機，Storage 寫入金鑰只從本機環境取得。
