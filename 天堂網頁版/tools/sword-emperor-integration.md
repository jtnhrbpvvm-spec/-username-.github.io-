# 劍帝・軒轅無敵｜世界 BOSS 競技場整合

- NPC / GFX 編號：990943；核准等級 180、HP 20,000,000、MP 8,000、防禦 -200、魔防 160；GM 開場仍可設定血量及倍率。六位劍神宮 BOSS 的競技場專用能力統一在 `data/sword-palace-arena.js`，不修改原地圖怪物。
- 角色：8 方向 × 6 動作 × 4 幀，合計 192 幀，不以鏡射代替其他方向。
- 軒轅劍陣：自身中心 8 格、施法 2.4 秒、冷卻 8 秒、12 格特效、命中點為進度 50%。
- 大千諸仙弒魔訣：血量不高於 60% 時可觸發、目標中心 10 格、施法 3.6 秒、冷卻 18 秒、12 格特效、命中點為進度 7/12。
- 兩招使用現有戰鬥引擎的魔法傷害、範圍與世界 BOSS 同步；傷害受玩家防禦、BOSS 倍率等影響。沒有新增專屬登場配樂。
- 本機遊戲畫面：`assets/sword-palace-compare/new-cast/xuanyuan/gameplay/`，附 `result.json`。測試帳號、網路回覆及獎勵均隔離，不觸及正式雲端資料。

## 驗證

`node --test tools/sword-emperor.test.cjs tools/arena-battle.test.cjs tools/duel-bosses.test.cjs tools/world-boss.test.cjs`

瀏覽器測試：`node tools/sword-emperor-preview.cjs`（需要 Playwright，可指定 PLAYWRIGHT_MODULE 與 PLAYWRIGHT_BROWSER）。

## 正式發行條件

1. 本機執行 `node tools/migrate-storage-assets.cjs inventory --sword-emperor`，應列出六張 PNG。
2. 在有授權的本機環境設定 `TIANMO_STORAGE_URL`、`TIANMO_STORAGE_BUCKET=tianmo-assets`、`TIANMO_STORAGE_SERVER_KEY`。不得把金鑰貼到對話或提交到 Git。
3. 執行 `node tools/migrate-storage-assets.cjs upload --sword-emperor`；上傳工具下載公開物件並核對雜湊後才更新 asset-versions.js。
4. 執行 `node tools/migrate-storage-assets.cjs verify --sword-emperor` 並確認六張通過。驗證後才將 `data/sword-emperor-release.js` 的 enabled 改成 true，同步更新 GM 入口的版本參數及更新紀錄。
5. 發布遊戲與 GM 程式，使用授權測試帳號與實際雲端競技場進行多人測試，確認同步、結算及正式資產讀取。

本機沒有 Storage 寫入環境，也未完成正式資料庫多人測試；目前不解除 GM 公開選單鎖。不會連帶開放劍神宮八區：地圖素材另有驗證與開放門檻，既有地圖 BOSS 配置維持原狀。
