# 官方引擎環境與相容性

所有指令從 experiments/ 執行。使用 [package-lock.json](../package-lock.json)，Screeps 4.3.4、engine 4.4.3、driver 5.3.0、server-mockup 1.5.1、isolated-vm 6.1.2（Git 固定 cb93efcc）。Node 22.16.0 x64 的原生模組 ABI 為 127。比賽使用官方遊戲處理器與本機 mock server，不連線正式伺服器。

| 環境 | 依賴與隔離 | 驗證狀態 |
|---|---|---|
| Windows x64 原生 | MSVC、Windows SDK、Node .lib、原生 .node。模擬共用主機 CPU 和記憶體 | 本次實際執行 |
| Linux x64 VM | 客體有自己的核心，使用 GNU 編譯工具。可保留 VM 快照 | 建置步驟待驗證 |
| Linux 容器 | 使用容器主機的 Linux 核心。Windows 上需先有 Linux VM 或 WSL2 後端 | 已附 Dockerfile，本機無 Docker，尚未建置 |

VM 是執行環境，Dockerfile 是可重建映像的配方。不要從 Windows 複製 node_modules、runtime.snapshot.bin 或 native.node 到 Linux。不同 Node ABI、架構或 OS 都要重建。不要在主機公開模擬埠。比賽比較遊戲 tick，記錄每秒 tick 僅用來估計牆鐘時間。

## Linux VM（Debian 12 x64）

使用管理者安裝 build-essential、python3、git、ca-certificates、curl、xz-utils。以一般使用者安裝 Node 22.16.0，確認 node 和 npm 均來自該版本。建議先單場測試，再依記憶體和 CPU 提高平行度。

~~~sh
node -p '[process.version,process.platform,process.arch,process.versions.modules]'
npm ci --ignore-scripts --no-audit --no-fund
npm_config_jobs=2 npm rebuild isolated-vm @screeps/driver
NODE_OPTIONS=--openssl-legacy-provider npm rebuild screeps
node v10/compat.cjs
node --test v10/test.cjs
node v10/run.cjs both 41019-open 500 27901
~~~

若 npm 嘗試從 SSH 取得公開 Git 依賴，可在這次安裝前設定下列三個環境變數，僅限目前 shell。

~~~sh
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0='url.https://github.com/.insteadOf'
export GIT_CONFIG_VALUE_0='ssh://git@github.com/'
~~~

## 容器

建置內容目錄必須是 experiments/。映像內以 node 使用者執行。使用具名 volume 保留結果，各個容器不需對外開埠。建置需網路，模擬只需 loopback。要檢視輸出可用 docker cp 從保留的容器複製，或掛載同一個 volume 讀取。下方示例為 Linux shell。

~~~sh
docker build --platform linux/amd64 -f v10/Dockerfile -t screeps-v10 .
docker volume create v10-data
docker run --rm --network none -v v10-data:/lab/experiments/v10/runs screeps-v10 base 41019-open 70000 27857
docker run --rm --network none -v v10-data:/lab/experiments/v10/runs screeps-v10 both 41019-open 70000 27862
docker run --rm --network none -v v10-data:/lab/experiments/v10/runs --entrypoint node screeps-v10 -e "console.log(require('./v10/runs/both/results/41019-open.json').players)"
~~~

## Windows 原生

一般安裝採用 Visual Studio 2022 Build Tools 的 C++ 桌面工具、Windows SDK、Git、Python 3、Node 22.16.0 x64。使用 PowerShell。

~~~powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd rebuild isolated-vm @screeps/driver
$prior=$env:NODE_OPTIONS
try {
  $env:NODE_OPTIONS='--openssl-legacy-provider'
  npm.cmd rebuild screeps
} finally { $env:NODE_OPTIONS=$prior }
node v10/compat.cjs
node --test v10/test.cjs
node v10/run.cjs both 41019-open 500 27901
~~~

本次 Windows 沒有標準 VS 安裝，實際用工作目錄內的 Node、官方 MSVC 14.44.35207 與 Windows SDK 10.0.26100.0 直接編譯，未安裝系統服務。以相同 Node 的 headers 和 node.lib，C++20、/MD /O2 /EHsc，將 driver/native/src 的 main.cc、pf.cc 與 nan 編成 native.node，將 isolated-vm/src 的 .cc 檔編成 isolated_vm.node。後者與 node.lib 有兩個 V8 內嵌符號重複，這次連結用 /FORCE:MULTIPLE，僅為這台的建置變通。一般環境優先用 node-gyp。接著執行 driver 的 webpack 建置 snapshot。未將二進位檔或相依套件提交到 Git。

## 排錯與一致性

- No native build found 表示缺原生模組或 ABI 不合。只完成 npm ci --ignore-scripts 還不能跑引擎。
- WorldMapGrid._buildGridData 初始化失敗時，這次發現 driver 已讀到 15 份地形，但隔離環境收到空的 roomOffsets。[compat.cjs](compat.cjs) 明確要求三個入口以 Reference 取得，讓 ExternalCopy.copyInto 依 driver 的呼叫方式轉移。只修改本地 node_modules 的 user-vm.js，版本不合就停止。每次重裝後重跑，V9 與 V10 都要套用。無須更改地圖、遊戲規則或評分。
- OpenSSL 舊演算法選項只給舊版 webpack 建置用。比賽子行程由 run.cjs 加上 --no-node-snapshot，不要設成全系統選項。
- 啟動 500 tick 短測後確認 Verified、兩側有活躍單位。較長比賽再檢查回運、預約、升級與物流計數。不同版本使用相同環境與 tick 上限。

### 待命與逾時

初次試跑遇到 Windows 待命，喚醒後 V9 的 180 秒計時器立即終止所有程序。V10 的執行器改為每 10 秒輪詢，每完成一個 tick 重置計數，連續 19 次未進展才中止。長時間待命一般只占一次延遲回呼。這項調整適用所有組別，不改遊戲時間。進度檔不足以還原引擎，異常退出須重跑。長測請保持供電，VM 也會受宿主睡眠影響。
