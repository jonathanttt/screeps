[研究導航](../../research/versions.md) · [V21.P 組合投資](p/) · [三方宏觀復盤](../../research/)

# V21.A 通用策略編排器

[決策回放](https://jonathanttt.github.io/screeps/v21a/) · [三方中央場](https://jonathanttt.github.io/screeps/v21a/#tri/3/1250/4) · [分段規劃](https://jonathanttt.github.io/screeps/v21a/#search) · [歷代研究](https://jonathanttt.github.io/screeps/research/reuse/)

以 [V18.C](../universalc) 為基線的本機候選版。每次編譯綁定一座主房與 shard，策略自行評估地形和鄰房。這批測試集中在 RCL 1～5，沒有切換 WORLD。

## 每個 tick 怎麼下決定

1. [main](src/main.js) 保留上次觀測。防禦、戰時撤離、停產與復工沿用 V18.C，緊急處置優先。
2. [director](src/director.js) 讀取曾達等級、礦工與車隊、主房及沿途敵情、保護時間、庫存和最近的能源流量。採量由礦點餘量變化估算，外採收入取實卸。估算淨流入有扣外派和本地人員成本，未扣建修與升級。
3. 依下表由上而下選擇首個符合的模式，調整外派、升級人力上限與儲備目標。[economy](src/economy.js) 和 [remote](src/remote.js) 依實際運量和回本條件執行。外派開放仍須通過領土和路線檢查。
4. [agenda](src/agenda.js) 保存每項工作首次出現、最近變化和目前狀態。RCL 1 有供應、偵察與升級，2 加擴充及外採，3 加塔，4 加倉庫。降級時鎖住不能做的工作。任務表記錄進度，具體指令由各模組發出。

| 模式 | 觸發條件與取捨 |
| --- | --- |
| emergency | 主房遭威脅且未受保護，或戰時暫停。召回外勤、優先防禦。 |
| rebuild | 剛復工、暫緩外採或原有供應鏈斷裂。先補礦工和車。 |
| recover | 歷史最高 RCL 大於現值。優先補回失去的等級。 |
| sprint | 保護期內有敵情，升級可多建一塔，資金及人力充足，估計可趕上。 |
| reserve | 有警報、冷卻、連續虧損或現金壓力。減少升級投資。附近有戰鬥時仍可尋找其他安全路線。 |
| expand | 供應穩定、RCL 至少 2、能源容量至少 450，且目標情報新鮮、通過初判。 |
| economy | 其餘情況發展本地供應、儲備與升級，持續偵察。 |

跨 tick 狀態放在 Memory.v13e.director 和 Memory.v13e.agenda。當前觀測看 Memory.v13eStatus.decision、economy 和 tasks。收入以 500 tick 為一窗，外採連續兩窗未回本會暫停追加投資 300 tick。這是可檢驗的規則，無法保證全局最優。

沿用通用版的地形、分礦、接班、動態運力、領土判斷及戰時防守，加入儲備、按交貨調整投資、[共用補能站位與載貨疲勞](src/layout21.js)等研究成果。V10 的預先規劃僅用於三方對照。舊版每一項實驗並未全部啟用。

## 本機官方引擎 4.4.3 實驗

共 48 局、122,800 tick。14 組 V18.C / V21.A 對照，3 組玩家提案對照，8 組投資順序與 6 場三方輪換。這是重建情境，非正式服即時紀錄。

- 降級後提早 115 tick 恢復 RCL 4，T2,400 卻少升級 7,878 點。保護期充足時第二塔提早 694 tick 完工。直接入侵各損失五隻。
- [玩家提案](lab/intercept.cjs) 僅注入 P 組。觀察單一近戰者、疲勞和前方最多四步。追擊場 T130 離車五格仍等一 tick 才能動，T135 離礦工五格已能逼近，全線撤離。停留與遠離各多卸 5,130 能源，追擊少 120。三組都沒受傷，未驗證遠程、加成、多人與堵路。
- 低存量起點以升級點、倉儲和孵化池相加。逐段選最高分 GSS 得 50,435，八種順序中 GGS 得 55,686，V21.A 得 54,989。僅代表此評分和起點。
- [三方實驗](tri/README.md) 使用 11989。V10 已知規劃路線，兩套通用版先自行偵察。中央場僅 V10 採到外礦，未發生攻擊。先拆測情報與開局人力，再評估放寬共採限制。

## 重現

在原本的 screeps-lab 目錄結構中使用 Node 22、screeps-server-mockup 與本機引擎。需要同層的 universalc 快照、v18-repo 與 tri-base 研究工作樹。網頁測試另使用 v14-parts/preview 的 playwright-core 和 Edge。這份研究快照未封裝獨立安裝環境。

```powershell
node --test test/*.test.cjs lab/*.test.cjs tri/*.test.cjs
node lab/batch.cjs C 4
node lab/batch.cjs A 4
node lab/batch.cjs P 3
node lab/batch.cjs sweep 4
# 依 tri/README.md 跑完兩套三方輪換和稽核後再封裝
node lab/pack.cjs ../../../pages-frontier/v21a
node lab/check.cjs
```

批次會重用已完成的同版本輸出。修改實驗情境或 P 注入邏輯時，請使用空白的 results 目錄。封裝時核對版本、起點、倉儲收支與終局，網頁以摘要和壓縮快照呈現。原始結果、暫存目錄和編譯產物排除於 Git。
