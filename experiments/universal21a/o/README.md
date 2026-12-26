# V21.O 同圖三方對照

[研究總表](https://jonathanttt.github.io/screeps/research/) · [同圖比較](https://jonathanttt.github.io/screeps/v21o/#compare) · [停損與轉投](https://jonathanttt.github.io/screeps/v21o/#capital) · [重跑波動](https://jonathanttt.github.io/screeps/v21o/#repeat)

## 事先設定

沿用 V21.N 的十張 3×3 地圖，每張三方同場 20,000 tick。每局都要求我方經濟總分至少是 V10 的 1.2 倍，且高於 Counter+。總分採累積升級點加手上能源，再加存活單位剩餘價值、孵化中單位和完工建築價值總和的一半，排除初始 Spawn。官方引擎 4.4.3 在本機執行，計分由實驗室定義。主房有安全模式，這輪只測外房競爭。

[protocol.json](protocol.json) 凍結於開跑前。與 N 對比地形、座次、Spawn、兩位對手程式雜湊，只有我方更換策略。V10 沿用預先計算的路線，O 和 Counter+ 依可見情報決定派工。這是同圖複測，每版每圖保留首個完整終局。對手實際行為會受我方影響。

## 原因與取捨

- [econ/price.js](econ/price.js) 依運輸週期給新投資 430～800 tick 的寬限。花滿 600 尚未回款，或花滿 1,000 回款不到 40% 就停投，滿千 tick 後提高到 75%。重複失敗延長等待，晚到貨款回本可提前重開。
- [econ/run.js](econ/run.js) 依實際回款、距離與威脅重排標案。已付車隊仍能交貨。轉投只記最新停損尚有效期間，第一筆完成確認的其他房間外勤經濟新訂單。這個數字不能直接當作節省金額。
- [home.cjs](home.cjs) 移植 Counter+ 的增車回本檢查和優先取貨，考慮主房人手與在途車。中立礦先派最多 3 WORK，預約充足才派 5 WORK。第四護航只保護已受威脅的人員。
- [audit.cjs](audit.cjs) 與共用檢查逐幀核對戰鬥、訂單、物流和計分。原有資料結構保留 n 前綴代表當局我方。

## 終場

| 指標 | N | O |
|---|---:|---:|
| 勝 V10 | 4 | 8 |
| 領先 V10 至少 20% | 2 | 2 |
| 勝 Counter+ | 2 | 3 |
| 同時達標 | 1 | 1 |
| 平均經濟總分 | 219,231 | 233,722 |
| 每場平均外礦回款扣外勤經濟孵化費 | 18,818 | 32,336 |

十局共 155 次停損，記錄到 130 筆轉投，合計 57,300 能源。O 在七張圖提高我方總分，合計增加 6.61%。中央房十場合計虧損從 172,192 降至 42,762。分房帳將造價算在起派房，改派後的交貨算在交貨線，未扣軍費。不可單獨歸因於停損。

預約評估要求現有工作部件超過 3，且運力高於中立礦產量。14,924 筆礦線取樣只有 46 筆同時符合，十局預約兵支出為零。後續可單獨測試將預約兵、升級礦工和增車合併估算的投資案。

第一批因執行環境中斷停在 T9,000～9,500，十局均從頭重跑。[restart.json](restart.json) 留下兩批在 T9,000 的紀錄，平均升級投入差為 −2,094，平均絕對差 7,088.8。不能從單場微幅勝負推論穩定提升。

## 重現

依 [N 的環境說明](../n/README.md) 準備引擎與 Pages 工作樹，保留已發布的 v21n 資料。從 experiments/universal21a 執行，既有結果和已上鎖場次會跳過。若要獨立重跑，另用乾淨的研究工作樹。網站封裝核對此次完整對局與 restart.json，另次重跑的中途統計可能不同。

```sh
node --test o/*.test.cjs n/*.test.cjs m/*.test.cjs m/frontier/*.test.cjs l/*.test.cjs
node o/arena.cjs 10 40780
node o/pages.cjs --final
node o/analysis.cjs
node o/pages-check.cjs --final
```

[summary.json](summary.json) 包含逐階段與分區統計，公開回放另附每局 CSV 和壓縮檔校驗碼。
