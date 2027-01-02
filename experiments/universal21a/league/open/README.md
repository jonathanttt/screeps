# 公開對手接入測試

這批資料用於驗證接入、計分與換位。TooAngel 由[作者的私服說明](https://github.com/TooAngel/screeps/blob/425189d6601ad6ccc048eb9b1229b10634b0bd58/doc/Bot.md)指定的 src 直接載入。從固定 Git 物件讀取 89 份 JS，核對檔案內容，只讓遊戲引擎執行模組。沒有執行安裝腳本、連接玩家帳號或把作者程式併入自家選手。原始碼存放於忽略的 scratch 目錄。

## 單人確認

[1,000 tick 的觀測結果](calibration.json) 使用本機 Screeps 引擎 4.4.3、CPU 額度 300。場景來自已知地圖 654740313，W2N2。每房放置一個氧礦和一個 terminalNode。第一次缺少 terminalNode 導致房間結算出錯，該次結果作廢。測試會檢查處理器錯誤、遊戲主控台錯誤和 CPU 取樣。正式服 CPU 額度與此不同。

原版在 T1 開孵、T28 採出、T70 升級、T388 首次轉交。累計採出 4,618，孵化 8 隻，升級 200，尚未出房。CPU 中位數 2、第 95 百分位 4。單人相容性通過只代表這些基本行為成功。

## 雙人校準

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
