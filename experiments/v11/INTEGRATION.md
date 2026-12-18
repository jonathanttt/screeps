# 分支與三人局的算力預算

## 分支快照

* [codex/economy-windows ad5e32f8](https://github.com/jonathanttt/screeps/tree/ad5e32f8a74c1bcc9fe3e558fab7a5bf337c80e7)
* [experiment/resource-competition f4dd08cb](https://github.com/jonathanttt/screeps/tree/f4dd08cbc573d77983bb93f0592af180f6fcdf2c)
* [experiment/second-colony c9e18357](https://github.com/jonathanttt/screeps/tree/c9e1835762b84f0b611cbcb46de256f83625ac90)
* [experiment/strategy-analysis a796acfc](https://github.com/jonathanttt/screeps/tree/a796acfc6d81c5baa1a67cc63aaf528fafde1791)
* [gh-pages e170a22d](https://github.com/jonathanttt/screeps/tree/e170a22d023d6b5c5b399becd02722cf5359c321)
* [main 00d07a72](https://github.com/jonathanttt/screeps/tree/00d07a724bf5fd6a713e8f843e7d8d16124f10aa)

五條程式分支 experiments 下出現在兩條以上分支的 121 個相同路徑 .js、.cjs、.mjs 檔案，逐項比較 Git blob，未見同路徑異版。gh-pages 僅列為發布分支，不要求它包含程式。此檢查不會找出不同路徑下的複製品、PowerShell 差異或介面是否相容。

| 共用路徑 | blob 前綴 | 已含分支數 |
|---|---|---:|
| v9/bench.cjs | 7f0af94 | 4 |
| v9/grid.cjs | 45a6454 | 4 |
| rival/pack.cjs | 674e1b0 | 4 |
| economy/run.cjs | c10d300 | 2 |

以 `node branch-audit.cjs trees.json` 檢查新的 Git tree 快照，輸入為分支名到路徑與 blob SHA 的 JSON 對照。退出碼 1 表示同路徑分歧，2 表示輸入有問題。缺檔另看 missing。可用 `node branch-audit.cjs --self-test` 驗證工具。

## 整合建議

1. 先對齊 V9 地圖及引擎依賴，再個別整合策略。鎖定實驗分支與 commit。Windows 啟動器只負責已支援的環境，在各分支重用 CodexCompute 的前景名額。避免以雙人啟動器執行三人配置。
2. 雙方 V11 用 pack.cjs 驗證雙人結算後產生 gzip 和 manifest。三人局使用 competition 的 tri/pack.cjs 讀取追加幀與檢查點。維持各自的格式，先把分支、程式雜湊、種子、席位、完成狀態和回放雜湊列入發布檢查，再評估共用包裝。只靠檔名相似不能互換。
3. gh-pages 按路徑更新。推送前比對最新 commit，保留既有入口與其他實驗。未更動 main，未合併實驗分支。

## 先篩選再排程

來源為 [TRIAD.md](https://github.com/jonathanttt/screeps/blob/f4dd08cb/experiments/economy/TRIAD.md) 與 [三人引擎說明](https://github.com/jonathanttt/screeps/blob/f4dd08cb/experiments/economy/tri/README.md)。從競爭分支執行 `node triad.cjs 11989`，將 JSON 透過管線送入本分支 `node screen.cjs 40`。兩支程式都不會啟動引擎。

| 設計 | 場次 | 每場假設 40 分鐘，串行 | 三路等速理想值 |
|---|---:|---:|---:|
| 西南空角、東北切換 | 2 | 1 小時 20 分 | 40 分 |
| 全部空角與觀察位置，只看避戰 | 16 | 10 小時 40 分 | 4 小時 |
| 全矩陣 | 56 | 37 小時 20 分 | 12 小時 40 分 |

先查同版本的 11989-vac6-rush-all 與 11989-vac6-focal2-avoid 是否已有驗證完賽檔，只補缺場。固定兩名對手，比東北自己的首達 RCL 5 tick、淨回運與 T50,000 升級量，另看名次。達不到 RCL 5 要保留未達標紀錄。若只有名次改善，先分析其他兩家互耗。

目前介面僅支援首對。下一步先支援第二種子核對方向，若有一致收益再考慮輪換席位。16 場方案共用四場全搶對照，12 個對比並非 12 次獨立重複。56 場要等其他策略與席位可用且研究問題需要再評估。40 分鐘是假設，受到並行、長局至 T70,000 和資源排隊影響。本次沒有啟動三人局。
