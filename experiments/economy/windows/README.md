# 11989 經濟模擬的 Windows 加速工具

先依上層 README 準備 experiments 的 Node.js 22.16、相依套件及原生模組。從 experiments 執行以下指令即可用 Node 獨立啟動。每次在目前目錄產生獨立資料夾，建議在暫存目錄用絕對路徑執行，避免提交產生的資料。

```powershell
node economy/windows/fast-economy.cjs . check 11989-avoid 180
node economy/windows/fast-economy.cjs . fast 11989-avoid 180
```

有本機 CodexCompute 排程器時，也可使用 `& .\economy\windows\Start-Economy.ps1 -Mode check -Strategy avoid -Ticks 180`。安裝版與獨立 Node 版使用相同的模擬核心。既有雙工作目錄佈局可用 -WorkRoot 指定根目錄。

從 runner.cjs 建立受版本指紋保護的測試程式。fast 合併每步的房間事件及計分欄位查詢，Windows 上使用獨立具名管道。check 額外用完整查詢核對。baseline 保留原始查詢，tcp 只合併查詢。後兩者使用本機 TCP，請分開執行。

replay_pairs.py 使用 NumPy 與 NVIDIA CUDA 驅動，僅供已保存的回放分析。用 --check 核對 CPU 參考值。候選配對無法代表實際成交次數。
