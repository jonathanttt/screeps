# Screeps 殖民地實驗室

[**實驗室首頁**](https://jonathanttt.github.io/screeps/) · [三方同步回放](https://jonathanttt.github.io/screeps/v10/triad/replay.html#t=1) · [賽果與趨勢](https://jonathanttt.github.io/screeps/v10/triad/) · [下載三方 CSV](https://jonathanttt.github.io/screeps/v10/triad/results.csv) · [自己組 Creep](https://jonathanttt.github.io/screeps/simulator.html)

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
| 研究單人發展 | [V8 策略與 45 場實測](experiments/v8/) · [長跑到 RCL 5](https://jonathanttt.github.io/screeps/v8.html#rcl5) |
| 回顧 2025 年的程式 | [V1 入口](main.js) · [版本比較](https://jonathanttt.github.io/screeps/report.html) · [五隻礦工怎麼分](https://jonathanttt.github.io/screeps/mining.html) |
| 找歷年成績、實驗方法 | [原版到 V8 完整紀錄](HISTORY.md) · [所有回放](https://jonathanttt.github.io/screeps/) |
| 在本機重跑、只下載程式 | [安裝與目錄說明](experiments/README.md) |

`main` 保留單玩家策略與歷年基準。V9 雙玩家場景在 `experiment/second-colony`，V10 三方競爭在 `experiment/resource-competition`。網站由 `gh-pages` 發布。
