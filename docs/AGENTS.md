# Screeps Lab 網頁風格

首頁、V9、V10 和後續新實驗頁共用 docs/lab.css。沿用 V9 的 Screeps Lab 標誌、導覽列、深色背景、字型、按鈕與時間控制。西北固定青綠色，東南固定珊瑚色，地圖、圖例及表格同色。Canvas 請用 getComputedStyle 讀取 --west 和 --east。頁面自己的 CSS 只處理版面和該實驗需要的元件。若要換主題，統一更新 lab.css 及其測試，避免分頁各自改色。

首頁保留舊實驗入口。V10 資料使用 Git blob 雜湊命名，與 replay.js 內的索引一併更新。部署時保留 gh-pages 既有的歷史回放及下載檔，僅更新有變更的路徑。

發布前在 repo 根目錄執行 node experiments/v10/pages.test.cjs。另以寬螢幕及手機寬度檢查首頁入口、換邊對照、播放、切換場次與 v10/#mine 礦口特寫。
