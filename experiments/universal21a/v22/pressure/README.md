# E53N17　被包圍時，還能不能繼續生產？

[北線跟車看 T260](https://jonathanttt.github.io/screeps/v22/micro/#NORTH/260/MICRO/3) · [雙塔對照 T540](https://jonathanttt.github.io/screeps/v22/micro/#HOME/540/MICRO/1) · [主房稽核](home.md) · [周邊調查](routes.md) · [回到十圖長局](../README.md)

**把三個問題分開。** 外礦被卡時要能維持主礦。敵軍進門時，塔要有足夠彈藥，還要知道哪些工人真會被打。若周圍長期沒有可用礦線，新殖民地候選的價值取決於實際可達性與開發成本。

## 正式服的公開證據

- [T85,093,200 起的房間紀錄](https://screeps.com/room-history/shard3/E53N17/85093200.json) 中，一隻系統 Invader 在 T85,093,221 出現，兩塔各從 250 打到 180，T85,093,227 啟動安全模式。當時主房已達 RCL 6。
- 取 T85,111,900～85,112,799 的歷史。可重建 809 個主房 tick，未觀測到敵軍入房，升級仍進行。主房及北線皆有資料的 429 tick 內，記錄到 7 次從北房載貨回主房，共 2,100 能源。資料缺頁，不把這些數字外推成連續 900 tick 的交貨率。[主房樣本](https://screeps.com/room-history/shard3/E53N17/85112700.json) · [北線樣本](https://screeps.com/room-history/shard3/E53N18/85112700.json)
- 領土擠壓和主房遇襲是兩種風險。鄰房有實際採集與續約，北線仍有交貨。V18.C6 以 Steam 本機副本作為基準，僅憑公開資料無法確認線上版本。

## 四波壓力測試

從公開房況重建地形、18 隻我方單位和經濟狀態，重設 Memory。初始兩塔各 250、庫存 2,883。封鎖兵 T260 進入北線，主房安全模式到期後，T540 起每隔 40 tick 注入一波攻堅與治療兵，共四波。這些是**額外注入的本機對手**，未扣敵軍招募成本。[條件與限制](lab/README.md) · [全表](scores.json)

| T900 | 升級投入 | 終場塔數 | 遭受傷害 | 受攻擊死亡 | Storage |
|---|---:|---:|---:|---:|---:|
| V18.C6 | 10,830 | 0 | 8,430 | 3 | 2,841 |
| 提前補塔與提高儲備 | 9,041 | 2 | 1,800 | 2 | 6,948 |
| 上列加全房距離檢查 | 9,041 | 2 | 1,800 | 2 | 6,948 |
| 只改補塔 | 13,153 | 2 | 2,150 | 2 | 2,690 |
| 補塔與個別閃避初版 | 13,445 | 2 | 2,650 | 3 | 2,540 |
| 補塔與逐兵撤回 | 13,100 | 2 | 1,000 | 2 | 2,704 |

1. **安全儲備要放在能用的地方。** 原版到 T625 兩塔耗盡、T675 已全失，結束仍留有 2,841 庫存。只改補塔就能保留兩座。額外囤積能源有短期升級成本，未證實有足夠回報。
2. **單位可能走回火線。** 初版只在接近武器射程時閃避。危險略降，車輛就會再走原路。撤回版在有威脅的相鄰外房持續朝主房出口走，按武器距離加權地形。測試中曾把牆壁誤寫成可走的危險格，該次結果作廢；修正後兩輛當時仍在北房的車都回來，慢速礦工與預約兵陣亡。
3. **塔與微操分別看。** 相對原版，逐兵版全房暫停由 92 降到 0 tick，主房採量從 14,360 增到 17,760。相對只改補塔，逐兵版減少 1,150 傷害，升級少 53，戰鬥死亡相同。不能將防禦差異全歸因給微操。

### 每隻 Creep 怎麼決定？

[威脅判斷](micro/tactics.js) 每 tick 按實際可見的敵我位置、敵人接近方向、距離、遠近武器、疲勞、貨物、塔彈量和治療估算接敵時間。[命令](micro/commands.js) 保留經濟工作的採礦、交貨與升級，只改危險移動。兩塔都成功下達開火意圖且核心尚遠時，先讓主房持續運作。緊急時仍交由戰時撤離邏輯處理。[外房撤回](micro/exit.js) 只接管與家相鄰、有武裝威脅的外房非偵察平民。未實測我方主動出兵對戰。路徑估計無法保證撤退途中不挨打。

## 換時間再打，操作優勢有多穩？

維持同一地形、初始人員、兩塔各 250 和 900 tick 時長，改變北線攔截與四波攻城的時刻。每組時刻、每個策略各跑一局。三個條件不含原本調試用的 T260／540。[時刻表](micro/timings.json) · [九局成績](micro/stress.json)

| 攔截／入侵 | 原版升級 | 只補塔升級 | 逐兵版升級 | 逐兵版對原版 |
|---|---:|---:|---:|---:|
| T100／535 | 12,242 | 11,659 | 11,855 | −387 |
| T350／610 | 12,693 | 13,759 | 14,297 | +1,604 |
| T430／700 | 13,420 | 13,962 | 14,611 | +1,191 |
| **三場合計** | **38,355** | **39,380** | **40,763** | **+6.28%** |

- 逐兵版對只補塔的升級投入三局都較高，合計 +3.51%。全房暫停調度由原版 99 tick、只補塔 96 tick 降為 0。個別單位仍可能等待或停工。
- 三版戰鬥死亡合計依序為 6、5、6 隻，受傷總量為 4,200、5,800、4,400。這次改動沒有穩定降低傷亡。三組時刻中原版均保住兩塔，不能把第一局的失守當成每次都會重現的結果。
- 北房採集三版都只有 8,740。逐兵版能多帶回部分貨，沒有解除封鎖。下一個值得隔離的問題是「什麼時候派護衛能換回足夠外礦收入」，要把敵我孵化成本都列入。

## 外礦復產與第二基地

[封鎖對照](reopen.json) 延至 T1,500。敵軍約 T710 離開，原版首次再交貨為 T1,192，只改塔為 T1,227，優先複查有歷史交貨的礦線為 T1,167。提前複查比只改塔快 60 tick，但沒有立即恢復。這筆交貨可能含撤回時已裝載的貨。

另查三、四環六間房。四間雙礦都有主，唯一無主的單礦已有預約。[離線評估器](colony.cjs) 會先核對帳號可控房數、可通行路線、CLAIM 壽命、CPU 和可用資本，再評估部署與回本。只做候選篩選。未知的通路需要偵察，未向正式服下令。[官方控制等級說明](https://docs.screeps.com/control.html)

## 重跑

在本目錄使用安裝好引擎依賴的 Node.js 環境。不同策略的原始回放留在忽略的 results 目錄。首次執行使用乾淨的工作樹。完整 70,000 tick 十圖對戰和此處的 RCL 6 實驗各自計分。

```sh
node --test *.test.cjs micro/*.test.cjs
node series.cjs 38874 900
node series.cjs 38874 1500
node micro/run.cjs BASE 38878 siege
node micro/run.cjs LOCAL 38878 siege
node micro/run.cjs MICRO 38878 siege
node micro/stress.cjs
node micro/publish.cjs ../../../../pages-frontier
```

## V22 守塔與北線攔截

[七組對照](https://jonathanttt.github.io/screeps/v22/diagnostic/#guard) · [回放到 T625 比較 Restore 與 Ready](https://jonathanttt.github.io/screeps/v22/micro/?guard=Ready&vs=Restore#HOME/625/MICRO/) · [原始統計](guard-results.json)

本機官方引擎 4.4.3 重建 E53N17 歷史局面，五間房封閉外緣，初始 RCL 6、兩座塔各 250 能、Storage 2,883。每組 900 tick，四種出兵時間各跑一局，另跑一局無敵軍對照。敵方先在北線攔截 450 tick，再按各情境的主房進攻時間，間隔 40 tick 注入四對攻堅兵與治療兵。表內戰時平均包括每局開戰前的發展。四個時間組共用地形和起點。CPU 為本機量測，玩家上限設為 150。

- Original 是 V22 研究基線。Scale 擴建與放大訂單，Restore 再加入車隊歸零時的補車。Ready 在 Restore 上提高塔的儲能目標，Screen 再加逐兵避戰。Cover 把預補塔與逐兵避戰接回 Original。Alert 見到武裝威脅才預補，警戒保留 150 tick。
- Restore 標準場在 T625 有 700 孵化能源，Storage 還有 1,707，兩塔都不能開火，T639 掉第一座塔。對照表將沒有載貨車、有貨未派車、移動指令、實際交貨分開計算。
- Alert 四場都保住兩塔，平均升級 14,986，Original 為 13,038。和平場三項經濟數字相同。代價是戰時平均庫存少 689，合計陣亡 3 隻，Original 為 2 隻。這個樣本不足以判定長局勝率。
- 此組與上方 V18.C6 的試驗環境不同。所有重建均在本機執行，未對 WORLD 下指令。

在本目錄啟動一個本機工作程序。工作檔需保留在 micro/results，產表會核對策略內容、900 幀、敵軍與塔的實際收能。重跑請用獨立工作目錄，既有完整結果會被跳過。佇列啟用期間同一份工作樹中的聯賽程序也會在兩局間接手待跑場次。

```powershell
New-Item -ItemType Directory -Force micro/scratch
New-Item -ItemType File micro/scratch/guard.enabled
node trials.cjs worker 38878
node trials.cjs report
Remove-Item -LiteralPath micro/scratch/guard.enabled
```

## 北線折返與逐兵撤退

[四組成績](https://jonathanttt.github.io/screeps/v22/diagnostic/#gate) · [T103 看出口警戒](https://jonathanttt.github.io/screeps/v22/micro/?trial=early&guard=Gate&vs=Alert#HOME/103/MICRO/15) · [T380 看兩輛車互換格子](https://jonathanttt.github.io/screeps/v22/micro/?trial=early&guard=Range&vs=Gate#NORTH/380/MICRO/3) · [逐局數字](gate-results.json)

沿用上組 Original 與 Alert 的十局，另跑 22 局。Gate 檢查相鄰房落點，遇敵可卸貨或轉線。失去視野最多沿用 45 tick。Range 再讓個別單位的逃跑判斷決定是否呼叫跨房撤退尋路。Range 是看過 Gate 前三局才加入的候選。

七場入侵的每局平均與合計如下。全部沿用同一張圖，只改變敵人出現時間，另有一場和平對照。這組試驗不能證明跨圖、跨 RCL 或正式服的優勢。

| 策略 | 保雙塔 | 平均交回 | 平均升級 | 平均庫存 | 合計陣亡 | 外車折返 |
|---|---:|---:|---:|---:|---:|---:|
| Original | 3/7 | 4,593 | 13,170 | 2,814 | 9 | 1,761 |
| Alert | 7/7 | 4,252 | 15,009 | 1,790 | 7 | 2,812 |
| Gate | 7/7 | 4,350 | 14,768 | 1,846 | 7 | 191 |
| Range | 7/7 | 5,262 | 14,979 | 2,385 | 6 | 970 |

Range 的 970 次折返中，966 次來自 T100 遇敵的同一局。空車連續來回會佔用出口。和平局四組都交回 6,477、升級 16,679、庫存 2,511。每輛車每三個連續 tick 內出現 A → B → A 算一次折返，可重疊。

先完成守塔組，然後在本目錄執行下列命令。額外的 traffic.enabled 可選擇跑 Yield4 與 Yield20，每個版本各八局，專門測空車出境三個 tick 內折返後讓路的效果。

```powershell
New-Item -ItemType File micro/scratch/gate.enabled, micro/scratch/range.enabled
node trials.cjs worker 38878
node gate-report.cjs
Remove-Item -LiteralPath micro/scratch/gate.enabled, micro/scratch/range.enabled
```

## 空車讓路與換位賽

[出口回放](https://jonathanttt.github.io/screeps/v22/micro/?trial=early&guard=Yield4&vs=Range#NORTH/380/BASE/3) · [讓路實測](traffic-results.json) · [四人換位成績](https://jonathanttt.github.io/screeps/v22/diagnostic/#growth)

Yield4、Yield20 只在空車出境後三個 tick 內就回到主房時，暫緩再派往原礦線。兩組分別等待 4 和 20 tick，仍可轉線或卸貨。七局的折返從 Range 的 970 次降到 71 和 23 次。Yield4 平均交貨 5,488，升級 15,318，期末庫存 2,231。Yield20 的戰死數比 Yield4 多 3 隻。這是同一個 RCL 6 局面的時間敏感度試驗，後追加的假設都已看過先前的情境。

另一組四人賽採兩張 4×4 地圖、每圖四起點輪換。每場 20,000 tick，原版 V22、Scale、Build 與 Rally 同場。Rally 平均發展分 362,792，Scale 為 350,576。扣除已建成 Extension 的資產計分，Scale 略低於原版。這組參賽者都沒加入上面的讓路機制。

後續把相同的防守、避戰、出口判斷與四 tick 讓路接在 Rally 上，稱為 Rally4。它保留 Rally 原有的集中調兵與孵化判斷。這是試驗分支，未部署。

### 重建流程與 Rally 對照

舊 Rally 的早襲局 T693 在戰後孵化時讀到空的主房名單。F 階段原本先執行戰時調度，之後才初始化孵化預算。兩個新組別都在戰時調度前初始化。先前兩局及中斷局未納入，重新跑了 16 局。這項修正只套在這次的 Rally 系列短測和後續四人交叉實驗，沒有改動歷史成績。

[實測](rally-results.json) · [T150 比較兩種經濟下的補塔](https://jonathanttt.github.io/screeps/v22/micro/?trial=early&guard=Rally4&vs=Yield4#HOME/150/MICRO/)

七場入侵，Rally4 的陣亡總數由 18 降到 9，平均升級由 8,989 升到 11,587，平均庫存由 3,465 降到 2,249。只有 2 場保住雙塔。其餘 5 場在進攻前合計只補了 49 能。和平局兩組都交回 6,672、升級 13,459、庫存 2,802。與其他經濟對照時要注意，這是固定 RCL 6 局面。

四人換位賽另外鎖定 984425812 和 557948579，各輪換四個起點並跑 20,000 tick。V22Fix 與 RallyFix 兩個基準都使用同一個重建修正，另外兩個版本各自整合相同的防守套件。先在同一個經濟版本內比較改動，再看不同版本的交互影響。四人同場會互相影響，成績要搭配各起點與對手行為解讀。實驗清單在 [joint-lock.json](../../league/diagnostic/joint-lock.json)。

重跑以下各組時，先執行前述基準，再以同一個 worker 依序處理兩個旗標。

```powershell
New-Item -ItemType File micro/scratch/traffic.enabled, micro/scratch/rally.enabled
node trials.cjs worker 38878
node gate-report.cjs traffic
node gate-report.cjs rally
Remove-Item -LiteralPath micro/scratch/traffic.enabled, micro/scratch/rally.enabled
```
