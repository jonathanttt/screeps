# Screeps 交接紀錄

[目標與路線圖](Agent.md) · [版本索引](research/versions.md) · [公開報告](https://jonathanttt.github.io/screeps/research/)

本檔由整合 agent 維護。先看目前版本與未解問題，再看實驗。結論只涵蓋列出的場景。每次更新用最新證據替換狀態，保留失敗案例與重跑入口。不要將檔案當成遊戲的 Memory。

## 正式服與候選版

- **玩家最近確認**　shard3 / E53N17，遊戲編輯器選取 V18.C6，入口指紋 `18c-ff6d97df50`。這是已切換過的版本。公開房間物件無法確認每 tick 執行的指紋。此輪沒有更動 Steam 和 WORLD。回退基準保留 C6。
- **C6 的實際限制**　`infra.js` 從 RCL 3 起只規劃 8 座 Extension，`u18remote.js` 維持單一主外採目標。`sustain.js` 儲備目標是容量的四倍且至少 1,800，容量 700 時為 2,800。這是目標，庫存仍可超過它。沒有第二城自動開發流程。
- **歷史觀察**　shard3 T85,248,618 至 T85,249,314，控制器增加 12,441，Storage 3,090 → 3,061。T85,249,322 附近的 E54N17、E52N18、E51N19、E52N19 同為 RCL 6，各有 40 座 Extension。這是設備差距，無法推論對方淨收入或勝率。再做決策前重取狀態。
- **正式服候選**　[C7、C8 的程式與實測](experiments/universal21a/v22/pressure/lab/)。C7 `18c7-5b2a784cf5` 接雙線和儲備。C8 `18c8-b990c499ad` 增加分批擴建與大升級工。兩版都沒有主動攻擊、占領和交易。研究版的開城能力未部署。
- **V22 經營研究**　[Growth](experiments/universal21a/league/settle/) 由 C7 延伸，在已選定的南房和格位測試投資；[Long、Greed](experiments/universal21a/league/diagnostic/) 是另一組四人競賽程式。不能把某一支的成績移到另一支。

## 哪些機制有貢獻

| 機制 | 同條件看到了什麼 | 判斷 |
|---|---|---|
| [戰時停工與撤離](experiments/universalc/) | 半塔且安全模式不可用，V18.B → C 陣亡 24 → 5，重造 14,150 → 3,450。雙塔已好時兩版均無損。 | 保留危險觸發，平時讓經濟運作。 |
| [相鄰房試採與儲備](experiments/universal21a/v22/pressure/lab/) | 歷史南線開放 1,800 tick，C7 對 C6 升級 +1,710、庫存 +1,208。西線受襲則 +84、+68，仍損失 400。 | 最直接的正式服候選。只測短局，每情境各一次。 |
| [C8 主城分批擴建](experiments/universal21a/v22/pressure/lab/c8-results.json) | 南線 T4,000，C8 對 C7 多蓋 4 座、孵 6 筆大單，庫存 +928、升級 −8,913。扣孵化後餘額 +4,475 尚未涵蓋新增建造費 12,000。 | 優先保留 C7。C8 下一個實驗只買第一批，並用實際出生確認大單。 |
| [專職先導與當地接班](experiments/universal21a/league/settle/) | 同額先導費，Spawn 從 T3,712 提前到 T3,360。新城 300 容量在 T8,000 相對外採兩城多升 9,315，母城少升 9,117。 | 開城適合看總產出，仍需測敵人介入。 |
| [新城第一座 Extension](https://jonathanttt.github.io/screeps/v22/industry/#endurance) | 新城擴至 350 並更換礦工、增加車隊，在 T8,000 比維持 300 多升 1,222。 | 是整組收益。不可直接套用到 RCL 6 主城。 |
| [動態開城與擴建](experiments/universal21a/league/settle/growth-results.json) | T8,000 比純外採合計多升 9,641，比固定擴建少 896。GCL 已滿時 T1,200 交回 2,930，開城花費 0。 | 可按資源和名額選路，尚未驗證 約 15,718 tick 的預估回收期與武裝干擾。 |
| [Long 對 Anchor](experiments/universal21a/league/diagnostic/transfer-results.json) | 同圖同席同對手 8 組。T4,000 均分 −0.03%、淨收入 −0.78%。T20,000 均分 +2.69%、淨收入 +6.98%，皆 3/8 第一。Long 只有一席領先 20%。 | 收入有改善，勝場未增。兩張圖一升一降。 |
| [提前派工、縮車、改派護衛](experiments/universal21a/league/diagnostic/) | Reach 多採 20.35% 但淨收入只多 0.34%。立即縮車 14 組平均淨收入多 74，原版重跑平均絕對差 927。Watch 少戰損但淨收入下降 0.6%。 | 暫不合併。不能用採出、單車交貨或少死人取代全局收益。 |
| [Greed 對 TooAngel](experiments/universal21a/league/open/) | 同圖換位兩場均領先，平均 CPU 各 21.483、21.687，本機額度 300。 | 僅一名公開對手。未證明可在 20 CPU 和強敵反擊下持續勝出。 |

## Long 的能源去向與分岔測試

[兩個起點的時間軸](https://jonathanttt.github.io/screeps/v22/conversion/) · [實驗程式](experiments/universal21a/league/diagnostic/README.md) · [可重算資料](experiments/universal21a/league/diagnostic/conversion-results.json)

- 268756969 重跑至 T12,000。W1N1 主房採出 230,254、跨界淨流入 168,191、升級 134,331。W2N2 分別為 230,548、158,211、117,557。礦口估計衰減 52,926 和 44,965。地面資料是估計值。兩個起點相差的 16,774 升級不能只歸因於礦口或戰鬥。
- W1N1 T6,000 五名在場升級人員都空手，484 能源落在另一交貨點。T10,000 本地運力計入 38、孵化目標 40、調度目標 42，Spawn 正在造外採車。W2N2 T8,001～8,500 跨入 55,228，跨出 49,063，連續折返需追蹤相同單位。第一輪重跑不使用舊觀察器無效的 WORK 欄位，分岔計數已修正。
- 原始 T3,500 和 T8,000 存檔已產生。分岔共 22 局，包含兩次原版、Dock、Drain、Spend，後一時間點另加 Return。用 `node convert-report.cjs --partial` 看已完成對照，單局未觸發不能判負。完成後再執行無參數命令。比對各組腳本和存檔摘要，別覆寫舊局或重複派工。合格只代表值得再跑長局。
- Greed 歸檔進度為 6/8 份完整配對時曾有 1 勝，Long 同六席 2 勝。W1N1 比 Long 多交回 61,696、淨收入 +18,543、升級 +23,368，領先同場最強對手 24.8%。W4N4 同圖少交回 76,721、淨收入 −38,277。尚待全組結算，未升主線。

## 下次接手

1. 先讀 [候選驗證](experiments/universal21a/v22/pressure/lab/README.md)，確認同一版的實際訂單和支出。若投資只換來閒置容量，保留 C7 對照。不得直接覆蓋 C6。
2. 在 [第二城研究](experiments/universal21a/league/settle/) 分支情境中加入反擊、補給中斷及有預約雙礦的替代收益。把升級追上與財務回本分開記。
3. 由 [競賽目錄](experiments/universal21a/league/diagnostic/) 執行 `node greed-report.cjs --partial` 檢查完整配對，滿八席才執行無旗標的正式彙總。原始對局和引擎存檔只留執行機。追查原聯賽 268756969 的 W1N1 時，須區別已完成的兩場重跑。原聯賽Long 多交回 28,248、淨收入多 14,016，升級少 16,280。拆開主房空手、有效 WORK、地面耗損與建設支出。
4. 每次更新保留「版本指紋、已實測、尚未證明、下一個可驗證問題」。避免把研究目錄、Steam 本機分支、編輯器選取和 WORLD 執行混為一談。
