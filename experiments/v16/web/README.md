# V16 回放資料與核對

[回放頁](https://jonathanttt.github.io/screeps/v16/) · [逐圖成績](https://jonathanttt.github.io/screeps/v16/#report) · [短測參數](https://jonathanttt.github.io/screeps/v16/#search) · [下載 CSV](https://jonathanttt.github.io/screeps/v16/results.csv)

執行位置為研究分支的 `experiments/v16`，以下範例假設 `<Pages>` 是 gh-pages 目錄。頁面共用上層的 `lab.css` 及 V15 的 `map.js`、`resilience.css`，需透過 HTTP 開啟，瀏覽器需支援 gzip DecompressionStream。

```powershell
node --test web/pack.test.cjs
node pack.cjs <Pages>/v16
node pack.cjs <Pages>/v16 --verify --raw
node web/smoke.cjs <Pages> <playwright-core 套件目錄> --all
```

- 只核對公開檔案時可用 `node pack.cjs <Pages>/v16 --verify`，無需本機引擎日誌。`--raw` 另核對原始位元組的 SHA-256，以及去除角色名字後每一幀的內容。
- `--partial` 只處理兩局都已完成的配對。此時頁面標為進行中。十張圖完成後，重跑完整建置和驗證，以免留下部分結果。
- 瀏覽器測試使用 Edge。所有請求都由本機資料夾提供，檢查地圖、時間跳轉、未達標篩選、圖層、窄螢幕及連結。可省略 `--all` 只抽查部分地圖。

## 如何讀數據

對同一地圖同一側比較，網址末尾的 `#地圖/側別/tick` 可直接連到回放。0 是西北，1 是東南。兩場分開進行，兩組各有自己的結束時刻。若其中一場提早結束，地圖停在最後一幀，後面的折線留白。

| 檔案 | 內容 |
| --- | --- |
| study.json | 鎖定後的候選、短測成績、參數、抽圖順序和目標。 |
| manifest.json | 每圖每組的回放檔名、引擎模組與地圖雜湊、兩個起點的分段摘要。 |
| *.bin | 以 gzip 壓縮的 JSON。每 50 tick、升級等里程碑及終局保留畫面，另有每 500 tick 與 T50、終局的紀錄。 |
| results.csv | 每個起點每組一列。`shortRank` 是短測名次，`variant` 才是代碼。空欄代表未觀測、未達到或沒有完整可比較區間。 |

- `under30000` 嚴格早於 T30,000，`by30000` 包含恰好 T30,000。`missing` 是未完成時還缺的升級點，若曾降級會加回損失。成功者填零。
- `from4_` 從首次升 RCL 4 量到該側首次升 RCL 5 或截止。`first10k_` 從升 RCL 4 後第一個 50 tick 整點算一萬 tick，結束前已離開此階段則不列入。
- 採集、跨房回運、升級、施工和孵化費用取累計量之差，除以實際 tick 數。外採回運包含在總採量中，不能重複相加。每 tick 升級需求 `required` 使用到達 RCL 4 當下尚缺的升級點，除以離 T30,000 的 tick 數。
- 積貨、基地附近車數和控制器附近工人數採用每 50 tick 的觀測，排除左端點。三者距離依序是主礦源一格、Spawn 兩格、控制器三格以內。`emptyPct` 是升級區空手工人觀測人次占比，沒有在場工人時留白。未計入額外事件幀，以免里程碑密集時段被重複加權。
- `longestGap` 只計連續 50 tick 升級量不變的完整區間，代表能由回放確認的停頓長度下界。`zeroWork` 是活躍升級工 WORK 為零的觀測次數，不代表所有空窗的成因。

## 自動選拔回放

另執行 `node web/short.cjs <Pages>/v16` 及 `node web/short.cjs <Pages>/v16 --verify --raw`，封存四個候選各自的 T18,000 短測，並和已有的 V14b 歷史檔比對。若只使用公開回放，執行 `--verify` 即可。V14b 只載入原檔，頁面會切到同樣長度，不另外儲存副本。舊回放沒有記錄升級工 WORK，以破折號表示。按排名表中的字母即可開啟。例見 [C 組對照](https://jonathanttt.github.io/screeps/v16/?short=c#906579/0/15000)。

十張盲測的分段條同時顯示每側要在 T30,000 之前完成所需的速率、實際升級速度及剩餘點數的等速估算。估算沒有繼續跑引擎，不能視為達成紀錄。
