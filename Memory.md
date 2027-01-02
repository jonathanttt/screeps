# Screeps 交接紀錄

[目標與路線圖](ROADMAP.md) · [版本索引](research/versions.md) · [公開報告](https://jonathanttt.github.io/screeps/research/)

本檔由整合 agent 維護。先看目前版本與未解問題，再看實驗。結論只涵蓋列出的場景。每次更新用最新證據替換狀態，保留失敗案例與重跑入口。不要將檔案當成遊戲的 Memory。

## 本輪先看這裡

[跨版本研究沿用表](research/audit/) · [V10～18](research/audit/v10-18.md) · [V19～21](research/audit/v19-21.md) · [正式服與開城](research/audit/release.md)

- **研究重複的原因**　先前已有 [V21.E 沿用筆記](experiments/universal21a/e/reuse.md)，但後來沒有持續追蹤「哪套組裝、哪個階段真的執行」。部分 V14～20 只能從本機 `research/frontier-v21` 等分支回查。找不到檔名時先用 `node research/audit/inventory.cjs --all --find "nextUpgrader|補員"`。本次按 `1621cc0` 主線與當時 49 個本機及遠端追蹤參照稽核，搜尋結果依可見分支而變。
- **確定漏接**　C6 已有逐隻退役時間、走路、孵化及同批錯峰。E 先走 homeBudget，K 放寬適用範圍，經營模式回空單也會跳過舊排程。用 `node research/audit/probe.cjs` 重現。ProbeOnly 在相同測例復用既有 nextUpgrader 後會出單，尚未用於引擎賽事或部署。上一輪的供糧機制也有階段差異，不能只看模組名。
- **實際競賽版本**　T14,000 第 3、4、7 席均為 H2 的 E、reserve、RCL 3。Last、Shift、Pier 沒有舊 v22Director。F 有 V19B 供糧預測和外礦預算開關，E 未啟用相同機制。這些差異不代表全接回一定更強。
- **實測與決策**　[Shift 八局](experiments/universal21a/league/diagnostic/shift-results.json) 第 4 席升級均值 +68.7%，外礦交貨 −21.2%，兩次仍被拉開。第 3 席外礦交貨 6,497 對 26,654。第 7 席保住原領先的一部分。[Pier 四局](experiments/universal21a/league/diagnostic/pier-results.json) 順路補工地有 V1、V7 先例，這輪塔未完工且升級、淨收入都下降。兩組都不升為預設。每場指紋見結果的 code 和 digest 欄，既定對照已結束。
- **競賽對照**　[Cadence、費用及改派](experiments/universal21a/league/diagnostic/cadence-results.json)。接 C6 同批錯峰後，第 4 席兩次提早出單都少升級。第 3 席未觸發。第 7 席首次觸發前就拉開差距。不採用。第 3 席五筆 100 能源小車有三輛在孵化完成後一 tick 改派。Credit 不分期限地用已預約產能計價，短局省了 1,100，延到 1,500 tick 交貨反少 697。Window 僅在有預約窗口時改，交貨 6,497 → 11,585，升級 21,713 → 23,157，仍輸 61,579 分。先不併入。
- **下一題**　[24 場輪換與首線回款](experiments/universal21a/league/diagnostic/season-results.json)。兩圖 W3N3 各 12 次出場均未奪冠。第 4 席第一條礦線 T852 兩平後在 T4,000 已倒虧。第 3 席首線有賺，其他線長期失速。下一輪以同座開局測試已回款礦線受到攻擊時如何集中保線或開替代線。不得硬編地圖。

## 正式服與候選版

- **正式服目前版本 V22.A**　[實測與安裝](experiments/universal21a/v22/pressure/lab/LIVE22.md) `22a-8c6edd9b38`。以 Steam C6 的 18 模組指紋為基準，保留 C7 雙線，接回 V22 director 的投資判斷，加入自有房採礦器、採礦與交倉。Steam 本機 21 個模組與測試套件逐檔相符，已在 WORLD 啟用。沿用 Memory.v13e，讀 Memory.v13eStatus.v22，安全回退 C6。未接市場、Lab 自動反應、主動作戰或占領。
- **當前證據**　T85,258,744 公開雙房重建，以本機 20 CPU、4,800 tick 北南對照，C6 → V22.A 外採實交 31,975 → 45,670，升級 84,075 → 87,353，期末儲備 3,037 → 4,680。北線少交 895。C7 單獨升級 87,756。V22.A 採礦器只建 1,000 / 5,000，完工驗證另設情境。舊受襲局守住雙塔，外採未在結束前恢復。下一步檢驗能否用已回本的副線收入縮短建造工期，不降主房升級與護塔能力。尚未跨地圖證實。
- **啟用驗證**　shard3 / E53N17，Steam 分支清單 WORLD 標記改到 V22.A。正式服 T85,259,146 啟動，T85,259,155 和 T85,259,158 讀到正確版本、ok 且與 Game.time 相符。當時北線採礦，第二線尚未開出，工業為 defense。舊分支 V18.C6 的 18 模組仍符合 `18c-ff6d97df50`。回退需另行授權。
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
- T3,500、T8,000 兩席分岔原有 22 局，另加 Flow 和 Sweep 各 4 局。見[收支與換位資料](experiments/universal21a/league/diagnostic/convert-account.json)。W1N1 首段兩次原版均升 17,090。Spend 升 22,038、淨收入多 350、戰損造價多 200，地面庫存增量比原版少 2,434。Flow 升 19,275。Sweep 沒改變選堆。W2N2 首段 Dock 比第一次原版少升 869，Flow 只有分貨改動，增派提案 0。單獨 Spend 有 9 次提案，升級只多 2，戰損造價少 1,800。結果僅供篩選。
- [Greed 對 Long 完整八席](experiments/universal21a/league/diagnostic/greed-results.json) 已結算，兩版均 3/8 第一、1/8 領先兩成。Greed 平均發展分 +2.57%、升級 +2.67%、淨收入 +0.77%。654740313 均分 +4.89%，268756969 −0.60%。同一張圖 W1N1 多交回 61,696，W4N4 少交回 76,721。保留 Long，未升主線。不要把 TooAngel 校準結果與四人賽相加。

## 入口卡車的可重現案例

- [西側入口六局](https://jonathanttt.github.io/screeps/v22/conversion/#gate) 在 268756969、W2N2、T8,000。Gate 一輛車在 (0,36) 折返 215 次。Space 發現 193 次因傷兵和車占用兩個可走格而無法進房。Clear 只改空手退役礦工在主房入口的停留位置，500 tick 對原版折返 216 → 3，淨收入 +84、升級 +509。未合併。另有兩席 ClearLong，程式與 Clear 相同。[兩席延長測試已完成](experiments/universal21a/league/diagnostic/gate-long.json)。W2N2 對原版兩次平均，1,500 tick 內折返 290.5 → 4、交貨 +47.82%、淨收入 +39.80%、升級 +47.25%、戰損造價 −34.31%。對手同期最高 19,191，Clear 升 14,272。W1N1 五項相同。
- W2N2 T3,500 分岔的第二次原版升級 16,456、淨收入 21,024。Spend 的升級與兩次原版平均相差 −44.5，在重跑差 93 以內。先前 +2 是只比第一次。兩張圖的換位對照與同座分岔不可混用。

## 四人賽的情報和軍費

- [對戰筆記](https://jonathanttt.github.io/screeps/v22/rivalry/) · [重跑指令與結果](experiments/universal21a/league/diagnostic/README.md)。兩張舊圖 Long、Greed 各八席，T10,000 以可見中立房載貨快照猜最強對手只中 6/16，若有三家當下控制器進度則中 11/16。全圖數據只作賽後評估。歷史 50 tick 取樣可能漏看短暫進房。
- [Clear 八席已完賽](https://jonathanttt.github.io/screeps/v22/diagnostic/#long/3)，20,000 tick，3 勝，0 席達標。654740313 的 W4N2 對 Dividend +10.9%，W2N2 對 Harbor +11.9%。268756969 的 W1N1 對 Pace +6.1%，W2N2 對 Harbor −16.6%。654740313 的 W4N4 對 Pace −12.2%，W3N3 對 Dividend −34.6%。這四席均高於 Long 同席的發展分。268756969 後續兩席退步，W3N3 對 Dividend −12.1%，自身比 Long 少 25,187.5，W4N4 對 Pace −3.8%，自身比 Long 少 10,099.5。W4N4 在 T4,000 到 T8,000 比 Long 少交 8,718、軍費多 9,100、淨收入少 13,058。軍費已算進孵化費。W2N2 交回 262,575，Harbor 117,351。扣支出後的淨收入仍多 50,883，升級卻少 40,524，期末可用能源僅多 2,177。下方 1,500 tick 分岔對平了主房能源，未涵蓋 20,000 tick 全期。八席回放已在 Pages 核對，四個全敗起點為 1、3、4、7。
- [專兵條件組](experiments/universal21a/league/diagnostic/sortie-results.json) 在同圖 T10,000 兩席各續跑 1,500 tick，與兩次 Clear 平均比較。W2N2 少買五隻，升級 +4,126、淨收入 +1,846。W1N1 一隻也沒買，升級 +1,127、淨收入 −1,980。合計淨收入 −134，重跑差 100，未通過既有長測門檻。[T12,000 的八局](experiments/universal21a/league/diagnostic/sortie-late.json) 完成，W2N2 升級差反轉為 −1,948，兩席合計升級 −642、淨收入 −3,122.5，未採用。未改正式服。
- [偵察回訪](experiments/universal21a/league/diagnostic/recon-results.json) 同兩席同時點獨立跑 750 tick，每 tick 記錄視野。W1N1、W2N2 例行巡邏分別看到 2、1 家，回訪均為 3 家，沒有孵新偵察兵。這項資料尚未用於攻擊。W2N2 T10,236 專兵記帳 200，同 tick 實際只孵出 700 攔截兵。OneOrder 先處理一般部隊再決定專兵，保留原選敵。[引擎對照](experiments/universal21a/league/diagnostic/one-order.json) 帳差消失，實付軍費多 200、升級少 1,078。只能證明該局帳務對平。

## 軍費與本地物流分開驗證

- [歷史壓力](https://jonathanttt.github.io/screeps/v22/rivalry/#budget)。16 場有 10 敗，8 場輸淨收入，兩場 W2N2 贏淨收入卻輸升級。T8,000 以外礦收據扣外採人力和所有攔截兵，6 場為負且都輸，另 4 敗沒抓到。6 場交回都足夠養外採人力，先不關礦。T8,000 是事後選出的，不能當盲測。
- [Margin 鎖檔](experiments/universal21a/league/diagnostic/pursuit-Margin-lock.json) W3N3 指紋 `42bf360eb6`，基於 Clear，先比較兩圖 W3N3。[兩場已完賽](https://jonathanttt.github.io/screeps/v22/rivalry/#margin)，均輸給 Dividend，暫不併入。相對 Clear，兩場從 T8,000 起淨收入各少 11,009 和 45,201。268756969 最後 3,000 tick 外礦採出 35,546 → 3,656，交回 31,945 → 3,305。W2N3 最後 30 份快照我方有礦工 30 → 0，Pace 4 → 29。下次重開 T14,000 之前的局面，區分礦工陣亡、撤退、未接班和改派。不要把兩場差距全算在軍費限制上。

- [主房能源實測](https://jonathanttt.github.io/screeps/v22/rivalry/#cash) 在 268756969 T10,000 兩席各重開 1,500 tick。四場各四方共 16 份主房帳全對平。W2N2 觀測組礦口衰減 11,797，放大三筆小車後少耗 1,495、升級 +1,778、淨收入 −631。W1N1 放大四筆，礦口多耗 367、升級 −57、淨收入 +1,014。兩席戰損都多 300，同策略重跑也有波動。先不合併。兩席 Survey 的非首車順路撿滿機會都是零。下個問題是能否用既有車隊改變兩座礦到控制器的循環時間，而不影響外採。測試時保留逐 tick 主房對帳與原版重跑。

## 再投資與主房車隊

- [復產筆記](https://jonathanttt.github.io/screeps/v22/rivalry/#reinvest) 使用 Long、Greed 各八席。外房斷收 1,500 tick 再投入，115 段追滿下一個 1,500 tick，86 段收據少於新增人力支出。11 段追蹤不足另列。另一房近 300 tick 有收據時，歷史仍虧組 83 次合計 −28,085、已回本組 28 次 +4,058。這個分組是事後分析。車能改派，不能用這個差額推算可節省的軍費或轉投增益。
- [Pivot](experiments/universal21a/league/diagnostic/pivot-policy.js) W3N3 指紋 `3d8d05adcb`。從 Clear 單獨分岔，沒有合併 Margin。只有原房斷收、累計未回本且另有合格正收益訂單才改變優先權。分開記候選、改選、引擎確認出生。[兩場 T20,000 都輸](https://jonathanttt.github.io/screeps/v22/rivalry/#pivot)。第 3 席 11 次改選、2 筆出生，對 Clear 淨收入 +5,154、發展 +13,053，仍輸 Dividend 28.4%。第 4 席 51 次改選、4 筆出生，對 Clear 淨收入 −26,035、發展 −13,668.5，輸 Pace 5.4%。T17,152 和 T17,188 同一礦線兩車各付 600，引用的是同一筆舊收據。檢查是否能等待第一車的實際運力再加碼。原策略先不合併。
- [Keep 六場已完成](https://jonathanttt.github.io/screeps/v22/rivalry/#trips)。W2N2 `3ee5e55cec` 完整圈 84 / 66 → 91，礦口耗損少於兩次原版，但淨收入低於原版下緣 4,169，升級仍在重跑範圍。W1N1 `9f7479556c` 完整圈 86 / 78 → 101，升級超出原版上緣 2,096。保留研究，不直接合併。再測前先查 W2N2 外礦交貨為何低於原版下緣 4,737。每個排程一次一場，全部合計最多四場。未更動 WORLD 或 Steam。

## 爭礦護航與後續攻防

- [四場短測](experiments/universal21a/league/diagnostic/escort-results.json) 從第 7 席 T8,000 重開，兩組都用 Clear。取消容量 600～650 交戰時的純火力兵，保留 500 的治療兵。一般戰鬥兵 300 tick 存活 8/12 → 8/8。平均軍費 5,450 → 3,500，升級 13,430 → 15,629，外礦交回 21,891 → 17,849。未贏同場最高升級，不能直接上線。
- [Guard 四個歷史全敗起點](https://jonathanttt.github.io/screeps/v22/rivalry/#guard) 結算 T20,000，0/4 第一、0/4 領先兩成。W3N3 指紋 `2616b4b607`。第 1、3、4、7 席各有 3、3、0、3 筆改單，對領先者 −21.6%、−38.0%、−30.8%、−5.0%。第 4 席容量只到 500。第 3 席首單前已落後 Clear 24,091 分，第 7 席首單前已多 30,800 分。預算可能更早影響局勢，不把整局變化歸功於兵種。不要提升 Guard 為主線。
- 第 3 席 T8,000～14,000 對 Dividend，外礦交貨 9,081 比 108,886，軍費 20,600 比 13,300，本地採出 105,234 比 119,718。我方 T14,000 有四隻帶治療的護航兵在 W3N2，兩名對手也派兵。這段外礦採出僅 11,500，運輸全部成功也無法抹平差距。先找可維持生產的替代礦區。
- [第 3 席 Feed](https://jonathanttt.github.io/screeps/v22/rivalry/#unlock) T8,000 同一存檔各兩次。Wait 兩次第四座 Extension 均停在 2,950 / 3,000，Feed 兩次 T8,343 完工、T8,365 開孵治療兵。1,500 tick 平均交貨 725 → 2,999.5，軍費 7,600 → 3,800，戰損造價 8,400 → 2,200，淨收入 12,805 → 13,971.5，升級 13,401 → 13,811.5。這個存檔的改善值得保留，不代表跨圖勝率。
- [解除保護後的八場續跑](https://jonathanttt.github.io/screeps/v22/rivalry/#after) 各 1,500 tick。第 3 席四家有塔，兩次 Breach 都看到三家，四場無主房突襲。第 7 席兩家無塔，兩次 Breach 各花 200 孵一隻兵，進 Dividend 主房兩次，造成 10 點傷害，受擊同 tick 陣亡為零。Breach 升級 18,521 / 18,310，Hold 17,073 / 18,128。無法歸因於直接殺傷。若繼續測，觀察守方撤工與復產時長。[彙總資料](experiments/universal21a/league/diagnostic/combat-results.json)。
- [Tempo](experiments/universal21a/league/diagnostic/tempo.cjs) 以 Guard 為對照。從 RCL 3 起，安全模式剩餘超過 5,000 tick 時，先投資到容量 700，保留接班和 200 能源，既有塔工地優先。這是組合改動，和只開前四座的 Feed 分開看。W3N3 指紋 `32f7106ebd`。[四席 T20,000 結算與回放](https://jonathanttt.github.io/screeps/v22/capital/) 全敗。對 Guard 四局合計交貨 +20.8%、軍費 −15.6%、戰損造價 −33.0%、淨收入 +8.6%、升級 +2.5%、發展分 +3.1%。我方三席分數上升，第 7 席下降。不合併到 WORLD。
- 第 1、3、4、7 席依序對當場最高對手 −0.25%、−29.66%、−27.91%、−17.30%。第 1 席 T7,600 到容量 700，T8,411 出第一隻 700 以上戰鬥兵，末段收入 15.76 / tick，沒有蓋塔。升級比 Pace 多 7,142，流動能源少 1,382，單位折算少 2,518，建築折算少 4,000，最後輸 758。第 4 席 T19,800 才到容量 700，整場沒有 700 以上戰鬥兵。
- [第 7 席](https://jonathanttt.github.io/screeps/v22/capital/#7/1/20000/-1) Tempo 對同席 Guard 多交貨 21,363、少升級 37,532。對同場 Harbor 多交貨 80,985、多花孵化費 74,600、淨收入多 9,027、升級少 43,520。分兩段查。先比各職位補員、軍費和車隊，再以同一存檔對平主房實收、地面衰減和升級供能。不能把淨收入與升級差直接視為衰減。Tempo 交貨多未贏，避免把搶礦當唯一解。
- [Charter](https://jonathanttt.github.io/screeps/v22/capital/#7/2/13300/-1) W3N3 指紋 `e89358399d`。四席 T20,000 皆敗，平均 224,889.125，與 Tempo 的 229,730.375 相比低 2.1%。依 1、3、4、7 席分別輸 18.91%、31.17%、24.36%、2.38%。只有第 7 席真的使用新投資規則。W3N2 在 T13,321 下單預約兵 650，T13,364 礦工 350，564 次預約事件。報價只含一個礦點，未驗證兩礦分攤。下單前的 T13,300 比同席 Tempo 多 12,659 分，不能將終局差歸功於這兩筆訂單。
- [主房補員與空車拾取](https://jonathanttt.github.io/screeps/v22/capital/#yield) 從 268756969 的第 4、7 席 T8,000 存檔分岔，逐 tick 跑 1,500 tick，兩席主房地形相同、對手位置不同。每席兩次原版加 Lift 補車、Sink 補升級、Pair 雙補、Dry 只限制控制器四格內的非礦點拾取。第 7 席另跑一次原版追蹤拾取。首場原版未記錄車輛拾取身分，快速快照也不含部件血量。比較使用實際引擎事件，已排除部件數估計。插單只算引擎能對上的出生。對不上者在表中另列。
- [原始彙總](experiments/universal21a/league/diagnostic/yield-results.json)　兩席共 13 場主房收支對平。原版主房車在控制器附近累計撿回 40,364～57,123，Dry 降到零。這是重複搬動量。第 4 席升級 7,799～9,062 → 12,462，淨收入 17,206～19,370 → 17,073，期末庫存比起點少 4,838。第 7 席升級 11,875～12,037 → 10,223，淨收入 24,287～24,549 → 22,898。第二名新升級工從分岔後 143 延到 796 tick。補車在第 7 席同時增加淨收入和升級，第 4 席淨收入卻跌到 14,982。第 4 席 Sink、Pair 各有 5、6 次腳本成功卻未確認有對應出生，尚未定位原因。這批短測不支持全圖直接換版。
- [Dry 完整對局](https://jonathanttt.github.io/screeps/v22/capital/#1/3/20000/-1) W3N3 `02bfa2ea3c`。四個已知弱勢起點各 T20,000。1 勝、0 席領先 20%。相對 Charter，發展分合計 +4.44%，淨收入 −2.74%，戰損造價 −9.96%。第 1 席贏 Pace 4.07%，單席多 45,162.5 分，超過四席合計多的 39,973。第 3、4、7 席分別落後 20.19%、26.75%、8.27%。第 4 席末段淨收入 18.03 → 13.69，估計礦口耗損減少 33,788，但少交貨 40,534，單看主房會漏掉外採退步。不可當成普遍增強。
- [實際孵化順序](https://jonathanttt.github.io/screeps/v22/capital/#clock) 以 T8,000 同一存檔重放。第 7 席 +142 兩版目標 15 WORK、預期剩 10 WORK。+143 都有 700，原版造升級工，Dry 的外採擴編先花 500。前 26 筆訂單重現，第 723 tick 分歧，+796 的第二筆升級工沒再出現。Window 改中期外採排程，DryWindow 同時限制控制器非礦點拾取。兩者把第 7 席第二筆升級工提早至 +122。第 4、7 席 DryWindow 比 Dry 多升 1,160、2,032，淨收入分別 −748、+1,137。短測 1,500 tick，不能直接外推。
- [領料衝突](experiments/universal21a/league/diagnostic/clock-results.json) 第 4 席 Sink +278、311、351、465，建築工在處理器扣款前領 50，四筆孵化全落空。SinkEscrow 只在餘額不足時取消該工當次取能和移動，四次延後都確認出生。領料及轉帳紀錄在 +166 已分歧。第 4 席三項合併升級 14,090、淨收入 15,090。保留獨立實驗。不可直接部署。

## 讓位、換房與偵察路線

- [DryWindow 四局](https://jonathanttt.github.io/screeps/v22/capital/#deadline) 只改 Dry 的中期接班時段。第 1、3、4、7 席指紋 `e1613f6e78`、`ebc9a07cf7`、`ebc9a07cf7`、`8f020db080`。官方引擎 4.4.3，兩張已知圖，各四人，主房安全模式內 T20,000。對最高對手分別 −8.11%、−14.08%、−9.94%、+2.56%。兩版各一勝、無一領先兩成。相對 Dry，四席合計發展分 +3.90%、淨收入 +2.98%、外礦交貨 −2.43%、升級 +5.60%、戰損造價 −3.96%。第 3 席對冠軍的差距縮小，但自身得分少 6,715.5，不能當作成長。
- 867 個讓位 tick 有 803 個未孵化、40 個孵升級工。不能將 803 全算空耗，可能在存錢。相對 Dry，首次可比訂單分歧 T721、3494、4221、1534，首次讓位 T7161、7578、6667、7046。相同地圖各自新開的礦點 ID 不同，只比時間、職位、目標房與造價。四局都在讓位之前分歧，無法將終局差額歸因於新規則。
- [24 場完整輪換](https://jonathanttt.github.io/screeps/v22/capital/#rotation) 由 `node rotation-audit.cjs` 產生，地圖與三家對手的程式均核對過。Long、Greed、Clear 各跑兩圖四席。第 1、3、4、7 席共 48 人次無首勝，其中對手 36 人次。第 4 席 W3N3 我方均分 218,014，最高參照 Pace 187,831。輪換改變鄰居，這是起點差異的線索，不能證明先天必輸。與後來的挑選局分開。網站用 `node capital-report.cjs <Pages工作樹> --window` 重建。
- [排程對照](experiments/universal21a/league/diagnostic/schedule-results.json) 第 1 席 Dry，原引擎單路、雙路分別兩次 T2,000。兩組內部逐 tick 排序後的狀態指紋均在 T614 首次分歧。T650 最早有位置不同的樣本為 Pace、Dividend 的 recon 各一格，四家升級或交貨差異最早取樣 T800。T614 沒有逐單位記錄，不能定論原因。單路較慢且仍分歧，維持雙路。用 `node schedule-probe.cjs compare` 重建。
- [第 1 席重跑](https://jonathanttt.github.io/screeps/v22/capital/#recheck) `node replica.cjs compare`。Dry `a4d6f16362` 對 Pace 從 +4.07% 到 −14.62%，首筆分歧 T721 是同價攔截兵派往 W4N3 或 W2N3。DryWindow `e1613f6e78` −8.11% 到 −11.41%。同程式、同地圖不保證重現。保留首局和重跑，不選較佳一局代替結果。
- Itinerary `f0e4367b41` 第 3、4 席對 Dividend 分別輸 18.93%、11.14%。相對 Dry 分數 −12,910、+15,097.5，交貨 −4,058、+30,343，淨收入 −2,280、+19,664，戰損造價 +7,850、+2,900。[分段帳](https://jonathanttt.github.io/screeps/v22/capital/#periods) 第 3 席 T10,000～12,000 交回 584、軍費 5,200。兩局 40+53 次抵達第二圈，對手主房 25+26 次，全部抵達前已有該房情報。不能把第二圈產量都歸功於 scout。先不合併，下一版經濟偵察應排除已有主人的房間，監看對手交由 recon。重建 24 場回放用 `node capital-report.cjs <Pages工作樹> --itinerary`。

## 主房選址與競爭對手判斷

- [選址與礦工直補](https://jonathanttt.github.io/screeps/v22/capital/#sites)　兩圖各跑 Berth 和 Tap 到 T20,000，0/4 勝，均輸 Dividend。Berth 沿用 Dry 程式 `02bfa2ea3c`，只改選址。第 3 席 (30,12) → (42,28)，發展分 257,614 → 242,248，落後 20.25%。第 4 席 (16,16) → (10,22)，發展分 179,788 → 234,406，淨收入 +55,760，落後 1.80%。只能視為值得重測的單局。Tap `dd6a6796ba` 新址直補 82,408 / 55,607，主房車費相對同址 Berth −500 / +1,100，淨收入 −2,379 / −43,910，落後 12.81% / 20.50%。不合併。用 `node capital-report.cjs <Pages工作樹> --site` 重建 28 場回放。
- [整體差距](https://jonathanttt.github.io/screeps/v22/capital/#macro)　先用 `node league-gap.cjs` 和 `node exposure.cjs` 看 Long、Greed、Clear 固定起點的 24 局。四個弱勢起點 12 局，8 局我方外採總量低於首名對手交貨。若將已採未交每點直接加一分且其他行為不變，仍有 8 局追不過、12 局達不到兩成。這是靜態估算，非重賽結果。
- 第 3 席三局 Dividend 的最大外礦都在兩家相鄰的 W4N3，採出 143,528～164,790。Long 的騷擾模組 T882 已看到可打目標，畫面 T1,550 才拍到己方，首筆指向該房的 press 孵化為 T5,006。第 4 席三局對手最大外礦 W2N1 離己方至少三房。第 7 席三局都是我方淨收入較高但發展落後。取樣、見目標和實際造成壓制要分開。礦房資料只進報告，禁用賽後資訊決策。
- [第二個公開對手](experiments/universal21a/league/open/README.md)　Overmind v0.5.2.1 原檔，SHA-256 前綴 `e78ad3c8e58a`。只給空物件時 T1 初始化 flags 失敗。雙方以相同空白 rooms、flags 開局，單人再測 1,000 tick，零錯誤，採出 9,656、升級 272。兩個換位格均固定 (24,33)。這只通過接入，不能寫成對戰勝績。
- [騷擾情報診斷](experiments/universal21a/league/diagnostic/beacon-results.json) 以首輪 8 場 723 筆騷擾孵化為觀察時點。既有視野 200 筆有判斷、183 筆對準最終最強對手身分。Long、Greed、Clear 24 場 1,886 筆則為 470、292。每 500 tick 免費輪看一家只是假設，非比賽成績。兩組使用相同地圖，訂單間相關。
- [偵察與調兵](https://jonathanttt.github.io/screeps/v22/capital/#beacon)　四場已完成，0 勝。Beacon `8bde98917b`、`308dbd6145` 在第 1、4 席落後 16.69%、14.22%。Circuit `3a502a4032`、`4d6a6a5985` 加偵察兵回訪，落後 19.13%、13.22%。380 筆實際開孵付 76,000，13 筆內帳未確認。211 筆有預測，180 筆符合終場最高對手。16 筆改派，5 隻曾打到預測對手、7 隻打到終場最高對手，含後續改派。只有 6 個後段區間採出低於前段，不能推論因果。第 1 席兩版分數在 Dry 兩次重跑之間。第 4 席 Beacon 完全沒有預測，仍比 Dry 多 44,573.5 分，反映重跑變動。暫不合併。用 `node capital-report.cjs <Pages工作樹> --beacon` 重建 32 場回放。
- **公開對手換位**　[六份回放](https://jonathanttt.github.io/screeps/v22/open/) · [記分](experiments/universal21a/league/open/boundary-score.json)。Overmind v0.5.2.1 固定發行檔。舊場地 Overmind 兩局中止，不計勝負。診斷時重現場外缺地形及建造錯誤日誌兩種中止。補牆後 16 個房間的地形不變。PoolBoundary 兩局各 T20,000，Greed 在 W4N2、W2N2 高 227.4%、166.4%，兩局分別有 7、17 次容器建造回傳 −7，受限局不混入無異常勝場。已知圖雙人賽，Greed 戰損造價 20,000、31,250，平均 CPU 18.305、16.912，P95 都為 24。不可視為 WORLD 成績。
- **NetCarry**　[選址和調車](https://jonathanttt.github.io/screeps/v22/capital/#sites) · [實際訂單核對](experiments/universal21a/league/diagnostic/site-report.cjs)。兩場對 Dividend 分別落後 21.87%、11.93%，0/2 勝。主房車費相對 Tap −100、−2,000，交貨 −51,857、+24,142。首次排程縮編前孵化已不同。原兩場在最後一個 tick 因 seat 讀取順序失敗，修正後以同一程式指紋重跑。第 3 席 T19,950 分差從 +9,402.5 變成 −65,019.5，不能用一次對戰決定是否併入。
- **取貨與借調**　[同存檔分岔](https://jonathanttt.github.io/screeps/v22/capital/#branches)。第 4 席 T8,000 起算 1,500 tick，原版第 4 座 Extension 完工在 +1,170、+1,204。建築工自己撿積貨只取得 50、200，完工更晚。Loan 借調升級工兩次均在 +701 完工，並蓋完第 5 座。兩次平均淨收入 17,727 → 15,878。只確認提速，未證明投資回本。

- 發布核對　[main 6256c5d](https://github.com/jonathanttt/screeps/commit/6256c5d9d925f3eabadedd35dcaef4df30295db2) 的診斷測試 256 項、公開對手測試 13 項通過。[Pages db1ce25](https://github.com/jonathanttt/screeps/commit/db1ce259345f54ac57e1a4640baee0fcd02d0653) 的 28 場回放通過本機桌機、360 像素和線上桌機播放檢查。

## 最新對戰結論

- [留守與孵化](https://jonathanttt.github.io/screeps/v22/capital/#branches)　Charter 第 3、4 席 T14,000 開始，兩名最高分對手均為 Dividend。兩個 Medic 首輪都未實際孵出自療騷擾兵。第 4 席 300 tick 重現 T14,183 同時記入 500 騷擾和 700 護航，實際只有 700 護航。見 [原訂單與實際出生](experiments/universal21a/league/diagnostic/medic-trace.json)。
- [單 Spawn 互斥](experiments/universal21a/league/diagnostic/spawn-slot.cjs) 只在競賽候選。Cover 第 4 席先造 700 護航，T14,202 再造 500 自療騷擾兵。Raid 兩次均在 T14,183 開孵自療騷擾兵。[首輪](experiments/universal21a/league/diagnostic/slot-results.json) 和[重跑](experiments/universal21a/league/diagnostic/slot-repeat.json) 中 Raid 的相對發展增量比 Medic 多 2,800.5、1,729，兩次都仍被拉開。第 3 席都沒孵出自療騷擾兵，反而多落後 140。不可改成固定騷擾優先。
- 這批 2 局公開重賽、2 局 NetCarry、8 局建築取貨、2 局借調、8 局留守、2 局孵化順序、4 局重跑與 3 個 300 tick 診斷已完成。指令與資料在[實驗說明](experiments/universal21a/league/diagnostic/README.md)。舊場地中止與終場觀測故障的局不可列入勝率。診斷測試 271 項、公開對手測試 16 項通過。
- **本輪調度**　[Marshal、Hunt](experiments/universal21a/league/diagnostic/marshal-results.json) 共 10 場新續跑，沿用 5 份同存檔基線，僅限兩張已知圖 T14,000 至 T15,500。第 3 席沒有搶單。第 4 席 T14,183 選 500 自療兵，Hunt 比當次 Medic 少輸 2,872，但比固定 Raid 僅多 71.5。第 7 席 T14,243 看到 4 WORK 暴露，兩版選 700 護航，交貨仍比 Cover 少。15 組都被起跑最強對手追近或拉開。僅 Cover 第 7 席保住部分原有領先。不可將目前的選礦估值設為預設。
- **觀測陷阱**　`v13eStatus.ok` 在主程式結尾才設為 true。當 tick 已重建狀態時，配送條件要核對當下 tick 與 wartime。先前 Finish 沒有一次生效。引擎精簡快照只保留部件 type，不能再用部件 hits 判斷 WORK。第一對配送對照的 WORK 作廢，保留訂單與經濟數字。
- **末段配送**　[Last 配送結果](experiments/universal21a/league/diagnostic/end-leg-results.json)　第 4 席兩次同指紋 `fdaab711f4a9` 均從 T14,001 觸發。空手比例 20.5%、33.6%，在位 14,635、10,635 WORK × tick，升級 11,587、7,039。Hunt 更正觀測後空手 38.4%，升級 8,122。兩場 Last 對 Dividend 仍被拉開 11,167.5、8,466。10 局軍事調度加 6 局配送測試結束，診斷 281 項、公開對手 16 項測試通過。WORLD 與 Steam 未更動。
- [逐人接班與實際裝卸追蹤](experiments/universal21a/league/diagnostic/README.md) 已完成兩次 Last 對照與兩次 Shift 重跑，能重現缺員，原先無逐人時序的舊局無法事後歸因。

## 下次接手

1. 先讀 [候選驗證](experiments/universal21a/v22/pressure/lab/README.md)，確認同一版的實際訂單和支出。若投資只換來閒置容量，保留 C7 對照。不得直接覆蓋 C6。
2. 在 [第二城研究](experiments/universal21a/league/settle/) 分支情境中加入反擊、補給中斷及有預約雙礦的替代收益。把升級追上與財務回本分開記。
3. 先查執行程序，避免重複啟動。[競賽目錄](experiments/universal21a/league/diagnostic/) 的 30 局分岔已齊，六項均未通過原有篩選。Long、Greed、Clear 八席賽已完成，固定對手為 Dividend、Pace、Harbor。先看三版全敗席次的收益差距。歷史樣本與盲測分開報告。Dock 實驗使用原職位 slot；另測臨時轉職者應優先讀 fSeat，不要改寫既有指紋。原始對局和引擎存檔只留執行機。
4. 每次更新保留「版本指紋、已實測、尚未證明、下一個可驗證問題」。避免把研究目錄、Steam 本機分支、編輯器選取和 WORLD 執行混為一談。
