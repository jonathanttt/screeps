# TooAngel 的本機相容性

**目前只完成靜態檢查。** 沒有執行外部 AI、安裝第三方套件、使用其中的憑證或連接遊戲帳號。沒有出兵、採礦、升級、勝負或公開玩家實力的實測數據。聯賽中的 Counter+ 是實驗室自建的對手。

## 檢查結果

固定 [TooAngel 版本 425189d](https://github.com/TooAngel/screeps/tree/425189d6601ad6ccc048eb9b1229b10634b0bd58/src)。工作目錄只取 src 下的檔案。檢查器比對 89 份 JavaScript 的整批內容指紋，以文字掃描引用，不載入程式。

| 問題 | 結果 |
|---|---|
| 可否解析模組名稱 | 官方引擎 4.4.3 的 game.js 會處理相對路徑開頭。原有的 87 個不同相對引用都能找到對應檔案。 |
| 可否離線移除統計整合 | 預設關閉的整合含預設憑證及客戶端上傳程式。檢查器只在記憶體排除該模組、引用與設定，再核對剩餘 88 個模組的 86 個不同內部引用。 |
| 還需要外部套件嗎 | friends 和 config_local 有缺檔處理，screeps-profiler 由預設關閉的設定控制。這只是字面引用檢查，沒有證明全部執行路徑正常。 |
| 能否當成既有聯賽選手 | [V22 執行器](../../v22/engine.cjs)要求候選具有 v21h 和 v21i，其他非 V10 參賽者需要 v13eStatus。TooAngel 沒有這組私有狀態。以後需依官方事件與遊戲物件計分，並只對自家 AI 驗證內部狀態。 |
| 這次為何沒有正式對戰 | 本機 driver 5.3.0 在獨立的 runner 程序內以 isolated-vm 6.1.2 為各玩家建立隔離環境。此次沒有可驗證的額外主機隔離與對外網路封鎖，處理外部來源時停在文字驗證。可參考 [isolated-vm 作者的安全說明](https://github.com/laverdet/isolated-vm#security)。 |

## 重現靜態檢查

在此目錄使用 PowerShell 7（.NET 6 以上）。已存在指定暫存來源時只執行最後一行。下列 Git 操作只用於新建的暫存資料夾。該資料夾受上層 .gitignore 排除，沒有納入公開程式庫。

```powershell
git init scratch/tooangel
git -C scratch/tooangel fetch --depth=1 https://github.com/TooAngel/screeps.git 425189d6601ad6ccc048eb9b1229b10634b0bd58
git -C scratch/tooangel restore --source=FETCH_HEAD --worktree -- src
./inspect.ps1
```

## 後續驗證條件

在無私人資料且禁止外連的獨立環境下，使用只含遊戲模組的離線版本。測試過程只保留官方引擎中的孵化、採集、升級與錯誤計數，避免將第三方控制台內容轉成 HTML。先在獨立房間確認基本行為，記錄首次孵化、首次採集與首次升級，再進入與 O 交換出生點的同圖對照。未通過相容檢查或未完成的場次應獨立列示，不算敗場。
