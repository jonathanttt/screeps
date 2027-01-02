# V22.A · E53N17 正式服替換候選

適用 shard3 的 E53N17。入口指紋 `22a-8c6edd9b38`，共 21 個模組。這個版本沿用 C6 的地形分析、接班、運力、戰時調度與防禦，從 C7 接入第二條外採線及按實收增存，使用 [V22 的 decide](../../director.js) 管理[礦物投資](live22.js)。保留原有 Memory.v13e 和暫停開關。四人賽的侵攻、占城及自動交易都沒有啟用。

## 遊戲裡怎麼確認

在新的獨立分支匯入 [打包器](live22-pack.cjs) 產出的 V22.A 整個資料夾。切換前保留 V18.C6。啟用後在 shard3 的 Console 執行以下唯讀指令。

```js
JSON.stringify([Game.time,Memory.v13eStatus?.tick,Memory.v13eStatus?.version,Memory.v13eStatus?.ok,Memory.v13eStatus?.remote?.target,Memory.v13eStatus?.remote?.secondary,Memory.v13eStatus?.v22,Memory.v13eStatus?.industryError])
```

連看兩次，確認 tick 跟著遊戲走，指紋吻合，ok 為 true，industryError 為空。secondary 要等偵察與評估獲利後才會出現。若要回退，切回 V18.C6，核對 `18c-ff6d97df50`。已放下的工地、孵化與戰損會保留，舊版不會接手礦物工作。勿清空 Memory。

## AI 如何花錢

1. 先讓主房、補員、防務與外採完成派單。安全時從主線外找一條有利可圖且沒有阻擋的近線，並按副線已實收扣除試採孵化費後的一半提高儲備目標，最多加 1,600。未指定北、南方向。
2. 每 250 tick 留一筆歷史，最多四筆。net 估算每 tick 的主房採出加外礦交貨，扣實際新孵化。未扣升級、建設與其他損耗。以遊戲事件辨別能源來源，礦物另列。這個投資開關只管新增工業支出。
3. 自有房 RCL 6、有 Storage、主房兩礦有人、無警報或補塔與運力預留、庫存達緩衝額、至少觀測 250 tick，且外運每 tick 至少 2、net 至少 12、編排器批准投資，才考慮礦物。平時容量 700 的緩衝額是 4,000。只在滿能又沒有其他工地時安排 Extractor。建築工還需主房有餘裕才取能，工期可能很長。
4. 採礦器完成後，用最後的孵化空檔派一隻 600 能源的採礦工，將礦物運回 Storage。預設庫存目標 300，有三座可用 Lab 和相容原料時為 1,500。products 只列可合成品，不下反應單。沒有自動興建 Lab、Terminal、交易、強化或派兵搶鄰房。
5. industry 顯示 no-access（未解鎖或缺設備）、defense（防務優先）、bank（暫存）、plan、build、mine、quota 或 depleted。暫停投資時不會拆除工地。

## 本機驗證

[逐段結果、孵化帳與程式指紋](live22-results.json)。@screeps/engine 4.4.3，本機 20 CPU，每組 4,800 tick。以公開 T85,258,744 主房及北房物件重建，保留單位位置、體型、壽命與庫存。用既有地形與推定角色重建 Memory，固定西側不可開採、南房中立，封住外側出口。安全期內主房的入侵者用靜止敵方單位近似。主房氧礦取自另一次公開查詢。這是比較策略的控制實驗，無法預測 WORLD 未來每一 tick。

| 策略 | 北線實交 | 南線實交 | 孵化費 | 主房採出＋外運－孵化 | 升級 | 期末庫存 | 平均 CPU |
|---|---:|---:|---:|---:|---:|---:|---:|
| C6 | 31,975 | 0 | 34,900 | 92,205 | 84,075 | 3,037 | 6.00 |
| C7 | 30,867 | 14,765 | 42,350 | 98,602 | 87,756 | 4,468 | 7.02 |
| V22.A | 31,080 | 14,590 | 42,050 | 98,830 | 87,353 | 4,680 | 6.98 |

V22.A 在 T353 收到南線第一批交貨，T802 累計回款首次抵當時試採孵化費。北線少交 895，升級比 C7 少 403，期末庫存比 C7 多 212。收益主要來自雙線。三者該局戰損均為零。V22.A CPU 的 p95 為 8，最高 47。單場數字不保證不同出生點、伺服器負載或長期收益。

- 從零開工，T1,475 放下工地，T4,800 建到 1,000 / 5,000，入庫 0 氧。另設庫存 8,000 且已有採礦器的對照，T1,147 下採礦單，T1,454 首次交貨，T1,800 已入庫 200 氧。
- 工地交接對照從 4,900 / 5,000 及庫存 8,000 開始。建築工完成最後 100，T1,347 下採礦單，T1,646 首次交貨，T2,400 入庫 302 氧後停止採集。目標按批次判斷，可能超過 300 少量。
- 舊圖封鎖與入侵對照另跑 900 tick，沿用舊圖的 150 CPU。C6 戰死 3 隻，丟掉雙塔。V22.A 戰死 2 隻、雙塔各剩 250 能，期末庫存 2,506，低於 C6 的 2,841。兩者均未在時限內恢復外採交貨。防禦程式相同，不能從這一局推論必勝。

## 重建

在已安裝專案實驗依賴的本目錄執行。打包會比對入庫結果與程式指紋，輸出至 scratch/22a-8c6edd9b38/V22.A/。沒有上傳、同步或啟用動作。

```sh
node --test live22.test.cjs c7.test.cjs c8.test.cjs outpost.test.cjs
node live22-pack.cjs
```

若需重做測量，在乾淨的 scratch 目錄執行以下指令。各版本與情境使用不同連接埠。既有經濟局輸出會被沿用。重測可能因引擎次序與 CPU 環境而出現差異。公開快照已隨專案提供。

```sh
node --no-node-snapshot current-run.cjs c6 ore
node --no-node-snapshot current-run.cjs c7 ore
node --no-node-snapshot current-run.cjs live22 ore
node --no-node-snapshot current-run.cjs live22 ready
node --no-node-snapshot current-run.cjs live22 finish
node --no-node-snapshot live22-siege.cjs c6
node --no-node-snapshot live22-siege.cjs live22
node live22-pack.cjs report
```
