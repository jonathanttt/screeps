# Screeps｜殖民地實驗室

## [▶ V8 隨機地圖](https://jonathanttt.github.io/screeps/v8.html) · [RCL 5 長跑](https://jonathanttt.github.io/screeps/v8.html#rcl5) · [兩家搶中立礦](https://jonathanttt.github.io/screeps/rival/)

**三張隨機地圖跑了 45 場，最快 2,878 tick 升到 RCL 3，沒有突破 2,000。** 43 場在 4,800 tick 內達標，另外兩場也保留在排行榜。每張圖由程式選基地、算採礦路線、挑選身體並調度人力。這次以候選策略搜尋和遊戲內規則做決策，沒有訓練強化學習模型。

[![V8 回放。白色虛線是基地到礦點及控制器的規劃路線，青綠色是實際行走軌跡](docs/v8-preview.png)](https://jonathanttt.github.io/screeps/v8.html)

| 地圖種子 | 中心對照 | 最快策略 | 基地座標 | RCL 3 |
|---|---:|---|---|---:|
| 71339 | 3,191 | [F11](https://jonathanttt.github.io/screeps/v8.html#f11) | (25,22) | 2,956 |
| 89549 | 3,605 | [F21](https://jonathanttt.github.io/screeps/v8.html#f21) | (25,18) | 3,092 |
| 64550 | 3,275 | [F31](https://jonathanttt.github.io/screeps/v8.html#f31) | (23,14) | **2,878** |

**短跑冠軍能保持領先嗎？** 在同一張 64550，F31 比 A31 早 3 tick 到 RCL 3，到了 RCL 5，A31 反而領先 492 tick。下表從開局起計時。原本會在第 10,000 tick 停止補員的策略，長跑時延長補員到測試結束。

| 同圖策略 | RCL 3 | RCL 4 | RCL 5 |
|---|---:|---:|---:|
| F31 固定礦線、按需求卸貨 | **2,878** | 9,436 | 29,210 |
| A31 主房均衡選址、動態調車 | 2,881 | **9,230** | **28,718** |
| A32 靠近首礦、加採鄰房一礦 | 2,920 | 10,415 | 32,404 |

**怎麼看路線？** 白色虛線是靜態地形上的最低成本路線，點一個目的地可單看該條路。青綠色是己方最近 35 tick 的實際足跡，對手則是珊瑚橘。金色才是已建道路。V8 改用隨機生成的雙房，V7 則把鄰礦放在出口附近，兩版的冠軍時間無法直接比較。

**兩家用同一套程式，誰先升級？** [雙玩家分支](https://github.com/jonathanttt/screeps/tree/experiment/second-colony/experiments/rival)讓兩名玩家在同一個世界各自管理記憶、能源和工人。雙方不攻擊。三房場中，西家從中立房運回 14,945，東家運回 13,028，西家提早 96 tick 到達 RCL 3。與同圖雙方都不採中立礦相比，西家快了 722 tick，東家快了 712 tick。[開啟三房同步回放](https://jonathanttt.github.io/screeps/rival/)

[45 場實測 CSV](docs/v8-results.csv) · [長跑記錄](docs/v8-long.csv) · [選址與重跑步驟](experiments/v8/) · [實際配置](experiments/v8/plans.json)

## [▶ V7 雙房回放](https://jonathanttt.github.io/screeps/v7.html) · [平原](https://jonathanttt.github.io/screeps/v7.html#x3) · [山脊與沼澤](https://jonathanttt.github.io/screeps/v7.html#t8)

**平原最快 2,508 tick，山脊圖最快 2,557 tick。** 兩張自訂地圖分別跑了 41、12 場本機官方引擎，含各一場 V6 對照。都沒進 2,000 tick。當時最接近的 B3 累計升級 35,775 點，還差 9,425 點。

[![雙房回放顯示兩座房間、沼澤山口和工人過去 35 tick 的行走軌跡](docs/v7-preview.png)](https://jonathanttt.github.io/screeps/v7.html)

| 地形與策略 | T2,000 淨運回 | T2,000 累計升級 | RCL 3 |
|---|---:|---:|---:|
| 平原 · [V6 F1 只採主房](https://jonathanttt.github.io/screeps/v7.html#f1) | 0 | 26,371 | 2,982 |
| 平原 · [C2 跨房直交](https://jonathanttt.github.io/screeps/v7.html#c2) | 13,290 | 35,710 | 2,509 |
| 平原 · [X3 升級工先補礦、輕型礦工接班](https://jonathanttt.github.io/screeps/v7.html#x3) | 13,282 | 35,171 | **2,508** |
| 山脊 · [T1 只採主房](https://jonathanttt.github.io/screeps/v7.html#t1) | 0 | 26,458 | 2,985 |
| 山脊 · [T6 偏好短路徑](https://jonathanttt.github.io/screeps/v7.html#t6) | 10,350 | 32,729 | 2,638 |
| 山脊 · [T7 繞開沼澤](https://jonathanttt.github.io/screeps/v7.html#t7) | 11,516 | 33,509 | 2,606 |
| 山脊 · [T8 依載重選路](https://jonathanttt.github.io/screeps/v7.html#t8) | 12,284 | 34,427 | **2,557** |
| 山脊 · [T12 再加入補礦與換班](https://jonathanttt.github.io/screeps/v7.html#t12) | 12,300 | 34,488 | **2,557** |
| 山脊 · [T9 同 T8 加鋪一格沼澤路](https://jonathanttt.github.io/screeps/v7.html#t9) | 12,840 | 33,352 | 2,594 |

**路值得蓋嗎？** T9 在第 1,079 tick 鋪好山口道路，到第 2,000 tick 多帶回 556 能源，光是建造就花了 1,500。這場短跑晚了 37 tick 才升級。回放的青綠色線是過去 35 tick 實際走過的格子，金色才是蓋好的道路。

**預約鄰房有多早？** 本局 RCL 2 的容量上限是 550，最小的跨房預約員需要 650。最快的 [P6](https://jonathanttt.github.io/screeps/v7.html#p6) 提前蓋擴充建築，仍要等主房升到 RCL 3，才在第 3,765 tick 預約成功。

[下載 53 場 CSV](docs/v7-results.csv) · [地圖、工種與重跑步驟](experiments/v7/) · [全部配置](experiments/v7/plans.json)

## [▶ V6 物流實測](https://jonathanttt.github.io/screeps/v6.html#f1) · [T2,000 能源收支](https://jonathanttt.github.io/screeps/v6.html#energy)

**本機官方引擎最快 2,982 tick 升到 RCL 3，較 V5 提早 9 tick。** 40 組 V6 中，37 組跑進 3,000，沒有任何一組能達成 2,000。沿用封閉雙礦平原，每座礦最多供應七輪，每輪 3,000 能源。加上初始 300 和基地至多回復 2,000，總共至多 **44,300**。升級需要 **45,200**，還沒扣孵化就少了 900。

| 實測策略 | T500 採礦 | T2000 累計升級 | RCL 3 |
|---|---:|---:|---:|
| [V5 M2 重測](https://jonathanttt.github.io/screeps/v6.html#m2) | 5,256 | 26,356 | 2,991 |
| [I7 小型首車先開遠礦](https://jonathanttt.github.io/screeps/v6.html#i7) | **5,912** | 25,293 | 3,009 |
| [C6 中期升級點數最高](https://jonathanttt.github.io/screeps/v6.html#c6) | 5,448 | **26,434** | 2,986 |
| [C1 三項全開](https://jonathanttt.github.io/screeps/v6.html#c1) | 5,456 | 26,345 | 2,983 |
| [F1 開局提前回運＋升級工支援](https://jonathanttt.github.io/screeps/v6.html#f1) | 5,456 | 26,371 | **2,982** |

F1 讓第一名升級工趁空手時支援一趟，實際交出 48 能源。C1 另啟用跨側改派，全場改派 101 次，晚了 1 tick。這批最快的方案保留固定分線。F1、C1 等八組都重跑過，逐 tick 統計和取樣座標一致。

[篩選 40 組實測](https://jonathanttt.github.io/screeps/v6.html#search) · [全部實測 CSV](docs/v6-results.csv) · [策略與本機重跑方式](experiments/v6/)

## [▶ V5 突破 3,000 tick](https://jonathanttt.github.io/screeps/v5.html#m2) · [篩選 40 組實測](https://jonathanttt.github.io/screeps/v5.html#search)

**本機官方引擎最快第 2,991 tick 升到 RCL 3，比 V4 S2 提早 72 tick（2.35%）。** 雙礦平原上，40 組 V5 有 12 組跑進 3,000 tick。M2、M4、T4、T8 同時第一，四組另開新房重跑，逐 tick 統計及回放座標均與首場一致。

| 實測策略 | 礦工／搬運／升級提前量 | T2500 礦位空缺人次 | T2500 升級工空手人次 | RCL 3 |
|---|---:|---:|---:|---:|
| [V4 S2 重測](https://jonathanttt.github.io/screeps/v5.html#s2) | 0／0／0 | 213 | 2,799 | 3,063 |
| [R1 只提前補礦工](https://jonathanttt.github.io/screeps/v5.html#r1) | 50／0／0 | 27 | **2,533** | 3,056 |
| [M1 增援，關閉提前交班](https://jonathanttt.github.io/screeps/v5.html#m1) | 0／0／0 | 227 | 4,292 | 3,003 |
| [M2 增援並提前交班](https://jonathanttt.github.io/screeps/v5.html#m2) | 50／45／0 | **0** | 4,332 | **2,991** |
| [T8 增援並預存補給](https://jonathanttt.github.io/screeps/v5.html#t8) | 65／70／0 | **0** | 4,307 | **2,991** |

M1 和 M2 都是 6 礦工、4 搬運、11 升級，不建容器，交貨點為 (23,30)、(27,31)。兩組只差提前交班，M2 快了 12 tick。與 V4 比較還包含近側交貨點前移、調整等待時間及多一名升級工。空手人次包含等待接班的新人，最快的方案仍有工人在等能源。

[完整實測 CSV](docs/v5-results.csv) · [實驗設定與本機重跑](experiments/v5/) · [官方引擎使用的配置](experiments/v5/plans.json)

## [▶ V4 官方回放](https://jonathanttt.github.io/screeps/v4.html) · [自動最佳化](https://jonathanttt.github.io/screeps/v4.html#search)

**最快的 S2 在第 3,063 tick 升到 RCL 3，比 V3 的 3,481 少 418 tick（12.0%）。** 同一張雙礦平原，3,000 tick 時已累計升級 43,949 點，還差 1,251 點。獨立重跑的每 tick 統計及取樣座標一致。

先在瀏覽器搜尋 360 組孵化順序、交貨點、Container 數量和開工時間，再用本機官方引擎跑前五名、容器組、固定順序對照及四輪改良，共 40 組。點擊下表可直接看各組回放。

| 策略 | 瀏覽器預估 | 官方引擎 RCL 3 |
|---|---:|---:|
| [初選第 1 名](https://jonathanttt.github.io/screeps/v4.html#top1) | 3,408 | 3,323 |
| [初選第 5 名](https://jonathanttt.github.io/screeps/v4.html#top5) | 3,444 | 3,283 |
| [單容器](https://jonathanttt.github.io/screeps/v4.html#bin1) | 3,826 | 3,748 |
| [雙容器](https://jonathanttt.github.io/screeps/v4.html#bin2) | 4,046 | 3,904 |
| [F8 途中直交](https://jonathanttt.github.io/screeps/v4.html#f8) | — | 3,117 |
| [S2 輕量開局](https://jonathanttt.github.io/screeps/v4.html#s2) | — | **3,063** |

S2 延續初選第 5 名的順序，經 F1 改成途中交貨，再把第一輛搬運車從 300 能源減到 200。六名礦工平均分礦，四輛車在 (23,31)、(27,31) 交給十名升級工，不建容器。這是這批實測中最快的一組。後四輪直接跑引擎，沒有瀏覽器預估值。

[全部 40 組 CSV](docs/v4-results.csv) · [測試條件、策略與本機重跑方式](experiments/v4/) · [瀏覽器搜尋程式](docs/logistics.js)

## [▶ V3 物流實驗回放](https://jonathanttt.github.io/screeps/v3.html)

**本機官方引擎最快 3,481 tick 升到 RCL 3，比 V2 少 2,048 tick（37.0%）。** 同一張 W2N2 雙礦平原，從一座 300 能源的 Spawn 和 RCL 1 開始。所有容器都在場內施工，每座實際消耗 5,000 能源。每個 V3 版本各跑兩次，各自的逐 tick 統計一致。

| 策略 | 礦工／搬運／升級名額 | 容器 | RCL 2 | RCL 3 |
|---|---:|---:|---:|---:|
| [V3 直送](experiments/v3/v3direct.js) | 6／4／10 | 0 | 668 | **3,481** |
| [V3 單容器直送](experiments/v3/v3hybrid.js) | 6／6／8 | 1 | 846 | **3,841** |
| [V3 雙容器](experiments/v3/v3directbin.js) | 6／4／10 | 2 | 1,143 | **4,023** |
| [V3 定點接力](experiments/v3/v3relay.js) | 8／4／16 | 0 | 675 | **4,688** |
| [V3 原配方建倉](experiments/v3/v3container.js) | 8／4／16 | 1 | 997 | 5,397 |
| [V2 對照](experiments/v3/v2.js) | 8／4／16 | 0 | 700 | 5,529 |

原配方使用 4／4 分礦。定點接力版讓 4 名升級工改到礦旁採集、交貨，並調整孵化順序，提早了 841 tick。直送系列改為 3／3，每隻礦工多帶 1 個 CARRY，搬運工用 3 CARRY、3 MOVE，升級工用 2 WORK、1 CARRY、1 MOVE。

**容器划算嗎？** 把 6／4／10 的兩組放在同一個時間點看。第 3,000 tick 都採了 53,760 能源，雙容器把損耗從 3,569 降到 660，卻花了 10,000 建造，最後比無容器版本晚 542 tick。這項比較只涵蓋升到 RCL 3 的短期目標。[本機重跑方式](experiments/v3/)

## [▶ 開啟瀏覽器模擬器](https://jonathanttt.github.io/screeps/simulator.html)

自己組裝 Creep，調整五種職業的人數與兩座礦場的分工，再按「執行模擬」。運算在瀏覽器完成，無須安裝或登入。想看分礦的效果，可以先把五隻礦工全派去近礦，再改成近礦兩隻、遠礦三隻。

### [自動最佳化](https://jonathanttt.github.io/screeps/simulator.html?optimize)

選「最快升到 RCL 3」，設定每組的 tick 上限與搜尋規模，按「開始搜尋」。瀏覽器會把目前配置也算進去，在相同開局測試 40、120 或 500 組，調整 WORK、CARRY、MOVE、五種職業人數及分礦比例。點選前五名可比較配置、套用並看完整回放，也能匯出全部結果 CSV。其他目標包括最快升到 RCL 2、採礦量最高與升級點數最高。

從預設 RCL 1 開局，每組上限 10,000 tick，調整模型後的 120 組最快估計 5,664 tick，500 組最快估計 5,134 tick。這兩組已另跑官方引擎，詳見[實測對照](https://jonathanttt.github.io/screeps/simulator.html?verify)。瀏覽器搜尋採用地面搬運規則，無法只靠身體配方重現 V3 的定點交接策略。

搜尋使用固定亂數種子，會微調排名靠前的配置並探索其他組合。排名只涵蓋本次測試，使用[簡化經濟模型](#瀏覽器估算與官方引擎差多少)，省略碰撞和戰鬥。

## 官方引擎實驗與回放

**同樣五隻礦工，分到兩座礦場後，採礦量增加 71.3%，控制器升級點數增加 21.8%。**

[▶ 三組分礦回放](https://jonathanttt.github.io/screeps/mining.html)　·　[▶ 原版與 V1 回放](https://jonathanttt.github.io/screeps/report.html)　·　[實驗首頁](https://jonathanttt.github.io/screeps/)

## 五隻礦工怎麼分？

在同一張平原各跑 5,000 tick，只改專職礦工的分配上限。V1 原本優先選最近的礦，五隻礦工全到齊的 4,334 個 tick 裡，**每一次都派到近礦**。遠礦整場採集量為零。

| 近礦 / 遠礦 | 近礦採集 | 遠礦採集 | 總採礦量 | 相對 V1 | 升級點數 |
|:--|--:|--:|--:|--:|--:|
| 5 / 0（V1） | 49,446 | 0 | 49,446 | 基準 | 10,764 |
| 2 / 3 | 38,578 | 46,116 | **84,694** | **+71.29%** | 13,110 |
| 3 / 2 | 48,514 | 35,648 | 84,162 | +70.21% | **13,243** |

兩種分礦方式只差 532 能源。近礦派兩隻的組合採得最多，派三隻的組合多升了 133 點。這張平原上，讓兩座礦都有人採，比決定第三隻去哪裡更重要。

[查看分礦 CSV](docs/mining.csv) · [分配設定](experiments/strategies/economy.json) · [實驗程式](experiments/mining.cjs)

## 2025 年的程式跑得怎麼樣？

平原上的原版在第 385 tick 第一次呼叫不支援的 `console.error`，當回合的程式中斷。加一組只改日誌的對照，就能看出原本的策略在正常執行時如何分配資源。

| 地圖 | 版本 | 採礦量 | 升級點數 | 升到 RCL 2 的 tick | 腳本錯誤 |
|:--|:--|--:|--:|--:|--:|
| 平原 | 2025 原版 | 9,924 | 54 | 未達 | 3,702 |
| 平原 | 只修日誌 | **55,574** | 240 | 2,638 | 0 |
| 平原 | V1 | 49,446 | **10,764** | **552** | 0 |
| 狹口與沼澤 | 2025 原版 | 9,720 | 0 | 未達 | 3,702 |
| 狹口與沼澤 | 只修日誌 | 51,688 | 200 | 635 | 0 |
| 狹口與沼澤 | V1 | **84,026** | **13,099** | **586** | 0 |

在平原，只修日誌的版本採礦量高於 V1，但把採集工轉成建築工共 72 次，V1 只有 3 次。[開啟版本回放](https://jonathanttt.github.io/screeps/report.html)，勾選「只修正原版的 console.error」，再把圖表切到「累計升級點數」即可比較。

**冷啟動另外測。** 從空白記憶開始，原版在讀取 `Memory.rooms` 時出錯，150 tick 採到 0 能源。V1 採到 260，沒有報錯。長跑各組都先給空的 `Memory.rooms`，讓原版也能開始採礦。

[查看版本 CSV](docs/versions.csv) · [2025 原版程式與筆記](https://github.com/jonathanttt/screeps/tree/6c1800feaf041505ef5764cb521de64cdfb87982)

## 瀏覽器估算與官方引擎差多少？

新版分別計算每個礦位與基地旁掉落物的衰減。搬運工每次撿取單一堆，向 Spawn 交貨與卸下多餘能源分開執行。三組均固定同一份身體配方和職業人數比較舊模型、新模型與本機官方引擎。誤差以官方首次升到 RCL 3 的 tick 為分母。

| 配置 | 舊模型 | 新模型 | 官方實測 | 新模型低估 |
|---|---:|---:|---:|---:|
| [原 4／4 配置](experiments/v3/official.js) | 4,177 | 5,982 | 6,033 | 0.85% |
| [新版 120 組第一名](experiments/v3/pred120.js) | 4,657 | 5,664 | 7,028 | 19.41% |
| [新版 500 組第一名](experiments/v3/pred500.js) | 4,449 | 5,134 | 5,620 | 8.65% |

第一組用來校正，另外兩組在調整後驗證。120 組第一名在官方引擎曾連續 1,099 tick 沒有卸貨，回放中 8 名升級工占滿 Spawn 周圍。瀏覽器仍省略碰撞、完整尋路與戰鬥，其他配置可能有更大誤差。

另以 RCL 1 起步，瀏覽器設定 2 隻採集工、5 隻礦工、3 隻搬運工、2 隻建築工、3 隻升級工，使用 V1 的身體配方。跑完 5,000 tick 後，與上方官方 V1 的平原結果對照。V1 會動態調整職業，兩邊策略有差異。

| 近礦 / 遠礦 | 瀏覽器採礦量 | 官方採礦量 | 瀏覽器升級點數 | 官方升級點數 |
|:--|--:|--:|--:|--:|
| 5 / 0 | 49,120 | 49,446 | 6,176 | 10,764 |
| 2 / 3 | 86,934 | 84,694 | 9,575 | 13,110 |
| 3 / 2 | 83,674 | 84,162 | 9,421 | 13,243 |

這三組採礦量相差不到 3%，升級點數則低估約 27%～43%。[瀏覽器模型](docs/economy.js) 適合篩選候選方案，實際成績仍需在官方引擎驗證。

## 官方引擎實驗條件與程式

- 本機 Screeps 4.3.4，單房 W2N2，兩座礦各 3,000 能源，起始能源 300，無敵人。每組各跑一場，結果只代表本次地圖與配置。
- 採礦量包含開局採集工和掉在地上的能源。升級點數跨等級累計。逐 tick 記錄事件，回放每 5 tick 取樣。
- [V1 主程式](legacy/v1/main.js) 位於 legacy/v1。它修正記憶初始化、死亡單位占位、重複轉職與日誌呼叫，並恢復[搬運工的能源評分](legacy/v1/role.carrier.js)。分礦上限只在實驗時套用。
- [在本機重跑](experiments/README.md) · 離線回放可下載 [版本比較](docs/report.html) 或 [分礦實驗](docs/mining.html) 的 HTML，直接用瀏覽器開啟。互動模擬器請從 Pages 開啟。
