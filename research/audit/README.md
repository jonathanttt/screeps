# 研究沿用表

[研發目標](../../ROADMAP.md) · [交接紀錄](../../Memory.md) · [V10～18](v10-18.md) · [V19～21](v19-21.md) · [正式服、競賽、第二城](release.md)

[V22.A 正式服候選](../../experiments/universal21a/v22/pressure/lab/LIVE22.md) 已沿用 C6 的接班與戰時調度、C7 的第二礦線與儲備，另由 V22 的 `decide` 決定剩餘資金是否投入礦物。四人賽的調兵與擴城仍獨立。

**先查哪個決策真的有執行。** 舊策略有三種去向。有的保留在目前的編排器裡，有的只在某個階段啟用，有的被後來的優先順序擋住。以下只描述本輪實際核對的版本。

## 最影響下一局的舊成果

| 玩家看到的現象 | 找回的機制 | 現在怎麼用 |
|---|---|---|
| 有錢卻沒升級工 | [V16 曾出現礦口堆貨而沒人升級](v10-18.md)，[V19.C 也記錄過連續 13 個取樣點沒有在役升級 WORK](v19-21.md)。[C6 已按每個退役期限、走路和排隊時間預付接班](../../experiments/universal21a/v22/pressure/lab/baseline/u16scale.js#L23-L81)。 | **優先修派單順序。** [E](../../experiments/universal21a/e/policy.cjs#L72-L81) 先回傳主房預算，[K](../../experiments/universal21a/k/challenger.cjs#L40-L45) 放寬到高等級和 reserve，連空單都能擋住 C6 的舊邏輯。Shift 補了跨部門預留和快腿，但沒有沿用整批錯峰。見下方重現。 |
| 人在但沒糧 | [V19B 的 12 tick 到貨預測與 V20 投資回本](v19-21.md) 已經有後繼實作。 | 本輪 H2 開局 F 帶有預測及外礦預算，後期 E 缺前者且關閉該項預算。要先在 E 驗證原訊號的命中率。分開看缺員、在路上和到位後空手。 |
| 多造一台車，交貨反而少 | [舊三方賽先替返程車保留職缺](v10-18.md)，[V21.M 同時計入現金與 Spawn 時間](../../experiments/universal21a/m/frontier/allocate.js)。 | 回家後改派已有實作。先核對車在外面時有沒有預訂下一條線，避免回程中又造一台。M 可先對同批訂單重算價值，確認每筆車費只記一次。 |
| 建築工在等糧 | [V1 主動補建築工與 V7 鄰接補鋪路工](release.md) 都有原碼。 | Pier 只新增遠端塔工地的等待、繞路與回退。驗證車是否真的轉帳，完工、交貨和升級各列一欄。不要重測「能不能轉帳」。 |
| 都叫 V22，策略卻不同 | [歷史 70,000 tick 組裝](../../experiments/universal21a/v22/bot.cjs) 有 v22Director。Last、Shift、Pier 都沿用 V21.H2 的 F/E 兩階段，另加競賽規則。 | 三者有房間 director，均未插入舊 v22Director 的投資審核。原 70k 成績也沒有全面領先。先比兩邊採用與否的差異，別讓兩套規則重複扣款。 |
| 正式服長期擴張 | [C6、C7、C8 與開城](release.md) 的風險和回本各自驗證。 | C7 是雙線候選。C8 擴建和 Growth 開城各有成立條件。比賽研究沒有更新 Steam、WORLD，也沒有新權限主動開戰。 |

## 同一波退休，為什麼舊版出單，新版沒出？

沿用[舊測試](../../experiments/universalc/test/succession.test.cjs)的四人退役情境，延後一 tick 觀察。剩餘壽命依序為 59、95、128、158。固定目標 20 WORK、RCL 4、容量 700、路徑成本 7、正常供能、主礦運力足。外部依賴用固定回覆，直接執行打包後的 planSpawn。Shift 和 Pier 同時執行提前預約。這是派單對照，沒有模擬戰局。

| 在 reserve、economy、expand 模式 | 舊排程有執行嗎 | 候選單 |
|---|---|---|
| 凍結 C6 | 有，提前 53 tick，每張間隔 35 | 升級工 |
| Last、Shift、Pier，各測 F / E | 都沒有 | 空單 |
| ProbeOnly，只在原本會交回空單時詢問同一個 nextUpgrader | 有，第四人 158 − 53 − 3 × 35 = 0 | 升級工 |

[探針](probe.cjs)中的 ProbeOnly 只存在於測試記憶體。主礦緊急單仍然優先。四人各多活 1 tick 時，ProbeOnly 保留空單。這說明舊排程有機會直接沿用，尚未證明實戰收益。接回前要按實際可供應的 WORK 與選用體型修正目標，避免舊版直接以兩礦 20 WORK 招滿。

[三份 T14,000 存檔](../../experiments/universal21a/league/diagnostic/shift-results.json)都在 RCL 3、E 階段、reserve，控制器路徑成本分別為 2、54、54。第 3、4 席有 homeBudget 紀錄，第 7 席沒有，三席該 tick 均未記下 succession。單一快照無法證明整局都略過。另見[逐場決策與在位時數](https://jonathanttt.github.io/screeps/v22/capital/#branches)。

## 下一輪如何避免重做

1. 用下列工具搜尋舊名、角色名和問題描述。找出舊測例、呼叫端和失敗案例。先讀分支的結論，不能只找同名檔案。
2. 先用舊測例對照實際打包程式。記下在哪個模式、哪個條件返回。若只是漏接，先試重用原函式。新增規則時寫明舊規則沒涵蓋的差異。
3. 只有真的改單或改行為，才比較實戰得失。先固定體型、地圖、起點、對手與預算，單改舊排程是否參與。記錄已支付成本、交貨、在位、升級與對最高對手的分差。補上跨起點和重跑，不能把短局結果當成長期勝率。

從 repo 根目錄執行，搜尋只讀 Git 物件。探針使用本機既有的實驗環境，不啟動官方引擎。

```sh
node research/audit/inventory.cjs
node research/audit/inventory.cjs --all --find "nextUpgrader|homeBudget|接班|補員"
node research/audit/status.cjs
node research/audit/probe.cjs
node --test research/audit/probe.test.cjs
```

有原始存檔時可執行 `node research/audit/status.cjs --checkpoints`。工具先驗存檔指紋，只印版本與狀態欄位。若要查看本機封存版本，先確認有該分支，例如 `git show research/frontier-v21:experiments/v19c/README.md`。遠端新 clone 可能沒有這些封存分支，重要結論已收錄在上面的三份表。

## 盤點範圍

以 `1621cc0` 為掃描前主線，共 1,748 條 Git 追蹤路徑。比對 49 個本機與 origin 分支參照，其中包含相同提交的不同名字。已核對當時 15 個非 Pages 遠端分支最新指紋。預設掃描經篩選的原始碼和筆記，共 1,197 份去重內容。`--all` 擴到測試、結果表等每檔不超過 1,000,000 bytes 的支援文字格式，共 2,117 份。搜尋下列詞組命中 313 份，其中 114 份在掃描前主線以外。命中數只表示文字相符。人工核對集中在上列決策鏈和相關實驗。

```text
nextUpgrader|spacing|succession|接班|換代|補員|starvation|斷糧|homeBudget|v22Director|transferToBuilder|工地|建築工
```

掃描範圍是現存分支頂端，不含每個祖先提交、獨立 Pages 分支、未追蹤檔、私人資料庫與二進位回放。三份表另有按需比對的公開報表。相同 Git blob 只列首個位置。工具不執行封存分支程式。清單隨本機可見分支及後續提交變動。
