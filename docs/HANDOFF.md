# Breath Pacer 專案交接

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**（嚴守新 App 首發 GH 單線解耦規範，本對話未執行 `gh repo create`、未推送 GitHub、未修改 `webApps` 公開清單）

## 目標與使用情境
- 9 人陪審團公投榜 **#054**（健康健身與醫療照護），對標 **Breathwrk / Othership / Calm** 的 80/20 純淨呼吸引導器。
- 針對「開場即推訂閱、肥大耗電」痛點，提供 **100% 純前端靜態、零廣告、零登入、省電且離線即開** 的四大呼吸法練習器：4-7-8、箱式（Box）、共振（Coherent）、Wim Hof。
- **適用裝置**：全裝置工具（行動裝置優先，支援桌面滑鼠與完整鍵盤快捷鍵）。

## 使用者已確認的偏好、專案例外及原因
- 使用者當次明確授權一次完成：從零建置、自動化驗收、本機 Git 首次提交、填妥 18 語系 `tools/directory-names.json` 與交接文件（標註待 GH 發布）、登記 Local `catalog.mjs` 並釋放鎖。
- **首發標記**：`v001 · Beta`（`version.js` 維持 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta by TaiOne`）。
- **分類與分享歸類**：(C) 可泛化工具（不加 `data-region`）；R053 純個人即時工具（分享按鈕收進「？」頂端）。

## 檔案分工、資料保存、版本與快取機制
- 核心檔案：`index.html`、`style.css`、`app.js`（狀態機、純 Web Audio 合成音效、震動、Wake Lock、深連結、JSON 備份、Top Layer Toast/Undo）、`locales.js`（完整 18 語系、繁中與英文優先打磨）、`site.js`（雙模式快取隔離更新與 GoatCounter `/breath-pacer/`）、`download.js`（離線下載與 `Ctrl+S`/`⌘S`）、`versions.js`（歷史版本按需讀取）、`sw.js`（`browser` / `manual` 隔離快取）、`manifest.webmanifest`、`version.js`（`v001`）。
- 本機資料（`localStorage` 前綴 `breath-pacer.`，全包 `try/catch` 並含 `schemaVersion: 1`）：
  - `breath-pacer.language`：手動語系選擇
  - `breath-pacer.prefs.v1`：模式、輪數、自訂節奏、音色、靜音、震動、Wake Lock、主題、啟動偏好
  - `breath-pacer.logs.v1`：完成練習紀錄（最多保留 300 筆），附一鍵 JSON 匯出／匯入還原與 Undo 清除。
- **安全與音訊底線**：嚴禁無聲音訊防休眠；Wim Hof 模式常駐坐躺安全提示。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/prepare-preview.mjs` 產出 `v001` 單檔 `offline.html`（已納入 MIT License 全文、無統計與 Service Worker、僅保留 `#feedback` 與 `#moreApps` 兩個精確白名單外部連結）。
- `tools/icons.mjs` 為純 Node 自行繪製之同心圓 PNG 圖示（180/192/512），無任何第三方圖片、字型或 CDN。
- 詳見 `docs/RIGHTS.md`。

## 本次更新的通用偏好與範本同步狀態
- 依據 `C:\projects\webApp\webapp-kit` 最新版（`AGENTS.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`、`docs/TASTE.md`）建立。
- 已包含 `.webapp-kit` 基準與 `docs/WEBAPP-RULES.md` 快照。
- `tools/history.mjs` 與 `tools/verify.mjs` 同步放行 R042 `moreApps`（`https://peterkuo.github.io/webApps/`）精確外部連結白名單，其餘外部 `href`/`src` 嚴格禁止。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- **Local 測試清單（`catalog.mjs`）**：已執行 `--add breath-pacer "呼吸引導"` 與 `--refresh` 登記。
- **GitHub 公開 `webApps` 目錄**：待 GH 發布員單線建倉、推送、啟用 Pages 與投遞 `directory-queue`（`tools/directory-names.json` 18 語系名稱已填妥並通過驗證）。

## 本機預覽、測試、建置及發布指令
```powershell
Set-Location C:\projects\webApp\breath-pacer
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
# 區網手機預覽
node tools/preview.mjs --lan
```
- 待 GH 發布員處理建倉與推送：`main` 根目錄部署 GitHub Pages，預計正式網址 `https://peterkuo.github.io/breath-pacer/`。

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫名稱：`breath-pacer`（待 GH 發布員建立 `peterkuo/breath-pacer`，公開）
- 本地分支：`main`（已完成本機首次提交，尚無 remote）
- 預計 Pages 來源：`main` / root（`/.nojekyll` 已就位）
- 預計正式網址：`https://peterkuo.github.io/breath-pacer/`

## 如何查核線上版本與本機待發布內容
- 尚未建倉與推送，線上版本尚不存在。待 GH 發布員推送後核對 `version.js`、首頁 `v001 · Beta`、`offline.html` 與 `/breath-pacer/` 路徑。

## 統計、搜尋驗證及索引狀態
- GoatCounter 程式已接好：`https://taione.goatcounter.com/count`，固定路徑 `/breath-pacer/`（僅在 `https://peterkuo.github.io/breath-pacer/` 正式連線開啟時送出一次瀏覽，排除參數、本機與離線檔）。
- 尚未上線，故無實際入帳數據；Google Search Console 未設定。

## 已測項目與結果、實機待測項目
- **已通過自動化驗收（2026-12-26）**：
  - `node --test tools/verify.mjs`：18 / 18 PASS（含 18 語系完整性、`directory-names.json`、單檔離線與 MIT 授權、SW 隔離更新、GoatCounter 隱私隔離、歷史索引結構、預覽白名單、孤兒控件檢查）。
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs breath-pacer`：0 error(s), 0 warn(s)。
  - 無頭 Edge（CDP）實測：JS 語法零錯、無重複 `id`、無寫死根路徑；桌面 `1280×800` 與手機 `390×844` 零水平溢位、全部互動控件 Hit-Test 通過且手機觸控尺寸 ≥ `44px`；`4-7-8` 開始／暫停／重設／Undo Toast 復原、`Wim Hof` 安全提醒與 `1/30` 呼吸計數、`zh-TW` / `de` / `ar`（RTL）無溢位、深色模式切換、損毀 `localStorage` 重載容錯、`file://` 實開 `offline.html` 皆 PASS，0 `console.error` / `pageerror`。
  - 視覺截圖複查：淺色桌機、深色桌機與手機直向首屏構圖均衡清晰；已將 Top Layer `#toast` 移至頂部安全區避免壓住主按鈕。
- **待實機驗證項目**：
  - iPhone / iPad Safari：靜音撥片下 Web Audio 解鎖行為、鎖屏／切背景自動暫停、加入主畫面獨立啟動與頂端安全區清晰度。
  - Android Chrome：`navigator.vibrate` 震動體感、`navigator.wakeLock` 保持螢幕常亮、安裝與手動更新流程。
  - Beta 轉正式版前須通過 5 角色黑盒假人驗貨（Persona QA）。

## 已知限制與下一步
- **已知限制**：iOS Safari 不支援 `navigator.vibrate` 震動 API，介面已明確提醒；背景分頁或鎖屏時會溫柔暫停計時以防漂移，不使用無聲音訊防休眠。
- **下一步**：由常駐窗口「GH 發布員」單線排隊建立 `peterkuo/breath-pacer`、推送 `main`、啟用 Pages、驗收正式站並投遞 `directory-queue` 同步 `webApps`。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T13:47:14.319Z
- **GitHub 儲存庫**：https://github.com/peterkuo/breath-pacer（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/breath-pacer/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs breath-pacer --sync --queue` 投遞至 `webApps` 待合批收錄。

- 2026-12-27 (v002): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
