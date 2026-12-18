# Screeps 殖民地實驗室

[**看 V9 九房競速**](https://jonathanttt.github.io/screeps/v9/) · [成績 CSV](https://jonathanttt.github.io/screeps/v9/results.csv) · [下載 V9 程式 ZIP](https://jonathanttt.github.io/screeps/v9/screeps-v9.zip) · [自己組 Creep](https://jonathanttt.github.io/screeps/simulator.html)

## 兩家同一套 AI，從對角出發，誰先到 RCL 5？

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

## 從這裡開始

| 想做什麼 | 入口 |
|---|---|
| 改最新雙玩家策略 | [V9 共用 AI](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments/v9/ai) · [九房地圖與選路](https://github.com/jonathanttt/screeps/blob/experiment/second-colony/experiments/v9/grid.cjs) |
| 研究單人發展 | [V8 策略與 45 場實測](experiments/v8/) · [長跑到 RCL 5](https://jonathanttt.github.io/screeps/v8.html#rcl5) |
| 回顧 2025 年的程式 | [V1 入口](main.js) · [版本比較](https://jonathanttt.github.io/screeps/report.html) · [五隻礦工怎麼分](https://jonathanttt.github.io/screeps/mining.html) |
| 找歷年成績、實驗方法 | [原版到 V8 完整紀錄](HISTORY.md) · [所有回放](https://jonathanttt.github.io/screeps/) |
| 在本機重跑、只下載程式 | [安裝與目錄說明](experiments/README.md) |

`main` 保留單玩家策略與歷年基準。雙玩家場景在 `experiment/second-colony`，兩家只維護一份 AI。網站由 `gh-pages` 發布，V9 按選中的地圖讀取壓縮回放。
