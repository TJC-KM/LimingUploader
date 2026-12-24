# LimingUploader（黎明寶庫）：給 AI 的規矩

這份只放給 AI 的規矩；教會共通規則寫過的不重抄。人要看的說明在兩份檔案，動工前先讀：

- [README.md](README.md)：介紹、五個畫面的使用說明（黎明寶庫首頁、圖庫頁、A4 圖片列印、排公告、教會活動）、常見問題
- [MAINTENANCE.md](MAINTENANCE.md)：帳號與部署、設定（試算表欄位、Cloudflare 變數）、架構、排程、已知限制、設計原因、踩過的坑、程式說明。**改程式前先讀「程式說明」**

## 說明檔

- 說明檔什麼時候改、改哪份，照教會共通規則「說明書」段
- Worker 路由、排程、試算表欄位、畫面區塊有改時，也要改 `docs/data-flow.py`，執行 `py -3 docs/data-flow.py` 重新產生 SVG，不要手改 SVG
- 這個 repo 是**公開的**：說明檔不寫試算表 ID、資料夾 ID、金鑰、密碼、email、帳戶 ID，只寫名稱和用途

## 開發規則

### 可以

- 修改 `index.html`、`gallery.html`、`print.html`、`line.html`、`planner.html` 的功能與樣式
- 修改 `worker.js` 新增 API 路由
- 在既有架構下新增功能

### 不可以

- **不可更動** `worker.js` 的 `ALLOWED_ORIGIN`、`TRASH_FOLDER_ID`、`SHEET_ID`、`SCHEDULE_SHEET_ID` 這四個常數
- **不可刪除** 這些既有 API 路由：`/categories`、`/folders`、`/files`、`/users`、`/auth`、`/upload`、`/rename`、`/move`、`/schedule`、`/plan`、`/plan/delete`
- **不可變更** Google 試算表的欄位順序（只能在最後新增欄位）：Worker 是照欄位的位置讀寫
- **不可跳過 worktree 流程**：所有變更在 worktree（`main-local` 分支）完成後，merge 到 `main` 再 push（Claude Code 負責執行 merge 與 push）

## 部署流程

1. 開始改之前，也到 `04.LimingProject` `git pull`，再執行 `node tools/churchrules.js`，教會共通規則才會是最新的
2. 在 worktree 修改（放在 `.claude/worktrees/main-local`；`.claude/worktrees/`、`.claude/deploy/` 列在 `.git/info/exclude`，不進版控）
3. `git add`（逐檔指定）→ `git commit`（commit 到 `main-local`）
4. 到主專案 `git merge --ff-only main-local` → `git push origin main`
5. `worker.js` 有改時，push 完由 Claude 部署，不要請使用者手動部署（使用者不想手動更新）：在主專案根目錄執行 `wrangler deploy -c .claude/deploy/wrangler.jsonc --keep-vars`，部署完照 MAINTENANCE.md「部署 Worker」最後的檢查看一次才算完成。這台電腦沒有設定檔就照同一節建一份；wrangler 沒登入就請使用者執行 `wrangler login`

- 🚨 一定要帶 `-c .claude/deploy/wrangler.jsonc`：專案根目錄的 `wrangler.jsonc`（name `tjclm-drive`）不是線上用的設定，不帶 `-c` 會部署到別的 Worker
- 🚨 一定要加 `--keep-vars`：線上的一般變數不寫進設定檔，不加的話部署後會被刪掉
- wrangler 不能用時才用 Cloudflare 後台：Workers → `liminguploader` → 把 `worker.js` 貼上
- `worker.js` 以 git 專案根目錄的版本為主

## 改程式時要一起改的地方

- 🚨 `/users`、`/schedule` 一定要經過 `checkLinePublisher()`：少了它，知道網址的人就能發訊息給官方帳號全部好友
- `line.html` 的 `LIFF_ID`「-」前面那串，要和 `worker.js` 的 `LINE_LOGIN_CHANNEL_ID` 一樣
- 改了 `upload.js`：更新 `index.html`、`gallery.html` 引用處的 `?v=` 版本號
- 改了 `mp3-trim.js`：更新 `index.html` 引用處的 `?v=` 版本號
- 每月轉檔的 Cron 字串必須和 `worker.js` 的 `MONTHLY_CONVERT_CRON` 一模一樣（`0 0 20,25 * *`），對不上不會轉檔、也不會報錯
- 教會活動試算表 B、F、G 欄下拉選單的字，要和 `worker.js` 的 `PLAN_GROUPS`、`PLAN_AUDIENCE` 一模一樣；改了要一起改試算表的下拉選單並部署 Worker
- 教會活動的編輯面板一律用 `closeEditor()` 關，不要直接把 `#sheet-wrap` 設成 hidden（瀏覽紀錄會多一筆）
