# 公開對手調查｜先勝過哪一種經營方式？

**先用 TooAngel 做公開對手的相容性驗證。** 它有作者提供的私服用法、可直接辨識的 JS 入口，還有實際處理敵方預約的程式。第二位採用 Overmind 的固定發行版。HarabiBot v2 與 The International 優先用來設計經濟和軍費對照。

TooAngel 已在本機官方引擎 4.4.3 進行 [1,000 tick 單人相容性測試](open/calibration.json)。T1 開孵、T28 採出、T70 升級、T388 第一次轉交能源。期末採出 4,618，升級 200，沒有跨房。這一場只確認基本動作。Overmind 已另做已知圖校準，其餘候選僅完成資料調查。聯賽自建的 Counter+ 和公開 AI 分開計分，沒有足以排名全服玩家的資料。

[測試說明](open/README.md) · [交換起點與程式指紋](open/pair.json)

[首局](open/public-leg-0.json) 與[換位局](open/public-leg-1.json) 各跑完 20,000 tick。Greed 的終局發展分較高，TooAngel 的建築原值較高、CPU 消耗較低。詳見[不同分段與記帳限制](open/README.md)。

[Overmind 換位報告](open/boundary-score.json) · [雙方回放](https://jonathanttt.github.io/screeps/v22/open/)　兩場各跑完 20,000 tick。Greed 兩場都帶回較多外礦，發展分分別高 227.4%、166.4%，戰損造價和 CPU 用量也高。Overmind 的兩場均有 Container 建造失敗紀錄，單獨列為受限對照。早先兩場中止局不計分。

## 1　哪些版本能拿來跑？

| 對手與固定版本 | 可取得的材料 | 接入前要釐清什麼 |
|---|---|---|
| [TooAngel 1.5.2](https://github.com/TooAngel/screeps/tree/425189d6601ad6ccc048eb9b1229b10634b0bd58) | 作者的 [私服指南](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/doc/Bot.md) 指向 src，該版有 89 個 JS 檔，含 [main.js](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/src/main.js) 與 [模組入口](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/src/require.js)。[套件](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/package.json) 和 [授權檔](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/LICENSE) 都標示 AGPL v3。 | 可評估把固定原版當作獨立玩家載入，檢查相對模組名、CPU、伺服器功能與初始設定。不要將原始碼混入自家策略。若修改、分發或提供網路互動服務，另核對授權義務。 |
| [Overmind v0.5.2.1](https://github.com/bencbartlett/Overmind/releases/tag/v0.5.2.1) | 2019 年 2 月 8 日預發行版，附單檔 main.js，1,067,777 bytes。該標籤有 [MIT 授權](https://github.com/bencbartlett/Overmind/blob/v0.5.2.1/LICENSE)，[預設自動模式](https://github.com/bencbartlett/Overmind/blob/v0.5.2.1/src/~settings.ts#L49-L51)。 | 可優先檢驗作者原始發行檔。版本較舊，含混淆元件，先做隔離審查，檢查舊 API 與 [首座 Spawn 地形條件](https://github.com/bencbartlett/Overmind/wiki/Placing-your-first-spawn)。目前開發分支的特性不能算進這個發行版。 |
| [HarabiBot v2 · 2a6ab84](https://github.com/sy-harabi/screeps-harabibot_v2/tree/2a6ab845b16ce54132d7111d28f956cdc19ddd0e) | [作者說明](https://github.com/sy-harabi/screeps-harabibot_v2/blob/2a6ab845b16ce54132d7111d28f956cdc19ddd0e/README.md) 與 [建置設定](https://github.com/sy-harabi/screeps-harabibot_v2/blob/2a6ab845b16ce54132d7111d28f956cdc19ddd0e/package.json) 顯示 TypeScript 與 Rollup，產生的 dist 未提交。 | 查閱版本未見專案級 LICENSE 或現成發行檔。第三方元件的授權不代表全專案授權。本輪只歸納設計。作者亦說明部分戰鬥和後期能力尚在開發。 |
| [The International · 7e5106e](https://github.com/The-International-Screeps-Bot/The-International-Open-Source/tree/7e5106eebffb9627cf08cf893b6846012d970b90) | [作者說明](https://github.com/The-International-Screeps-Bot/The-International-Open-Source/blob/7e5106eebffb9627cf08cf893b6846012d970b90/README.md#L78-L94) 要求準備 settings 與 userScript。[Rollup](https://github.com/The-International-Screeps-Bot/The-International-Open-Source/blob/7e5106eebffb9627cf08cf893b6846012d970b90/rollup.config.js) 輸出 main.js 並複製已入庫的 WASM。[執行期](https://github.com/The-International-Screeps-Bot/The-International-Open-Source/blob/7e5106eebffb9627cf08cf893b6846012d970b90/src/other/wasmInit.ts) 會載入二進位模組。 | [根目錄 LICENSE](https://github.com/The-International-Screeps-Bot/The-International-Open-Source/blob/7e5106eebffb9627cf08cf893b6846012d970b90/LICENSE) 是 MIT，[package.json](https://github.com/The-International-Screeps-Bot/The-International-Open-Source/blob/7e5106eebffb9627cf08cf893b6846012d970b90/package.json#L44) 標示 GPLv3。先釐清適用授權，再驗證 JS 與 WASM 是否都能載入。 |

## 2　從作者實作得到的四個可驗證假說

### 先算下一代能不能接手

HarabiBot v2 的[逐礦成本](https://github.com/sy-harabi/screeps-harabibot_v2/blob/2a6ab845b16ce54132d7111d28f956cdc19ddd0e/src/colony/harvest/sourceEconomyStats.ts#L110-L160)把路程消耗的工作壽命計入維持費。[採收調度](https://github.com/sy-harabi/screeps-harabibot_v2/blob/2a6ab845b16ce54132d7111d28f956cdc19ddd0e/src/colony/harvest/harvestScheduler.ts#L249-L330)依序分配全殖民地的共同運力，另外扣掉礦工、車隊和基建維護。[升級調度](https://github.com/sy-harabi/screeps-harabibot_v2/blob/2a6ab845b16ce54132d7111d28f956cdc19ddd0e/src/colony/upgrade/upgrade.ts#L159-L200)再看收入與儲備。

**對照**　同一台車的運力只允許承諾一次。新礦加入後，重估全房可持續交貨，並在接班排程中預留孵化時間。追蹤兩次換代後的主礦空窗、實際入庫與每千 tick 升級量。若外採增加、全房可支配收入下降，這條線沒有達成經濟目標。

### 把運輸任務看成有截止時間的訂單

Overmind 發行版的[物流網路](https://github.com/bencbartlett/Overmind/blob/v0.5.2.1/src/logistics/LogisticsNetwork.ts)將需求量、變化速度和優先權交給配對機制。[升級站](https://github.com/bencbartlett/Overmind/blob/v0.5.2.1/src/hiveClusters/upgradeSite.ts#L90-L121)會隨庫存調整升級力度。另見後來開發分支的[擴張評分](https://github.com/bencbartlett/Overmind/blob/5eca49a0d988a1f810a11b9c73d4d8961efca889/src/strategy/ExpansionEvaluator.ts#L61-L118)，將兩房內的資源和實際路線納入選址。後者未見於上述發行標籤。

**對照**　固定車數和身體，分別按眼前缺額、預測到達時缺額派單。比較重複交貨、滿載折返、塔斷供和升級工等待。基地選址另開一組，避免把有利起點混入物流收益。

### 軍費隨防守需求和經濟承受力調整

Overmind 的[外礦防守](https://github.com/bencbartlett/Overmind/blob/v0.5.2.1/src/overlords/defense/outpostDefense.ts#L49-L90)比較敵方攻擊能力與己方可孵化兵力。The International 的[作戰任務管理](https://github.com/The-International-Screeps-Bot/The-International-Open-Source/blob/7e5106eebffb9627cf08cf893b6846012d970b90/src/room/commune/combatRequest.ts#L38-L90)會按能源條件與並行任務量檢查是否繼續承接。這兩者各自回答「需要多少兵」與「養得起幾場仗」。

**對照**　同一威脅下比較撤離、護航、轉礦三種選擇。軍事價值看同圖分差變化與我方保住的淨交貨。對手減產可以算競賽優勢，不能算入自家收入。軍費已在孵化帳本扣除，陣亡造價另列，不再重扣。

### 讓競爭者也會重新判斷值不值得搶

TooAngel 的[主房管理](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/src/prototype_room_my.js#L60-L70)追蹤孵化空閒度。[敵方預約處理](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/src/prototype_room_external.js#L162-L185)留有重試間隔、距離和基地等級條件。是否在特定局面觸發，仍要從該局事件確認。

**對照**　保留原始對手設定，記錄實際出兵與交貨受阻。若整局未觸發，列為無衝突樣本。另用自建對手控制干擾頻率，兩種實驗分開報告。

## 3　怎麼讓「打贏」具有可比性？

1. **先驗接入。** [現行配對器](engine/match.cjs)要求自家模組的偵察介面，[V22 引擎觀測](../v22/engine.cjs)亦讀取自家 Memory。公開 AI 要獨立玩家入口。外部席只讀引擎事件和物件，不能要求它寫入自家策略欄位。先在非計分圖確認首隻孵化、採集、交貨、升級、跨區、錯誤和 CPU。缺少執行期功能要列為相容性失敗。
2. **凍結對手與場景。** 保存作者版本、實際載入檔案校驗碼、設定、引擎版本、地形、初始資源、保護期與 CPU 條件。每局清空 Memory 和持久狀態，不提供他方私有資訊。作者要求特殊出生空間時，分開報告雙方都適用的地圖與任意地圖。不可看過結果才刪圖。
3. **同圖交換起點。** 自家兩版配對時，固定第三席 Counter+。挑戰公開 AI 另開分組，交換前兩席，第三席程式與位置固定。再加純雙方局，確認優勢是否依賴第三方干擾。同圖兩局合成一個樣本，避免把座次算成兩張圖。
4. **先公布判準。** 沿用同一終場總分，並附末 20,000 tick 可支配收入、現貨、建成資產、RCL、受干擾後恢復、作戰支出、CPU 和失去主房次數。總分已含庫存及資產折算，解釋項不能再加總。沒有跨過首輪換代、爭礦或倉儲期，就保留該項未驗證。
5. **再勝一次。** 先在訓練圖調整，鎖定程式後用未參與調整的種子打第一輪。把獲勝版本凍結成新基準，第二代在另一批未見地圖同時對戰前代與原公開對手。若同時改善前代勝率、長期收入和生存，才有理由推廣。每圖列原始戰果、敗局和未完成原因，禁止用短局領先代替終場。

以上為聯賽擴充提案。現有 [種子分組](draw.json) 和 [V22 對照方法](../v22/protocol.md) 可供核對，本文件不宣告任何公開對手已被擊敗。
