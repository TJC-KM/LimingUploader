# LimingUploader（黎明寶庫）— 給 AI 的規矩

這份只放給 AI 的規矩。人要看的說明在兩份檔案，動工前先讀：

- [README.md](README.md)：介紹、四個畫面的使用說明（黎明寶庫首頁、圖庫頁、A4 圖片列印、教會活動）、常見問題
- [MAINTENANCE.md](MAINTENANCE.md)：帳號與部署、設定（試算表欄位、Cloudflare 變數）、架構、排程、已知限制、設計原因、踩過的坑、程式說明。**改程式前先讀「程式說明」**

## 說明檔要跟著改

改到使用者看得到的東西，**同一個 commit 就更新說明檔**（規格見 `04.LimingProject/docs/source-md-guide.md`）：

| 改了什麼 | 寫進哪裡 |
|----------|----------|
| 畫面上的按鈕、流程、網址、入口；會讓使用者要動手的事 | README「使用說明」「常見問題」 |
| 新增、改名、拿掉主畫面 | README「能做什麼」，標題跟〈黎明教會各系統功能一覽〉「畫面」分頁括號前那段一字不差 |
| 帳號、部署方式、設定、試算表欄位、排程 | MAINTENANCE.md |
| 為什麼這樣做、踩過的坑 | MAINTENANCE.md「設計原因」「踩過的坑」 |
| 大改版 | README「歷程與接下來」加一句 |
| Worker 路由、排程、試算表欄位、畫面區塊 | 也要改 `docs/data-flow.py`，執行 `py -3 docs/data-flow.py` 重新產生 SVG，不要手改 SVG |

- 新增、改名、拿掉畫面或功能時，同一次更新〈黎明教會各系統功能一覽〉（教會共通規則「說明書」段）
- 這個 repo 是**公開的**：說明檔不寫試算表 ID、資料夾 ID、金鑰、密碼、email，只寫名稱和用途

## 開發規則

### ✅ 允許
- 修改 `index.html`、`gallery.html`、`print.html`、`planner.html` 的功能與樣式
- 修改 `worker.js` 新增 API 路由
- 在既有架構下新增功能

### ❌ 禁止
- **不可更動** `worker.js` 的 `ALLOWED_ORIGIN`、`TRASH_FOLDER_ID`、`SHEET_ID`、`SCHEDULE_SHEET_ID` 這四個常數
- **不可刪除** 這些既有 API 路由：`/categories`、`/folders`、`/files`、`/users`、`/auth`、`/upload`、`/rename`、`/move`、`/schedule`、`/plan`、`/plan/delete`
- **不可變更** Google 試算表的欄位順序（只能在最後新增欄位）：Worker 是照欄位的位置讀寫
- **不可跳過 worktree 流程**：所有變更在 worktree（`main-local` 分支）完成後，merge 到 `main` 再 push（Claude Code 負責執行 merge 與 push）

## 部署流程

1. 開始改之前先 `git pull`（使用者有兩台電腦，另一台可能推過）；也到 `04.LimingProject` `git pull`，再執行 `node tools/churchrules.js`，教會共通規則才會是最新的
2. 在 worktree 修改（放在 `.claude/worktrees/main-local`；`.claude/worktrees/`、`.claude/deploy/` 列在 `.git/info/exclude`，不進版控）
3. `git add`（逐檔指定）→ `git commit`（commit 到 `main-local`）
4. 到主專案 `git merge --ff-only main-local` → `git push origin main`，push 完用 GitHub API 對一次 remote HEAD
5. `worker.js` 有改時，push 完由 Claude 部署，不要請使用者手動部署（2026-12-16 使用者說不想手動更新）：在主專案根目錄執行 `wrangler deploy -c .claude/deploy/wrangler.jsonc --keep-vars`，部署完打開 `https://liminguploader.c3012312.workers.dev/categories`，看得到類別清單才算完成。這台電腦沒有設定檔就照 MAINTENANCE.md「部署 Worker」建一份；wrangler 沒登入就請使用者執行 `wrangler login`

- 🚨 一定要帶 `-c .claude/deploy/wrangler.jsonc`：專案根目錄的 `wrangler.jsonc`（name `tjclm-drive`）不是線上用的設定，不帶 `-c` 會部署到別的 Worker
- 🚨 一定要加 `--keep-vars`：線上的一般變數不寫進設定檔，不加的話部署後會被刪掉
- wrangler 不能用時才用 Dashboard：把 `worker.js` 貼到 **https://dash.cloudflare.com/8e2eb47cb86e3cfb953c89dd148b6137/workers/services/view/liminguploader/production**
- `worker.js` 以 git 專案根目錄的版本為主，`C:\Users\c3012\Downloads\worker.js` 已廢棄，不要再編輯

## 改程式時要一起改的地方

- 改了 `upload.js`：更新 `index.html`、`gallery.html` 引用處的 `?v=` 版本號
- 改了 `mp3-trim.js`：更新 `index.html` 引用處的 `?v=` 版本號
- 每月轉檔的 Cron 字串必須和 `worker.js` 的 `MONTHLY_CONVERT_CRON` 一模一樣（`0 0 20,25 * *`），對不上不會轉檔、也不會報錯
- 教會活動試算表 B、F、G 欄下拉選單的字，要和 `worker.js` 的 `PLAN_GROUPS`、`PLAN_AUDIENCE` 一模一樣；改了要一起改試算表的下拉選單並部署 Worker
- 教會活動的編輯面板一律用 `closeEditor()` 關，不要直接把 `#sheet-wrap` 設成 hidden（瀏覽紀錄會多一筆）
- 改分享卡片（`sharePage()`）：先部署 Worker、用 curl 看預覽資訊正確，再推前端；測試時網址後面加 `?v=2`，LINE 才會重抓
