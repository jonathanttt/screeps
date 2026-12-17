# V4 雙礦平原物流最佳化

[官方回放](https://jonathanttt.github.io/screeps/v4.html) · [瀏覽器搜尋](https://jonathanttt.github.io/screeps/v4.html#search) · [40 組實測 CSV](../../docs/v4-results.csv)

## 怎麼重跑

先依[本機環境說明](../README.md)準備 Node 22、原生模組與建置工具，在 experiments 執行 `npm ci`。以下指令在 experiments/v4 執行。

~~~sh
node --test search.test.cjs
node run.cjs top5
~~~

預設重新搜尋 360 組，讓估算前五名各自從空白房間開局。第二個參數可指定同時跑的房間數量（預設 2，上限 8）。本機儲存服務只使用 127.0.0.1 的 25251 至 25258 埠。各場的逐 tick CSV、JSON 及搜尋清單會留在 results/。

~~~sh
node run.cjs all 4
~~~

這會重建五輪清單、實測 40 組，最後呼叫 `node pack.cjs` 檢查原始碼、配置雜湊、每 tick 能源帳與 RCL 里程碑，重新產生本機 docs/v4-data.js 和 docs/v4-results.csv。不會自動發布網站。只想單跑 S2 或瀏覽器下載的計畫時，可分別使用下面兩行。第二行的檔名請改成下載時的檔名，路徑相對於本目錄。

~~~sh
node --no-node-snapshot bench.cjs s2 5500 sprint.json
node --no-node-snapshot bench.cjs custom 5500 candidate-283.json
~~~

每場由 screeps-server-mockup 1.5.1 啟動本機 Screeps 4.3.4 的 runner 和 processor（@screeps/engine 4.4.3）。單人 W2N2 平原，四邊封閉。Spawn (25,25) 初始 300 能源，RCL 1 控制器 (25,34)，近礦 (17,21) 和遠礦 (35,18) 各有 3,000 能源。無敵人、預放容器或道路。控制器首次升到 RCL 3 時停止，最多跑 5,500 tick。V4 每 20 tick 及里程碑記錄座標，V3 對照來自原有的公開紀錄。

## 怎麼選出策略

1. [搜尋器](../../docs/logistics.js)由瀏覽器 Worker 與 Node 共用。種子 42，分成無容器、單容器、雙容器各 120 組。每組從 7 種初始順序與高分解出發，交換孵化名額，嘗試兩側共 16 種交貨點組合。建造最早可從 T1、500、800、1100、1500、2000 開始。另測 8 至 10 個升級工和停止補人的時間。逐 tick 簡化車程、交貨與施工，省略逐格尋路和碰撞。只有參數相同的實測才會附在瀏覽器排名旁。
2. [初選](plans.json)由 [main.js](main.js) 跑前五名、單容器及雙容器各自的最高分方案，另跑一組固定順序對照。前五名預估 3,408 至 3,444 tick，實測 3,283 至 3,323 tick。單容器組 3,748，雙容器組 3,904。不同策略同時改了多個參數，不能把時間差全歸因於容器。
3. 後四輪各有 8 組，在官方引擎直接比較，不列入瀏覽器初選。生成器會根據上一輪指定的候選編號產生變體。每個 JSON 的 parent 都記錄其來源，執行時將 plan 物件注入獨立模組。

| 輪次 | 改動 | 最快 | RCL 3 |
|---|---|---|---:|
| [直交](finals.json) | 途中交給升級工、鄰座分能、取用閒置基地能源 | F8 | 3,117 |
| [輕量開局](sprint.json) | 首名礦工與首車的成本、交接等待時間 | S2 | **3,063** |
| [基地補給](express.json) | 專職補給車與對照 | E4 | 3,080 |
| [交貨微調](dash.json) | 交貨點、首車容量與兩側等待時間 | D3 | 3,065 |

S2 來自初選第 5 名 → F1 → S2。近遠礦各 3 礦工、各 2 搬運，控制器旁 10 名升級工。第一輛車為 2 CARRY、2 MOVE，後續使用 3 CARRY、3 MOVE。礦工與升級工均為 2 WORK、1 CARRY、1 MOVE。兩側在 (23,31)、(27,31) 交貨，不建容器。T532 升到 RCL 2，T3000 累計升級 43,949 點，距離 45,200 還差 1,251 點。獨立重跑 S2 的逐 tick 統計及取樣座標與首場相同。這是本輪實測最快的策略，沒有窮舉所有組合。

CSV 中的 m、c、u 分別表示礦工、搬運與升級，索引從 0 開始，偶數近側、奇數遠側，c4 為專職補給車。網頁編號從 1 開始。buildAt 是允許開工的最早時間，firstBuild 是首次消耗能源施工，firstContainer 是第一座完工時間。每場的 sha256 覆蓋引擎收到的策略和計畫模組。
