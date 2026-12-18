# 三方遠礦競爭

[V10 三方征服戰 · T70,000 結果](empire/RESULTS.md) · [V10 同步回放](../../../docs/triad/empire.html) · [三方策略與重現方式](empire/README.md)

[四組擴編對照回放](../../../docs/triad/center.html) · [四組每 50 tick 數據](../../../docs/triad/center.csv) · [西北追擊實驗](CENTER.md)

[本局結果](RESULTS.md) · [快速篩選與漏車修正](FAST-SCREEN.md) · [快篩對照回放頁](../../../docs/triad/screen.html) · [可離線播放的九房回放](../../../docs/triad/index.html) · [每 500 tick 的數據](intervals.csv)

在 GitHub 的檔案頁使用 Download raw file，將 HTML 下載後用 Edge 或 Chrome 開啟。地圖和三家讀數共用時間軸。選擇「生成支出」對照回運量，也可以用「東南預約」跳到中央房易手時刻，或點房間放大。

沿用 V9 的九房地形生成器、採礦與運送 AI、建設邏輯、地圖繪製和同一套引擎。三名玩家共享地圖，每人有自己的帳號、視野、Memory、工人、能量與主房。West、East、North 分別在西北、東南與東北，對應矩陣的 `11989-vac6-focal2-avoid`。西南為無主房。此處的搶占及避戰都會改派，不能把先前兩人局的固定房策略當成同條件的對照組。

## 從 T50,000 續跑 W2N3 對照

[兩組同步回放](../../../docs/triad/north.html)

在完整跑完的場次目錄留有 `result.json`、`boundary.json`、引擎存檔與原始幀時，可做兩次獨立續跑。最後一個參數是已完成的 T50,000 場次名稱。使用相同版本的 AI 建立兩個副本，各跑一次，依序執行。

```powershell
& "$env:LOCALAPPDATA\CodexCompute\Run.ps1" -Workers 4 -Task {
  node --no-node-snapshot fork.cjs north-stay stay sample
}
& "$env:LOCALAPPDATA\CodexCompute\Run.ps1" -Workers 4 -Task {
  node --no-node-snapshot fork.cjs north-challenge challenge sample
}
& "$env:LOCALAPPDATA\CodexCompute\Run.ps1" -Workers 1 -Task {
  node north-pack.cjs north.html
}
```

`north.cjs sample` 另可整理主局 W2N3 的出現單位、實際派遣與路程。所有實驗以本機私有伺服器副本運行。

## 房間與策略

- 西北與東南都偏好中央，東北優先挑運距較短且對手少的礦源。三家都可以在 6 個中立房、12 座礦源間換礦。三個主房均有獨立的兩座礦。
- 靜態地形和礦位已知，逐一偵察房間才開放派工。路線以 V9 地形權重求得，避開敵方主房。情報取自本方可見房間，連續 1,600 tick 沒有看到的房間暫停派工，重新偵察後可以開放。
- 同一組程式依據任務選擇單一排序規則。搶占會將中央的估計路程分數扣 95，每名近礦敵方工人或預約者加 5。避戰不扣中央分，每名加 65。已預約減 24，已派遣減 12，分數較低者優先。定期重排，接獲易手情報時提前更新。預約者出發後會完成原路線。程式不下攻擊指令。
- 隨人口與等級分配 1 至 5 個外礦名額，離開的礦工回主房待命，貨車可轉為內運。採礦、預約和正式佔領是三種行為。本局測前兩種，沒有加入擴建第二主城的策略。[官方房間規則](https://docs.screeps.com/control.html)
- 最早達 RCL 5 的時間保留。全員達標且至少跑完 50,000 tick 才停，最晚 T70,000。此場沒有模擬交易市場，也沒有在官方伺服器上操作。

## 在本機重現

從這個目錄執行。沿用 V9 的 Node 與已安裝的實驗套件。若 Node 與 node_modules 位於不同工作目錄，先將 NODE_PATH 指向實驗套件目錄。每次給不同的名稱，重複名稱會拒絕覆寫。Windows 用相同的本機運算資源管理工具，每個前景任務只有一場模擬。

```powershell
node test.cjs
& "$env:LOCALAPPDATA\CodexCompute\Run.ps1" -Workers 3 -Task {
  node --no-node-snapshot bench.cjs sample 70000 avoid 3
}
& "$env:LOCALAPPDATA\CodexCompute\Run.ps1" -Workers 1 -Task {
  node pack.cjs sample sample.html
  node analyze.cjs sample
  node verify.cjs sample sample.html
}
```

使用 `rush` 取代 `avoid` 可讓東北改為搶中央。每局資料寫入 `runs/<名稱>/`。每幀追加一行，打包時只使用最新一次完成寫入的檢查點。未通過結算驗證的回放一律標為階段回放。

## 續跑與核對

每 500 tick 在結算完畢時交替保存兩個引擎資料庫，另記玩家計數、共採紀錄和足跡。若中斷，使用新名稱並在最後加上舊名稱，如 `node --no-node-snapshot bench.cjs continued 70000 avoid 3 sample`，一樣透過本機管理工具執行。程式會複製存檔，檢查九房歷史、三方記憶、控制器進度與程式雜湊，再由下一 tick 開始。不覆寫原場次。第一次中斷時尚無這種邊界存檔，改從引擎自動儲存的完整回合續跑，有一小段無逐人事件明細，詳見結果。

`verify.cjs` 解開 HTML 後核對完整回放雜湊、每個取樣點的升級點、首達各等級時間、雙方及三方共採的計數關係、CSV 各項增量總和以及缺漏長度。樣本涵蓋每 50 tick，另保留首次事件和升級點。

## 並行實測

同一電腦、同一名額數與策略，三次各跑 500 tick，以 T50 結束後至 T500 的 450 tick 計算速率。不是三個獨立對戰樣本。短測每組只跑一次，機器亦有其他工作，速度僅供排程選擇。

| 三個 CPU 名額下的配置 | tick/s | 相較第一組 |
| --- | ---: | ---: |
| 一個帳號依序執行，單房間處理程序 | 16.60 | 基準 |
| 最多三個帳號同時決策，兩個房間處理程序 | 18.18 | +9.5% |
| 同上，完成工作後下一輪事件循環就取件 | 21.15 | +27.4% |

先以單一帳號暖機，讓共享的地圖快取就緒。每次 tick 等三方行動送達，等所有房間結算完成，再做全域結算。只使用本機私有程序，透過命名管道讀取觀察資料，啟動時及每 2,000 tick 與完整資料對照。額外的讀取介面只投影觀測所需欄位，沒有改寫遊戲經濟。使用獨立的處理程序入口，沒有修改已安裝的套件。

重測前兩組時設定 `$env:TRI_TIMER='1'`，最後一個參數依次用 1、3。第三組清掉此環境變數並用 3。以 `node test.cjs base parallel queued` 比較結果，傳入各自的場次名稱。這次三組的抽樣雜湊皆為 `1117e47b3dc676bd2bfd3748f3e9b61e869c7bda8b45de71294643062023332f`。比較抽樣幀時涵蓋累計成績、派遣、共採、礦量、預約方、角色名稱、持有能量與位置，另核對最終里程碑和程式雜湊。無法據此保證長局每個 tick 完全相同。
