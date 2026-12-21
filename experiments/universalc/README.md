# V18.C 戰時經濟調度

[本機互動報告](lab/comparison.html) · [結果 CSV](lab/comparison.csv) · [場景假設](lab/METHOD.md) · [策略](src/wartime.js) · [V18.B 對照組](../universalb/)

沿用 V18.B 的防禦塔、補能、集火和安全模式機制。正式服 shard3 / E53N17 於 T85,010,336 啟用 `18c-108723cc1a`，Console 確認為 protected 且未停工。[Steam 的 17 個 JS 模組](dist-wartime/)已綁定這個房間，其他基地請重新編譯。實驗以主房北口的雙人入侵為起點。後來正式服從南方進入的單隻 Invader 是另一場戰鬥。

[網頁雙版同步回放](https://jonathanttt.github.io/screeps/v18c/) · [研究總表](https://jonathanttt.github.io/screeps/research/)

若要重新記錄回放，在下方跑引擎的 PowerShell 工作階段先設 `$env:V18C_REPLAY = '1'`。六組入侵情境會寫到 lab/traces，保留原本結果供核對。前 450 tick 每 tick 取樣，之後每 5 tick 取樣。

## 這一張地圖的結果

官方引擎 4.4.3，每一列跑兩場，各 1,800 tick。下表從入侵開始計時，恢復指解除危險後首次觀察到相應行為。

| 安全模式不可用 | 陣亡 B → C | 重造能源 B → C | 恢復採收 B → C | 恢復升級 B → C | 期末新增升級進度 B → C |
| --- | ---: | ---: | ---: | ---: | ---: |
| 半塔 | 24 → 5 | 14,150 → 3,450 | 403 → 160 | 1,102 → 126 | 4,777 → 22,230 |
| 無塔 | 26 → 5 | 14,850 → 3,450 | 470 → 180 | 1,179 → 146 | 4,197 → 21,392 |

半塔場景中，C 把危險期孵化支出由 5,550 降為 0。最低孵化池由 1 變成 700。七名主房平民跨房撤離，六名返回。仍損失四名升級工和一名礦工。解除危險由 T359 提前至 T98，但從解除危險起算的首次採收多等了 18 tick。這項策略以暫時少生產換取更多倖存者。

歷史入侵時控制器實際有四次安全模式。採用這項條件時，B 與 C 在三種建塔進度都守住全部人員。雙塔就緒也都沒有戰損，這時不一定值得暫停經濟。每組只測一個起點，詳情和限制見上方互動報告。

額外的全滅重建測試中，先造 200 能源礦工和 100 能源小車的早期試作到 T1,125 才恢復升級。改用能採運的 300 能源礦工開局，最終版與 B 均在 T18 採收、T31 交貨、T751 恢復升級，期末升級進度增加 10,110。這組結果支持優先保住現有人手。

## 如何決定停工和復產

| 狀態 | 行動 |
| --- | --- |
| 正常或已受安全模式保護 | 照常採運、建造和升級。安全模式申請成功的當下仍視為有風險，下一 tick 確認生效才放行 |
| 武裝威脅 | 暫停新增本地和外採孵化，不取消進行中的孵化。保留現有孵化池，目標至少 300。鄰近 Spawn 的本地單位可補足缺口。仍執行集火及緊急塔補給 |
| 撤離 | 雙塔同時射擊或即將受保護時以房內閃避為主。否則往已確認可通行的普通鄰房撤離，未知出口先交由偵察兵。無安全出口時在房內躲避 |
| 解除危險 | 未受保護時再等 3 tick，重新出現威脅就重置。召回外撤員工，最多 35 tick 將尚在回程的兵力計入重建判斷，避免重複孵化 |
| 復產 | 先確保同一條線有礦工和車。300 能源可造 2 WORK 礦工自行送第一批貨，200 能源可造小礦工。最小搬運車需 100。已有至少 4 WORK 的礦工及 3 CARRY 的車時才插隊補升級工，其餘由日常排程補齊 |

上述部件門檻是策略參數，尚未對多張地圖最佳化。300 是重建目標，開戰時若已不足、附近沒人可交貨，無法保證補足。威脅持續時仍有長期停產風險。斷路、低機動重型單位及出口擁堵也可能導致傷亡。

`Memory.v13eStatus.wartime` 提供 phase、pause、restart、blockRemote、bank、reserve、departing、evacuated、returning 等欄位。避難中的移動意圖獨占該 tick，避免一般派工反向覆蓋。工作記憶在 `Memory.v13e.war` 和各單位的 `evacHome`。

## 重跑

使用 Node.js 22.16.0、screeps-server-mockup 1.5.1 及官方引擎 4.4.3。在此目錄執行以下 PowerShell 命令。單元測試、編譯與既有資料報告只使用 Node.js 內建模組。跑引擎需安裝上述環境，保留相鄰的 universalb 目錄。

```powershell
node --test (Get-ChildItem test -Filter *.test.cjs | ForEach-Object FullName)
node build.cjs E53N17 dist-wartime shard3
node lab/report.cjs
```

完整重跑會覆寫 lab/results 下相同情境的實驗檔。

```powershell
$port = 38300
foreach ($version in 'B','C') {
  foreach ($stage in 'partial','none','ready','restart') {
    foreach ($protection in 'locked','available') {
      if ($stage -eq 'restart' -and $protection -eq 'available') { continue }
      $port++
      node lab/run.cjs $version $stage $protection 1800 $port
      if ($LASTEXITCODE) { throw "Failed $version $stage $protection" }
    }
  }
}
node lab/report.cjs
```

額外的 restart 情境從安全確認期結束、主房人員全滅、Extension 清空、Spawn 僅剩 300 能源開始，不放敵兵。用來獨立檢查最差情況的重建順序。其餘六組均以 700 能源開局。結果按同圖同條件配對，報告程式會比對編譯版本和人口帳，並檢查 C 在危險期沒有新孵化支出。
