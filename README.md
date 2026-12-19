# Screeps 殖民地實驗室

[實驗目錄與歷代回放](https://jonathanttt.github.io/screeps/) · [V16 同圖盲測](https://jonathanttt.github.io/screeps/v16/) · [V15 停產、擴張與收支](experiments/v15/) · [V15 同圖回放](https://jonathanttt.github.io/screeps/v15/) · [動態選址回放](https://jonathanttt.github.io/screeps/dynamic/) · [動態選址成績 CSV](https://jonathanttt.github.io/screeps/dynamic/results.csv)

## 雙城競速與物流

| 實驗 | 主要問題 | 入口 |
|---|---|---|
| [V16](experiments/v16/) | 固定開局，改善運力、孵化及補能能否穩定在三萬 tick 內升到 RCL 5？ | [十圖盲測](https://jonathanttt.github.io/screeps/v16/) · [空車繞路](https://jonathanttt.github.io/screeps/v16/#475631/0/25000/14) · [通用版小測](experiments/v16/live/) |
| [V15](experiments/v15/) | 外礦停運、撤車與倉儲的代價有多高？ | [斷礦對照](https://jonathanttt.github.io/screeps/v15/) · [三方拓城](https://jonathanttt.github.io/screeps/v15/tri.html) |
| [V14](experiments/v14/) | 哪些礦線應該加車？ | [十圖盲測](https://jonathanttt.github.io/screeps/v14/) · [RCL 4 收支](experiments/v15/audit/) |
| [V13](experiments/v13/) | 長短路線如何補能和換代？ | [同圖回放](https://jonathanttt.github.io/screeps/v13/) |
| [V12 動態選址](experiments/dynamic/) | 用車流選站，試運後是否值得蓋容器？ | [三圖四策略](https://jonathanttt.github.io/screeps/dynamic/) |
| [V12 固定站](experiments/v12/) | 固定站點的施工維護成本能否回收？ | [九場回放](https://jonathanttt.github.io/screeps/v12/) · [成績 CSV](https://jonathanttt.github.io/screeps/v12/results.csv) |
| [V11](experiments/v11/) | 全基地流場、窄口換車與補員排程如何影響升級？ | [十場回放](https://jonathanttt.github.io/screeps/v11/) |
| [V10](experiments/v10/) | 遠礦流場與站點交接能否減少繞路？ | [八場回放](https://jonathanttt.github.io/screeps/v10/) · [礦口特寫](https://jonathanttt.github.io/screeps/v10/#mine) |
| [V9](experiments/v9/) | 自由選址或指定中央，哪個先到 RCL 5？ | [七場回放](https://jonathanttt.github.io/screeps/v9/) |

各頁會引用相同的對照場，場數不能直接相加。動態組沿用 V10 車隊，和 V12 固定站共用裝卸規則及實驗引擎。點回放中的地圖與起點可對照同一地形、同一時刻的兩種策略。

動態組只在 59366 啟動容器施工，六個起點平均比 V10 晚 361.2 tick，仍以 V10 當物流基準。[決策門檻與逐場結果](experiments/dynamic/README.md)

## V9 開局對照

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

## 從這裡開始

| 想做什麼 | 入口 |
|---|---|
| 修改 V9 雙玩家基底 | [V9 共用 AI](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments/v9/ai) · [九房地圖與選路](https://github.com/jonathanttt/screeps/blob/experiment/second-colony/experiments/v9/grid.cjs) |
| 研究單人發展 | [V8 策略與 45 場實測](experiments/v8/) · [長跑到 RCL 5](https://jonathanttt.github.io/screeps/v8.html#rcl5) |
| 回顧 2025 年的程式 | [V1 入口](main.js) · [版本比較](https://jonathanttt.github.io/screeps/report.html) · [五隻礦工怎麼分](https://jonathanttt.github.io/screeps/mining.html) |
| 找歷年成績、實驗方法 | [原版到 V8 完整紀錄](HISTORY.md) · [所有回放](https://jonathanttt.github.io/screeps/) |
| 在本機重跑、只下載程式 | [安裝與目錄說明](experiments/README.md) |

`main` 保留單玩家策略與歷年基準。雙玩家基底見 `experiment/second-colony`，V10 之後的物流實驗見 `experiment/strategy-analysis`。網站由 `gh-pages` 發布，V9 按選中的地圖讀取壓縮回放。
