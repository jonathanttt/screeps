# V21.P 組合投資與三方對照

[研究總表](https://jonathanttt.github.io/screeps/research/) · [組合投資與執行紀錄](https://jonathanttt.github.io/screeps/v21p/#portfolio) · [同圖比較](https://jonathanttt.github.io/screeps/v21p/#compare) · [逐局回放](https://jonathanttt.github.io/screeps/v21p/#results)

## 目標與實驗條件

十張圖每張都要比 V10 高至少 20%，同時高於 Counter+。本輪沿用 V21.O 的 3×3 地圖與座次，凍結地形、出生點和三方程式雜湊，只替換我方程式。[protocol.json](protocol.json) 保存完整輸入識別資料。三方在本機官方引擎 4.4.3 同場運行，每張圖保留第一個完整的 20,000 tick 結果。主房受安全模式保護，競爭主要發生在外房。V10 沿用既有路線，我方與 Counter+ 根據偵察決策。

實驗室按累積升級點、現有能源，加上存活單位剩餘價值、孵化中單位和完工建築造價的一半計分，排除初始 Spawn。對手也會依局勢改變行動。每圖只各跑一場，[O 的重跑紀錄](https://jonathanttt.github.io/screeps/v21o/#repeat) 已顯示相同輸入仍有波動。

## 編排流程

1. [外採調度](econ/run.js) 保留 O 的停損和主房保障。容量達 650、外房已回款 1,300、回款至少達已投資的 85%、最近 550 tick 有交貨，才有機會啟動預約採運方案。
2. [組合報價](econ/package.js) 和 [提案排序](econ/bundle.js) 按預約有效時間、運輸週期、採收與交貨瓶頸估算邊際回款。比較先預約、換成 5 WORK 礦工、增加不同車身與車數、道路、護航等方案。單次最多規劃兩輛新車。每次下單後重算，後續訂單可能取消。
3. [道路與護航](infra/offer.js) 依重車實際沼澤延誤、後續流量、可達施工位置、受威脅資產與護衛火力估價。道路和護航也可單獨提出，原有守軍可轉派。
4. [引擎記帳](receipts.cjs) 核對出生、預約和道路施工事件。組內孵化費不含護航與鋪路。增車包含舊車仍在的交接期。每 50 tick 取樣，短暫提案可能沒出現在回放中。分房回款扣除外勤經濟孵化成本，另列軍費與建造費。不能將同一筆孵化成本重複扣除。

## 結果

| 指標 | V21.O | V21.P |
|---|---:|---:|
| 勝 V10 | 8 | 8 |
| 領先 V10 至少 20% | 2 | 1 |
| 勝 Counter+ | 3 | 4 |
| 同時達標 | 1 | 1 |
| 平均總分 | 233,722.2 | 230,850.7 |
| 平均外採回款 | 99,666.1 | 102,327.2 |
| 平均外勤經濟孵化費 | 67,330 | 75,800 |
| 平均回款減外勤經濟孵化費 | 32,336.1 | 26,527.2 |

八局實際完成預約。十場合計組內孵化 58 名預約兵、55 名 5 WORK 礦工和 185 輛車。組合護航訂單共 633 筆，造價 266,200。兩筆組合道路訂單同在 896609447，完工零格。原有主房鋪路另外完工 12 格。

我方有五張圖總值提升，合計低 1.23%。成功預約組合計低 2,366.5 分，兩張未成功預約的圖合計低 26,348.5 分。這是事後分組，無法單獨識別預約的因果效果。建議下輪固定其餘系統，測試加快建完七座 Extension，另以同圖停用組合採運對照，觀察預約窗口與實際回款。詳見 [summary.json](summary.json)。

## 重現

依[研究環境說明](../../../research/versions.md)安裝依賴。Pages 工作樹需保留 v21o 的回放與核對檔。在 experiments/universal21a 下執行。arena 會跳過已完成或上鎖的局，另次重跑請使用獨立目錄。建站前先收齊十局。

```sh
node --test p/*.test.cjs p/econ/*.test.cjs o/*.test.cjs n/*.test.cjs m/*.test.cjs m/frontier/*.test.cjs l/*.test.cjs
node p/arena.cjs 10 40710
node p/pages.cjs --final
node p/analysis.cjs
node p/pages-check.cjs --final
```
