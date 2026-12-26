# Screeps 實驗與目錄

[回放首頁](https://jonathanttt.github.io/screeps/) · [動態站點](https://jonathanttt.github.io/screeps/dynamic/) · [固定站點](https://jonathanttt.github.io/screeps/v12/) · [基地流場](https://jonathanttt.github.io/screeps/v11/) · [遠礦物流](https://jonathanttt.github.io/screeps/v10/) · [雙城競速](https://jonathanttt.github.io/screeps/v9/)

## 研究與遊戲程式

[V22 長局經營](universal21a/v22/) 以十張地圖比較 70,000 tick 的發展與儲備。

前一輪三方研究從 [V21.P](universal21a/p/) 開始，測試場景依序載入 [地圖](universal21a/p/match.cjs)、[投資決策](universal21a/p/econ/)、[基建與護航](universal21a/p/infra/) 和 [實際收支](universal21a/p/receipts.cjs)。[研究路線圖](../research/versions.md) 列出舊版。

遊戲模組見 [V18.C](universalc/)，包含部署設定與戰時驗證。請先確認目標房間。

## 歷史實驗

[V13 通用多模組 AI](universal/README.md) 提供主房地形分析、鄰房偵察、採礦與預約決策，附本機官方引擎的單礦與擴張測試。

| 目錄 | 用途 |
|---|---|
| [v13](v13/) | 升級競速、施工取能、依路程換代和指定交貨。三張地圖的實測與重跑方式。 |
| [dynamic](dynamic/) | 車流觀測、落地試運與容器決策。使用 V12 的引擎啟動腳本和已驗證回放，新增三場動態實驗。 |
| [v12](v12/) | 固定站點、地面與容器裝卸、容器帳及共用啟動腳本。 |
| [v11](v11/) | 全基地流場、窄口接力、補員與擴張原型。 |
| [v10](v10/) | 遠礦流場、雙車交接與競爭對照。[Windows 與容器環境](v10/ENVIRONMENT.md) |
| [v9](v9/) | 地圖、共用雙玩家 AI 與官方引擎基準。 |

## 其他資料

| 用途 | 在哪裡改 |
|---|---|
| 遊戲內決策 | legacy/v1 保留 V1 的 [main.js](../legacy/v1/main.js) 與各工種。單玩家最新版見 [v8](v8/)，雙玩家見 [v9/ai](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments/v9/ai)。 |
| 地圖、測試與重跑 | 每代的 `experiments/v*/` 放種子、實驗腳本與測試。雙玩家原始場景見 [experiment/second-colony](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments) 分支。 |
| 網頁 | [docs](../docs/) 的 HTML、CSS、JS 與成績索引。公開網站使用 [gh-pages](https://github.com/jonathanttt/screeps/tree/gh-pages) 根目錄。 |
| 產物 | 原始紀錄與資料庫留在本機。V9 的 `replay-*.js` 與程式 ZIP 只發布到網站。 |

## 只看程式

[下載 V9 精簡包](https://jonathanttt.github.io/screeps/v9/screeps-v9.zip) 即可閱讀雙玩家程式，包含地圖、測試、網頁與依賴清單。解壓後請先看 `experiments/v9/README.md`。只看回放可直接開 [Pages](https://jonathanttt.github.io/screeps/v9/)。

要保留 Git 的版本控制又先略過大型回放，可在新目錄使用稀疏簽出。這些指令只取根目錄及實驗程式，需要舊版離線回放或網頁測試時再加入 `docs`。

~~~sh
git clone --single-branch --branch experiment/strategy-analysis --filter=blob:none --sparse https://github.com/jonathanttt/screeps.git screeps-code
cd screeps-code
git sparse-checkout set experiments
node --test experiments/v9/grid.test.cjs
~~~

- 補回網頁與舊回放可執行 `git sparse-checkout add docs`，再以 `node experiments/v9/restore.cjs` 從已抓取的 Pages 分支或公開網站還原 V9。每檔都核對 SHA-256。
- 重跑 V9 見[九房實驗說明](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments/v9)。瀏覽器只負責展示，遊戲進程由本機官方引擎執行。

## 歷史資料與容量

V9 前的雙玩家分支有約 44 MB 網站檔案。其中九個舊回放與內嵌報告合計 42.66 MB。V9 已拆開程式、成績與回放，原有連結、歷史和離線測試保留。

1. 下一批先從最大的 V8、V7 回放著手。依實驗拆分，保留原網址和 `#` 定位。每批比對壓縮前後的各場種子、排名、幀數與 CSV。
2. 逐代讓舊版測試可透過索引還原資料，保留原版、分礦報告的單檔離線下載。通過驗證後再移出程式分支。
3. 最後才整合各代通用的地形、圖例與時間軸。各版計分方式不同，統計項目仍分開維護。上述步驟均不需重寫 Git 歷史。

## 重跑原版、V1 與分礦實驗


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
- `npm test` 核對 V1 對照實驗的地圖、程式雜湊、事件累計與 V1 錯誤數。
- `npm run mining` 在同一張平原測試 V1 和[兩組分配上限](strategies/economy.json)，陣列順序為近礦、遠礦。開啟 `mining.html`，各礦每 tick 的分配、到位及產量詳見 `mining-results/` 下的 `*-sources.csv`。分配上限只適用於這個雙礦測試場景。

預設長跑 5,000 tick，冷啟動固定 150 tick。快速檢查可執行 `node run.cjs 500` 及 `node mining.cjs 500`。儲存服務只綁定本機 127.0.0.1，使用 25200–25208 及 25210–25212 範圍的埠。每次使用獨立資料庫，不需要 Steam 登入。

報告包含回放資料，可離線開啟。整理好的公開快照在 [docs](../docs/)，由 gh-pages 分支根目錄提供網站。重跑只產生本機報告，不會更新線上版本。
