# 公開對手接入測試

這批資料用於驗證接入、計分與換位。TooAngel 由[作者的私服說明](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/doc/Bot.md)指定的 src 直接載入。從固定 Git 物件讀取 89 份 JS，核對檔案內容，只讓遊戲引擎執行模組。沒有執行安裝腳本、連接玩家帳號或把作者程式併入自家選手。原始碼存放於忽略的 scratch 目錄。

## 先看結果

[兩場重賽、兩場中止與兩場 TooAngel 回放](https://jonathanttt.github.io/screeps/v22/open/) · [換位記分](boundary-score.json) · [每 2,000 tick 收支及回放指紋](observer.json)

Greed 在 Overmind 兩個起點的終場發展分都較高，兩局均有建造回傳異常，沒有併入無異常勝場。下表每格是 Greed ／ Overmind。雙方使用同樣的 300 CPU 額度和 20,000 tick 保護期。

| 我方起點 | 發展分 | 外礦採出 | 跨境載回 | 升級 | 戰損造價 | 平均 CPU |
|---|---:|---:|---:|---:|---:|---:|
| W4N2 | 345,629.5 ／ 105,554.5 | 582,228 ／ 88,668 | 520,318 ／ 39,517 | 310,856 ／ 66,286 | 20,000 ／ 1,200 | 18.305 ／ 8.164 |
| W2N2 | 289,022 ／ 108,508 | 498,042 ／ 88,832 | 443,929 ／ 40,093 | 248,583 ／ 73,722 | 31,250 ／ 3,050 | 16.912 ／ 8.103 |

**建設有沒有回本？** Overmind 兩局前半各投入 25,000，後半各再投入約 30,000。後半跨境載回分別是 25,488、16,609，對照前半 14,029、23,484，只有一局增加。同期 Greed 載回 294,419、279,083。這能指出差距，無法把差距歸因於建設本身。Greed 在兩局的 CPU 第 95 百分位均為 24，正式服 20 額度的長期運作另驗。

### 哪些場次作廢

- 舊場地兩局只保存到 T9,850 和 T11,050，停止原因只記到日誌觸發中斷。原局不推定原因。回放以原始快照 SHA-256 限定，不會匯入計分器。
- 另外重現時，首局 T5,072 之後撤退尋路拋出 `Could not load terrain data`。測試場外圈 20 格有 12 格未載入。補上不可走的地形後，在官方引擎逐格檢查，缺失 12 → 0，場內 16 個可玩房間與地形原樣保留。另一個換位診斷在 T9,976 看到 Container 建造訊息。只補牆的首局 T11,536 也因同類訊息中止。
- 新場次只額外辨識 [Overmind 採礦程式回報的 Container 建造拒絕](boundary.cjs)，其餘未知錯誤與執行例外仍停賽。兩場各 7、17 筆，均為 -7，涉及 4、6 個位置。各位置首次回報當下或首個後續快照都能看到該方工地或容器，不能據此判斷每次拒絕的原因。模擬驅動程式也曾在讀取外部玩家的記憶分段時留下查無玩家的訊息，無法確認它對行為有沒有影響。保留受限標示。
- 先確認下方來賓檔案和單人檢查。在實驗室執行 `node --no-node-snapshot rim-check.cjs 39738 original` 和 `node --no-node-snapshot rim-check.cjs 39738 fill`。啟用既有測試佇列後執行 `node rematch.cjs pair`，兩場完成再用 `node rematch.cjs report`。完整原始局保存在執行機。重建這次含兩局中止紀錄的回放需同一份快照，使用 `node observer.cjs <Pages工作樹> --rematch`。

## Overmind 接入

使用 [Overmind v0.5.2.1](https://github.com/bencbartlett/Overmind/releases/tag/v0.5.2.1) 的 main.js 原檔。依[作者的放置說明](https://github.com/bencbartlett/Overmind/wiki/Placing-your-first-spawn)篩選格位，從符合基地形狀的候選中依到兩礦和控制器的距離排序。此排序是測試場的選址規則。654740313 兩間房各有 74 個候選，先固定兩家同樣使用 (24,33)。[換位清單](overmind-pair.json)的對手、選址與下方 TooAngel 賽不同，分數不可合併。

自行將發布檔置於本目錄忽略的 `scratch/overmind-0.5.2.1/main.js`。執行 `node --no-node-snapshot probe.cjs 1000 39739 Overmind` 核對大小、SHA-256，透過本機遊戲引擎測試。單人局只驗證基本動作和觀測完整性。檢閱完該次 check.json，把確認通過的紀錄保存為 overmind-check.json。配對賽會拒絕不符合來源、場地、時間、動作或 CPU 取樣條件的紀錄。

[單人測試結果](overmind-check.json) 使用空白的 rooms 和 flags。第一次只給空物件時，玩家在 T1 讀取尚未建立的 flags 發生例外，作廢。重跑原檔 1,000 tick 零錯誤，T6 開孵、T73 採礦、T242 轉帳、T834 升級。共採出 9,656，升級 272，尚未跨房。兩場配對都給雙方相同的空白 rooms 和 flags。此為相容性測試，未計勝負。

舊場地兩場換位分別使用 `node --no-node-snapshot duel.cjs run 0 39863 Overmind` 與 `node --no-node-snapshot duel.cjs run 1 39864 Overmind`，兩局中止，不能使用 `node duel.cjs report Overmind`。不修改來賓腳本，也不向候選提供來賓 Memory。

## TooAngel 單人確認

[1,000 tick 的觀測結果](calibration.json) 使用本機 Screeps 引擎 4.4.3、CPU 額度 300。場景來自已知地圖 654740313，W2N2。每房放置一個氧礦和一個 terminalNode。第一次缺少 terminalNode 導致房間結算出錯，該次結果作廢。測試會檢查處理器錯誤、遊戲主控台錯誤和 CPU 取樣。正式服 CPU 額度與此不同。

原版在 T1 開孵、T28 採出、T70 升級、T388 首次轉交。累計採出 4,618，孵化 8 隻，升級 200，尚未出房。CPU 中位數 2、第 95 百分位 4。單人相容性通過只代表這些基本行為成功。

## 雙人校準

### 第一場結果

[654740313 第一場逐段明細](public-leg-0.json)　Greed 在 W4N2，TooAngel 在 W2N2，兩家各從一個 Spawn 開始。完整 20,000 tick，兩邊皆通過入口、孵化、採收、升級、轉交與 CPU 記錄檢查。這場是已知地圖的對照，沒有驗證其他地形、長期對戰或正式服排名。

| 觀察 | Greed | TooAngel |
| --- | ---: | ---: |
| 首次跨房 | 253 | 1,494 |
| 首次外採 | 607 | 2,752 |
| T2,350 升級點 | 27,669 | 203 |
| 終局升級點 | 484,309 | 52,593 |
| 主房採出 | 387,124 | 349,702 |
| 外房採出 | 666,506 | 107,722 |
| 可辨識的回程直接轉交 | 577,440 | 4,152 |
| 外房施工、修補與升級能源 | 1,500 | 45,264 |
| 期末建築折算原值 | 43,500 | 78,862 |
| 發展分 | 515,908 | 97,091.5 |
| 平均 CPU | 21.483 | 7.776 |
| 本機 CPU 大於 20 的 tick 數 | 12,664 | 3 |

T442 首次同房，T2,353 首次受擊。兩家直接交戰前已經有升級差距，不能把結果全算成騷擾的功勞。TooAngel 有較多基建支出，外礦也會就地利用。交回只追蹤歸家後可識別的直接轉交，地面中轉或自行使用可能漏記。資產權重從 0 到 1，這一場排名不變。兩邊在本機使用 300 CPU 測試額度，不能直接當成正式服 20 CPU 下的結果。

### 換位結果

[換位明細](public-leg-1.json) · [成對紀錄](public-check.json) · [調整資產權重](https://jonathanttt.github.io/screeps/v22/industry/#guest)

同圖交換位置後，Greed 在 W2N2，升級 338,652，發展分 375,310.5，平均 CPU 21.687。TooAngel 在 W4N2，升級 60,118，發展分 120,406，平均 CPU 8.702。兩場依原始記分均由 Greed 領先，兩場 Greed 的平均 CPU 都超過 20。兩個起點、一名公開對手、300 CPU 的結果不能推論到全服，也沒有測到新城政策。

在本目錄執行 `node study.cjs` 會為每一場完整比賽輸出一個獨立 JSON，包含每 2,000 tick 的增量。執行 `node breakdown.cjs both` 則要求兩場都已完整，並輸出每 50 tick 的單位與建築摘要。只讀遊戲引擎事件與物件。

### 固定比較條件

[固定兩局](pair.json) 使用同一張已知圖。玩家分別在 W4N2 與 W2N2 起步，第二局互換座位，各跑 20,000 tick。雙方房內地形與放置位置固定，先天布局或地圖相容性仍可能影響不同 AI。Guest 的 Memory 只在它自己的沙盒使用，觀測器只採用物件、事件與 CPU 資料。未接入自家職業規格的欄位，例如軍費和升級工 WORK，不能跨玩家比較。

終場發展分沿用四人賽算法，另列實際交貨、能源收支、孵化和交會時間。如果外部玩家沒有完成基本動作，或有執行錯誤，該局不能宣稱勝利。這是已知圖的雙人校準，不能替代新圖盲測、跨房耐久或公開排名。

在本目錄準備一份未修改的上游 Git 物件。依賴使用既有實驗室環境。

```sh
git init ../diagnostic/scratch/upstream/tooangel
git -C ../diagnostic/scratch/upstream/tooangel fetch --no-tags --depth=1 https://github.com/TooAngel/screeps.git 425189d6601ad6ccc048eb9b1229b10634b0bd58
node --no-node-snapshot probe.cjs 1000 39861
node --no-node-snapshot duel.cjs run 0 39862
node --no-node-snapshot duel.cjs run 1 39862
node duel.cjs report
```
