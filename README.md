# Screeps 殖民地實驗室

在本機用 Screeps 官方引擎跑三方競賽，研究如何把採到的能源變成長期優勢。

[**看宏觀復盤**](https://jonathanttt.github.io/screeps/research/macro/)　·　[**播放十場對局**](https://jonathanttt.github.io/screeps/v21p/#results)　·　[**找策略和實驗**](research/versions.md)

[歷代策略沿用與漏接](research/audit/) · [研發目標與分工](ROADMAP.md) · [哪些策略有效、目前跑哪版](Memory.md) · [第二城換代回放](https://jonathanttt.github.io/screeps/v22/industry/#endurance)

## 搶礦與升級的遺傳搜尋

[第一代四人回放](https://jonathanttt.github.io/screeps/v22/four/#294242402/0/1000/-1/0) · [六個參數如何配種](experiments/universal21a/league/evolve/) · [十圖長局成績](experiments/universal21a/v22/)

## 四人爭礦

[4×4 地圖與回放](https://jonathanttt.github.io/screeps/v22/four/) · [13 張圖的選拔規則](experiments/universal21a/league/four/) · [E 的跨房微操](experiments/universal21a/league/four/tactics/)

## 換位聯賽

[同步看兩場](https://jonathanttt.github.io/screeps/v22/league/) · [選拔規則與戰術](experiments/universal21a/league/) · [公開 AI 比較](experiments/universal21a/league/opponents.md)

同一張地圖交換出生點。追蹤傷兵自救、外採交貨與升級工換代，檢驗第一輪的優勢能否延續到另一批新圖。

## V22 長期經營

同一批十張地圖，每張開三局，分別由 V21.O、P 和 V22 對上 V10 與 Counter+。每局 70,000 tick，觀察末段收入、儲備與科技發展。[看六面向決策與回放](https://jonathanttt.github.io/screeps/v22/) · [程式、規則與實驗方法](experiments/universal21a/v22/)

## 我們在哪裡丟掉優勢？

**V21.P 在 T3,000 平均領先 Counter+ 376 分，到 T10,000 落後 8,597 分。** 十局合計，P 外礦採得更多，送進主房的能源卻更少。終場平均落後 10,485 分。[收支與戰損分析](research/) 將得分差、能源流和經營成本分開計算。

| 同圖三方，T20,000 | 平均總分 | 贏 V10 | 贏 Counter+ | 同時達標¹ |
|---|---:|---:|---:|---:|
| [N 自主擴張](experiments/universal21a/n/) | 219,231 | 4/10 | 2/10 | 1/10 |
| [O 動態停損](experiments/universal21a/o/) | **233,722** | 8/10 | 3/10 | 1/10 |
| [P 組合投資](experiments/universal21a/p/) | 230,851 | 8/10 | **4/10** | 1/10 |

¹ 每張圖要求比 V10 高至少 20%，且高於 Counter+。每版每圖一局，尚無版本全面過關。Counter+ 是本實驗室編寫的反擊型對手。外部玩家的公開 AI 僅供設計比較。

## 選一個入口

| 想做什麼 | 從這裡開始 |
|---|---|
| 像選手一樣看比賽 | [落後局 T10,000](https://jonathanttt.github.io/screeps/v21p/#792070671/10000/-1) · [勝局同一刻](https://jonathanttt.github.io/screeps/v21p/#680260083/10000/-1) |
| 查投資理由 | [預約、礦工、車隊、道路與護航](https://jonathanttt.github.io/screeps/v21p/#portfolio) · [決策程式](experiments/universal21a/p/econ/) |
| 找遊戲內模組 | [V18.C 戰時通用版](experiments/universalc/) · [V13 模組入門](experiments/universal/) |
| 找舊版與研究紀錄 | [歷代導覽與重跑方法](research/versions.md) · [研究總表](https://jonathanttt.github.io/screeps/research/) · [V1 原始碼](legacy/v1/) |
| 自己調整 Creep | [瀏覽器模擬器](https://jonathanttt.github.io/screeps/simulator.html) · [歷代回放](https://jonathanttt.github.io/screeps/) |

V21.P 是研究對戰用程式。遊戲內部署需另外選擇遊戲模組與目標房間。舊版根目錄的 11 個 JS 檔已原樣移到 [legacy/v1](legacy/v1/)，沿用手動匯入時請改選此目錄。

## 只重算公開成績

在專案根目錄用 Node.js 22 執行下列指令。程式會讀取三版公開索引，校驗 P 的十份回放，產出 [逐局表格](research/matches.csv) 和 [階段統計](research/metrics.json)。不需 Screeps 帳號。

```sh
node research/compare.cjs
```

完整比賽、離線重算和資料目錄見[研究路線圖](research/versions.md)。
