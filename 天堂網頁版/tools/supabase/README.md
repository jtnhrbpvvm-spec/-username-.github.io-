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
