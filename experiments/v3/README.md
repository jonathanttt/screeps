# 雙礦平原的 RCL 3 實驗

[播放官方引擎紀錄](https://jonathanttt.github.io/screeps/v3.html) · [瀏覽器估算對照](https://jonathanttt.github.io/screeps/simulator.html?verify)

每支 JS 都是獨立的 main 模組，針對 W2N2 平原和固定座標設計。這些實驗不會替換原本的 V1。先依照[本機實驗環境](../README.md)在 experiments 目錄安裝依賴，再進入 v3。

~~~sh
node --no-node-snapshot bench.cjs v3direct
node --no-node-snapshot bench.cjs v3directbin
node --no-node-snapshot bench.cjs v3hybrid
node --no-node-snapshot bench.cjs v3container
node --no-node-snapshot bench.cjs v3relay
node --no-node-snapshot bench.cjs v2
node pack.cjs
~~~

每一場從空白基地重新開始，使用本機 127.0.0.1 的 25230–25238 埠。初始 RCL 1，Spawn (25,25) 存有 300 能源，控制器在 (25,34)，礦在 (17,21)、(35,18)，沒有預放容器、道路、現成工人或敵人。第二個參數可指定 tick 上限，預設 12,000，首次升到 RCL 3 後停止。

逐 tick 讀取控制器等級、事件和地圖物件，輸出到 results 下的 CSV 和 JSON。容器的建造與修理用事件核帳。損耗為採集量扣除送入 Spawn、控制器升級、建造、修理、庫存、地面、攜帶與墓碑的能源差額。V3 每 25 tick 取樣座標，V2 每 100 tick，另含里程碑。pack 會核對策略雜湊與統計，產生本機 docs/v3-data.js。

## 比較設計

- v2、v3container、v3relay 的身體和名額相同。接力版會調整孵化順序並讓 4 個升級工名額改到礦旁工作，沒有建造容器。
- v3direct、v3directbin 兩組的身體、人口、站位及孵化順序相同。直接交貨指礦工將能源交給搬運工。搬運工先補 Spawn，餘量送到控制器旁的兩個卸貨點。前者在地上卸貨，後者由升級工在卸貨點建造兩座容器後轉存，施工前仍在地上卸貨。
- v3hybrid 使用相同身體，改為 6 名礦工、6 名搬運工和 8 名升級工，共用一座容器。長期經濟、戰鬥與其他房間沒有納入排名。

## 驗證瀏覽器估算

~~~sh
node --no-node-snapshot bench.cjs official
node --no-node-snapshot bench.cjs pred120
node --no-node-snapshot bench.cjs pred500
~~~

這三場是瀏覽器基本物流的官方引擎移植版，分別對應舊冠軍、新 120 組與新 500 組第一名。核對 results 的 milestones.rcl3 與 [references.js](../../docs/references.js)。實測資料只用於顯示誤差，不會參與瀏覽器打分。換策略或模型後要重新驗證。
