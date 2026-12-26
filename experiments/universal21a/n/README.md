# V21.N 自主擴張與反擊

[研究總表](https://jonathanttt.github.io/screeps/research/) · [十場回放與逐局資料](https://jonathanttt.github.io/screeps/v21n/#results) · [按房間查投資與回款](https://jonathanttt.github.io/screeps/v21n/#distance)

## 試驗設計

目標是每一局的終場 G 都達到 V10 的 120%。另列同局能否擊敗 Counter+。G 採累積升級量加可用能源，再加存活單位剩餘價值、孵化中單位與完工建築造價之和的一半，初始 Spawn 除外。

在本機用 Screeps 官方引擎跑十張新 3×3 地圖，每張三方同場 20,000 tick。開跑前鎖定種子、座次輪換、出生點、地形與程式雜湊，詳見 [protocol.json](protocol.json)。每張圖保留第一個完整結果。十張圖各跑一種座次，仍有出生位置的影響。

- V21.N 自行偵察、估算各礦線回款，同時派多條線，將回款投入後續採運與預約。
- V10 沿用既有預算與預先算好的路徑。
- Counter+ 會主動回擊逼近工人的武裝單位，並追蹤對方暴露的運輸線。

## 結果

V21.N 勝 V10 四場，其中兩場領先至少 20%。勝 Counter+ 兩場，只有 680260083 同時過兩關。逐圖領先幅度平均 +3.69%，中位數 −2.81%。十場總分相較 V10 高 2.11%。詳見 [summary.json](summary.json)。

平均每局多運回主房約 101,010 能源，孵化卻多花 106,270，已包含軍費。以外採交貨扣外勤經濟單位造價，七場為正，未扣軍費。回到主房邊界與完成交貨是兩個不同事件。

相鄰外房有 17／20 筆正收益，非相鄰外房 0／15。中央房十場合計花 202,300，收回 30,108。跨房改派時，造價留在原派遣房，交貨歸當前礦線，分房決策帳也可能落後一 tick。要估算停投的實際效益，需在同圖同座次對照停投後的替代用途。

## 重現

在 `experiments/universal21a` 執行。先安裝實驗室的官方引擎依賴，在研究工作樹旁保留 `tri-base` 引擎工具與 `pages-frontier` 網站工作樹。執行引擎時另用乾淨的結果目錄，保留原始盲測資料。以下用第一張圖示範，其他圖依 protocol.json 逐筆代入座次與種子，並行需在 39000 至 41000 之間分配不同連接埠。

```sh
node --test n/*.test.cjs m/*.test.cjs m/frontier/*.test.cjs l/*.test.cjs
node n/run.cjs 0 20000 39801 649739213 N
```

收齊十場後，依序建置網站、彙總與檢查回放。瀏覽器測試使用 Edge 與 playwright-core。

```sh
node n/pages.cjs --final
node n/analysis.cjs
node n/pages-check.cjs --final
```
