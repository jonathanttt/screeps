# 歷代導覽

[哪些舊研究已使用、漏接或值得沿用](audit/) · [查打包後的派單順序](audit/probe.cjs)

[返回首頁](../) · [研究總表](https://jonathanttt.github.io/screeps/research/) · [宏觀復盤](README.md)

**第二城與公開對手**　[南房開城回放](https://jonathanttt.github.io/screeps/v22/industry/#town) · [占領與建設測試](../experiments/universal21a/league/settle/) · [TooAngel 換位校準](../experiments/universal21a/league/open/) · [容量分段診斷](../experiments/universal21a/league/diagnostic/capacity-results.json)

**RCL 6 礦物與第二城**　[互動筆記](https://jonathanttt.github.io/screeps/v22/industry/) · [引擎測試和重算](../experiments/universal21a/league/industry/)。比較 25 房設備、升級與護航強化、南方雙礦路線。包含兩種升級工體型和唯讀查價。

**哪些研究有用**　[策略與交接紀錄](../Memory.md) · [第二城換代](https://jonathanttt.github.io/screeps/v22/industry/#endurance) · [公開對手換位](https://jonathanttt.github.io/screeps/v22/industry/#guest) · [八席同條件重算](../experiments/universal21a/league/diagnostic/transfer-results.json)

**V22 擴建與領土**　[Guard、Tempo 同起點回放](https://jonathanttt.github.io/screeps/v22/capital/) · [結算與分差](../experiments/universal21a/league/diagnostic/capital-results.json) · [Charter 雙礦共用預約估算](../experiments/universal21a/league/diagnostic/charter-policy.js)。

**V22 弱勢開局**　[四人賽分段收支](https://jonathanttt.github.io/screeps/v22/rivalry/#guard) · [提早解鎖治療兵](https://jonathanttt.github.io/screeps/v22/rivalry/#unlock) · [安全模式結束後的攻防](https://jonathanttt.github.io/screeps/v22/rivalry/#after) · [Tempo 建築順序](../experiments/universal21a/league/diagnostic/tempo-policy.js)。前四個起點取自歷史全敗席次。

**V22 經營決策**　[軍費限制的兩場對照](https://jonathanttt.github.io/screeps/v22/rivalry/#margin) · [外礦復產的 115 筆紀錄](https://jonathanttt.github.io/screeps/v22/rivalry/#reinvest) · [轉投實績](https://jonathanttt.github.io/screeps/v22/rivalry/#pivot) · [護航兵種](https://jonathanttt.github.io/screeps/v22/rivalry/#escort) · [重跑與後續候選](../experiments/universal21a/league/diagnostic/README.md)。Margin 和 Pivot 各兩場均敗，暫不合併。

**V22 長局競賽**　[Long、Greed、Clear 共 24 場回放](https://jonathanttt.github.io/screeps/v22/diagnostic/#long/3) · [完整配對](../experiments/universal21a/league/diagnostic/greed-results.json) · [同席換位與收支拆解](https://jonathanttt.github.io/screeps/v22/conversion/#rotation)。Greed 平均發展分 +2.57%，Long、Greed 同為 3/8 第一、1/8 領先兩成。[Clear](../experiments/universal21a/league/diagnostic/clear-results.json) 3/8 第一、0/8 領先兩成。四個起點三版都沒贏。

**V22 主房供糧**　[控制器周圍與攻擊時間軸](https://jonathanttt.github.io/screeps/v22/conversion/) · [兩場各 12,000 tick 的診斷](../experiments/universal21a/league/diagnostic/conversion-results.json)。同圖兩個起點的主房採出只差 294，升級差 16,774。30 局分岔已結算。另見[退役礦工堵住入口的地形與實測](https://jonathanttt.github.io/screeps/v22/conversion/#gate)，兩席中一席淨收入增加 39.8%，另一席持平。這是同存檔 1,500 tick 的局部改善。

## 先按用途找

[四人長局 · 八個起點的收支與回放](https://jonathanttt.github.io/screeps/v22/diagnostic/#long/7) · [主房物流短測](../experiments/universal21a/league/diagnostic/README.md) · [外部對手 TooAngel 相容性測試](../experiments/universal21a/league/open/README.md)

| 用途 | 位置 |
|---|---|
| 版本比較與公開資料 | [research](./) 存分析程式、指標與逐局 CSV。 |
| 實驗與策略 | [experiments](../experiments/) 保存官方引擎實驗、策略程式和測試。 |
| 遊戲內程式 | [V13 通用版](../experiments/universal/)、[V18.B 防守](../experiments/universalb/)、[V18.C 戰時調度](../experiments/universalc/) 各有獨立說明。 |
| 舊版原始碼與首頁 | [legacy](../legacy/) 保存 V1 與舊版索引。[HISTORY](../HISTORY.md) 記錄早期實驗。 |
| 網頁 | [docs](../docs/) 保存早期網站與測試資源。[gh-pages](https://github.com/jonathanttt/screeps/tree/gh-pages) 提供目前的網站和大型壓縮回放。 |

## 四人擴張實驗

[RCL 6 雙線試採 · 自行偵察](https://jonathanttt.github.io/screeps/v22/diagnostic/#outpost/cold) · [西線遇襲](https://jonathanttt.github.io/screeps/v22/diagnostic/#outpost/contact) · [實驗設計及逐局結果](../experiments/universal21a/v22/pressure/lab/README.md)

本機 RCL 6 歷史場景測了五版、四種情況，共 20 局。雙線加儲備的 Surplus 在四種情境下，相對 C6 的扣孵化餘額多 669～4,469，結束時倉庫多 294～1,353。自行偵察時 T87 看見西線，T273 首次交貨。西線遇襲仍有戰損。每組只跑一次、1,800 tick，不計入四人聯賽，也未部署到 WORLD。

[Advance · 攔截、補車和同程式重測](https://jonathanttt.github.io/screeps/v22/diagnostic/#pursuit/1) · [雙勝起點](https://jonathanttt.github.io/screeps/v22/diagnostic/#pursuit/5) · [兩輪失守的 W3N3](https://jonathanttt.github.io/screeps/v22/diagnostic/#pursuit/4) · [分析資料](../experiments/universal21a/league/diagnostic/pursuit-results.json)

**中立房攔截可以放大優勢，三個舊弱點仍未穩定翻盤。** 兩圖四席各 4,000 tick，40 場新對局。Advance 首輪贏 4/8，原樣重測贏 3/8。兩次都贏的三席，剛好也是原版贏的三席。其中 W4N2 和 W1N1 兩次都領先最強對手 20% 以上。W4N4 首輪贏 4.27%，重測輸 14.98%。首輪我方平均少 681 分，同場最高對手平均少 3,716 分。保留長局驗證資格，尚未證明能穩定取代 Anchor。

[Reach · 外礦開局與收支](https://jonathanttt.github.io/screeps/v22/diagnostic/#reach/6) · [領先 20.95% 的 W2N2](https://jonathanttt.github.io/screeps/v22/diagnostic/#reach/2) · [落後 30.61% 的另一張 W2N2](https://jonathanttt.github.io/screeps/v22/diagnostic/#reach/7) · [逐局資料](../experiments/universal21a/league/diagnostic/reach-results.json)

兩張舊圖各輪四席，保留 Dividend、Pace、Harbor。以 Anchor 的前 4,000 tick 為基準，另跑 24 場。提前派工搭配快速礦工，首次確認卸貨平均早 112.5 tick，外礦多採 20.35%，淨收入只多 0.34%。發展分多 1.70%，同場第一仍是 3/8。只提前派工的 Launch 反而八場全敗。

**保留 Anchor。** 即使看完賽果再挑開局，四版合計也只在 5/8 個起點有勝局。三個起點全敗，只有一個起點曾領先兩成。下一個問題是首車之後能否維持卸貨，尤其是快速礦工失去攜帶能力時，車隊能否在落地耗損和對手介入前接走能源。

[Watch 與 Volley · 受襲後該守哪條線？](https://jonathanttt.github.io/screeps/v22/diagnostic/#patrol/6) · [W3N3 收支拆解](https://jonathanttt.github.io/screeps/v22/diagnostic/#patrol/3) · [48 局同場勝負](../experiments/universal21a/league/diagnostic/watch-field.json)

**六份受傷存檔，四版各重跑兩次，每局 1,000 tick。** Watch 改派守軍，對照 Anchor 外礦交回多 9.1%、戰損造價少 18.3%、淨收入少 0.6%。Volley 改射手操作，淨收入多 0.2%。兩組均未通過短測。跟同場另外三家比淨收入，48 局沒有一局領先 20%。下一步查受襲前的外礦差距。

[Anchor · 受傷後該不該補人](https://jonathanttt.github.io/screeps/v22/diagnostic/#anchor) · [W4N4 固定席位比較](https://jonathanttt.github.io/screeps/v22/diagnostic/#anchor/268756969/W4N4) · [T900 礦口回放](https://jonathanttt.github.io/screeps/v22/four/#268756969/2/900/1/3)

**保留 Harbor 作為對照。** Anchor 清掉零 WORK 佔班，加入補人優先權和爭礦預約。兩張新圖各跑四席到 20,000 tick，發展分相對當圖最強對手為 +2.25% 和 −8.39%。第二張的 W4N4 比 Harbor 少交回 104,547，因此另在同一張圖固定三個對手，拆開測試讓位、暫停及礦工身體順序。這八場短測只用於診斷，未計入新圖成績。

[Muster · 受損礦工讓位](https://jonathanttt.github.io/screeps/v22/diagnostic/#muster) · [補人有效](https://jonathanttt.github.io/screeps/v22/diagnostic/#muster/source2-1) · [補人後仍零採出](https://jonathanttt.github.io/screeps/v22/diagnostic/#muster/source5-0)

15 份存檔中有 7 份出現 WORK 全毀的外礦工。28 場短測把失能礦工占用排班的時間降到零，全隊外礦交回平均增加 13.10%，淨收入增加 4.62%。七份存檔只有四份淨收入增加，去掉最大贏家後平均多 13 能源。下一步要判斷失守的礦線何時值得重新投入。

[Control · 搶預約、調兵、兩者合用](https://jonathanttt.github.io/screeps/v22/diagnostic/#control) · [W2N1 壓低對手產量](https://jonathanttt.github.io/screeps/v22/diagnostic/#control/source4-0) · [W3N4 替換舊訂單](https://jonathanttt.github.io/screeps/v22/diagnostic/#control/source7-0)

兩張圖、七個起點、15 份中場存檔，各跑五組共 75 場。單獨搶預約平均淨收入多 625，單獨調兵多 102，合用多 454。三組都未超過原版重跑差 1,245，保留研究版。[看實驗設計與統計範圍](../experiments/universal21a/league/diagnostic/README.md)

[Pace · 看運力缺口決定車身大小](https://jonathanttt.github.io/screeps/v22/diagnostic/#pace) · [W3N3 補不上](https://jonathanttt.github.io/screeps/v22/four/#796111759/2/10000/9/3) · [W4N4 從另一線追回](https://jonathanttt.github.io/screeps/v22/four/#796111759/3/10000/1/3)

兩張新圖各輪四席，每場 20,000 tick。Pace 末段淨收入平均 18.65，在四家中最高，發展分比 Dividend 低 2.20%。分圖對最強對手為 −7.29% 和 +0.43%，未達全面領先 20% 的目標。查十張舊圖，主力外礦減產至少一半的 17 席裡，有 9 席從其他房間補回，8 席連交貨都減少。研究頁可逐席跳到中場查證。[實驗設計與明細](../experiments/universal21a/league/diagnostic/README.md#pace先確認外礦缺運力再縮小車身)

[同局分岔 · 等大車或先買小車](https://jonathanttt.github.io/screeps/v22/diagnostic/#fork) · [同起點多賺的一次](https://jonathanttt.github.io/screeps/v22/diagnostic/#fork/source1-0) · [同起點少賺的一次](https://jonathanttt.github.io/screeps/v22/diagnostic/#fork/source1-2)

15 份存檔各跑 4 次，14 組下單前相符。留錢最多 24 tick 只改變 3 組排程。縮小車身平均多升 1,162 點，但淨收入只贏 5 組，中位差 −344。兩案都沒有通過短測。保留同局重跑工具，後續依已驗證的產量、回款與車隊缺口評估訂單。

[Harbor 分線接班](https://jonathanttt.github.io/screeps/v22/diagnostic/#harbor) · [第二圖 W3N3 首次出車前](https://jonathanttt.github.io/screeps/v22/four/#harbor-908723415/3/11214/-1/3) · [方法與結果](../experiments/universal21a/league/diagnostic/README.md#harbor-一條路告警時其他礦線值得提前接班嗎)

沿用兩張圖八個起點，只在其他路線告警時讓可見、安全、有回款的礦線繼續競標接班車。第一圖無新增成交，第二圖 12 輛新車花 5,800、交回 16,039。Harbor 首圖落後 13.57%，次圖領先 6.20%，八席在新規則報價前已有經濟差異。研究頁新增重跑時間軸和分線收支。保留研究版，未部署正式服。

[Succession 外礦接班](https://jonathanttt.github.io/screeps/v22/diagnostic/#succession) · [20 輛到期，只補進 4 輛](https://jonathanttt.github.io/screeps/v22/four/#782066579/2/14900/-1/3) · [實驗條件與完整對照](../experiments/universal21a/league/diagnostic/README.md#succession-提早買車能否守住外礦)

兩張新圖八場，Succession 單局第一 4 次，同起點發展贏 Lifeline 3 席。末段淨收入從 16.27 升至 16.98，但發展均分低 2.57%，每局外礦交回扣掉購車費仍少 14,102。八段最嚴重減車期共有 152 輛到期，四段完全沒報價。保留 Lifeline 作發展對照，Eight 作收入對照。正式服維持原策略。

[Landing 跨房回放與收支](https://jonathanttt.github.io/screeps/v22/diagnostic/#landing) · [外礦車從 22 輛降到 1 輛的片段](https://jonathanttt.github.io/screeps/v22/four/#159207163/3/14050/-1/3)

兩張新圖八場，Landing 把載貨折返占比從 14.25% 降至 6.68%，每場外礦交回扣除車費後卻少 7,918，發展均分低 0.76%。Lifeline 保持本輪發展均分第一。兩輪逐席的車隊縮減、孵化費與交貨前後差異列在換位複驗頁。

[Lifeline 四人賽](https://jonathanttt.github.io/screeps/v22/diagnostic/#lifeline) · [開局與後段分差](../experiments/universal21a/league/diagnostic/lifeline-opening.json)

Lifeline 拿下八局中的四局，發展均分 342,950，領先 Eight 3.0%。第二張圖仍輸 Eight，兩張圖戰損都高於 C。新規則確認直接交貨 289,270 能源，沒有啟動緊急補員。

[主房復產與供糧](https://jonathanttt.github.io/screeps/v22/diagnostic/#relief) · [配對結果與限制](../experiments/universal21a/league/diagnostic/#重跑時沒再停升算修好了嗎)

八場重跑都未觸發復產。另做 16 場 600 tick 缺人壓測，優先送糧讓正常排程的累積升級由 529 增至 655，持續軍單下由 0 增至 400。這是合成情境，尚未驗證長局勝率。

[分批擴建八局](https://jonathanttt.github.io/screeps/v22/diagnostic/#dividend) · [主房停升案例](https://jonathanttt.github.io/screeps/v22/four/#721767551/3/7800/-1/1)

Dividend 發展均分領先 Corsair 3.4%，Eight 末段淨收入最高。八場只有 Corsair 造出超過 700 的單位，17 筆全是戰鬥兵。沒有策略在兩張新圖都達標。

[跨組複賽](https://jonathanttt.github.io/screeps/v22/diagnostic/#masters) · [分線支援對戰 E、C](https://jonathanttt.github.io/screeps/v22/diagnostic/#wing) · [外礦牽制](https://jonathanttt.github.io/screeps/v22/diagnostic/#picket) · [偵察與投資排序](https://jonathanttt.github.io/screeps/v22/diagnostic/#atlas) · [護航與擴產複驗](https://jonathanttt.github.io/screeps/v22/diagnostic/#rematch) · [出生點與外礦](https://jonathanttt.github.io/screeps/v22/diagnostic/#seats) · [護航八局](https://jonathanttt.github.io/screeps/v22/diagnostic/#captain) · [預約接班與擴產](https://jonathanttt.github.io/screeps/v22/diagnostic/#coverage) · [戰時經濟對照](../experiments/universal21a/league/diagnostic/) · [網頁筆記](https://jonathanttt.github.io/screeps/v22/diagnostic/) · [四人回放](https://jonathanttt.github.io/screeps/v22/four/#320867821/1/15000/0/0)

三張圖五組短測後，Rally 與 Limit 在兩張新圖輪換四席，對手為 B 與 C。Rally 每圖的平均發展分都第一，領先第二名 9.0% 和 4.8%。後續分開驗證開局建造、預約礦加車和升級預算。

## 研究路線

| 問題 | 版本與材料 |
|---|---|
| 分礦與開局速度 | [最初程式](../legacy/v1/) · [V3](../experiments/v3/) · [V4](../experiments/v4/) · [V5](../experiments/v5/) · [V6](../experiments/v6/) |
| 跨房、地形、競速 | [V7](../experiments/v7/) · [V8](../experiments/v8/) · [V9](../experiments/v9/) · [V10](../experiments/v10/) |
| 物流與成長 | [V11](../experiments/v11/) · [V12](../experiments/v12/) · [V13](../experiments/v13/) · [V14](https://jonathanttt.github.io/screeps/v14/) |
| 復產、領土、戰時經濟 | [V15](https://jonathanttt.github.io/screeps/v15/) · [V16](https://jonathanttt.github.io/screeps/v16/) · [V17](https://jonathanttt.github.io/screeps/v17/) · [V18](https://jonathanttt.github.io/screeps/v18/) · [V18.C](https://jonathanttt.github.io/screeps/v18c/) |
| 後期投資與升級 | [V19](https://jonathanttt.github.io/screeps/v19/) · [V19B](https://jonathanttt.github.io/screeps/v19b/) · [後續實驗索引](https://jonathanttt.github.io/screeps/research/) |
| 戰略編排、偵察、搶礦、物流 | [21.A](../experiments/universal21a/) · [B](../experiments/universal21a/b/) · [C](../experiments/universal21a/c/) · [D](../experiments/universal21a/d/) · [E](../experiments/universal21a/e/) |
| 預算、計分與時機 | [F](../experiments/universal21a/f/) · [G](../experiments/universal21a/g/) · [H](../experiments/universal21a/h/) |
| 進攻、護航、接班與換位 | [I](../experiments/universal21a/i/) · [J](../experiments/universal21a/j/) · [K](../experiments/universal21a/k/) · [L](../experiments/universal21a/l/) · [M](../experiments/universal21a/m/) |
| 自主擴張、停損與組合投資 | [N](../experiments/universal21a/n/) · [O](../experiments/universal21a/o/) · [P](../experiments/universal21a/p/) |
| 遺傳搜尋 | [侵略與升級預算](../experiments/universal21a/league/evolve/) · [第一代同起點回放](https://jonathanttt.github.io/screeps/v22/four/#294242402/2/7500/0/1) · [兩圖盲測規則](../experiments/universal21a/league/evolve/holdout-draw.json) |
| 16 房四人爭礦 | [換位與衛冕規則](../experiments/universal21a/league/four/) · [四人回放](https://jonathanttt.github.io/screeps/v22/four/) |
| 換位競賽與逐兵操作 | [四進一選拔](../experiments/universal21a/league/) · [雙局同步回放](https://jonathanttt.github.io/screeps/v22/league/) · [公開對手研究](../experiments/universal21a/league/opponents.md) |
| 長局經營與資源配置 | [V22 編排器](../experiments/universal21a/v22/) · [六面向比較與回放](https://jonathanttt.github.io/screeps/v22/) · [大車報價、CPU 與守塔壓測](https://jonathanttt.github.io/screeps/v22/diagnostic/#cpu) · [V22 守塔七組對照](https://jonathanttt.github.io/screeps/v22/diagnostic/#guard) · [北線折返與逐兵撤退](https://jonathanttt.github.io/screeps/v22/diagnostic/#gate) · [Rally 補塔對照](https://jonathanttt.github.io/screeps/v22/micro/?trial=early&guard=Rally4&vs=Yield4#HOME/150/MICRO/) · [派車門檻](https://jonathanttt.github.io/screeps/v22/diagnostic/#dispatch) · [突襲與備彈](https://jonathanttt.github.io/screeps/v22/diagnostic/#blind) · [四人交叉實驗](https://jonathanttt.github.io/screeps/v22/diagnostic/#joint) |

舊實驗分支保留當時環境。V21.A～P 的[完整研究快照](https://github.com/jonathanttt/screeps/tree/research/v21-complete/experiments/universal21a) 以 V18.C 為基底，已納入該系列的共用地圖與引擎工具。原始日誌、資料庫與玩家憑證不進版控。

## 本機重現

### 只看經濟差距

有網路時從根目錄跑 `node research/compare.cjs`。離線時，可先從根目錄簽出已發布的 Pages 到同層目錄，再讀取本機回放。

```sh
git worktree add --detach ../pages-frontier origin/gh-pages
node research/compare.cjs ../pages-frontier
```

### 重跑 V21.P 十局

使用 Node.js 22 和 npm。官方引擎含原生依賴，參考[環境說明](../experiments/v10/ENVIRONMENT.md)。先從根目錄安裝依賴，再進入實驗目錄。

```sh
cd experiments
npm ci
cd universal21a
node --test p/*.test.cjs p/econ/*.test.cjs o/*.test.cjs n/*.test.cjs m/*.test.cjs m/frontier/*.test.cjs l/*.test.cjs
node p/arena.cjs 2 40710
```

第一個數字是並行場數，第二個是起始埠。用另一個終端機在相同位置執行 `node p/progress.cjs` 查看進度。完整回放寫入已忽略的 p/results。已結束或上鎖的局會略過，重新實驗請使用乾淨工作樹。

若要重建網站，請備妥上方的 pages-frontier 工作樹，再按 [P 的建置說明](../experiments/universal21a/p/) 操作。`--final` 會更新該工作樹的首頁、研究總表和 P 頁面，不會自動推送。介面測試需本機 Edge 和 playwright-core，可在 experiments 目錄另行安裝或設定 PLAYWRIGHT_CORE。早期版本部分測試仍需原始實驗資料，請按各版 README 使用。
