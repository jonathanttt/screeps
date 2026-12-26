# 歷史入口 · V13 時期的首頁

[回到目前的研究](../) · [V1 全部程式](v1/) · [原始版本紀錄](../HISTORY.md)

以下保留當時的實驗說明與分支配置。

# Screeps 殖民地實驗室

[**實驗室首頁**](https://jonathanttt.github.io/screeps/) · [三方同步回放](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=1) · [賽果與趨勢](https://jonathanttt.github.io/screeps/v10/triad/) · [下載三方 CSV](https://jonathanttt.github.io/screeps/v10/triad/results.csv) · [自己組 Creep](https://jonathanttt.github.io/screeps/simulator.html)

## V13 通用版｜我的基地什麼時候會去隔壁挖礦？

[**看懂 AI 和遊戲狀態**](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/README.md) · [10 個原始碼模組](https://github.com/jonathanttt/screeps/tree/feature/v13-universal/experiments/universal/src/) · [本機官方引擎實測](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/README.md#本機重跑) · [上一輪雙城盲測回放](https://jonathanttt.github.io/screeps/v13/)

從現有 Spawn 出發，AI 會自己找礦、選路、分工，最多同時經營一處鄰房礦點。Reserve 是暫時預約鄰房控制器來提高礦點補充量。這版不打仗，也不佔第二座城。

**先顧主房，再用空檔孵化外勤。** 雙礦房要有 2 名礦工、2 名搬運工、1 名升級工，單礦房只需 1 名礦工。這些人都要在家、已孵化完成，剩餘壽命超過 145 tick。Spawn 要空著，Spawn 和 Extension 能量全滿，這一 tick 主房也沒先孵化或為施工取能。

| 階段 | 什麼時候會派人 | 在遊戲裡看什麼 |
|---|---|---|
| 偵察 | 最早 RCL 1。主房人手到齊，有可探索的一般鄰房，且沒有現役偵察兵。 | `scout` 出門，`remote.seen` 記錄看過幾間鄰房。 |
| 跨房採礦 | **RCL 2 以上，容量至少 450**。找到安全的中立礦，路徑成本不超過 76。 | 先派外礦工 `rm`，再派搬運工 `rc`。看 `remote.delivered` 是否增加。 |
| Reserve 預約 | **RCL 3 以上，容量至少 650**。該鄰房已送回至少 100 能量，控制器可達，預估能多運回超過 650，且需要補預約。 | `rv` 走到鄰房控制器旁執行預約。看 `remote.reserved` 剩幾 tick。 |

**遊戲裡怎麼確認？** 在 Console 貼 `JSON.stringify(Memory.v13eStatus)`。看到 `remote.phase` 是 `mining` 只表示已選好目標。隔一會再查，`remote.delivered` 增加才代表真的有能量運回家。[查詢派工與預約狀態](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/README.md#查遊戲狀態)

<details>
<summary>展開 10 個模組的分工，點模組名稱看程式</summary>

| 模組 | 遊戲裡看得到的事 | 程式怎麼決定 |
|---|---|---|
| [main](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/main.js) | AI 有在跑嗎？ | 每 tick 檢查分片、主房與 Spawn，先派主房工作，再評估外勤，把結果寫到 `Memory.v13eStatus`。 |
| [planner](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/planner.js) | 礦工站哪格？路有多遠？ | 從現有 Spawn 搜尋可走的路，避開牆與障礙，選採礦站位、交貨點，算到控制器升級範圍的步數。 |
| [colony](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/colony.js) | 換版後誰繼續工作？ | 接手自己有 `v13e-` 名稱和標記的 Creep，替新成員加標記，清理已死亡成員的記憶。 |
| [adaptive](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/adaptive.js) | 下一隻要生誰？ | 按主房的缺工與交貨情況調度礦工、搬運工和升級工，安排開局與接班。 |
| [scale](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/scale.js) | 什麼時候換大身體？ | RCL 3 起，升級路線超過 25 步時，容量達 650 就開始換代，較短的路線等到 700。再按運距算車隊需要多少 CARRY。 |
| [transit](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/transit.js) | 主房裡怎麼走？ | 控制房內移動，避開出口，減少為了抄近路意外跨房。 |
| [dock](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/dock.js) | 兩輛車都來裝貨，誰先？ | 優先選能立刻接到貨的車。已裝至少 50 能量、連續 6 tick 沒有進展就先離開。 |
| [delivery](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/delivery.js) | 誰幫 Spawn 和 Extension 補能量？ | 記住搬運工正在前往的補給點，減少途中改道和多輛車搶同一個空位。 |
| [infra](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/infra.js) | 為什麼在這裡鋪路？ | 依實際通行量選道路，為 Extension 挑避開礦區與交通路線的位置。 |
| [remote](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/src/remote.js) | 哪時出門、搬回多少、遇到人怎麼辦？ | 偵察鄰房、挑一處外礦、派車、估算 Reserve 收益，發現風險就停派並讓外勤回家。 |

</details>

**接續研究**　[上次十圖盲測](https://jonathanttt.github.io/screeps/v13/)有 20 個起點，V13 整合版在 T30,000 前升到 RCL 5 的有 14 個。從 Spawn 到升級範圍在 25 步以內的有 12/12 達標，超過 25 步的只有 2/8。下一輪建議先驗證離基地較遠的升級工是否常在等貨。這批成績來自雙城競速，通用版另有[換版、擴張、單礦三場測試](https://github.com/jonathanttt/screeps/blob/feature/v13-universal/experiments/universal/README.md#本機重跑)。

## V10 三方競爭｜青綠拿下中央前，已經領先多少？

在種子 11989 的九個房間裡，三方各從一座 Spawn、300 能源和 RCL 1 開局。青綠在 [T27,280 升到 RCL 5](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=27280) 後繼續擴張。到了 [T45,000](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=45000)，青綠只有一座城，全領土升級點已領先橘紅 **786,480 點**。

| T70,000 結算 | 主城 RCL | 第二城 RCL | 在場人口 | 總採量 | 全領土升級點 |
|---|---:|---:|---:|---:|---:|
| 青綠 · 征服型 | 5 | 3 | 109 | 3,008,542 | **1,593,531** |
| 橘紅 · 經濟型 | 4 | — | 70 | 1,558,152 | 265,623 |
| 紫色 · 避戰型 | 4 | — | 60 | 1,569,224 | 257,131 |

從回放看中央房 W2N2 的變化，依序點選 [T45,895 佔領](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=45895) → [T47,692 完成 Spawn](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=47692) → [T47,726 開始當地孵化](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=47726) → [T55,478 升至 RCL 3](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=55478)。九房共用一條時間軸，點房間就能放大。

本場三方共用 V10 物流模組，只有青綠派武裝部隊，外礦上限也較高（7 對 5）。這場單一種子的結果無法單獨測出進攻或建城的效益。[實測報告](https://github.com/jonathanttt/screeps/blob/experiment/resource-competition/experiments/economy/tri/empire/RESULTS.md) · [策略與重跑方式](https://github.com/jonathanttt/screeps/tree/experiment/resource-competition/experiments/economy/tri/empire)

## 其他同步回放

| 實驗 | 看點 |
|---|---|
| [V12 動態選址](https://jonathanttt.github.io/screeps/dynamic/) | 先觀察車流，再決定是否建容器站 |
| [V12 容器中繼站](https://jonathanttt.github.io/screeps/v12/) | 比較容器站與落地接力的建造成本和升級時間 |
| [V11 基地流場與礦口排程](https://jonathanttt.github.io/screeps/v11/) | 對照 V10 與 V11 的窄口車流和淨回運 |
| [V10 物流與競爭](https://jonathanttt.github.io/screeps/v10/) | 六場物流實驗和兩場換邊短測 |
| [V9 九房競速](https://jonathanttt.github.io/screeps/v9/) | 七場雙玩家競速，比較自由選址和指定中央 |

<details>
<summary>展開 V9 七場成績與對照規則</summary>

[**看 V9 九房競速**](https://jonathanttt.github.io/screeps/v9/) · [成績 CSV](https://jonathanttt.github.io/screeps/v9/results.csv) · [下載 V9 程式 ZIP](https://jonathanttt.github.io/screeps/v9/screeps-v9.zip) · [自己組 Creep](https://jonathanttt.github.io/screeps/simulator.html)

### 兩家同一套 AI，從對角出發，誰先到 RCL 5？

四張隨機地圖、七場比賽，每張 3 × 3 房。西北與東南的主房互為 180° 旋轉，中央與沿途的地形會改變運費。雙方都從 300 能源出發，不互相攻擊。三張圖各跑一次自由選址和指定中央，第四張只跑自由選址。點種子看本機官方引擎回放。

| 地圖 | 遠礦選擇 | 西北 RCL 5 | 東南 RCL 5 | 領先 |
|---|---|---:|---:|---:|
| [57649](https://jonathanttt.github.io/screeps/v9/#57649) | 自由 → 邊房 | 33,059 | 30,166 | 東南 2,893 |
| [59366](https://jonathanttt.github.io/screeps/v9/#59366-open) | 自由 → 邊房 | 31,527 | 33,932 | 西北 2,405 |
| [59366](https://jonathanttt.github.io/screeps/v9/#59366) | 指定中央 | 37,627 | 48,845 | 西北 11,218 |
| [11989](https://jonathanttt.github.io/screeps/v9/#11989-open) | 自由 → 邊房 | 31,770 | 31,106 | 東南 664 |
| [11989](https://jonathanttt.github.io/screeps/v9/#11989) | 指定中央 | 33,915 | 45,161 | 西北 11,246 |
| [41019](https://jonathanttt.github.io/screeps/v9/#41019-open) | 自由 → 邊房 | 31,915 | 33,770 | 西北 1,855 |
| [41019](https://jonathanttt.github.io/screeps/v9/#41019) | 指定中央 | 45,154 | 37,873 | 東南 7,281 |

自由選址時，八個起點都選了鄰近邊房。三張同圖對照中，先預約中央的一方贏了 3 場。先挖到礦也可能落敗。在 11989 中央場，東南 T458 就開始採礦，早於西北的 T504。但西北 T5,154 先取得預約，最後早 11,246 tick 到 RCL 5。

以同一張圖、同一方比較，改為自由選址後 6 組全都更早達標，平均早 9,093 tick。每個模式各跑一次，結果同時受到路程、交通與搶礦影響。

點房間可放大，點事件可跳到首次採礦、鋪路、預約與升級。青綠和橘色線條是兩家的實際足跡，金色才是蓋好的路。[對照規則與原始碼](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments/v9)

</details>

## 從這裡開始

| 想做什麼 | 入口 |
|---|---|
| 修改 V9 雙玩家策略 | [V9 共用 AI](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments/v9/ai) · [九房地圖與選路](https://github.com/jonathanttt/screeps/blob/experiment/second-colony/experiments/v9/grid.cjs) |
| 研究單人發展 | [V8 策略與 45 場實測](../experiments/v8/) · [長跑到 RCL 5](https://jonathanttt.github.io/screeps/v8.html#rcl5) |
| 回顧 2025 年的程式 | [V1 入口](v1/main.js) · [版本比較](https://jonathanttt.github.io/screeps/report.html) · [五隻礦工怎麼分](https://jonathanttt.github.io/screeps/mining.html) |
| 找歷年成績、實驗方法 | [原版到 V8 完整紀錄](../HISTORY.md) · [所有回放](https://jonathanttt.github.io/screeps/) |
| 在本機重跑、只下載程式 | [安裝與目錄說明](../experiments/README.md) |

V13 通用版放在 [`feature/v13-universal`](https://github.com/jonathanttt/screeps/tree/feature/v13-universal/experiments/universal)。`main` 保留單玩家策略與歷年基準。V9 雙玩家場景在 `experiment/second-colony`，V10 三方競爭在 `experiment/resource-competition`。網站由 `gh-pages` 發布。
