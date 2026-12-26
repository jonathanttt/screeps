# V12 動態選址

[同步回放](https://jonathanttt.github.io/screeps/dynamic/) · [成績 CSV](https://jonathanttt.github.io/screeps/dynamic/results.csv) · [固定站對照](../v12/) · [實驗目錄](../README.md)

同樣的 V10 車隊，能不能先觀測有載貨車和空車交會的地方，先試落地接力，再決定要不要蓋容器？三張地圖各新增一場動態策略，直接引用 V12 已驗證的九場對照。每場兩側同策略，以相同種子、相同起點達到 RCL 5 的 tick 比較。每個組合只保留一場，兩個起點共享地圖，不能當成兩次獨立重複。

## 成績

| 起點 | V10 | 固定落地 | 固定容器 | 動態 | 比 V10 節省 | 動態組容器完工 |
|---|---:|---:|---:|---:|---:|---:|
| [11989 西北](https://jonathanttt.github.io/screeps/dynamic/#11989/v10/dynamic/nw) | 32,204 | 32,303 | 32,923 | 32,254 | -50 | 未施工 |
| [11989 東南](https://jonathanttt.github.io/screeps/dynamic/#11989/v10/dynamic/se) | 30,838 | 31,082 | 31,448 | 30,896 | -58 | 未施工 |
| [41019 西北](https://jonathanttt.github.io/screeps/dynamic/#41019/v10/dynamic/nw) | 31,800 | 31,677 | 32,043 | 31,720 | +80 | 未施工 |
| [41019 東南](https://jonathanttt.github.io/screeps/dynamic/#41019/v10/dynamic/se) | 30,794 | 30,923 | 31,523 | 31,076 | -282 | 未施工 |
| [59366 西北](https://jonathanttt.github.io/screeps/dynamic/#59366/v10/dynamic/nw) | 31,882 | 31,723 | 32,140 | 32,293 | -411 | T6,746 |
| [59366 東南](https://jonathanttt.github.io/screeps/dynamic/#59366/v10/dynamic/se) | 32,741 | 33,466 | 33,476 | 34,187 | -1,446 | T6,719 |


六個起點中，動態組相較 V10 一勝五負，平均晚 361.2 tick。相較固定落地兩勝四負，平均晚 208.7 tick。相較固定容器四勝兩負，平均早 187.8 tick。正值表示節省。建議保留 V10 作預設。

- [41019 西北](https://jonathanttt.github.io/screeps/dynamic/#41019/v10/dynamic/nw) 是動態組唯一早於 V10 的起點，快 80 tick，仍比固定落地晚 43 tick。東南到 T25,000 已在新站撿取 58,436 能源，但淨回運比 V10 少 3,485。站點忙碌無法直接推論基地成長更快。
- [11989 東南](https://jonathanttt.github.io/screeps/dynamic/#11989/ground/dynamic/se) 在 (22,5) 六度試運。即使低使用率讓它撤站，下一期採用同一套熱度評分，又選回原格。切換「逐次站點決策」可看撤站和重試。西北則在 T25,504 從 (16,47) 移至 (18,36)。
- [59366 東南](https://jonathanttt.github.io/screeps/dynamic/#59366/container/dynamic/se) 和西北都在 T6,000 達到施工門檻，分別於 T6,719 和 T6,746 完工。東南累計到 T25,000 花了 6,050 建修能源，淨回運少於 V10 6,651，升級少 16,582。這兩側同時改了站位和啟用時機，不能單獨歸因於容器。
- 後續值得測試低收益位置的冷卻期，以及用相同位置的直送時段估算試站帶來的淨增益。這兩項均未套用到本次三場。

## 設站規則

1. **觀測。** T3,000 前沿用 V10 both 的流場和就近交接。僅記錄主房內移動中、剩餘壽命超過 60 的遠礦車。載貨車需帶至少 50 能源。空車需能移動。停在原格不增加熱度。每個玩家只看本方當前車流，決策不讀回放。
2. **選點。** 在有載貨車經過的格子，以周圍九格累計至少 15 次載貨、9 次空車移動，其中至少 6 次載貨車移動時五格內有空車。排除房間邊界、礦口附近、出生點與控制器附近及非道路建物。評分為交會數乘三、雙向較小流量與中心格載貨量相加，再扣每個鄰牆兩分。
3. **試運。** 選定一站，沿用 V12 同一份 station.js 的落地策略，其他路線保留 V10。每期至少 1,500 tick，若有未撿貨物就延後評估。連兩期各撿不到 1,000 能源，且有相距至少三格的候選點就遷站，否則回到觀察。這些門檻是本次實驗設定。
4. **升級。** 一期需撿取至少 3,000，並滿足至少一項壓力條件。其一是地面仍有貨、同時另有載貨車到站的時間達 8 tick，其二是放下量比撿取量多至少 350。連兩期達標、至少 RCL 3 且不晚於 T20,000 才決定施工。第二項是交接缺口的代理值，不能視為實際消散量。施工期恢復 V10 運送，依 V12 的七座 extension 等資源條件安排施工和維護，完工後使用容器。全程不增設專職接力車。

## 怎麼讀回放

選「逐次站點決策」可以定位站點、看選點統計與最近一期撿取量。站點決策使用逐 tick 觀察，地圖的歷史車流每 50 tick 取樣，短暫的交接可能落在兩幀間。畫面只繪製當時的站點。完工時間使用引擎的實際建成 tick，AI 在隨後觀測到容器才改用它。

成績的 vsV10、vsGround、vsContainer 為對照組減本組的達標時間，正值表示提早。以 25 結尾的欄位是 T25,000 的累計。回運只在跨入主房時計入淨值。撿取採成功送出的指令，容器採實際存領事件，站上同格自動入庫另列。站點取貨不能直接視為新增能源。

## 本機驗證

沿用 [V10 環境](../v10/ENVIRONMENT.md)，使用 V12 的共用測試啟動腳本、官方引擎及同一組觀測與結算檢查。比較前核對動態組與 V10 在 T3,000 前的每 50 tick 經濟快照、地形、起點、目標房及程式雜湊。原始輸出放在 runs/dynamic/results，已完賽的同名檔不會被覆寫。

在 experiments 下執行。Windows 的重工作以本機 CodexCompute 前景執行，每個 Run.ps1 工作只啟動一組模擬，埠號互異。若只檢查公開回放，可跳過模擬與打包，直接執行末兩行。

```sh
node --test --test-concurrency=1 dynamic/test.cjs v12/test.cjs
node dynamic/run.cjs dynamic 41019-open 70000 29301
node dynamic/run.cjs dynamic 11989-open 70000 29302
node dynamic/run.cjs dynamic 59366-open 70000 29303
node dynamic/pack.cjs
node dynamic/pages.test.cjs
node dynamic/compare.cjs
```
