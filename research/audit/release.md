# 正式服候選、對戰與開城的接線稽核

**最值得找回的是升級工的整批接班排程。** C6、C7 都保留它。競賽版也找得到同源函式，但常態經營會先走另一個預算分支。建築工供料也有先例，早期策略已會讓車把能源交給工人。

稽核基準為主線 `1621cc0` 與本輪 Shift、Pier 候選。以下核對 Git 來源、所產生的模組、既有實驗及排程單元對照。正式服狀態以[交接紀錄](../../Memory.md)為準，未讀取或更動線上遊戲。C6 是玩家最近確認的編輯器版本，C7、C8 是本機候選。

## 相同的策略名，實際跑到哪一段？

| 路徑 | 模組核對 | 與競賽的差異 |
|---|---|---|
| [C6 基準](../../experiments/universal21a/v22/pressure/lab/base.cjs) | `18c-ff6d97df50`，18 模組。從通用版編譯，再用凍結檔案覆蓋，逐檔比對[清單](../../experiments/universal21a/v22/pressure/lab/baseline/build.json)。 | [主迴圈](../../experiments/universal21a/v22/pressure/lab/baseline/main.js#L46-L60)先讓外礦準備接班資訊，主房執行後外礦才派單。不能僅讀通用版原始資料夾推斷這份程式。 |
| [C7 雙線](../../experiments/universal21a/v22/pressure/lab/c7.cjs) | `18c7-5b2a784cf5`，19 模組。與 C6 逐項比對，只有 main、territory、u18remote、sustain、frontier 不同。 | 保留主房接班，最多一條主線、一條試採線。沒有主動爭礦、開城或交易。 |
| [C8 擴建](../../experiments/universal21a/v22/pressure/lab/c8.cjs) | `18c8-b990c499ad`，20 模組。C7 再改 main、infra、u16scale、u18adaptive，加入 capital。 | 改大體型與接班行程估時，其他 C7 模組未變。第二批投資依賴上次大單的記錄。 |
| [V22 競賽](../../experiments/universal21a/league/diagnostic/pursuit.cjs) | 用第 4 席 Charter 加上 Medic、Last，檢查產物的 F、E 兩份排程。delivery、dock、fleet16、planner、transit、defense173 與 C6 同文。兩相位都沒有 C6 的 sustain 模組。 | 比對 Last 時，外礦 run 早於主房 loop，另有軍事單。不能直接套用 C6 的排隊結果，也不能從模組同文推斷同一時機有執行。 |
| [Growth 開城](../../experiments/universal21a/league/settle/run.cjs#L6) | 由 C7 建立母城，另加投資、先導、新城接班與擴建模組。 | 研究程式額外包覆主迴圈，未反向合併入 C7、C8 或四人賽。 |

## 查到一條被繞過的接班路徑

1. [C6 的 nextUpgrader](../../experiments/universal21a/v22/pressure/lab/baseline/u16scale.js#L25-L81) 已把升級工依壽命排序。逐次扣除到期 WORK，按身體、孵化時間、加權旅程和補能間距倒推最晚下單時間。在孵化中的接班人先計入，先選空位。RCL 至少 3，控制器路程超過 25 步時容量至少 650，否則至少 700 才走這套流程。緊急礦工和嚴重缺車仍優先。可由 `Memory.v13eSuccessionOff` 停用預測。
2. [V21 原始排程](../../experiments/universal21a/src/scale.js#L26-L94) 保留這個算法，加入經濟上限。[V21.E](../../experiments/universal21a/e/policy.cjs#L72-L80) 把 homeBudget 的回傳提前到原本的排程之前，原先限於 RCL 3 以下含 3。[K 的改動](../../experiments/universal21a/k/challenger.cjs#L39-L55) 移除等級上限並納入 reserve。第 4 席 Last 的兩相位在容量至少 400、模式為 economy、expand 或 reserve 時，若走到 homeBudget，連 `{idle:true}` 也會提前返回。這條路用 `36 + ceil(2 × 控制器路徑成本)` 篩選存活人力，漏掉後續幾名工人集中退役對首單的影響。
3. 從 repo 根目錄執行 `node research/audit/probe.cjs`。參考[四人換代測試](../../experiments/universalc/test/succession.test.cjs#L44-L73)，把職務依賴固定，RCL 4、reserve、容量及可用能源 700、20 WORK、四人壽命 59／95／128／158、控制器路徑成本 7。C6 算出提前量 53、補員間距 35、剩餘餘裕 0，當下要求升級工。Last、Shift、Pier 的 F 和 E 都回傳閒置，沒有寫入 succession。只有在主預算閒置時才讓舊預測重看一次的 ProbeOnly，兩相位都會要求升級工。這能重現決策分歧，不能單獨推算實戰分差。
4. [Shift 的改動](../../experiments/universal21a/league/diagnostic/shift.cjs) 在軍事報價之前介入，還改變[體型與保留規則](../../experiments/universal21a/league/diagnostic/shift-policy.js)。**已有的部分**包含接班、避免重複買人、行程預估。**新增的部分**包含跨部門保留、等候上限和提高 MOVE 比例。另有 [Succession](../../experiments/universal21a/league/diagnostic/succession-policy.js) 研究外礦車，觀測對象不同。

最小修復先在競賽版讓兩套主房預算共用一份多次退役預測，目標 WORK 和體型沿用各自的呼叫者。先只改時機，再個別檢驗快腿和跨部門保留。保留空位不足、在孵化中、缺車和緊急補礦的老測試。正式服 C6/C7 已有該排程，無須再疊一套。

## Pier 的前身與未接上的供料

| 已有動作 | 還缺什麼 |
|---|---|
| [原始 V1 搬運工](../../legacy/v1/role.carrier.js#L126-L144) 會找能源最少的建築工，距離不足時追過去。[V7 外礦車](../../experiments/v7/direct.js#L142-L165) 鄰接時先供鋪路工，成功後清除當次受補目標。 | V1 可能繞遠，V7 針對固定路線。兩者證實有轉交方法，不能據此宣稱全圖都該優先供建築。 |
| [C6 工人](../../experiments/universal21a/v22/pressure/lab/baseline/infra.js#L116-L153) 回 Spawn 取能。[本地配送](../../experiments/universal21a/v22/pressure/lab/baseline/u18adaptive.js#L207-L220) 將 infra 排除在一般工班之外，[外採卸貨](../../experiments/universal21a/v22/pressure/lab/baseline/u18remote.js#L209-L230) 也沒有為塔工地設專門接貨人。 | C7 未改本地工人，C8 改擴建條件但保留回 Spawn 的流程。[Pier](../../experiments/universal21a/league/diagnostic/pier-policy.js) 針對遠端塔工地加入駐點、順路判斷、限制追車和無貨回退。先驗證實際交貨與完工時間，再比較是否排擠雙塔補能、接班及外礦。 |
| [第二城先導](../../experiments/universal21a/league/settle/bootstrap.js) 已有礦工交給鄰近工人、撿取地面能源與控制器保級。 | 這裡是新城 Spawn 啟動。主房有車流、有塔且會被攻擊，應沿用轉帳驗證方式，分開評估移動和戰時優先權。 |

## 正式版優先順序

**優先驗 C7 的第二線。** [試採選線](../../experiments/universal21a/v22/pressure/lab/frontier.js) 保住主線，只把外國道路工地視為弱證據，另檢查預約、威脅、偵察時效與成本。[儲備規則](../../experiments/universal21a/v22/pressure/lab/surplus.cjs) 把試採已交貨扣孵化費後的一半加到目標。歷史場景南線開放 1,800 tick，C6 → C7 升級 31,205 → 32,915，期末庫存 3,224 → 4,432，第二線交回 4,750，北線少交 530。西線遇襲時 C7 損失造價 400。[實驗條件與限制](../../experiments/universal21a/v22/pressure/lab/README.md) 顯示各一次，未通過真實 20 CPU 長期驗收。

**暫留 C8 作對照。** [分批判斷](../../experiments/universal21a/v22/pressure/lab/c8-policy.js) 已處理收入持續性、塔和接班保留。[南線 4,000 tick](../../experiments/universal21a/v22/pressure/lab/c8-results.json) 實際出現 6 筆大於 700 的孵化，較 C7 升級少 8,913，扣孵化後餘額多 4,475，尚未扣四座 Extension 成本 12,000。回本未證實。先把大單識別從指令成功改成確認新單位，再測只加兩座。

**開城保留獨立實驗。** [8,000 tick](../../experiments/universal21a/league/settle/sustain-results.json) 固定 350 容量的雙城升級比繼續外採多 10,537，母城單看少 9,117。[Growth](../../experiments/universal21a/league/settle/growth-results.json) 較只外採多 9,641，較固定方案少 896。這是已選定候選格、未遇反擊的實驗，對照沒有派預約兵。先補已預約雙礦、路線切斷和敵方反擊，驗證兩城淨收益，再考慮通用化。[開城重跑命令](../../experiments/universal21a/league/settle/README.md) 另列。

## 輕量核對

從 repo 根目錄執行下列測試。此次通過 15 項。第一組測試使用 universalc 原始檔，已另外核對其 nextUpgrader 與 C6 凍結版相同，整份模組有其他差異。

```sh
node --test --test-concurrency=1 experiments/universalc/test/succession.test.cjs experiments/universal21a/v22/pressure/lab/c7.test.cjs experiments/universal21a/v22/pressure/lab/c8.test.cjs
```
