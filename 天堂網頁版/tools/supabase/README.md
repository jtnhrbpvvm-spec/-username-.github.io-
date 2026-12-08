# 天堂第一階段測試環境

第一階段先使用既有的「屠龍者」Supabase 專案。兩款遊戲共用 Auth 帳號及寄信設定。天堂會用獨立的 `tm_player_rosters` 與 `tm_staff_roles` 表，不匯入屠龍者的角色或本機舊存檔。玩家用同一組帳號登入天堂時，首次會看到四個空欄位。

## 共用專案設定

1. 在「屠龍者」專案的 SQL Editor 執行 [tianmo-phase1.sql](tianmo-phase1.sql)。腳本只建立天堂的 `tm_` 表及 RPC。
2. 在 Authentication 的 Redirect URLs **新增**天堂測試頁面的兩個完整網址，保留屠龍者原有的網址。若測試頁為 `https://example.com/天堂網頁版/`，使用瀏覽器網址列顯示的實際網址，加上 `?tm_email=signup` 與 `?tm_email=recovery`。
3. [cloud-account-config.js](../../data/cloud-account-config.js) 已填入共用專案的公開設定。確認名冊 RPC 和跳轉設定後，把 `enabled` 改成 `true`，更新測試站的設定檔版本。
4. 用屠龍者目前的 Auth 設定驗收。若專案仍關閉 Confirm email，註冊會沿用立即啟用的行為。若要使用信箱驗證或密碼重設，先確認共用專案的寄信能力與現有模板。改動 Confirm email、模板或 SMTP 會影響兩款遊戲，需一起驗收。現有以 ConfirmationURL 產生的信件可走 PKCE，請回到原瀏覽器開啟連結。

## 驗收

- 用兩個測試帳號分別登入天堂。首次都應看到四個空欄位；建立角色後換瀏覽器重登，確認只能看到自己的角色。
- 使用一個已有屠龍者角色的測試帳號登入天堂，確認天堂仍是空白名冊，回到屠龍者也仍能看到原始角色。
- 如果已配置寄信服務，測試驗證信與密碼重設，並用屠龍者原流程做回歸測試。
- 用同一帳號在兩個瀏覽器同時修改名冊，確認舊版本會收到衝突並重讀。此階段雲端只同步角色基本資料，背包、鑽石、等級進度和收藏仍存在各自的瀏覽器。

[Supabase 登入跳轉設定](https://supabase.com/docs/guides/auth/redirect-urls) · [Supabase 驗證與重設密碼](https://supabase.com/docs/guides/auth/passwords)

## 角色等級與經驗同步

先在測試資料庫執行 [tianmo-progress.sql](tianmo-progress.sql)，再在測試前端設定 `progressEnabled: true`。以兩個瀏覽器登入同一角色，首次同步會保留較高的有效經驗。之後使用雲端版本防止舊裝置覆蓋，正常的死亡扣經驗也會保存。換裝置前先登出，讓最後一筆經驗成功同步。

此階段經驗仍由本機戰鬥計算，雲端負責保存與處理版本衝突。正式服須先將經驗獎勵改由後端核算，再開放這條同步入口。背包、鑽石及收藏依各自的功能進度處理。

## 第二階段 A：雲端鑽石百貨

測試資料庫先具備第一階段名冊，再依序執行 [tianmo-phase2.sql](tianmo-phase2.sql) 和 [tianmo-phase2-pools.sql](tianmo-phase2-pools.sql)。後者使用現在遊戲的三個獎池。變更獎池時，需一併更新前端與這份種子資料。

資料庫預設錢包為零。請從測試資料庫使用具管理權限的連線，為已知測試角色的 `tm_wallets` 設定測試餘額，避免混入正式玩家資產。這一步尚未接上每日任務、BOSS、傭兵與交易所的發放管道。

在測試副本的 `cloud-account-config.js` 開啟 `economyEnabled`。兩個帳號應能各自開啟鑽石百貨並查閱自己的雲端餘額。使用抽獎卷或混合鑽石抽獎後，換瀏覽器重登可在同類獎池的「雲端獎品」查看累計獎品。這些獎品此階段尚不能從雲端轉入一般背包或卡冊。

若中斷抽獎回應，點「重試上次抽獎」。同一請求 ID 應取得原結果，資料庫只新增一筆收據。`tm_gacha_receipts` 供後續 GM 查詢角色、時間、支出、剩餘餘額與結果。
