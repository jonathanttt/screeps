# RCL 6 封鎖壓力測試

使用本機官方引擎 4.4.3。所有場次從同一個房間狀態重新開始，測試機不讀取線上帳號、Steam 資料夾或當前伺服器。

## 情境

[fixture.json](fixture.json) 來自公開歷史 T85,112,700 的主房與北房首幀。移除玩家、物件 ID、單位名稱與聊天資料，重建身體、剩餘壽命、座標、地面能源、道路、礦點、牆壁、建築與孵化中的接班車。主房 RCL 6，兩座塔各 250、庫存 2,883、8 座 Extension、13 隻主房內的單位（含 1 隻孵化中）、5 隻北房單位。安全模式剩 527 tick，冷卻剩 30,527 tick。塔、Spawn、Extension、Storage 按滿血建模。地形取自較早的 V18.C 快照。

私人 Memory 無法從公開物件還原。依職業與位置推定初始任務，偵察記錄、道路熱圖和經濟計數重置。東側設為外國主房、西南兩側各設為外國預約。其他玩家不使用正式服代碼。本測試是同起點壓力情境，無法預報正式服戰況。

| 情境 | 固定事件 |
|---|---|
| peace | 無敵軍入侵，保留北線。 |
| block | T260 在北房加入 5 RANGED_ATTACK、5 MOVE 的攔截兵，追擊可見平民，壽命 450 tick。 |
| siege | 同 block。T540、580、620、660 各在主房北口加入一名攻堅兵和一名治療兵，每波壽命 35 tick。 |

攻堅與治療兵身體取自過去 V18.C 的 [raid.json](../../../../universalc/lab/raid.json)，不使用加成。壓力兵由腳本注入並由獨立玩家下達意圖，暫不扣除對手孵化成本。這組測試可比較同一波攻勢下的庫存、補塔、升級與接班，無法衡量對手的攻擊投資回報。

## 重跑

安裝 experiments 的依賴，在此目錄執行。每次跑一場，等待上一場結束。啟動時會取得 scratch/pressure.lock。任意變更測試時長會另寫檔名，同名實驗會覆蓋之前的本機結果。

```sh
node run.cjs BASE 900 38870 - siege
node run.cjs TEST 900 38870 ../patch.cjs siege
```

把最後一個參數改為 peace 或 block 可跑對照。BASE 從 V18.C 源碼及 baseline/ 的六個差異模組組合成 V18.C6，逐一驗證 18 個模組的 SHA-256。TEST 模組從 apply(modules,home) 取得。只有本機實驗受影響。

## 讀取結果

results/ 下的 JSON 包含每 25 tick 觀測、T259、527、539、710 截面、接班出生及累計 summary。各項能源以引擎事件統計。delivered 指外車在主房的實際交貨，可能包含開局載貨。local 與 external 分別為主房與北房採量。attackDeaths 記錄同 tick 遭打擊後消失的我方單位。spawnCost 為新開工單位的造價，不含開局已在孵化者。minerGapTicks 指活躍主房礦工少於兩隻的時間，不能表示精確礦線停產時間。upgradeIdle 指未升級的 tick 數。firstRemoteAfterClear 為 T710 後第一筆交貨，null 表示觀察期內尚未出現。
