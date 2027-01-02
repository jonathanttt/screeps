# 南線擴張前的唯讀查價

shard3 在 T85,248,734 的公開快照顯示，帳號的 GCL 累積點數為 4,955,732，換算為 GCL 2，距下級還需 322,300 點。所有 shard 合計只持有 E53N17，GCL 可再支援一房。E53N17 已達 RCL 6，氧礦有 49,360，尚無 Extractor、Lab 或 Terminal。E53N16 當時無主、無預約，兩座能源礦之外還有 L 25,240，位於 (7,2)。名額不代表可立刻進入、占領或開採，仍要確認通道、競爭和建設成本。

快照取自 [帳號公開資料](https://screeps.com/api/user/find?username=jonathanttt)、同一帳號的 `/api/user/rooms`、[主房](https://screeps.com/api/game/room-objects?shard=shard3&room=E53N17)與[南房](https://screeps.com/api/game/room-objects?shard=shard3&room=E53N16)。連結會顯示當前資料。[官方引擎換算](https://github.com/screeps/engine/blob/master/src/game/game.js#L117-L118)使用 [GCL 常數](https://docs.screeps.com/api/#Constants)。持有一房需要一級 GCL，[Reserve 可讓能源礦恢復滿容量](https://docs.screeps.com/control.html)。

## 只看報價

公開市場查詢回傳 HTTP 401，未取得正式服價格。在本目錄執行下列 PowerShell 可複製 [market.js](market.js) 為一行，貼到 WORLD 的 shard3 Console 執行一次。這段程式只讀取遊戲資料，消耗該 tick 的查詢與計算 CPU，不下單、不改 Memory，也不部署 AI。

```powershell
(Get-Content -LiteralPath .\market.js -Encoding utf8) -join ' ' | Set-Clipboard
```

尾端的 `('E53N17',10,0)` 依序是交易出發房、每種方案要強化的部件數、其他 shard 持有的房間總數。後者來自這次快照，若有新房須調整。Console 的 Game.rooms 只能統計本 shard，`freeIfOtherCountCorrect` 假設填入的其他房數正確。

- `amount` 預設每種各查 300 單位，分別試算 10 個 HEAL 用 LO 或 10 個 WORK 用升級藥。每個部件需 30 單位藥和 20 能源，整批 200 能源另計。[資源與強化規則](https://docs.screeps.com/resources.html)
- `market.GH`、`market.GH2O`、`market.XGH2O` 以相同數量和運費口徑分別報價。三種藥強化 WORK 的升級倍率依序為 1.5、1.8、2。實際效益還取決於供糧與可工作時間。這三欄供升級方案比較，不參與治療方案的選擇。[官方強化常數](https://docs.screeps.com/api/#Constants)
- `market` 可直接當作 [planner.js](planner.js) 的同名輸入。L 與 LO 分別取一張能全額供貨的賣單，依購買金額與運費合計排序。若部件數改變應重查。`price` 是單價，`credits` 在訂單內為整批金額，`fee` 是整批運費能源。`market.credits` 是可用帳戶餘額，分享輸出時可自行遮蔽。
- `energy` 以買 1,000 單位後，扣掉運費剩餘最多能源／信用點的賣單作為估價基準。買能源也得先有運費。`energyPerCredit` 只是機會成本估計，缺少基準時為 null，其他報價按信用點排序，規劃器會拒絕缺乏匯率的方案。
- `buyO` 和 `sellO` 分別估算買入與賣出氧礦。查詢排除自家訂單、不足量和當下無連線的房間，忽略拆單。即使本房尚無 Terminal 仍可查行情。[訂單篩選](https://docs.screeps.com/api/#Game.market.getAllOrders)與[運費試算](https://docs.screeps.com/api/#Game.market.calcTransactionCost)
- 報價為 null 表示無符合條件的單。可見報價不保證能成交，真正交易仍需有效終端、冷卻完畢、足夠運費、庫存、空間、信用點，且訂單和連線仍然有效。這次尚未在登入狀態執行 Console。

本機執行 `node --test market.test.cjs` 驗證單行貼上、數量與運費、連線、價格缺失和 shard 防呆。測試使用合成訂單。
