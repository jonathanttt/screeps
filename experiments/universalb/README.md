# V18.B 通用擴張與主房防禦

本機版將工作機 [V17.3 主房防禦](https://github.com/jonathanttt/screeps/tree/69d12617c565d2a5fdc12d3fd2a1330dbee4eee3/experiments/v17.3) 的決策接到日常採運、施工、雙塔射擊與緊急保護。[dist-defense](dist-defense/) 內的 16 個 JS 模組是 shard3 / E53N17 的 Steam `V18.B` 版本 `18bd-14a8f1279b`。其他房間需用下方指令重新編譯，將房名和 shard 改成自己的。只有 `.js` 檔需放入遊戲。

| 來源 | 通用版執行範圍 |
| --- | --- |
| V17 動態運力 | RCL 3 起，容量達 650 或 700 後按礦線積貨與排隊調整車隊 |
| V17.1 領土 | 檢查主權、預約、危險與實際交貨，估算是否值得續約。未加入攻擊他人控制器或搶地 |
| V17.2 轉礦 | 一次只營運一條外線。危險時退回，改選近期偵察、預期有盈餘的普通礦，沒有可用礦線時等待 |
| V17.3 主房防禦 | 預建塔、搬運補能、集中射擊、火力不足時評估安全模式 |
| 另一項 V17.3 守衛房經濟 | Keeper 房維持封鎖。空窗採礦與護衛仍在獨立研究 |

## 防禦行為

主房有 Spawn、至少五座 Extension、基本採運人手與能源後，依 RCL 上限逐座興建，最多兩座。每塔預留 250 能源。平時優先孵化和必要升級補給，遇襲且塔低於 100 時可調動一輛滿載出發的車。受威脅時可能消耗一次安全模式。只靠近我方建築的外人 WORK 單位也可能被當成拆除者，友軍可用名單排除。

防守參數位於 `Memory.v13eDefense`。預設保護主房核心。可用 `entry: [28,0]` 指定要加強的入口，這也是下方戰鬥測試的設定。可用 `allies: ['玩家名']` 排除友軍，`safeMode: false` 關閉自動保護，或 `enabled: false` 停用防守模組。查看 `Memory.v13eStatus.defense` 可讀到塔數、施工、補能缺口、集火目標與保護原因。

## 重跑防守與物流驗證

單元測試和編譯只需 Node.js。引擎驗證使用 Node.js 22.16.0、`screeps@4.3.4`、`screeps-server-mockup@1.5.1` 與 `@screeps/engine@4.4.3`。公開測試資料只保留地形及場景所需物件的類型和座標。

版本 `18bd-14a8f1279b` 的北口測試在 T2894、T4839 完成兩座塔。T4900 入侵，T4905 攻擊兵死亡，主房零陣亡，未消耗安全模式。兩塔共發射 24 次，T4926 補回每塔 250。另一次無塔測試於 T3 申請並成功啟用保護。北線與替代線分開測得首趟各 300 能源。這些數字無法推算長期收益或所有方向的防守效果。

在本目錄執行下列 PowerShell 命令。引擎採用十房快照中的七間房，主房使用 E53N17 地形。防守測試從 RCL 5、8 座 Extension、無塔無兵開始，待雙塔充能後，才從北口加入歷史攻擊兵與補師。緊急測試另外將敵兵放到 Spawn 旁。兩場外採測試沿用 RCL 4 的房權變動設定。結果只適用於這些情境。

```powershell
node build.cjs E53N17 dist-defense shard3
node --test (Get-ChildItem test -Filter *.test.cjs | ForEach-Object FullName)
node engine.cjs defense 8500 37975
node engine.cjs safe 20 37978
node engine.cjs north 2500 37977
node engine.cjs south 3000 37976
node test/verify-defense.cjs
```

四場測試都讀取當前原始碼，驗證器比對編譯輸出，核對塔的交貨與射擊事件、墓碑、保護狀態和兩條外線的交貨帳，產生 [摘要](defense-evidence.json)。
