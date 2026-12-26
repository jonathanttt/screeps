# 聯賽對戰與換位驗證

在 experiments/universal21a 下以 Node.js 22 執行。需要 Screeps 官方引擎 4.4.3 和之前 V22 相同的依賴。

```sh
node --test league/engine/match.test.cjs
node league/engine/pair.cjs 395811771 1 P O 500 39750
```

參數依序為種子、座次輪換（0、1、2）、挑戰者、衛冕者、每局 tick 和埠。這個例子使用訓練與驗證以外的短測地圖，兩場依序啟動。候選可用 O、P、V22 或 [challenger.cjs](../challenger.cjs) 提供的代號。若 A 在一輪晉級，下輪傳入 B A 即可讓 B 挑戰 A。

單場方式多一個 leg 參數，0、1 代表同圖的兩局。以下也示範從壓縮回放獨立重算。

```sh
node league/engine/run.cjs 395811771 1 0 P O 500 39750
node league/engine/run.cjs 395811771 1 1 P O 500 39750
node league/engine/score.cjs league/engine/results/P-vs-O-leg0-395811771-1-500.json.gz league/engine/results/P-vs-O-leg1-395811771-1-500.json.gz
```

## 核對方式

- 兩場採用相同的九房地形、出生格和固定席位的 Counter+。挑戰者與衛冕者互換位置，兩者各自依新主房重新編譯。底層地圖工具也能編譯歷史 V10，但這組三人局沒有任何 V10 模組進入玩家沙盒。
- 兩腿同角色的程式，替換主房名稱後必須有相同 SHA-256。每方只看自己的偵察記錄和目前可見的房間。測試檢查固定的玩家名、舊版標籤和額外房名。這些檢查不能排除所有潛在偏差。
- [引擎](../../v22/engine.cjs)與[串流回放](../../v22/record.cjs)直接沿用 V22。記錄每 50 tick 的三方地圖、軍事和經濟帳本。roles 依挑戰者、衛冕者和 Counter+ 列出實體座次。switchI.league 依實體座位保存決策及按身體部件拆分的孵化支出。早期記錄器的單方任務計數沒有參與勝負計算。
- 完整對局必須在 results 目錄有 complete 為 true 的壓縮檔且影格齊全。不得用 scratch 的部分回放代替完整比賽。重新使用已完成對局前，pair.cjs 會核對座次、地形、策略雜湊與設定。
- G 延續 V22 的升級點、流動能源和單位及建築折算殘值。tailIncome 取最後四分之一局（以 50 tick 向下取整，最少 50，最多 5,000 tick）。淨收入估計為本地採量加外礦交貨，減去孵化、建造、修繕及塔能耗，再用這段的增量除以時間。升級能源視為產出。兩項指標分開比較。
- 兩腿先在同一張圖取算術平均。第三方 Counter+ 有固定位置，與其比較仍受出生點影響。隨機事件及處理順序無法保證逐 tick 重現。單一對照不等於在所有地圖佔優。
