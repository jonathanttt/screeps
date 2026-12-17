# 重跑 Screeps 實驗

使用完整 Git 歷史，因為 [modules.cjs](modules.cjs) 會直接從 2025 年的 commit 讀取原版。V1 則取自目前工作目錄的根目錄 JS。兩組都不會切換分支或覆寫策略原始檔。

需要 Git、Node.js 22、npm 10、Python 3 與適用於 node-gyp 的 C++ 建置工具。Windows 需要 MSVC 與 Windows SDK。實測環境為 Node 22.16.0 x64，已在本機編譯尋路模組，並使用 isolated-vm 6.1.2 的 ABI 127 原生模組。這些二進位檔及本機資料庫不隨 repo 發布。

~~~sh
git clone https://github.com/jonathanttt/screeps.git
cd screeps/experiments
npm ci
npm start
npm test
npm run mining
~~~

- `npm start` 比較原版、只修日誌與 V1。開啟 `report.html`，詳細紀錄在 `results/`。冷啟動只比較原版與 V1。
- `npm test` 核對最新版本實驗的地圖、程式雜湊、事件累計與 V1 錯誤數。
- `npm run mining` 在同一張平原測試 V1 和[兩組分配上限](strategies/economy.json)，陣列順序為近礦、遠礦。開啟 `mining.html`，各礦每 tick 的分配、到位及產量詳見 `mining-results/` 下的 `*-sources.csv`。分配上限只適用於這個雙礦測試場景。

預設長跑 5,000 tick，冷啟動固定 150 tick。快速檢查可執行 `node run.cjs 500` 及 `node mining.cjs 500`。儲存服務只綁定本機 127.0.0.1，使用 25200–25208 及 25210–25212 範圍的埠。每次使用獨立資料庫，不需要 Steam 登入。

報告包含回放資料，可離線開啟。整理好的公開快照在 [docs](../docs/)，由 gh-pages 分支根目錄提供網站。重跑只產生本機報告，不會更新線上版本。
