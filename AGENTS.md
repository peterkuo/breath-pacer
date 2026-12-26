# breath-pacer 專案規則

此為獨立的 GitHub Pages 靜態 Web App，位於 `C:\projects\webApp\breath-pacer`，與 `webapp-kit` 同層。開工前先讀相鄰 `../webapp-kit/AGENTS.md` 及其五份共用文件；若無法存取共用庫，讀 [完整規則快照](docs/WEBAPP-RULES.md)。溝通使用繁體中文（台灣）。

## 共通流程與交接

- 每次施工先從共用庫核對規範更新與收件匣（`node tools/audit.mjs changes breath-pacer`、`node tools/dispatch.mjs inbox breath-pacer`），再依序讀取本檔、`README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（第一、二層必讀且不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 狀態。
- App 交付內容有變動時，於第一次本機預覽前執行 `node tools/prepare-preview.mjs` 準備版號與 `offline.html`，接著跑 `node --test tools/verify.mjs` 與 `stability-lint.mjs`。
- 依「新 App 首發 GH 單線解耦」規範：首次本機完成後僅執行乾淨 `git commit`、登記 Local `catalog.mjs` 並釋放鎖，交由常駐窗口「GH 發布員」單線排隊建倉與發布 Pages；未取得當次授權不執行 `gh repo create` 或推送。

## 本專案特有規格與決策

- **產品定位**：Top 100 公投榜 #054｜健康健身與醫療照護 — 對標 Breathwrk / Othership / Calm 的 80/20 純淨呼吸引導器（零廣告、免登入、省電零肥大、離線即開）。
- **地區分類**：**(C) 可泛化工具**（全球通用，不標記 `data-region`）。
- **分享動機分類（R053）**：純個人即時工具 → **分享按鈕收進「？」說明對話框頂端**，主頁維持極簡。
- **試作版標記**：首發採 `v001 · Beta`（`version.js` 維持嚴格格式 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta by TaiOne`）。
- **四種核心模式**：
  - `4-7-8`（助眠放鬆，預設 4-7-8-0s × 4 輪）
  - `Box`（箱式專注，預設 4-4-4-4s × 6 輪）
  - `Coherent`（共振平衡，預設 5.5-0-5.5-0s × 10 輪）
  - `Wim Hof`（能量回合：30 次深呼吸節奏 → 自由吐氣屏息 → 15s 恢復深吸屏息 × 3 輪，畫面常駐安全提醒：坐穩或躺下練習、切勿在水中或駕駛時進行）。
- **音訊與防休眠底線**：僅於階段切換觸發短促純 Web Audio 合成缽音／柔音，**嚴禁使用無聲音訊防止休眠**；螢幕保持喚醒僅使用瀏覽器原生 `navigator.wakeLock` API。
- **資料保存**：偏好與練習紀錄僅留本機 `localStorage`（前綴 `breath-pacer.`，含 `schemaVersion` 與損毀容錯），提供一鍵 JSON 匯出／匯入備份與附帶復原（Undo）的清除／重設保護（R099）。
- **統計與外部連結**：僅正式站 `https://peterkuo.github.io/breath-pacer/` 連線開啟時向 `https://taione.goatcounter.com/count` 統計固定路徑 `/breath-pacer/`。`offline.html` 僅保留精確白名單外部連結：`#feedback`（意見許願箱）與 `#moreApps`（R042 TaiOne 公開清單）。
