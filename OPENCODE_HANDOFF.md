# OpenCode 執行交接手冊

## 結論

可以交給 OpenCode Desktop 或 OpenCode CLI 執行。OpenCode Build 與 Codex 在本專案採相同的工程權限與完成責任：可理解需求、規劃、讀取、查詢、編輯、執行、測試、診斷、修正、提交、推送、發布與線上驗證；既有腳本是可驗證的執行工具，不是限制 OpenCode 只能做每日更新的邊界。只要新電腦具備必要工具與個人登入權限，OpenCode 可在同一工作階段完成從根因修正到發布驗證的完整閉環。

## Obsidian 已設為新工作階段自動必讀

OpenCode 原本只有 Obsidian MCP 工具，不會因此自動掃描或讀取 vault。本專案現已在 `opencode.json` 的 `instructions` 同時載入本交接檔與下列 Obsidian SOP：

`G:\我的雲端硬碟\Obsidian\2ndbrain\Codex操作累積\pro_ranking上市股票專業選股系統-開發與部署SOP.md`

使用規則：

- 更新 `opencode.json`、`AGENTS.md` 或 Obsidian SOP 後，必須回到 OpenCode 主工作階段並開新對話；舊對話可能已經載入舊版指示。
- 換電腦或 Google Drive 磁碟代號改變時，只需更新 `opencode.json` 的 Obsidian 絕對路徑，再以 `opencode debug config` 確認 `instructions` 已出現。
- Obsidian 用來保存完整理由與歷史；實際執行以 repo 的腳本、驗證器與當前 `AGENTS.md` 為準。每次發現可重用的新做法時，必須同時更新 repo 與原 Obsidian SOP，不只留在對話中。<!-- OBSIDIAN_AUTOREAD_V1 -->

## 後續規劃／執行立即接續規則

這是本次對話完成後的固定接手方式：

1. 在同一個 `pro_ranking` 專案根目錄開啟 OpenCode，回到主工作階段並建立新對話；不要在 `Subagent sessions cannot be prompted` 的子代理結果頁繼續輸入。
2. 選擇 `Build` 主代理。`opencode.json` 與全域 OpenCode 設定已授權它在所有一般專案工作中規劃、編輯、執行 Shell、查詢網路、使用子代理、測試、提交、推送與發布；跨專案路徑也可處理。敏感資料與破壞性操作仍受安全規則限制，但不得因此限制正常的跨層級程式修正。
3. 新對話會自動載入 `OPENCODE_HANDOFF.md`、`AGENTS.md` 與指定的 Obsidian SOP；若剛修改這些檔案，必須開新對話，不要依賴舊對話回溯更新。可用 `opencode debug config` 確認三份 `instructions` 都存在。
4. 每日資料更新可輸入 `/update-report`；已授權的評分介面功能可輸入 `/implement-horizon-ui`；其他規劃、修正、補足來源、改善判讀或新功能直接描述目標。若更新流程失敗，Build 必須讀取狀態與紀錄、找根因、跨層級修正、測試並重試，不需要第二個「開始執行」指令。
5. `Build` 的完整權限不等於跳過品質門檻：命令列／非互動發布使用 `Invoke-ProfessionalScreenUpdateCommand.ps1`；OpenCode Desktop `/update-report` 使用 `Start` 一次加循序 `Get-Status`，兩者都必須保留預檢、資料契約、GitHub Pages 與線上 byte match。這是可驗證的發布流程，不是禁止 OpenCode 修正或發布的權限規則。<!-- OPENCODE_IMMEDIATE_CONTINUATION_V1 -->
6. Codex 或其他工具每次完成 Obsidian 寫回後，必須執行 `Sync-OpenCodeObsidianHandoff.ps1 -CheckOpenCodeConfig`；只有 `HANDOFF_READY=true` 才算可交接。若驗證失敗，先修正指示路徑、契約或權限，不得只把筆記寫入就宣稱已完成。<!-- CODEX_OBSIDIAN_WRITEBACK_HANDOFF_V1 -->

Pages 部署現統一由 `.github/workflows/deploy-pages.yml` 處理，不再把 legacy `pages/builds/latest` 當成成敗單一來源。預檢要等待 active Actions run，更新器推送前要再等待佇列排空；workflow 設為 `cancel-in-progress: false` 與 15 分鐘 deploy timeout。失敗時僅允許對原 workflow 執行一次 failed-job rerun，不重抓資料、不製造空白 commit。HTTP 200 與線上 byte match 代表內容上線；Actions 結論是獨立稽核狀態。任何代理都不得跳過預檢或把舊資料冒充新發布；OpenCode 可以修正根因並使用單一控制入口完成驗證。<!-- PAGES_DEPLOYMENT_LOOP_GUARD_V1 --><!-- PAGES_WORKFLOW_V1 --><!-- PREFLIGHT_BYPASS_GUARD_V1 -->

## OpenCode 全能力修正與失敗復原契約

本節是本專案對全域 OpenCode Build 能力契約的具體落實，適用所有專案工作與所有對話：

1. `/update-report` 是日常更新快捷入口，不是「只能更新、不能修正」的模式。若狀態檔或 RUN_LOG 顯示失敗，Build 必須先確認既有背景程序、讀取失敗關卡與相關程式，再在同一工作階段完成根因修正、測試與有界重試。
2. 單一來源失敗不得把整體判讀改成模糊拒答。Build 必須依資料契約尋找官方替代端點、日期回補、重試、第二來源或最近一次已驗證快照，並以現有可追溯資料產生明確的市場方向、新資金做法與已持有做法。
3. `MI_QFIIS` 至少 11 個有效交易日、真實高低收 KD、官方資料語意、治理排除與其他硬性門檻一律保留；補資料可以增加來源與韌性，不可以降低門檻或編造數值。
4. Build 可修改資料抓取、產生器、判讀、UI、測試、交接文件與發布流程；模型、推理等級、每日命令或先前失敗的背景程序不得限制它完成上述工作。
5. 驗收至少包含語法、資料契約、fallback／失敗路徑、公開畫面禁用模糊結論掃描、必要的瀏覽器與線上發布驗證。<!-- OPENCODE_AUTONOMOUS_REPAIR_V1 -->

## 最簡單的日常操作

### 已安裝 OpenCode Desktop

在 OpenCode Desktop 開啟「上市股票專業選股網頁」專案，輸入：

```text
/update-report
```

或直接輸入「依 AGENTS.md 執行每日更新」。這就是目前電腦已可使用的方式，不需要為此另外安裝 CLI。

### 需要從 PowerShell 非互動啟動 OpenCode

只有這種模式才需要另外安裝 `opencode` CLI，然後在本專案根目錄執行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\Invoke-OpenCodeDailyUpdate.ps1
```

OpenCode Desktop 日常只需在主工作階段執行 `/update-report`。命令檔會在執行前明確切換至 **Build 主代理**，依序完成一次預檢、一次 `Start-ProfessionalScreenUpdate.ps1`，再以 `Get-ProfessionalScreenUpdateStatus.ps1 -WaitSeconds 60` 每 60 秒讀取同一個 state／RUN_LOG；每次 Shell 返回後，Build 必須立即把進度轉成可見回報。當輸出 `FINAL_RESULT_READY=true` 時，Build 必須停止工具呼叫，在同一主回覆逐項呈現 `FINAL_*` 終態欄位；若缺少該標記，即使 state 顯示 published，也只能回報 `OPEN_CODE_FINAL_REPORT_PENDING`，不得宣稱使用者已收到完整結果。Status 呼叫必須循序、不可平行，也不得再次 Start；這不是第二份更新程序。命令列或非互動 fallback 才使用單一 `Invoke-ProfessionalScreenUpdateCommand.ps1` 控制器。不得讓使用者只看到「思考中」或未完成待辦。<!-- OPENCODE_PROGRESS_OUTPUT_V3 --> 若畫面底部出現 `Subagent sessions cannot be prompted`，該頁是子代理結果頁，必須先按 **Back to main session**；不可在子代理頁面輸入任何命令。`/update-report-status` 可在原對話關閉後查詢既有工作的同一套 Status 入口：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Start-ProfessionalScreenUpdate.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Get-ProfessionalScreenUpdateStatus.ps1 -WaitSeconds 60
```

## 目前已授權 OpenCode 接手的功能任務

使用者已於 2026-08-06 明確授權 OpenCode 規劃、實作、驗證並發布「短／中／長期評分明細介面」。在 OpenCode Desktop 的主工作階段輸入：

```text
/implement-horizon-ui
```

此命令使用具完整專案權限的 Build 主代理。它可以修改本次功能所需的來源、文件與驗證器，並必須在同一工作階段完成測試、提交、推送、Pages 發布與線上驗證；不可只輸出規劃。完整且具約束力的需求保存在 `.opencode/commands/implement-horizon-ui.md`。<!-- OPENCODE_HORIZON_UI_HANDOFF_V1 -->

本次功能的核心邊界如下：

- 短期為 1–20 個交易日（約 1 日至 1 個月）、中期約 1–6 個月、長期 1 年以上且價值投資宜觀察 3–5 年以上。
- 同一明細視窗使用三個頁籤，一次只顯示一套構面；中期為預設頁籤與唯一排名主軸。
- 短期只解釋時機，長期只作企業品質與估值初篩；頁籤及跨尺度解讀不得改變分數、排名、今天動作或任何硬門檻。
- 長期資本配置品質 15 分維持「尚未計分」，不得顯示為 0 分或冒充完整價值評估。
- 完成後必須更新兩支 PowerShell 驗證器與 `design-qa.md`，並以實際桌機、手機及線上 Pages 驗證收尾。

### 評分明細 UI 契約

同一分數明細視窗提供短期時機、中期研究／排名主軸、長期初篩三頁籤，預設中期；短期範圍為1–20個交易日，中期約1–6個月，長期為1年以上且價值投資宜觀察3–5年以上。每頁顯示既有構面、實得／最高、證據、來源、改變條件與下一次檢查時間。頁籤與跨時間尺度解讀只解釋分數，不改變排名、今天動作、新部位、持有動作或硬門檻；長期資本配置品質15分尚未計分，方法覆蓋固定85%。<!-- HORIZON_SCORE_DETAIL_UI_V1 -->

## 必須一起交接的檔案

最安全的方式是直接複製完整 Git 儲存庫，或在新電腦執行 `git clone https://github.com/fricachai/pro_ranking.git`，不要挑檔複製。下列檔案是交接核心：

| 類別 | 檔案 | 用途 |
|---|---|---|
| OpenCode 規則 | `AGENTS.md` | 資料邊界、評分保護、完成條件與禁止事項 |
| OpenCode 權限 | `opencode.json` 與全域 `C:\Users\user\.config\opencode\opencode.jsonc` | Build 主代理可完整規劃、編輯、測試、查網路、提交、推送、發布與處理一般外部專案路徑；敏感資料邊界仍優先 |
| OpenCode 指令 | `.opencode/commands/update-report.md`、`update-report-status.md`、`implement-horizon-ui.md`、`continue-codex-handoff.md`、`writeback-obsidian.md` | 提供日常更新、狀態查詢、功能開發、Obsidian 回寫及 Codex 寫回後的接手指令 |
| 交接說明 | `OPENCODE_HANDOFF.md` | 安裝、執行、驗證、來源與故障處理 |
| CLI單鍵入口 | `scripts/Invoke-OpenCodeDailyUpdate.ps1` | 先做交接預檢，再以CLI非互動呼叫 OpenCode；Desktop 不需要此檔來啟動 |
| 交接預檢 | `scripts/Test-OpenCodeHandoff.ps1` | 檢查工具、登入、遠端、分支、檔案、資料契約與線上頁面 |
| Codex→OpenCode 接手驗證 | `scripts/Sync-OpenCodeObsidianHandoff.ps1` | 每次 Obsidian 寫回後確認三份指示、Build 權限與現行契約，輸出 `HANDOFF_READY=true` |
| 背景更新啟動 | `scripts/Start-ProfessionalScreenUpdate.ps1` | 以獨立 PowerShell 程序啟動完整更新，避免 Shell 等待上限中止工作 |
| 背景更新狀態 | `scripts/Get-ProfessionalScreenUpdateStatus.ps1` | 回報 running、published 或 failed 與紀錄檔位置 |
| 每日管線 | `scripts/Update-ProfessionalScreen.ps1` | 抓取、重算、驗證、提交、推送與 Pages 驗證 |
| 事件新聞 | `fetch-events.js` | 籌碼小宇事件、官方重大訊息、Yahoo 新聞、去重與選配 AI 摘要 |
| 分析核心 | `full-professional-stock-screen.js` | 全部市場資料抓取、特徵、評分、風險門檻與報告生成 |
| 發布首頁 | `index.html` | GitHub Pages 首頁，由每日管線自動生成，不得手改 |
| 目前資料 | `professional-screen-report/latest.json` | 最新完整分析資料與各來源日期 |
| 事件快照 | `professional-screen-report/events/latest-events.json` | 最新事件、新聞、來源狀態與抓取時間 |

`.git` 目錄包含版本歷史與遠端設定；若以 `git clone` 取得就會自動建立。登入憑證、API 金鑰、瀏覽器持倉與登入狀態不屬於交接檔案，禁止提交到 Git。

`opencode.json` 明確使用 Windows `powershell.exe`，並依使用者授權讓 Build 主代理具備完整專案權限：可規劃、直接編輯、執行 Shell 與測試、查詢網路、提交、推送及發布。專案不鎖定模型，使用者可在 OpenCode 自行選擇 GPT‑5.6 Luna、Kimi K3 或其他可用高階模型。一般外部專案路徑可直接處理；敏感資料、未授權破壞性操作與發布前完整驗證仍依全域安全政策及 AGENTS.md。日常 `/update-report` 只是快捷入口，若更新失敗可以在同一 Build 工作階段修正程式與流程，不受「只跑更新器」限制。全域設定與 Build 覆寫均採 allow，OpenCode 的匹配以最後規則為準。<!-- OPENCODE_BUILD_FULL_ACCESS_V1 -->

## 新電腦一次性準備

1. 安裝 Node.js 18 以上、Git、GitHub CLI，以及 OpenCode Desktop 或 OpenCode CLI 其中一種。
2. 如果使用 OpenCode Desktop，直接在桌面版加入本專案即可，不需要 `opencode` 命令出現在 PATH。
3. 只有需要排程或從 PowerShell 非互動啟動時，才用官方支援的 NPM 安裝 CLI：

   ```powershell
   npm install -g opencode-ai
   ```

4. CLI 模式需登入 OpenCode 的模型供應商；Desktop 模式沿用桌面版已設定的帳號與模型：

   ```powershell
   opencode auth login
   opencode auth list
   ```

5. 登入 GitHub，帳號必須能推送 `fricachai/pro_ranking`：

   ```powershell
   gh auth login
   gh auth status
   ```

6. 第一次執行完整預檢。預檢會接受 Desktop 或 CLI 任一安裝方式：

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\Test-OpenCodeHandoff.ps1
   ```

只有最後出現 `HANDOFF_READY=true` 才算可以交接執行。

若要特別確認非互動 CLI 也可用，增加 `-RequireCli`：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\Test-OpenCodeHandoff.ps1 -RequireCli
```

## 每次更新會重新抓取什麼

| 資料層 | 來源與處理 |
|---|---|
| ETF 持股 | B 級籌碼小宇 ETF 持股快照；以 TWSE／TPEX 官方主檔辨識臺灣上市／上櫃普通股；20日只作背景、10日確認延續、5日觀察轉折 |
| 法人與外資 | 證交所 T86、官方外資持股；買賣流量與持股存量分開 |
| 基本面與估值 | 證交所／公開資訊觀測站月營收、季報、EPS、估值、日行情 |
| 市場與技術 | TWSE／TPEX 日行情、Yahoo 日K高低收、EMA、RSI、MACD、標準 KD 與乖離 |
| 交易與事件風險 | 融資融券、借券、集保，以及重大營運／財務訊息 |
| 宏觀 | 經濟部外銷訂單與工業生產、中央銀行匯率／利率／貨幣供給 |
| 事件 | 籌碼小宇庫藏股、處置，以及官方重大營運／財務訊息 |
| 新聞 | 最多 500 檔股票、每檔最多 5 則 Yahoo Finance RSS；標示待確認，不直接計分 |

### ETF 母體與資料新鮮度（本次對話完成版）

- 研究母體是當次 ETF 快照中，與 TWSE／TPEX 官方證券主檔相符的所有臺灣上市／上櫃普通股；先前「473 檔上市」只是當時 TWSE 子集合，不能再當成完整母體。
- 全球型 ETF 的海外四碼代碼保留在來源稽核，卻不補造臺股資料或排名。官方主檔只確認市場別；未逐檔對帳基金公司／投信官方檔案前，ETF 持股仍是 B 級，不得稱為全部官方持股。
- 落後 ETF 的持股保留避免漏股，但個股須顯示 `laggingExposure` 的資料健康限制，流向不可宣稱全體同日完整。`lagging_etfs` 與實際 `updated=false` 清單不一致時，產生器必須停止；主動 ETF 當日不完整時 A 級必為 0。
- 上櫃若沒有官方外資持股 5／10 日歷史，只可標示「部分可比」且不給該趨勢分，不能當成籌碼轉弱。資料健康度不進入任何分數或乘數。<!-- ETF_UNIVERSE_FRESHNESS_V1 ETF_FRESHNESS_EXPOSURE_V1 -->

新聞會去重、保留來源連結與抓取時間，並與個股報告一起呈現。沒有 AI 金鑰時仍會完成新聞彙整；若另以環境變數提供 `AI_PROVIDER`、`AI_API_KEY`，才會對新事件加上選配的 AI 影響摘要。任何 AI 摘要仍不得直接改變評分。金鑰只能放在使用者環境變數，不可寫進本專案。

### 治理資料排除規則

董監持股設質、內部人轉讓、裁處、資訊申報違規及其他治理查核資料，不得進入評分、排名、風險原因、前三名資格、建立新部位、持有動作或前台顯示；不得產生 G 級、「待查核候選」、「治理查核」或「治理警示」。原始事件來源若仍含內部人異動，只是為了維持來源檔契約與可追溯性，OpenCode 不得把它重新接回投資判斷或醒目揭露。<!-- GOVERNANCE_EXCLUSION_RULE_V1 -->

### 官方外資持股的固定抓取與判讀規則

- `MI_QFIIS` 最近 45 個日曆日採逐日循序查詢並保留短暫延遲。2026-07-21 曾因多日期並行查詢暫時只取得 10 個有效交易日；改為循序查詢後，同一官方來源取得 24 日，證明這不是官方只能提供 10 日。
- 10 日變化需要目前快照與第 10 個交易日前快照，因此最低門檻是 11 個有效交易日。不得為完成更新而放寬、補值或縮短後仍稱為 10 日。
- 只有無結構性異動且具完整 5／10 日資料的 `trendReliable=true` 個股，外資持股趨勢才可參與評分與風險判斷。
### 官方 T86 與 Windows runner 執行契約

- T86 最近 45 個日曆日必須逐日循序查詢並保留延遲；暫時失敗日期最多重試三輪，不得使用 4 路並行。
- T86 歷史優先使用官方有效資料；至少要有 5 個官方有效交易日，報告驗證器仍須拒絕不足的正式歷史，不得降低門檻或冒充當日資料。
- 每次成功報告都必須包含 meta.foreignHoldingHistoryDays >= 11；若不足，管線應停止並檢查最大可查日期、週末／休市與暫時性限流後重試，不調整選股權重。
- Node stderr 只保留在 run log；PowerShell runner 以 Node exit code 判斷成功或失敗，不能把正常 retry 診斷轉成 NativeCommandError。交接預檢必須執行 scripts/Test-ProfessionalScreenPowerShellBoundary.ps1。

### 三時間尺度評分與資料健康度

- 現行模型版本是 `HORIZON_SCORE_V2`。每檔股票必須同時輸出 `horizonScores.short`、`horizonScores.medium`、`horizonScores.long` 與 `dataHealth`。
- 只有中期研究分數用於排名，並映射到相容欄位 `score`。短期分數只回答時機；長期分數只作初篩，不得各自建立另一套排名或直接買賣動作。
- 長期初篩目前方法覆蓋率固定為85%，另有15%的資本配置品質因尚缺完整自由現金流、ROIC與資本配置紀律而不計分；不得把正規化後的100分稱為完整長期價值分數。
- `dataHealth` 不進入任何分數、風險分數或分數乘數；低於65%仍屬硬性淘汰。發布驗證必須確認 `score` 等於 `horizonScores.medium.score`、所有分數介於0至100、長期 `methodCoverage=85`。
- 本益比不得與盈餘殖利率重複計分；營收不得同時放入事件催化；畫面使用整數分數，JSON可保留一位小數。
- 季報申報切換時，本次官方端點有資料者使用本次資料；未回傳者只可沿用日期版報告中同季或前一季的已驗證官方快照。每檔必須揭露 `financialPeriod`、`financialSourceMode`、`dataHealth.freshnessPenalty`、`dataHealth.missingCore`、`dataHealth.staleCore` 與長期 `dataCoverage`；同季快照扣5點資料健康度，前一季快照扣10點，歷史快照不得跨越一季，也不得冒充本次新取得資料。
- 發布驗證必須確認 `financialCurrentCount + financialFallbackCount + financialUnavailableCount = stockCount`。個別計分證據缺漏時該證據不給分，不得以中性預設值墊高分數。

### 離線策略驗證與 V3 實驗邊界

- 新因子、權重或核心／衛星配置先使用 `node .\scripts\Backtest-HorizonStrategy.js`，不得直接改動正式 `HORIZON_SCORE_V2`。
- 正式發布流程會由 `Capture-HorizonBacktestSnapshot.js` 自動建立 close-only point-in-time 快照；工具只讀取 `professional-screen-report/backtest-snapshots/`，舊模型及盤中／隔日快照會明確排除，並揭露交易成本、資料日期、快照間隔、benchmark 與樣本長度。
- `insufficient_data` 只能表示資料不足，不能解讀成策略失敗或成功；`shadow-qvm` 是非生產實驗，不代表已完成 ROIC、自由現金流或 12 個月動能因子。
- 升級 `HORIZON_SCORE_V3` 前，必須完成含未來資料隔離、交易成本、存活者偏誤控制、完整市場階段及大盤 ETF 基準的樣本外驗證。<!-- STRATEGY_VALIDATION_V1 -->

### 持股決策總覽與純 UI 維護

- 決策卡的閱讀順序固定為「目前狀態 → 今天動作 → 下一次確認 → 執行觀察區 → 改變條件 → 原因」。盤中跌破只顯示「保護持有／盤中待收盤」，不得直接當成確認減碼。
- `POSITION_ACTION_PRIORITY_V2`：每檔既有部位依「重大事件／基本面硬風險 → 價格技術結構 → 法人籌碼」判斷。法人中兩項偏弱但價格仍在20／60日EMA之上，不得直接變成「降低部位」；漲停或強勢確認且無硬風險時，顯示「正常持有／續抱、不追價」，籌碼分歧只作觀察。只有價格結構破壞且法人同步轉弱，或硬風險成立，才觸發降低部位／優先降低風險；新部位門檻維持獨立。
- 觀察價位使用符合台股跳動單位的區間呈現；底層仍以原始EMA執行判斷。區間是決策支援，不是保證成交、自動停損或精準預測。
- 摘要的四類動作與每張卡必須共用 `positionDecisionMeta`。驗證時確認摘要數量、個股代號與卡片分類一致，並測試成本保存、完整依據展開及「我尚未持有」錨點。
- 純 UI／文案修改可在不抓新資料的前提下執行 `node .\full-professional-stock-screen.js --render-existing`；既有JSON必須已是 `HORIZON_SCORE_V2`。此模式會同步重產日期版 HTML、`latest.html` 與 `index.html`，但不得被回報為資料已更新。
- 同一日可以重複執行 `/update-report`。舊的 `published/YYYYMMDD` 只是歷史紀錄，不再阻擋來源檢查；每次都會重新抓取盤中行情、新聞、重大訊息與其他來源。<!-- INTRADAY_REFRESH_V1 -->
- 決策卡中等寬度（761–1180px）採「標的摘要／今天動作」上列與全寬決策區下列；下列並排下一次確認／執行觀察區／改變條件，以及主要原因／直接可見的持有計畫，禁止留下內容稀少的大面積原因空白區。900px 以下收為單欄，完整依據仍可展開。純 UI 調整後必測 1050×900 與 390×844，無頁面級水平溢出與 console warnings 才可發布。<!-- POSITION_CARD_RESPONSIVE_DENSITY_V1 -->
- 更新器會排除純生成／抓取時間戳後比較報告指紋，但每次成功檢查都會提交本次報告與事件檢查時間、發布並建立 `published/YYYYMMDD-HHmmss` 稽核標籤。`DATA_CHANGED=false` 代表沒有實質內容變化，不得說成失敗。<!-- REFRESH_TIMESTAMP_V1 -->
- Yahoo RSS 是 C 級待確認資訊；若 429 限流造成部分或全部失敗，事件檔必須揭露 `partial` 或 `unavailable`、成功率與限流數，但仍以本次重新取得的官方重大訊息與結構化事件完成報告。不得沿用舊新聞冒充本次抓取。<!-- OPTIONAL_YAHOO_NEWS_V1 -->
- 只要涉及資料來源、資料日期、評分、排名、動作規則或品質門檻，就不得使用純 UI 例外流程。
- 本機登入、成本、追蹤部位與測試狀態不得進入 Git 或 Obsidian；只保存功能規格、測試方法與不含個資的結果。

## 防止錯誤發布的關卡

每日管線會在下列任一情況停止，不會拿舊資料更新網站：

1. 工作區有未提交變更，或本機 `main` 與 `origin/main` 不一致。
2. Node.js、Git、GitHub CLI、GitHub 登入或遠端儲存庫不正確。
3. 結構化事件或官方重大訊息抓取失敗。
4. ETF 股票代號少於 300，或 Yahoo 新聞未實際嘗試／來源狀態未揭露。Yahoo 成功率低於 80%本身不是失敗。
5. 報告沒有使用本次剛抓取的事件新聞檔。
6. 官方法人、外資持股（含至少 11 個有效交易日）、信用交易、集保、標準 KD、股票數或決策欄位不符合資料契約。
7. 生成檔出現預期外變更、提交失敗、推送失敗或 GitHub Pages 未部署同一提交。
8. 線上頁面 HTTP、資料日期或必要畫面標記驗證失敗。
9. 預檢在事件抓取開始前失敗後，既有 `latest-events.json` 被改動；此情況必須以 `PRECHECK_PRESERVES_EVENT_FILE=PASS` 回歸檢查防止。<!-- EVENT_PREFLIGHT_PRESERVATION_V1 -->

### Pages artifact 與本機 hash 的換行格式誤判

若 `deploy-pages.yml` 的 `pages_build_version` 已等於目前 HEAD，workflow 為 `completed/success`，且下載的 artifact `index.html` 與線上頁面 hash 相同，但本機 hash 不同，先檢查 Jekyll 將 CRLF 正規化為 LF 的差異。此情況標記為 `PAGES_LINE_ENDING_FALSE_MISMATCH_V1`：不是 CDN 尚未傳播，不得重抓資料、製造空白 commit、跳過預檢或直接執行 `Update-ProfessionalScreen.ps1 -Publish`。預檢器應先正規化換行再比較內容，並保留 workflow SHA、HTTP、必要頁面標記與資料契約驗證。

## 成功後的完成證據

OpenCode 必須依結果回報：

- 成功：`STATUS=published`、`CHECKED_AT`、`DATA_CHANGED`、來源日期、Yahoo 新聞狀態、外資持股有效交易日數、股票數、前三名、新 Git 提交、`PUBLISHED_TAG`、公開網址與紀錄檔。
- `DATA_CHANGED=false` 時要明確說明「來源已重新檢查，實質內容未變；本次檢查時間已發布」。
- 所有成功更新都必須確認治理資料排除與資料品質閘門通過。

此外，工作區必須乾淨，本機 `HEAD` 必須等於 `origin/main`，GitHub Pages 最新建置提交也必須是同一版本。

## 已知限制

- Yahoo Finance 新聞是 C 級待確認資訊，不是官方證據，也不直接加減分。
- 法說會目前只從官方重大訊息文字中的「法人說明會／法說會」辨識，不等於完整法說會資料庫。
- 券商一致預估、目標價、完整自由現金流與使用者個人持倉成本仍未取得。
- 網路來源若停機或改欄位，管線會停止等待修復；OpenCode 不得自行降低門檻或編造替代資料。
- 持倉追蹤位於瀏覽器 `localStorage`；換電腦或瀏覽器前須由使用者自行匯出 JSON，且不得提交到公開儲存庫。

## 2026-09-21 盤前無即時報價發布契約

### 根因

2026-09-21 週一盤前（07:53）受控更新在報告產生後、發布前失敗：`latest.json is missing meta.liveDate`。實際原因是 TWSE 即時行情（`mis.twse.com.tw`）在該時點完全沒有回傳任何報價，產生器依既有 fallback 輸出 `meta.liveDate=null`、`liveFreeze=無可驗證即時報價`，但 `Update-ProfessionalScreen.ps1` 的 meta 必填清單把 `liveDate` 當作非 null 必填欄位，將輔助來源暫時無資料升級成整份報告阻斷。

### 已修正（NO_LIVE_QUOTE_PHASE_V1）

1. `full-professional-stock-screen.js`：`quotePhase` 新增第三態 `no_live_quote`（完全無即時報價時）；`priceLabel` 在 `close`／`no_live_quote` 均輸出「收盤價」；報價 banner 三態化，「本次無可驗證即時報價」橫幅揭露價格以官方收盤資料（`priceDate`）為準。`nextCheck`、回測快照（`quotePhase !== close` 一律跳過）行為不變。
2. `scripts/Update-ProfessionalScreen.ps1`：`liveDate` 自非 null 必填清單移除，改為契約檢查：`quotePhase` 必須是 `close`／`intraday`／`no_live_quote`；`no_live_quote` 時 `liveDate` 必須為 null，其餘兩態必須非 null；「盤後 ≥13:35 必須是 close」檢查保留。
3. `AGENTS.md` 新增「即時報價與報價階段契約」章節；本交接檔同步紀錄。

### 固定邊界

- 缺即時報價不得阻斷官方收盤、事件、法人與其他來源的發布；價格與技術訊號以官方收盤資料為準，畫面必須揭露「無可驗證即時報價」與官方價格日期。
- 不得偽造即時報價日期，不得把官方收盤價冒充即時報價；`MI_QFIIS` 至少 11 個有效交易日、T86 至少 5 日、主動 ETF 完整性與其他硬性門檻一律不變。
- 回測快照仍只接受 `quotePhase=close` 且 `liveDate=priceDate`；`no_live_quote` 報告不進入回測封存。

<!-- NO_LIVE_QUOTE_PHASE_V1 -->

## 2026-09-19 跨 Agent 接手：國際資料與股票決策關聯 UI

### 使用者目標

國際市場區塊目前只有數值與折線圖，使用者看不出與股票策略分析及買賣決策的關聯。介面必須讓投資人一眼理解每組資料的用途、可支持的判斷與不可過度解讀的限制。

### 權威設計邊界

- 國際資料是獨立的環境濾網，不是個股買賣訊號。
- 不得改變 `HORIZON_SCORE_V2`、排名、`entryAction`、`holdingAction`、`todayAction`、`nextCheck` 或任何硬性門檻。
- 三組用途固定為：進場節奏、產業／資金確認、事件風險檢查。
- 所有指標需同時顯示「對決策的作用」；期貨部位、公告與匯率等資料仍需揭露限制，不能單獨翻譯成買進或賣出。

### 目前工作狀態

- 已修改：`international-ui.js`。
- 已加入：國際區塊總說明、三步決策地圖、主要卡片的「對決策的作用」、半導體／能源／法人部位用途說明、事件公告的風險檢查說明。
- 已追加：每張指標卡的「簡單判讀」，明確使用「可找符合條件個股／先觀望、不新增部位／提高警戒／不可單獨買賣」語意；美元／臺幣等指標不再只提供抽象的資金壓力說明。
- 已追加：區塊上方的簡易判讀圖例，以及所有主卡／展開卡統一使用「目前建議：……」句型，讓中性狀態也明確說明「先不因該指標買進或賣出」。
- 已修正：期交所匯率／臺指期端點偶發 HTTP 403 的資料補強；匯率保留官方來源並加入 Yahoo 日行情替代參考，臺指期加入日期參數、標準請求標頭與重試。stale 資料採保守判讀，前台不再以「資料不足」取代台股方向建議。<!-- INTERNATIONAL_CONTEXT_FALLBACK_V1 -->
- 已同步規則：`AGENTS.md` 已加入 `INTERNATIONAL_CONTEXT_DECISION_GUIDE_V1`。
- 已完成：純 UI 重產、Node 語法檢查、`INTERNATIONAL_CONTEXT_TESTS=PASS`、1050×900／390×844 瀏覽器 QA、`design-qa.md` 紀錄；兩種尺寸均無頁面級水平溢出，console errors/warnings 為 0。
- 已發布：提交 `ebcce3562fc84eb98ebfb27e774c308f164fdf09` 已推送 `origin/main`；Pages workflow run `35434394717` 成功，線上 byte match 通過，正式網址為 `https://fricachai.github.io/pro_ranking/`。

### 下一個 Agent 直接接手

1. 先確認 `git status --short --branch`，不得清除或覆寫非本次任務變更。
2. 執行 `node --check .\international-ui.js` 與 `node --check .\full-professional-stock-screen.js`。
3. 以既有 `HORIZON_SCORE_V2` 報告執行 `node .\full-professional-stock-screen.js --render-existing`；不得直接手改生成 HTML，也不得重新抓資料冒充每日更新。
4. 若需重驗，啟動本機 HTTP server，以至少 1050×900 與 390×844 檢查三步決策地圖、卡片用途文字、折疊區說明、頁面級水平溢出與 console warnings。
5. `design-qa.md` 已記錄本次來源／實作、尺寸、互動、console、水平溢出與 `Final result: passed`。
6. 若後續再次修改本區塊，依純 UI 發布契約完成限定檔案提交、Pages workflow、線上內容與 byte-match 驗證；Build 可依根因選擇底層腳本，正式發布優先使用受控控制入口。

<!-- INTERNATIONAL_CONTEXT_DECISION_GUIDE_V1 -->

## 2026-09-19 新手版國際市場快速判讀 UI

### 使用者目標

使用者要求國際市場區塊版面與圖面更簡單、容易吸引一般人閱讀，並能快速回答「現在適不適合新增部位」與「已持有時先看什麼」。

### 本次已完成

- `international-ui.js` 新增「給不熟投資的人」方向框，依 `summary.regime` 顯示「可找個股／先觀望／先保守／資料不足」，並分開呈現尚未持有與已經持有的行動提示。
- 新增三組快速摘要：市場氣氛、半導體與能源、外資與利率；每組都同時顯示數值、資料日期、簡短判讀與限制。
- 明確揭露「沒有同口徑全球能源法人持倉」與「淨空單不等於現貨賣股」，避免把目前可取得的廣泛期貨資料誤解成產業法人真實持倉。
- 新增折線圖讀法提示，說明上升／下降只表示近期變化，不能單獨決定買賣。
- 以 `node .\full-professional-stock-screen.js --render-existing` 同步重產 `index.html`、日期版 HTML 與 `latest.html`；沒有重新抓資料，沒有修改 `HORIZON_SCORE_V2`、排名、個股動作或硬性門檻。
- `design-qa.md` 已記錄 1050×900、390×844、折疊區、來源表格、水平溢出與 console QA，結果為 passed。

### 保留與排除

- 保留現有官方來源、資料日期、證據級別、時效與限制；國際區塊仍是獨立環境濾網。
- 不把 CFTC 金融期貨部位說成半導體／能源法人現貨部位；若未來納入同口徑產業部位，必須先完成官方資料契約、時效與回測驗證。
- 不保存帳號、密碼、token、cookie、個人持股成本或其他受保護資料。

### 下一步與未驗證項目

- 待完成限定檔案 commit、推送 `origin/main`、Pages workflow 與線上內容驗證。
- 待線上驗證新標記、三組快速摘要、1050／390 寬度與 console 0；完成前不得宣稱網站已發布本次 UI。

<!-- INTERNATIONAL_CONTEXT_BEGINNER_GUIDE_V1 -->

## 2026-09-19 使用者回饋後：台股方向與個股操作改為直接結論

### 使用者修正要求

原本「可找個股」「不可單獨買賣」「等待承接條件」等語句不夠具體。前台必須直接回答台股目前偏多、偏空或中性偏保守，並且說明新資金與已持有部位現在要做什麼；個股也必須列出實際價格區間、ETF 方向與外資持股方向。

### 本次已完成

- `international-ui.js` 新增可重現的國際方向判讀：使用 S&P 500、VIX、費城半導體、美元／臺幣、10 年債殖利率與外資臺指期近 5 筆／水位，分成「偏多／中性偏保守／偏空／資料不足」。
- 頁面先顯示「台股執行結論」，再顯示尚未持有與已經持有的明確做法；目前報告的結論是「中性偏保守：不適合追買，也沒有足夠證據全面賣出」。
- 每個主要國際指標改用「對台股：……」直接說明支持買進、支持維持或支持保守；不再把數值後面只接抽象的「回看個股條件」。
- 個股快速卡改為四種直接動作：現在可分批買、現在不追價／等價格回到區間、維持持有、現在減碼。6770 範例會顯示 `74.00` 高於 `70.10–70.90`，因此明確顯示「現在不追價：等回到 70.10–70.90 再分批買」。
- 個股理由直接列出 ETF 5 日與外資持股 5 日數值及偏強／偏弱／分歧結論；操作對照也固定顯示在快速操作區上方。
- `AGENTS.md` 已同步規則：國際區塊可提供環境方向結論，但不得改寫個股評分、排名、動作欄位或硬性門檻。

### 驗證與限制

- 已以 `--render-existing` 重產頁面；沒有重新抓資料，也沒有改動 `HORIZON_SCORE_V2`。
- `INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`、兩個 Node 語法檢查通過。
- 1050×900 與 390×844 實際瀏覽器檢查：方向結論、6770 個股卡、三組摘要可讀，console errors/warnings 為 0，無水平溢出。
- 已完成 commit `2f2898b`、推送 `origin/main` 與 Pages workflow `35442315388`；線上 HTTP 200、方向結論、三組摘要、1050／390 寬度與 console 0 均已驗證，公開網址為 `https://fricachai.github.io/pro_ranking/`。

<!-- INTERNATIONAL_DIRECT_ACTION_GUIDE_V2 -->

### 長期解讀補強

- `full-professional-stock-screen.js` 的長期初篩解讀已改成直接句子：可列入長期研究、不列入長期優先、目前不買，或依個股卡維持／減碼；仍不改正式分數與動作計算。
- 本次待以最新工作區 commit 完成推送與 Pages 驗證。

## 2026-09-19 個股 entryPlan 文字契約補強

- `entryPlanText` 已改為輸出目前價格與實際區間，並直接說明「現在不追價／現在可分批買／現在不買」。
- 同時列出 ETF 總持有、主動 ETF 與外資持股 5 日增加／減少張數及偏強／偏弱結果；未來每日更新不再產生「只有未轉弱才考慮下一批」這類沒有數值的句子。
- 本次仍只改判讀文字，不改評分、排名、門檻或個股決策計算；純 UI 重產與資料契約驗證已通過。
- 待完成最新 commit、推送與 Pages 驗證。

## 2026-09-20 每日更新長時間執行與即時 log 修正

### 已確認原因

- 受控更新不是單純檢查；本次實際重新抓取 500 檔 Yahoo RSS、578 檔股票的法人／外資／信用／KD／財務／估值／行情與國際資料，完整流程約 14 分鐘。
- 先前 `Invoke-NodeLogged` 使用 `@(& node ...)`，會等 Node 程序結束後才把輸出寫入 `RUN_LOG`。因此外層控制命令長時間只顯示事件階段，看起來像卡住；外層 Shell 120 秒等待上限也可能先結束等待，但背景更新仍繼續。

### 已修正

- `scripts/Update-ProfessionalScreen.ps1` 的 `Invoke-NodeLogged` 已改為逐行串流 Node stdout／stderr 到 `RUN_LOG`，並保留原本以 Node exit code 判斷成功／失敗的 fail-closed 行為。
- `AGENTS.md` 已加入即時 log 串流規則，避免其他 Agent 恢復成整批緩存。
- `scripts/Test-ProfessionalScreenPowerShellBoundary.ps1` 已實測 `POWERSHELL_BOUNDARY_TEST=pass`、成功 exit code 0、失敗 exit code 1。

### 下一步

1. 提交本次 runner／交接規則修正後，命令列以 `Invoke-ProfessionalScreenUpdateCommand.ps1` 完整重跑；OpenCode Desktop 以 `Start` 一次、`Get-Status -WaitSeconds 60` 依序回報。
2. 每次更新只能有一個背景 runner；Status Shell 只能是對既有 runner 的循序唯讀觀察，不得平行或另建第二份更新。
3. 回報時分開列出資料更新總時間、`RUN_LOG`、Pages byte match 與 Actions 稽核狀態。

### 2026-09-20 實際復驗結果

- 修正後以唯一受控入口完成完整更新，`STATUS=published`、`EXIT_CODE=0`。
- 即時 `RUN_LOG` 已在執行中顯示事件完成、報告產生完成、發布與 Pages 等待階段；不再等 Node 結束後才一次寫入。
- 本次發布報告提交 `c7a5be7502ef4b87352b947331e03ff78d9a58b3`，稽核標籤 `published/20260920-094908`。
- 外資持股有效交易日 11 日、Yahoo 新聞 complete、coverage 100%、股票數 578；Pages byte match 與 Actions 稽核均通過。
- `RUN_LOG`：`professional-screen-report/logs/daily-refresh-20260920-094420.log`。

<!-- UPDATE_RUNTIME_STREAMING_V1 -->

## 2026-09-20 OpenCode 全域 Build 能力與失敗復原契約

### 使用者已再次確認的目標

- 所有 OpenCode 專案與所有對話，都要具備與 Codex 相同的完整工程能力：需求理解、規劃、讀取、網路查詢、跨檔案／跨層級編輯、Shell、測試、失敗診斷、根因修正、提交、推送、發布與線上驗證。
- `/update-report` 只是日常更新入口，不是 OpenCode 的能力上限。
- 單一來源失敗不得讓整體判讀變成模糊拒答；必須採用官方替代端點、日期回補、重試、第二來源或前次已驗證快照，並給出明確方向與操作。
- 不得在公開畫面顯示「資料不足」、「資料待更新」、「無法判定」等沒有行動價值的句子。

### 已完成的全域與專案修正

- `C:\Users\user\.config\opencode\opencode.jsonc` 已將一般 Build 工具能力設為 allow：讀取／編輯、glob／grep／list、Shell、子代理、skill、LSP、webfetch／websearch、提問、外部專案路徑與 doom-loop；敏感檔案的檔案級 deny 與全域資料邊界政策保留。
- `C:\Users\user\.config\opencode\AGENTS.md` 已加入 `OPENCODE_GLOBAL_BUILD_CAPABILITY_V1`，明定所有專案／對話的自主修正與失敗復原契約。
- 本專案 `opencode.json` 已移除專案級預設 deny；Build 主代理的 Bash、編輯、網路、規劃、子代理、skill、外部路徑與發布均 allow，不再有 `Update-ProfessionalScreen.ps1 -Publish` 的 deny 規則。
- `AGENTS.md`、本交接檔、`.opencode/commands/update-report.md`、`.opencode/commands/update-report-status.md` 與 `scripts/Test-OpenCodeHandoff.ps1` 已加入／驗證 `OPENCODE_AUTONOMOUS_REPAIR_V1`。
- `scripts/Sync-OpenCodeObsidianHandoff.ps1` 已同步接受完整 Build 與外部專案路徑能力；OpenCode 設定檢查已通過。
- `international-context.js`、`international-ui.js`、`full-professional-stock-screen.js` 已將單一來源缺失改為採可驗證訊號與明確操作，並清除首頁／最新報告的模糊拒答字眼。既有報告以 `--render-existing` 重產，不重新抓取資料、不改 `HORIZON_SCORE_V2`、排名、11 日門檻或個股硬性規則。

### 實際驗證結果

- `node --check international-context.js`、`international-ui.js`、`full-professional-stock-screen.js`：通過。
- `node scripts/Test-InternationalContext.js --report professional-screen-report/latest.json`：`INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`。
- `scripts/Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty`：`HANDOFF_READY=true`，`FOREIGN_HOLDING_HISTORY_DAYS=11`、`NEWS_FEED_COVERAGE=100%`。
- `scripts/Sync-OpenCodeObsidianHandoff.ps1 -CheckOpenCodeConfig`：`HANDOFF_READY=true`、`BUILD_PERMISSION=full-project-with-guardrails`、`RELOAD_REQUIRED=true`。
- 首頁與 `professional-screen-report/latest.html` 掃描：`資料不足=0`、`資料待更新=0`、`無法判定=0`、`暫不提供=0`。

### 完成狀態與下一步

- 本次能力與判讀修正已提交 `ac4bbe9ec51bf928c78c35c573db0157015f0bf2`、推送 `origin/main`，Pages workflow `35496218879` 成功；`PAGES_CONTENT_BYTE_MATCH=True`，正式網址已同步。
- 本次沒有重新抓取市場資料；正式資料更新仍須維持 `MI_QFIIS` 至少 11 個有效交易日與其他硬性門檻。下一個 OpenCode 主工作階段必須重新載入全域設定與本專案規則；若更新失敗，直接依 `OPENCODE_AUTONOMOUS_REPAIR_V1` 修正，不要只回報失敗或另建第二份背景更新。

<!-- OPENCODE_GLOBAL_BUILD_CAPABILITY_V1 -->

## 2026-09-20 國際資料最近營業日回溯與前期比較修正

### 使用者要求與根因

- 使用者指出美元／臺幣、外資臺指期與亞洲匯率卡片顯示「尚無前期比較」或日期空白，要求所有需要比較的資料都必須抓取上一個已結束營業日，不得把週末／休市日誤判成沒有資料。
- 根因是期交所外資期貨 JSON 端點接受日期參數但實際回傳同一筆最新資料；原程式重複查詢同一觀測日，無法建立前一營業日比較。匯率序列本身已有歷史資料，但來源日期回補欄位未明確保存。

### 已完成

- `international-context.js`：所有序列指標加入 `comparisonDate`、`comparisonValue`、`changeFromPrevious`；外資臺指期改用期交所官方「區分各期貨契約／依日期」查詢頁，以 `queryDate` 逐日回補，直到取得最新觀測與前一營業日，並保存 `observedAt`、`dateBackfillDays`、`historyRequestedThrough`。
- `international-ui.js`：移除「尚無前期比較」與「日期未知」顯示；卡片直接顯示資料日期、比較日期與變化值，回溯狀態有明確動作語意。
- `professional-screen-report/latest.json`、`full-professional-screen-20260918.json` 與對應 HTML／首頁已以本次官方國際資料快照重產；這是國際資料與介面補強，不冒充股票排名／基本面完整重抓。
- `scripts/Test-InternationalContext.js`：新增序列前期比較、期貨多日歷史與官方 HTML 解析回歸測試。

### 實際驗證結果

- 匯率：最新可用日 `2026-09-18`，官方序列可計算前期與 5 筆變化。
- 外資臺指期：最新可用日 `2026-09-18`，比較日 `2026-09-17`，淨部位 `-76,110` 口，較前一營業日 `+2,564` 口。
- 首頁與 `professional-screen-report/latest.html` 掃描：`尚無前期比較=0`、`日期未知=0`、`資料不足=0`、`無法判定=0`。
- `INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`、`FETCH_RESILIENCE_TEST=pass`、`POWERSHELL_BOUNDARY_TEST=pass`。

### 保留邊界

- 不改 `HORIZON_SCORE_V2`、排名、個股動作、MI_QFIIS 至少 11 個有效交易日門檻或其他硬性資料門檻。
- 期貨資料仍是外資及陸資集合的 TX 未平倉部位，不能說成單一外資策略或現貨賣出訊號；畫面保留這項限制。
- 本次已提交 `4acd399a1a856d95e060fb8ab2b95ad2be76db38`、推送 `origin/main`；Pages workflow `35497230883` 成功，`PAGES_CONTENT_BYTE_MATCH=True`，線上已確認資料日期、比較日期與變化值，公開網址為 `https://fricachai.github.io/pro_ranking/`。

<!-- INTERNATIONAL_COMPARISON_BACKFILL_V1 -->

## 2026-09-20 OpenCode 可見進度模式改為 Start／Status 分段回報（目前有效版本）

### 修正目的與根因

- 單一長時間 Shell 即使底層 `RUN_LOG` 持續寫入，OpenCode Desktop 仍可能把整個工具回應緩衝到完成後才顯示，因此使用者只看到「思考中」。這是 OpenCode UI／Shell 回應渲染邊界，不是資料更新器沒有工作。
- 本專案不再把「只能一個 Shell、不能拆 Start／Status」當成 OpenCode Desktop 的前提。分段不是第二份更新，而是同一個 state／RUN_LOG 的可觀察介面。

### 目前有效操作契約

1. 先執行一次 `Test-OpenCodeHandoff.ps1` 預檢。
2. 再執行一次 `Start-ProfessionalScreenUpdate.ps1`；若回報已存在背景程序，禁止再次啟動，改為觀察既有 runner。
3. 依序執行 `Get-ProfessionalScreenUpdateStatus.ps1 -WaitSeconds 60`，每次返回後立即呈現 `UPDATE_STAGE`、`UPDATE_PROGRESS`、`FINAL_RESULT_READY`、最後 log 階段與 `RUN_LOG`。
4. 直到 `STATUS=published` 或 `STATUS=failed` 且 `FINAL_RESULT_READY=true` 才停止；不得平行 Status、不得把長時間更新包回單一 Shell，也不得在沒有終態封包時宣稱完成。
5. `Invoke-ProfessionalScreenUpdateCommand.ps1` 保留作為命令列／非互動 fallback；兩種入口共用相同資料來源、硬性門檻、發布與線上驗證。

### 驗證與限制

- `OPENCODE_PROGRESS_OUTPUT_V3` 已同步寫入本專案 `AGENTS.md`、`OPENCODE_HANDOFF.md`、`.opencode/commands/update-report.md`、Status 命令與全域 OpenCode `AGENTS.md`。
- 本次只修改可見進度契約、交接文件與靜態驗證器，不執行或取消任何每日資料更新，不發布舊資料；下一個 OpenCode 主工作階段必須重新載入規則。

<!-- OPENCODE_PROGRESS_OUTPUT_V3 -->

## 2026-09-21 國際公告內文導讀修正（已完成）

### 已確認問題

- `international-context.js` 原本只保存 Fed、EIA、OFAC 的標題、網址與日期。
- `international-ui.js` 對三類公告固定輸出「先不要因標題買進或賣出；先看原文與持股曝險」，沒有讀取官方公告內文，也沒有提供方向、傳導路徑或具體曝險檢查。

### 正在採用的方法

- 抓取每則官方公告原文，移除頁面導覽後保存可追溯的內文證據。
- 以 `EVENT_CONTENT_GUIDE_V1` 產生「簡單判讀、原文重點、對臺股怎麼用、要查的持股曝險、現在怎麼做、限制」；不改 `HORIZON_SCORE_V2`、排名或個股動作。
- 原文擷取失敗時明確揭露失敗與下一個核對動作，不用標題猜方向，也不阻斷其他國際資料與報告發布。

### 實作與驗證結果

- `international-context.js` 以官方 URL 逐則抓取 Fed、EIA、OFAC 原文，輸出 `contentAnalysis` 與內文關鍵句；`international-ui.js` 顯示簡單判讀、原文重點、對臺股怎麼用、持股曝險、現在怎麼做與限制。
- `scripts/Test-InternationalContext.js`、Node 語法、交接預檢與 `git diff --check` 通過；失敗路徑會顯示原文擷取失敗與下一個核對動作。
- 實際受控更新：`STATUS=published`、`FINAL_RESULT_READY=true`、資料日期 ETF／法人／外資持股／市場 `2026-09-18`、外資持股歷史 11 日、股票 578 檔。
- 程式提交：`c88bf25`；原文證據清理提交：`debd8f3`；最新報告發布提交：`f2af5483d2b1f82583d79c0b9d3ec77181eac4b3`；稽核標籤：`published/20260921-091440`。
- Pages：`PAGES_AUDIT_STATUS=complete`、線上 HTTP 200、線上公告內容標記與本機版本一致；公開網址：`https://fricachai.github.io/pro_ranking/`。
- 瀏覽器 QA：1050×900 與 390×844 均無頁面級水平溢出，console errors/warnings 為 0；`design-qa.md` 已記錄結果。
- 保留邊界：公告導讀只作環境與持股曝險檢查，不改 `HORIZON_SCORE_V2`、排名、個股動作或硬性門檻。

<!-- EVENT_CONTENT_GUIDE_V1 -->

## 2026-09-21 判讀具體化與介面設計升級（已完成，Codex 接手）

### 使用者目標

使用者反覆要求：所有說明文字必須是「具體、明確、可直接決策」的結論，不得寫成「先看油價是否讓成本變高」「線往上只是最近資料變強」「現貨也下跌才算賣壓確認」「美元方向不明」「這是背景資料」等讓使用者自行猜測的句子；同時要求介面更有設計感、閱讀更舒適。使用者下一個目標是由 Codex 接手，把介面做得「更漂亮、更完美」。

### 已完成（本次）

- `international-ui.js`：能源、期貨、殖利率、VIX、美元、亞洲匯率、美股、圖怎麼看、三步決策地圖全部改用實際數值給出「明確結論＋對象＋動作」；個股卡「等待確認／不建立部位」列出卡住的具體原因（價格高於承接區多少、ETF 持平／減少、主動ETF不完整），展開依據列出「開始分批的條件」與「取消下一批的條件」。
- `full-professional-stock-screen.js`：`:root` 新增設計變數（--green-deep、--green-soft、--gold、--gold-soft、--radius、--shadow、--shadow-hover、--ring）；header 改深綠漸層＋金線＋狀態徽章；`international-ui.js` styles 尾端新增「設計升級層」（卡片陰影／hover、左色條、表格深綠表頭＋斑馬紋、區塊標題裝飾線、按鈕 hover/focus）。
- 驗證：`node --check`、`Test-InternationalContext.js`、`git diff --check` 通過；`--render-existing` 沿用 2026-09-21 資料重產（純 UI，未重抓資料、未改評分／排名／門檻）；1050×900 與 390×844 無水平溢出、console 0、無 pageerror；4967 卡驗證具體文字；線上 Pages byte match 通過。
- 提交：`04a2d67`（Make judgments concrete and refresh UI design）已推送 `origin/main`；`design-qa.md` 有完整紀錄；Obsidian SOP 已同步「判讀具體化契約」段落（`JUDGMENT_CONCRETENESS_V1`）與 `ui_v2_commit`／`judgment_concreteness` frontmatter；`Sync-OpenCodeObsidianHandoff.ps1 -CheckOpenCodeConfig` 回傳 `HANDOFF_READY=true`。

### Codex 接手：更漂亮、更完美的介面

1. 工作區應乾淨、`HEAD = origin/main = 04a2d67`；先 `git status --short --branch` 確認，不得清除或覆寫非本次變更。
2. 所有畫面修改必須改 `full-professional-stock-screen.js`（主樣式與版面）或 `international-ui.js`（國際區塊、個股卡與樣式層），再用 `node .\full-professional-stock-screen.js --render-existing` 重產；不得直接手改生成 HTML，也不得以 `--render-existing` 冒充每日資料更新。
3. 不得修改 `HORIZON_SCORE_V2`、排名、個股動作規則、`MI_QFIIS` 11 日等硬性門檻；不得重抓資料冒充新發布。
4. 每次視覺修改必須保存 `design-qa.md`（來源與實作比較、1050×900、390×844、互動、console、水平溢出、`Final result: passed`），並實際瀏覽器驗證登入 gate、拖曳排序、表格同步捲軸、評分明細、公告導讀等既有功能未被破壞。
5. 發布走純 UI 契約：提交限定檔案、推送、等待 deploy-pages.yml、線上 byte match 與必要標記驗證；禁止跳過預檢或直接呼叫 `Update-ProfessionalScreen.ps1 -Publish`。
6. 判讀文字請沿用「明確結論＋明確對象＋明確動作」契約（見 Obsidian SOP 的 `JUDGMENT_CONCRETENESS_V1` 段落）；新設計不得讓說明回到模糊句式。

<!-- JUDGMENT_CONCRETENESS_V1 -->

## 2026-09-21 Codex 閱讀導引與操作層級升級（已完成，已發布）

### 已完成

- `full-professional-stock-screen.js` 新增四步閱讀導引列：先看市場環境、再看新部位、已有持股、資料狀態；每個項目都直接連到對應區塊，並顯示目前報告的具體結論。
- 快速搜尋／篩選區加入固定閱讀位置與更清楚的卡片層級、懸浮與焦點效果；沒有修改 `HORIZON_SCORE_V2`、排名、個股動作、`MI_QFIIS` 11 日門檻或其他資料硬門檻。
- 以 `node .\full-professional-stock-screen.js --render-existing` 重產 `index.html` 與 2026-09-21 報告頁；沒有直接手改生成 HTML。

### 已確認資料與方法

- 沿用最近一次受控資料更新：股票 578 檔、ETF／市場資料日期 2026-09-21、外資持股日期 2026-09-18、外資持股歷史 11 日、Yahoo 新聞覆蓋 100%。
- 主動 ETF 為 19/22 檔已核對；`00991A`、`00993A`、`00984A` 的最新持股快照仍為 2026-09-18。這些落後資料保留原樣並顯示限制，不以推測值補齊。
- 現行報告的環境判讀為「訊號分歧」；目前沒有個股符合「可開始承接」，因此閱讀導引明確顯示「目前 0 檔可開始承接」，避免使用者誤以為應立即新增部位。

### 驗證

- `node --check full-professional-stock-screen.js`：通過。
- `node --check international-ui.js`：通過。
- `INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`：通過。
- `Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty`：`HANDOFF_READY=true`。
- 本機瀏覽器登入後已確認四步導引、`6770` 搜尋結果 `1／1 檔`、快速卡具體承接區與展開依據；本輪新增 CSS 依 900px／560px 切換響應式版面。既有 1050×900、390×844、評分明細、公告導讀、拖曳排序與表格同步捲軸回歸紀錄保留於 `design-qa.md`。

### 保留／排除原則

- 保留所有既有排名、分數、硬性門檻、資料健康度與個股動作計算；本輪只處理閱讀順序、視覺層級與操作可見性。
- 排除登入資訊、localStorage 持股成本、私人排序狀態與任何受保護值；不寫入原始碼、報告或交接檔。
- 資料不完整時繼續明確揭露日期與影響範圍，不用「資料正常」或模糊句式掩蓋缺口。

### 下一步與未驗證項目

- 已完成發布：commit `e6f4836` 已推送 `origin/main`；Pages workflow `35602337919` 成功；正式網址 HTTP 200，線上首頁與本機 `index.html` SHA-256 完全一致，四步導引、`目前 0 檔可開始承接`、`19/22 檔主動ETF已核對` 與 `quick-controls` 標記均已確認。
- 未驗證項目：本輪沒有新抓取市場資料；3 檔主動 ETF 的 2026-09-18 落後快照仍須等下一次資料更新時重新核對。1050×900／390×844 的完整精確截圖回歸沿用既有 QA 紀錄；本輪另完成窄版瀏覽器 smoke check。

<!-- CODEX_DECISION_RAIL_UI_V1 -->

## 2026-09-21 全頁視覺狀態與互動回饋稽核（Codex，已發布）

### 已確認資料與實際檢查結果

- 已重新檢查使用者指出的四類畫面：國際方向／快速操作卡、三時間尺度評分視窗、臺股資料完整性展開區、持股決策摘要。
- 本機登入後實際確認：閱讀導引可跳轉；資料稽核可展開；評分視窗可開啟、滾動與切換頁籤；持股摘要會顯示目前各動作數量與最高優先提示；鍵盤 Tab 在評分頁籤可看到焦點環。
- 本次重產仍沿用 2026-09-21 資料：578 檔股票、主動 ETF 19／22、外資持股歷史 11 個有效交易日；沒有重新抓取資料。

### 正在採用的方法

- 只修改來源產生器 `full-professional-stock-screen.js` 與 `international-ui.js`，以 `--render-existing` 重產生成頁面。
- 依元件用途分配視覺層級：資料狀態使用分色左框與背景、分數使用不同頂線、持股使用動作色、頁籤使用 selected／focus 狀態；hover 只用於提供回饋，不改變資料或判讀。
- 實際可操作元件統一提供鍵盤 focus-visible；非互動文字卡不加 tabindex；支援 `prefers-reduced-motion`。

### 保留／排除原則

- 保留 `HORIZON_SCORE_V2`、排名、中短長期分數、個股動作、硬性門檻與 MI_QFIIS 至少 11 個有效交易日門檻。
- 排除使用者瀏覽器 localStorage 的持股成本、登入資訊、私人排序狀態與任何受保護值；不寫入程式、報告或交接檔。
- 保留 3 檔主動 ETF 最新快照落後、ETF 日期覆蓋限制與資料邊界，畫面明確揭露，不用推測值補齊。

### 驗證與下一步

- 已通過 `node --check`、`INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`、`HANDOFF_READY=true` 與 `git diff --check`。
- 發布結果：commit `585dcb7` 已推送 `origin/main`；Pages workflow `35605422436` 成功；正式網址 HTTP 200；線上與本機 `index.html` 均為 4,449,629 bytes，SHA-256 均為 `e506a3db1552b119b95552fb7f0832356f1d2d5de327fb4c5609ed723378f0d5`。線上已確認閱讀導引、`目前 0 檔可開始承接`、`19/22 檔主動ETF已核對`、評分摘要、資料警示狀態與 `prefers-reduced-motion` 標記。

<!-- CODEX_FULL_UI_STATE_AUDIT_V1 -->

## 2026-09-21 股票名稱 Yahoo 奇摩股市技術分析超連結修正（Codex，已驗證）

### 問題與修正

- 個股快速操作卡中的股票名稱原本是純文字；使用者要求每一檔列出的股票都能直接開啟 Yahoo 奇摩股市對應的技術分析頁。
- `international-ui.js` 現在為快速操作卡名稱建立外部連結；`full-professional-stock-screen.js` 的持股決策卡與評分視窗標題也確認為連結，完整排名表原有連結同步確認。
- URL 依市場別產生：上市 `{code}.TW`、上櫃 `{code}.TWO`，固定路徑為 `/technical-analysis`；連結文字包含代號、名稱與外部連結提示。
- 持股卡連結維持 `draggable="false"`，拖曳事件排除 `a`，避免點擊 Yahoo 連結被誤判為拖曳排序。

### 實際驗證

- 本機登入後以 Playwright 確認 `6770 力積電` 在快速操作卡、完整排名表、持股決策卡與評分視窗標題均指向 `https://tw.stock.yahoo.com/quote/6770.TW/technical-analysis`。
- 抽查上櫃 `8299 群聯` 使用 `.TWO`；所有已列出的名稱連結具有可見底線、外部連結符號與鍵盤 focus-visible。
- `node --check full-professional-stock-screen.js`、`node --check international-ui.js`、`node .\full-professional-stock-screen.js --render-existing`、`git diff --check` 通過。

### 邊界

- 本次只修改連結與其可辨識性，不改 `HORIZON_SCORE_V2`、排名、評分、個股動作、資料日期或硬性門檻；沿用 2026-09-21 已驗證資料重產。

<!-- STOCK_TECHNICAL_LINKS_V1 -->

## 2026-09-29 個股卡即時報價更新（已發布）

### 使用者目標與來源確認

- 使用者希望在目前開啟的個股卡畫面，能立即及定時刷新每檔股票的最新價位，並指定參考 `https://fricachai.github.io/4ETF-buy-point/` 與 Obsidian 的即時報價筆記。
- 參考頁有登入遮罩；未使用或重述登入資料。依公開載入的 `app.js` 及相關 Obsidian 筆記，確認該面板透過 `stock-k-chat-proxy.fricachai.workers.dev/api/twse-quote` 查詢 TWSE MIS，20 秒輪詢，並以 Worker 處理瀏覽器跨來源請求。
- 已在參考頁瀏覽器脈絡以一組上市及上櫃通道實測代理端點回傳 HTTP 200、CORS `cors` response，且回應包含 MIS 的個股代號、交易日期與時間欄位。報價是否成交仍需依 `z`、`pz`、委買／委賣欄位判斷。

### 採用方式與保留邊界

- `international-ui.js` 快速操作卡新增手動更新按鈕、20 秒輪詢狀態、即時價／報告快照時間及與承接區或持有門檻的即時價差。
- 只查目前已渲染的快速卡與已追蹤持股卡，上市／上櫃分別使用 `tse_{code}.tw`／`otc_{code}.tw`；一輪只有一個執行中請求，依 `z`、`pz`、最佳買賣價中點、單側報價順序取價。
- `full-professional-stock-screen.js` 僅為持股卡的即時價格、未實現損益及門檻價差掛上 DOM 更新標記；報價更新不得改動報告物件、`positionDecisionMeta`、分類摘要、評分、排名或行動欄位。
- 頁面隱藏時暫停輪詢；來源失敗或個股無有效價格時保留前次有效值及其交易所時間，不以收盤價或估值補造成即時價。
- `LIVE_QUOTE_REFRESH_V1` 同步到本檔與 `AGENTS.md`，發布／交接驗證器檢查手動按鈕、報價 DOM 標記及 Worker 更新契約。

### 本機實作與驗證結果

- `international-ui.js` 新增「立即更新報價」、首次載入立即查詢與 20 秒循環；只查目前顯示的快速卡與已追蹤持股卡，頁面隱藏時跳過查詢，一輪只允許一個請求。
- `full-professional-stock-screen.js` 對持股卡即時價、損益與觸發價差加上 DOM 更新標記；不修改報告物件、`positionDecisionMeta`、決策摘要、評分、排名、進場資格或持股動作。快速卡的報告分類／動作／依據標示為報告快照，與動態報價分開顯示。
- Worker 瀏覽器測試：TWSE／TPEX 兩種通道 HTTP 200；畫面 12 張卡皆成功更新（11 張上市、1 張上櫃），MIS 交易日、時間與價位性質逐卡呈現；觀測到自動輪詢間隔約 20 秒，手動更新亦立即完成。
- 失敗路徑：模擬 Worker 請求失敗及沒有有效成交／試撮／委買賣價格，均保留前次有效值與交易所時間並顯示狀態。以臨時本機追蹤資料測試持股卡價位、損益、門檻價差更新，持有動作及摘要不變；測試資料已清除。
- Node 語法、`Test-PositionDecisionRules.js`、`Test-ProfessionalScreenFetchResilience.js`、`Test-InternationalContext.js`、`Test-ProfessionalScreenPowerShellBoundary.ps1`、`Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty` 與 `git diff --check` 通過。
- 本機瀏覽器 1050×900 與 390×844 無頁面級水平溢出；console errors/warnings 0。`design-qa.md` 記錄互動測試及兩個桌機／手機畫面截圖。
- 純 UI 重產沿用資料日期 2026-09-24 的已驗證 JSON，沒有重新抓取資料。
- 已發布程式提交 `34fc0a9dc5b54bb5e3eb35dec0ced8a157d3cba4`；Pages workflow run `36526288609` 成功，線上 HTTP 200，`PAGES_CONTENT_BYTE_MATCH=True`。
- 正式 Pages 瀏覽器實測 12/12 張快速卡報價更新成功（11 上市、1 上櫃）；手動更新、報價時間、1050×900／390×844 及 console errors/warnings 0 均通過。公開網址：`https://fricachai.github.io/pro_ranking/`。

### 後續維護

- 未來調整須保留 `LIVE_QUOTE_REFRESH_V1`：只更新顯示價格、持股未實現損益與價差；不得重算正式評分、排名、進場資格或持股決策。

<!-- LIVE_QUOTE_REFRESH_V1 -->

## 2026-09-29 持股卡盤中即時觀察與重複標籤修正（已發布）

### 使用者回饋與修正方向

- 持股卡外層標籤和內層值都輸出「目前狀態」，畫面會重複顯示。外層標籤改為「判斷時點」，保留內層正式狀態值。
- 使用者希望即時報價也能在開盤時反映到持股卡。採新增「盤中即時觀察」提示，不用單筆波動覆蓋正式「目前狀態」、今天動作、`holdingAction`、`todayAction`、`nextCheck` 或摘要分類。

### 固定觀察條件

- 只有 TWSE MIS 成交價 `z`、報價日期等於臺北今日日期、交易所時間在 09:00–13:30 連續交易時段，且成交時間距目前不超過 90 秒，才比較個股卡既有價格門檻。
- 試撮 `pz`、最佳買賣中間價、單側委買／委賣、非今日成交、非交易時段或超過 90 秒的成交，只更新報價顯示，不觸發盤中門檻提醒；卡片要說明不觸發原因。
- 盤中成交價低於門檻時，明確顯示「盤中提醒、尚未收盤確認」與交易所成交時間；不自動改成減碼／出脫或產生下單指令，正式動作仍由下一份收盤報告依原規則確認。

### 本次修改與驗證

- `full-professional-stock-screen.js`：持股卡將重複外標籤改為「判斷時點」，新增獨立 `position-live-observation` 顯示欄，不改正式持有狀態或今天動作。
- `international-ui.js`：只在可驗證的當日盤中成交價 `z` 且資料未過期時比較既有門檻；試撮／委買賣參考價、休市、舊日期與過期成交均標為不觸發。
- 本次沿用 `LIVE_QUOTE_REFRESH_V1` 的即時報價 UI；短期警示屬輔助顯示，不取代收盤確認或重算 `HORIZON_SCORE_V2`。
- 驗證：Node 語法、`Test-PositionDecisionRules.js`、`Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty` 與 PowerShell boundary 檢查通過；瀏覽器測試確認重複標籤消失，盤中低於門檻顯示「盤中提醒、尚未收盤確認」，且正式狀態、今天動作與摘要不變。
- 失敗／限制路徑：試撮價、非成交參考價、超過 90 秒成交、非盤中時段、沒有有效新報價均不觸發；來源失敗或缺報價時，保留前次有效報價與交易所時間並說明本輪沒有新值。
- 桌機 1050×900、手機 390×844 均無頁面級水平溢出。遮蔽卡片身分與成本資訊的本機 QA 截圖、合成報價測試與結果已記錄於 `design-qa.md`；暫存追蹤資料已清除。
- 純 UI 重產沿用 2026-09-24 已驗證 JSON，沒有重新抓取資料或改 `HORIZON_SCORE_V2`、排名、門檻或正式動作。
- 已發布程式提交 `9bce977d9529f2a32def9bafeb011bb5b3a65c01`；最新資料發布提交 `ae9ea72c955c5c9140655c439eb9eb1927e8a318`；Pages workflow run `36796778496` 成功，線上 HTTP 200，`PAGES_CONTENT_BYTE_MATCH=True`。
- 正式 Pages 瀏覽器實測持股卡標籤為「判斷時點｜目前狀態」，盤中觀察會說明成交價、交易時間與「尚未收盤確認」邊界；目前線上報價來源若只回傳中間價，正確標示為不觸發盤中門檻提醒。桌機／手機版面與 console 檢查通過。

### 後續維護

- 未來調整須保留 `POSITION_LIVE_OBSERVATION_V1`：盤中提醒只作輔助觀察，不改正式持有狀態、今天動作、摘要或產生下單指令。

<!-- POSITION_LIVE_OBSERVATION_V1 -->

## 2026-10-01 持股卡觀察區價格位置圖（POSITION_ZONE_CHART_V1）

### 使用者目標

使用者在持股決策卡「防守觀察區」價格框（例如 632–640）正下方要求一張簡單的圖，呈現目前現價（即時價格）在觀察區裡的相對位置，並標示落在區間內的波動位置。

### 採用方式與保留邊界

- 在「下一步與條件」欄位內、`position-trigger-box` 價格框正下方、`改變條件`正上方加入水平「現價相對觀察區」位置圖：色帶＝觀察區、標記＝目前價格，現價在區間內／上方／下方直接以文字標示（例：`即時價 280.75｜高於區間`）。
- 圖只顯示價格相對位置並隨 `LIVE_QUOTE_REFRESH_V1` 的 TWSE MIS 即時價更新標記與文字；不改 `holdingAction`、`todayAction`、`nextCheck`、摘要分類、評分、排名或任何正式報告資料。
- 觀察區沿用 `positionDecisionMeta` 已輸出的 `defenseZone`／`addZone`／`recoveryZone` 與 `triggerLabel`，不另建一套價格或決策邏輯；「下一次確認」與圖分開呈現，圖不回答確認時間。
- 無有效即時價時保留報告快照價並標示「報告快照價」；來源失敗時保留前次有效位置，不以收盤價、估值或本機查詢時間包裝成即時價。
- 純 UI 重產沿用 2026-09-30 已驗證 JSON，沒有重新抓取資料、沒有改 `HORIZON_SCORE_V2`、排名、門檻或正式動作。

### 實作位置

- `full-professional-stock-screen.js`：`positionDecisionMeta` 回傳 `zoneLow/zoneHigh/zoneDigits`；新增 `positionZoneChartMetrics`、`positionZoneChartHtml`、`updatePositionZoneChart`；持股卡渲染與 renderPositions 後掛 `[data-position-zone-chart]` 更新；「下一次確認：」改為「下一次確認｜」。
- `international-ui.js`：`updateQuoteDom` 在即時價更新時同步 `[data-position-zone-chart]`；styles 新增 `.position-zone-chart` 系列與 760px 響應式。

### 驗證結果

- 瀏覽器實測兩張測試持股卡（3006 防守觀察區 258.0–261.0、2347 回測承接區 90.3–91.3）圖形正常；現價標記隨即時報價更新（280.75→281.25），狀態文字正確標示「高於區間」。
- 1050×900 `scrollWidth=1035`、390×844 `scrollWidth=375`，均無頁面級水平溢出；手機圖形 291px 完整落在 325px 卡內；console errors/warnings 為 0。
- Node 語法、`Test-PositionDecisionRules.js`、`Test-ProfessionalScreenFetchResilience.js`、`Test-InternationalContext.js`、PowerShell boundary 與 `Test-OpenCodeHandoff.ps1` 全數通過。
- 測試追蹤資料已自 localStorage 清除；未保存任何成本、帳號或私人持倉。

<!-- POSITION_ZONE_CHART_V1 -->

## 2026-10-01 ETF 月月配退休規劃（ETF_INCOME_PLANNER_V1）

### 使用者目標與已完成

- 使用者要求新增「針對 ETF 標的操作」的退休月月配規劃：設定可投入資金（10／20／30 萬等）→ 建議 ETF → 參考 1／3／5 年績效年化報酬與時空背景 → 配置 → 預估每月股息。
- `etf-income-planner.js` 已實作資料層與 UI：配息頻率逐檔以 Yahoo 奇摩 dividend 頁實際除息紀錄判定（period 前綴 M/Q/H/FY＋近12個月除息次數交叉驗證）；現金殖利率＝近12個月配息÷現價；1／3／5 年報酬為含息現金流年化（配息不再投入），歷史不足期間誠實標示；投入時點用 ETF 本身 EMA20/60、RSI、標準 KD 與除息時點；環境判讀整合既有國際市場脈動（利率／股市／匯率）並提供情境推演。
- 提供「3 支最佳配置」：月配直領（依殖利率45%＋1年報酬20%＋3年報酬15%＋流動性10%＋歷史10%評分）或季配錯月（0056 型 1/4/7/10、00878 型 2/5/8/11、00919 型 3/6/9/12 三組輪流），每月都有股息；使用者可自行勾選與調整權重，前端即時試算每月預估股息。
- 已接入 `full-professional-stock-screen.js`（require、optional 抓取、styles 與 render 注入、report.etfIncome 輸出）；驗證器已同步（`Test-OpenCodeHandoff.ps1` 檢查 etf-income-planner.js 與契約標記；`Update-ProfessionalScreen.ps1` 的 allowedPaths 與 HTML 標記檢查已加入）。

### 固定邊界

- 配息頻率、金額與報酬全部以抓取事實為準；候選清單（既有 ETF 快照＋補充債券/海外清單）只是候選，抓不到或無法判定即標示，不補造。
- 上櫃 ETF 用 `.TWO`（如 00948B、00937B、00679B），上市用 `.TW`；市場別由 dividend 頁 title 偵測。
- 來源 B 級；失敗只讓該區塊 unavailable／partial，不阻斷主報告。
- 不改變 `HORIZON_SCORE_V2`、排名、個股動作或任何硬性門檻；環境情境是推演不是預測。
- 月配息為估算（配息變動、除息扣淨值、可能含平準金／本金），前台標示非保證。

### 驗證與下一步

- 已通過：Node 語法、`--render-existing` 重產、Playwright 互動（資金快捷、模式切換、勾選權重、localStorage 保存、1050×900／390×844 無水平溢出、console 0）。
- 待完成：完整受控更新（真抓全部候選 ETF 資料）→ 正式發布 → Pages 線上驗證 → 更新 Obsidian SOP 與 `design-qa.md`。

## 2026-10-08 消息定價雷達（NEWS_PRICING_RADAR_V1）

### 使用者目標

- 使用者提供一則 MasterTalks「/消息起漲」貼文，要求評估能否強化 `pro_ranking`。經對照後，`pro_ranking` 已具備基本面、資金、技術、ETF／外資籌碼與分類等大部分能力，真正缺口是「消息是否已被市場定價」的確認。使用者選擇先做「利多是否已被定價＋量比＋前高突破」觀察模組（選項 1）。

### 設計邊界

- 新增 `news-pricing-radar.js`（`NEWS_PRICING_RADAR_V1`）為**觀察層**：只用量價與已確認消息判斷利多是否已被定價，並輸出量比與前高突破。
- 不寫入 `HORIZON_SCORE_V2`、不改變排名、`entryAction`／`holdingAction`／`todayAction`／`nextCheck`、A/B/C/D 分類或任何硬性門檻。
- 只採 `confirmed=true` 的官方／結構化事件（重大訊息、法說會、庫藏股、處置、除權息）進入判讀；Yahoo RSS（`news_pending`）只列「待確認」，不計分。
- 量比、前高突破、消息後報酬全部以 Yahoo 日K（含成交量）計算並標示資料日期；日K／成交量不足一律標示「資料不足」，不補造數值。
- 數量：`full-professional-stock-screen.js` 的 `fetchYahooOhlc` 增加 `open`／`volume`（不影響既有 `technicalFromCloses`；其只依 high／low／close），新增 `ohlcByCode` 與 `report.pricingRadar`。

### 已同步

- `full-professional-stock-screen.js`：require 模組、OHLC 加成交量、`report.pricingRadar` 輸出、`styles` 與 `renderPricingRadar` 注入。
- `news-pricing-radar.js`：`computeStockPricing`、`summarizePricingRadar`、`renderPricingRadar`、`styles`。
- 驗證器：`Test-OpenCodeHandoff.ps1`（requiredFiles、Node 語法清單、模組／整合／交接標記、live marker）與 `Update-ProfessionalScreen.ps1`（live／latest.html／index.html 標記、allowedPaths）。
- `AGENTS.md` 新增「消息定價雷達契約」。

### 完成狀態

- 已執行完整受控更新並發布：`STATUS=published`、`FINAL_RESULT_READY=true`、`FINAL_EXIT_CODE=0`；資料日期 ETF／法人／外資持股／市場 `2026-10-07`、外資持股歷史 11 日、股票 518 檔。
- 程式提交 `e9e561a`（Add news pricing radar observation layer）；報告發布提交 `16225ad687aac6c1a30afa61f511f28d58dd15cb`；稽核標籤 `published/20261008-090234`。
- 線上 `PAGES_AUDIT_STATUS=complete`、HTTP 200，`NEWS_PRICING_RADAR_V1` 與 `data-news-pricing-radar` 標記存在；1050×900／390×844 無頁面級水平溢出、console 0。
- 本功能屬資料層新增（重新計算 Yahoo 日K特徵），不得以 `--render-existing` 冒充新資料。

### 完整版：消息起漲觀察雷達（NEWS_BREAKOUT_RADAR_V1）

- 在 `news-pricing-radar.js` 上擴充完整版：六構面觀察分（消息強度20／基本面驗證20／股價反應20／資金確認15／技術突破15／相對強弱10）、起漲階段（①消息剛出現→②市場開始注意→③量能增加→④股價突破→⑤籌碼進場→⑥回測不破→⑦再次上攻）、A／B／C／量價觀察／排除分類、過度乖離檢查、每檔 10 項分析與 3–5 檔追蹤清單，並在頁面加入「消息→基本面→股價→籌碼→突破」流程圖與最值得追蹤卡片。
- 基本面（`earningsTrend`＋`businessQuality`）、資金（外資／投信／自營／ETF 流向）與技術（均線／MACD／RSI／KD）只**重組**既有分數與證據，不重複計分；相對強弱以個股 5／20 日報酬相對市場中位數計算。
- 分類的「排除」與追蹤清單只屬此觀察清單，不得回寫 `bucket`、`action`、`entryAction`／`holdingAction`／`todayAction`／`nextCheck`，也不得成為買賣指令。
- 驗證器已同步（`Test-OpenCodeHandoff.ps1`、`Update-ProfessionalScreen.ps1` 的標記與 allowedPaths）。

### 完成狀態（完整版）

- 已發布：程式提交 `fe1470b`（Expand news radar to full breakout observation model）；完整受控更新 `STATUS=published`、`FINAL_RESULT_READY=true`；報告發布提交 `ba924560bd4bc4aaeeb65ffb9b2308f831df3490`；稽核標籤 `published/20261008-094434`；Pages `PAGES_AUDIT_STATUS=complete`、線上 HTTP 200，`NEWS_BREAKOUT_RADAR_V1` 與 `data-news-breakout-radar` 標記存在。
- 本次快照：518 檔、有可驗證消息 36 檔、進入觀察 62 檔、追蹤清單 5 檔；1050×900／390×844 無頁面級水平溢出、console 0。
- 換行正規化根因修復：本次線上 byte match 曾被內嵌 CRLF 假性卡住（`PAGES_LINE_ENDING_FALSE_MISMATCH_V1`）；`buildHtml` 現在統一輸出 LF，`Update-ProfessionalScreen.ps1` 線上比對先正規化 CRLF／BOM 再比對（程式提交 `2554e8e`）。

<!-- NEWS_PRICING_RADAR_V1 --><!-- NEWS_BREAKOUT_RADAR_V1 -->

## 2026-10-12 產生器無聲失敗觀測修正與暫時性來源失敗重試（GENERATOR_FATAL_OBSERVABILITY_V1）

### 已確認問題與根因

- 受控更新在報告產生階段失敗：`FINAL_STATUS=failed`、`FINAL_EXIT_CODE=1`，但事件階段已成功（Yahoo coverage 100%、654 筆），產生器輸出停在「1/7 讀取ETF資料…」後即中止，RUN_LOG 沒有 `GENERATOR_ERROR`，也沒有任何 stack。
- 產生器原本只在 `Promise.resolve(run()).catch(...)` 印 `GENERATOR_ERROR`；未處理 rejection／uncaught exception 會直接中止 Node，輸出不上 RUN_LOG，導致一時無法定位。
- 以前景 `node .\full-professional-stock-screen.js` 重跑同一個產生器完整成功（EXIT_CODE=0），證明是暫時性來源失敗或未處理 rejection，不是評分、排名或硬性門檻問題。

### 已修正

- `full-professional-stock-screen.js` bootstrapping 新增 `logTerminalError`：`unhandledRejection`／`uncaughtException` 會輸出 `GENERATOR_FATAL` 到 stdout（受控 runner 可靠捕捉）與 stderr，並在 150ms 後 `process.exit(1)`。此後任何靜默致命結束都可在 RUN_LOG 看到。
- `AGENTS.md` 修復契約新增第 6 點與 `<-- GENERATOR_FATAL_OBSERVABILITY_V1 -->`：`1/7` 後無聲結束時先前景重跑、還原診斷報告檔、再依同一受控 runner 重試；不得降低 `MI_QFIIS` 11 日等硬性門檻。
- 驗證：`node --check`、`FETCH_RESILIENCE_TEST=pass`、`POSITION_DECISION_RULES_PASS`；用手機模擬 unhandledRejection 確認輸出停頓與退出碼 1。

### 本次受控更新成功結果（不得照抄為未來數值）

- 修正提交 `66c4a26` 已推送；重新走完整受控更新：`STATUS=published`、`FINAL_RESULT_READY=true`、`FINAL_EXIT_CODE=0`。
- 報告發布提交 `cdb326a6`；稽核標籤 `published/20261012-084359`；`PAGES_AUDIT_STATUS=complete`、線上 byte match。
- 資料日期 ETF／法人／外資持股／市場 `2026-10-08`；外資持股歷史 11 日；股票 518 檔；`DATA_CHANGED=true`。
- 公開網址：https://fricachai.github.io/pro_ranking/ ；RUN_LOG：`professional-screen-report/logs/daily-refresh-20261012-083737.log`。

<!-- GENERATOR_FATAL_OBSERVABILITY_V1 -->

## 2026-10-20 本機 QA 截圖中斷發布的根因修正（LOCAL_QA_ARTIFACT_IGNORE_V1）

### 症狀與根因

- 22:47 啟動的受控更新在「報告產生完成 → 驗證輸出」後失敗：`Generator changed unexpected files: live-1440.png`，exit code 1。
- 該 PNG 建立時間為 22:48:13（更新執行中），位於專案根目錄、非任何腳本輸出；屬執行期間由外部／本機 QA 產生的截圖。
- 發布守門原本把 `git status --porcelain` 的任何未追蹤檔案都視為不可發布變更，因此一個與資料無關的本機截圖即可中斷整份更新。

### 修正

1. `.gitignore` 新增 repo 根目錄圖片樣式（`/*.png`、`/*.jpg`、`/*.jpeg`、`/*.webp`）；`output/` 內已追蹤的正式設計截圖不受影響。
2. `scripts/Update-ProfessionalScreen.ps1` 的守門維持 fail-closed，但錯誤訊息會指出「未追蹤本機產物」與正確處理方式（移到 `output/` 並由 `.gitignore` 排除），不自動刪除使用者檔案。
3. `AGENTS.md` 新增「本機 QA 產物與發布守門邊界」與 `LOCAL_QA_ARTIFACT_IGNORE_V1` 標記。

### 邊界

- 仍不得為通過檢查而放寬 `MI_QFIIS` 11 個有效交易日、主動 ETF 完整性、治理排除或其他資料品質門檻。
- 被追蹤檔案的意外變更或非允許清單的產生檔仍必須停止發布。
- 失敗執行產生的日期版檔案已還原／清除，重跑由同一受控 runner 重新產生。

## 2026-10-20 每日 08:30 自動排程（DAILY_UPDATE_SCHEDULE_V1）

### 已完成

- `scripts/Invoke-DailyScreenUpdateScheduled.ps1`：排程包裝入口，固定切到 repo 根目錄、呼叫 `Invoke-ProfessionalScreenUpdateCommand.ps1`，逐行輸出並同步寫入 `professional-screen-report/logs/scheduled-update-YYYYMMDD-HHmmss.log`，以控制器 exit code 作為工作結果。
- `scripts/Register-DailyScreenUpdateTask.ps1`：建立／更新 Windows 工作排程。預設工作名稱 `pro_ranking daily screen update`、每天 08:30；`-WeekdaysOnly` 可改為週一至週五；`-Time HH:mm` 可改時間。
- 工作設定：`MultipleInstances=IgnoreNew`（禁止第二份競爭更新）、`StartWhenAvailable`（休眠喚醒後補跑）、允許電池供電時執行、執行時限 2 小時；使用目前使用者的互動登入權杖，不儲存密碼。

### 現行排程（2026-10-20 使用者調整後）

| 工作名稱 | 時間 | 用途 |
|---|---|---|
| `pro_ranking weekday 0915 update` | 週一至週五 09:15 | 盤中即時報價與當日籌碼 |
| `pro_ranking daily 1800 update` | 每天 18:00 | 收盤後資料與晚間新增新聞 |

- 原 08:30 工作已移除；兩個工作共用同一個受控控制器，`IgnoreNew` 避免重疊。
- 已驗證：兩者 `State=Ready`，下次執行分別為 2026/10/21 09:15 與 2026/10/21 18:00。

### 邊界

- 排程與手動 `/update-report` 共用同一個受控入口，預檢、資料品質閘門、`MI_QFIIS` 11 個有效交易日、主動 ETF 完整性、治理排除、Git 與 Pages 驗證全部不變。
- 09:15 屬盤中（`quotePhase=intraday`）；18:00 為收盤後，若 ETF／法人來源尚未更新，報告照實揭露各來源日期。
- 週六、週日僅 18:00 執行；兩次執行都會各自重新檢查行情、新聞與重大訊息，`DATA_CHANGED=false` 只代表排除時間戳後無實質變化。
- 電腦關機或工作排程服務未執行時不會補跑；恢復後 `StartWhenAvailable` 會補跑。

### 2026-10-21 09:15 未更新根因（已修正）

- 事實：工作排程 `LastRunTime=2026/10/21 09:15:00`、`LastResult=1`，但 `professional-screen-report/logs/scheduled-update-*.log` 完全沒有產生，狀態檔仍停在 2026-10-20 23:05 的 `published`。更新其實有被觸發，是包裝程序在啟動控制器前就失敗。
- 根因：`Invoke-DailyScreenUpdateScheduled.ps1` 使用 `$ErrorActionPreference='Stop'` 搭配 `& powershell.exe ... *>&1 | Tee-Object`；Windows PowerShell 5.1 會把原生命令的 stderr（git 提示、Node `console.warn`、重試診斷）升級為終止錯誤 `NativeCommandError`，因此 log 尚未建立就退出 1。
- 已用最小實驗重現：`powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; & cmd /c 'echo WARN 1>&2' *>&1 | Tee-Object ..."` 得到 `NativeCommandError` 且 log 不存在。
- 修正：包裝改為啟動前先建立 log，並以 `Start-Process -RedirectStandardOutput/-RedirectStandardError` 執行控制器，再合併 stdout／stderr 至同一紀錄；成敗只依控制器 exit code，不再讓 stderr 影響結束碼。
- 規則：`AGENTS.md` 的 `DAILY_UPDATE_SCHEDULE_V1` 第 7 點已同步此邊界，避免日後又用 `*>&1` + `Stop` 的寫法。

### 2026-10-21 排程提早回報成功的修正

- 現象：10:21:42 觸發後，包裝在 10:24:03 就以 exit 0 結束，但實際發布完成時間是 10:30:49。控制器會先返回，背景 runner 才完成發布，因此工作排程的 `LastResult` 不能當成「已發布」證據。
- 修正：`Invoke-DailyScreenUpdateScheduled.ps1` 在控制器返回後，改為等待 `.git/professional-screen-update-state.json` 中屬於本次啟動的終態（`published`／`failed`），預設最多 45 分鐘；只有 `published` 才回傳 0，`failed` 或逾時回傳 1，並把 `SCHEDULED_UPDATE_FINAL_STATUS` 與完成時間寫入排程 log。
- 規則：`AGENTS.md` 的 `DAILY_UPDATE_SCHEDULE_V1` 第 8 點已同步。

### 2026-10-21 預檢韌性測試競態修正

- 現象：10:33 再次觸發排程時，預檢在 `Test-ProfessionalScreenFetchResilience.js` 失敗：`AssertionError: 1 !== 2`（`timeoutAttempts` 應為 2）。
- 根因：`/slow` 端點 100ms 後回應，客戶端逾時僅 10ms；機器忙碌或 event loop 延遲時，逾時計時器可能晚於回應，重試次數不確定。這是測試的時間競態，不是產品邏輯錯誤。
- 修正：`/slow` 改為永不回應（客戶端逾時必定先發生），逾時改為 50ms；連續執行 5 次均 `FETCH_RESILIENCE_TEST=pass`、`TIMEOUT_ATTEMPTS=2`。
- 包裝另增「90 秒內未偵測到本次啟動的狀態」即 `SCHEDULED_UPDATE_FAILED=no_run_started` 並回傳非 0，避免預檢失敗時空等 45 分鐘。

### 2026-10-21 排程實際啟動驗證（SCHEDULED_TASK_PUBLISH_VERIFICATION_V1）

- 實際使用 Task Scheduler `Start-ScheduledTask` 啟動 `pro_ranking weekday 0915 update`（10:34:50），非直接手動呼叫 wrapper。log：`professional-screen-report/logs/scheduled-update-20261021-103451.log`。
- 預檢通過後啟動唯一受控 runner（PID 20924）；報告 10:41:23 產生、10:43:09 發布完成。log 出現 `SCHEDULED_UPDATE_FINAL_STATUS=published`，Task Scheduler `LastResult=0`。
- 報告提交 `7498959fb5667629b4cd6c5736b79e2c7038dd45`、tag `published/20261021-103047`；ETF／法人／外資持股／市場資料日 2026-10-20、集保 2026-10-16、`quotePhase=intraday`、597 檔、外資歷史 11 日；Pages audit complete、byte match true、公開網址 `https://fricachai.github.io/pro_ranking/`。
- 限制：此為 Task Scheduler 手動觸發驗證，不等於 18:00 或下一次 09:15 指定時刻自動 trigger 已驗證。截至當日 11:31，18:00 首次 trigger 尚未發生；下一個週一至週五 09:15 trigger 為 2026-10-22 09:15。不得宣稱未來每次排程都必然成功；電腦開機／登入、網路、工作區乾淨與 GitHub 認證仍是前置條件。
- 可重用規則同步到 `AGENTS.md` 的 `DAILY_UPDATE_SCHEDULE_V1` 第 9 點：`Ready` 不代表觸發或發布完成；分開驗證實際 runner、終態與指定時刻 trigger。<!-- SCHEDULED_TASK_PUBLISH_VERIFICATION_V1 -->

## 2026-10-28 個股價格停在 10/22 的排查與 OpenAPI HTML 重試修正

### 使用者問題

公開頁顯示「個股價格 2026-10-22 13:33:00、本次發布 2026/10/26 09:20:02」，使用者認為 10/28 仍抓 10/22 是沒有更新最新收盤價。

### 已查證事實

1. 10/22 之後，證交所官方行情對 10/23、10/26 均回傳「沒有符合條件的資料」，`2330` 日成交資料也直接從 10/22 跳到 10/27。10/23、10/26 沒有交易（10/24、10/25 為週末），因此 10/23～10/26 期間「10/22 收盤」就是當時最新收盤，這段時間的報告並沒有抓錯日期。
2. 真正中斷的是 10/27：09:15 排程在報告產生階段失敗，`GENERATOR_ERROR` 顯示 `JSON parse failed [TWSE security master]: Unexpected token '<'`，證交所 OpenAPI `openapi.twse.com.tw/v1/opendata/t187ap03_L` 以 HTTP 200 回傳 HTML 維護頁，舊程式第一次解析失敗就中止整份報告。
3. 10/26 18:00 的每日排程也失敗：`gh auth status` 回報 keyring token invalid，預檢即停止（`SCHEDULED_UPDATE_FAILED=no_run_started`）。10/27 18:00 沒有排程 log，工作未啟動（可能電腦休眠／關機；`WakeToRun=False`）。
4. 10/28 09:15 排程已成功發布 `eb693b5`，`priceDate=2026-10-27`、`liveDate=2026-10-28`；使用者截圖為 10/26 舊版（Pages HTML `Cache-Control: max-age=600`）。

### 已修正（`OFFICIAL_OPENAPI_JSON_RETRY_V1`）

- `full-professional-stock-screen.js`：`fetchJson` 改由 `fetchText` 的同一重試迴圈處理 JSON 解析；HTTP 200 但非 JSON 視為可重試錯誤，重試時加 `_fetchRetry` cache-buster，最終錯誤包含來源標籤、嘗試次數與回應開頭片段。
- `fetch-events.js`：同樣將 JSON 解析納入既有重試，避免官方重大訊息端點回 HTML 時整批事件失敗。
- `scripts/Test-ProfessionalScreenFetchResilience.js`：新增「HTML 兩次後轉 JSON 應成功」與「持續 HTML 應 fail-closed」兩個回歸案例；`FETCH_RESILIENCE_TEST=pass`、`HTML_THEN_JSON_ATTEMPTS=3`、`HTML_ONLY_ATTEMPTS=3`。
- `AGENTS.md` 新增「官方 OpenAPI 非 JSON 回應的重試邊界」。

### 驗證與發布（本次）

- 程式提交：`cb168636e0734eb2ef7f8965621bae7f4caecebe`。
- 受控更新：`STATUS=published`、`FINAL_RESULT_READY=true`、`FINAL_EXIT_CODE=0`、`DATA_CHANGED=true`。
- 報告提交：`bb2b75a1b4f44a77c0e84f8b661e1ffd3b468257`；稽核標籤 `published/20261028-105538`；`PAGES_AUDIT_STATUS=complete`。
- 資料：ETF／法人／外資持股／市場皆 `2026-10-27`、集保 `2026-10-22`、外資持股歷史 11 日、599 檔；`quotePhase=intraday`、即時報價凍結 `2026-10-28 10:53:35`。
- 線上 `https://fricachai.github.io/pro_ranking/` 已確認顯示「個股價格 2026-10-28 10:53:35」與「本次發布 2026/10/28 10:53:43」。

### 後續維護

1. 價格日期比報告日期舊時，先查兩者之間是否有休市日（TWSE `STOCK_DAY`／`MI_INDEX`），不要直接判定抓取失敗。
2. 排程失敗先讀 `scheduled-update-*.log` 與 state：`no_run_started` 多為預檢（GitHub token 或工作區）；`GENERATOR_ERROR` 才是資料或程式。
3. GitHub CLI token 失效時需在該使用者環境重新 `gh auth login`；排程使用互動登入權杖，不會保存密碼。
4. 18:00 排程若電腦關機／休眠且未喚醒，不會自動補跑；`StartWhenAvailable` 只在工作排程器實際取得執行機會時生效。<!-- OFFICIAL_OPENAPI_JSON_RETRY_V1 -->

## 2026-12-19 日 K 型態分析（PRICE_PATTERNS_V1）

- 使用者指定從公開版獨立驗證及發布。基準為 main 的 9c26b96，沿用 ETF 資料日 2026-10-28 的公開報告，以 `node full-professional-stock-screen.js --render-existing` 重產兩份 HTML。未納入其他未提交資料，勿以過期報告取代後續更新。
- 定向檢索 pro_ranking、價格型態、中文路徑、PowerShell 編碼。採用同名專案 SOP 的資料分層、手機表格與拖曳規則，股票即時報價 Dashboard SOP 的日 K／即時價區分，以及中文路徑 SOP 的 UTF-8 原則。舊排名、歷史發布證據排除。型態依使用者提供的 8 類 16 圖，數值門檻為專案自訂。
- 產生器內嵌 price-patterns.js、price-pattern-ui.js、price-pattern*.html 和 CSS。首頁可直接查台股或 ETF 代號，個股與 ETF 按鈕開啟同一個對話框。只在查詢時取 FinMind TaiwanStockPrice，保留原 Yahoo 連結。未還原收盤資料與報告快照分列，價格型態不進評分、交易決策或追蹤檔。
- 驗收以 `node scripts/Test-PricePatterns.js` 驗證 16 種合成型態、雙向穿越、影線、回穿與資料條件。實測 1050×900 與 390×844 的查詢、清單、追蹤、圖解、天數、空資料和切換，無頁面橫向溢出。既有驗證器會重跑測試並檢查線上標記。發布後確認 deploy-pages.yml 對應 SHA 及兩份 HTML 實際內容。
- 限制為未驗證型態獲利能力、資料供應可用性及除權息等跳空。後續維護需保留這些揭露，禁止將圖形事件直接寫成買賣指令。

## 2026-12-19 持股卡快速判讀與日 K 區間（PRICE_GUIDE_V2）

- 明確指示為同步更新全份報告，僅驗證通過後發布，保留原有未提交報告。既有受控入口完成 359c1fb，交易與 ETF 基準 2026-12-18，590 檔，122 檔 ETF 中 30 檔持股為 12-17，僅為本次紀錄。介面基於此版本 --render-existing 重繪，不更動統計、權重、快照與 JSON。
- 定向檢索 PRICE_PATTERNS_V1、持股決策卡、中文路徑，讀取專案 SOP 的日 K 與 POSITION_LIVE_OBSERVATION_V1、編碼規則。採用日期及訊號分層，不沿用先前資料與舊的持股狀態。
- price-guide.js 與 price-pattern-ui.js 負責入口、日期、趨勢、報酬和圖說。報告新買條件與快速操作 addZone 交叉確認，持股卡判斷採 positionDecisionMeta。低於 60 日 EMA 時原始 holdingAction 與持股卡可能不同，日 K 提示須標示持股卡來源。原報告及資料閘門不變。即時方向只取成交價對參考價，不把非成交價或損益當成漲跌。短線強弱用 5／20 日報酬方向，區間兩端各 20% 為接近界線，屬介面提示，沒有回測勝率結論。
- 本機驗收執行 scripts/Test-PriceGuide.js、scripts/Test-PricePatterns.js，逐列核對 590 檔，瀏覽器測試 390、1050、1440 像素，含舊報告、股價、區間、切換天數、ETF 與持股卡。後續仍須用發布當時的 Actions 與線上位元組驗證。

## 2026-12-21 支撐轉強觀察（EARLY_SIGNALS_V1）

- 以公開 b3747bf 與 12/18 報告為基準，原本另處 6 檔 staged 不動。定向搜尋 PRICE_GUIDE_V2、PRICE_PATTERNS_V1、中文路徑 編碼。實讀專案 SOP 的日 K 與快速判讀、編碼防錯段。採用同一型態引擎、分開成交和收盤、相對路徑，排除歷史分數／先前上線狀態。
- early-signals.js 在正常報告以既有 Yahoo 日 K 掃描，介面重繪從日期版 HTML 讀回同一 generatedAt 及 marketDate 的快照，變更規則須 --render-existing --refresh-patterns 重抓，低於 95% 有效覆蓋時該重抓不覆蓋網站。本次 590/590 日期與收盤吻合，7 檔有技術圖形，原新買條件皆未過，未改 JSON、CSV、排名或報告計算。初始數值為介面篩選設定，未回測。
- early-ui.js、early-signals.css 與 international-ui.js 分別呈現 06 持股、07 最多 10 檔、08 型態篩選，優先近壓力、反彈、當日帶量突破，各組依量比再原名次排序。07 僅將可見觀察卡加到原 20 秒行情輪詢，不查全部排名。驗證 390／1050／1440 寬的排序、篩選、追蹤與日 K，合成報價確認盤中提示，實際報價缺成交價不更新箭頭。保留 16 型、日 K 觀察與新買門檻分流。發布須另驗 Actions 和兩個頁面內容。

## 2026-12-21 07 買點優先與量價提示（ENTRY_OPPORTUNITIES_V2）

- 使用者修正 e68a62a 的 7 檔純型態結果。07 改成先列符合買點，另列最近候選合計最多 10 檔，標出差額及比例。早期型態快照只當其中一個條件，不再依其量比排序。查閱 Obsidian EARLY_SIGNALS_V1、PRICE_GUIDE_V2 及編碼防錯，採用行情、資料健康、新買分離及相對路徑，舊排序停用。原 6 個 staged 不動。
- early-ui.js 以報告 A 級、報告參考價及收盤同在承接區、型態轉強與風險條件判斷。候選限 A/B、距區間 4% 內，剔除多種風險，提示待確認項目；20 日區間可進候選。08 新增兩組篩選並另留純型態。量比為當日量除以前 20 日均量，0.8、1.2、3 為顯示分界，配合價格方向。非勝率或買賣保證，不改原排名、判斷及 JSON、CSV。
- 12/18 同版快照重繪 590 檔，0 符合、10 候選、4 已在區內。驗證 Test-EarlySignals.js 的 1+9 分組及排除條件，390/1050/1440 瀏覽器測試含模擬盤中成交差距、排序、追蹤、數量、三種篩選、圖表。未回測。上線須另核對 Actions 與兩個 HTML。

- 44835c5 的網頁比對雖相同，但 .toString() 不會包含函式外的註解，故版本標記需放在 #earlyBoard 的 data-contract，並於本機測試中先檢查。不得略過原上線標記驗證。另用瀏覽器合成 A 級確認 1 檔符合與 9 檔候選。

## 2026-12-21 兩畫面型態對照諮詢
依三張截圖及 d86c74a 的 index.html 12/18 early-snapshot 逐檔讀回。搜尋 pro_ranking 型態、中文路徑 編碼，讀開發與部署 SOP 的 16 型、ENTRY_OPPORTUNITIES_V2，採用無命名型態顯示區間，排除舊排序。07 十檔僅 2504 id=1 test，其餘 id=0，全數 setup=false。6491 區間 334–387.5，承接區 370–374。建議兩畫面依各自資料顯示編號、狀態與條件，區間不配號。僅評估，尚未改介面，未驗證交易績效。

## 2026-12-21 型態編號及買賣觀察 PATTERN_PLAN_V1
使用者確認實作及發布。07 顯示 00 或編號及價位，日 K 顯示對應示意圖、反白與買賣觀察。未穿越箱型並列 04／05，缺資料不配號。FinMind 和 Yahoo 各自判讀，報告與 K 線日期或收盤不符時暫緩套用承接區。沿用 12/18 原始 590 檔快照，--render-existing 兩頁相同，四組 Node 測試通過，Edge 390/1050/1440 驗證 07、08 篩選及排序、合成日 K 切換 01／00、價差防護、期間及線條，無主控台警告或錯誤。待核對 Actions 及兩個線上 HTML。交易績效未回測。
發布驗收通過。d6a8d66，Actions 50748998324 build/deploy 成功，首頁及 20261218 日期版帶版本查詢均 HTTP 200、與 Git 逐位元組一致，SHA256 bdd863600d22ca818403b47c9f9fe5ea7da76f8015a3e4cc43894dfbff6e7971。16 組合成型態編號、買賣文字檢查通過。

## 2026-12-23 07 清單過期診斷
查 pro_ranking 排程 更新、中文路徑 編碼，讀專案 SOP 10/27 預檢診斷、AGENTS 每日自動排程、/update-report。依本次實際 log 排除歷史抓取錯誤。首頁與 d6a8d66 相符。以 price-guide、entryOpportunities 代入 12/18 同一快照，12/22 為 0+10，12/23 逾 4 日變 0+0。12/22 晚及 12/23 早工作均在舊 main 595b1b1 被 6 個 staged 檔擋下，no_run_started，原暫存樹 7ad0676d7aa43ab47d196c4b3ca20c6aeb8116a8 須保留。建議獨立乾淨 main 及本機確認入口，等待使用者決定是否調整排程、註冊連結及更新發布。
使用者已確認獨立更新目錄 pro_ranking-update、兩排程切換、註冊本機確認連結及更新發布。07 新增更新全部個股、查看最新版。Edge 實測 390/1050/1440，歷史與有效各 10 筆，歷史不顯示買賣觀察，不列入 08 有效候選。後續程式發布須同步獨立更新目錄 main 再跑受控更新。
2026-12-23 改用使用者確認的桌面捷徑「更新全部個股」直接執行 schtasks /Run，網站只提供說明及查看最新版。自動核准審查拒絕專用 URL 與背景 PowerShell 啟動器。兩排程已移至 pro_ranking-update，第一次手動排程 published 4da91c9，但盤中日 K 混入前日技術收盤，僅 47/588 通過；改在計算技術指標前依 price_date 截斷，盤中另取 MIS，新增回歸測試。
2026-12-23 10:56 驗收：由桌面「更新全部個股」啟動 09:15 工作，10:45:39–10:56:05，published 841026e，排程結果 0，Actions 51232461943 complete，首頁與 20261222 日期版 SHA256 8b37be5e97107fe3ea3b333c2ae3c26e6cb7c5e4607cf979fccd63cf825aa4ad 與 Git 相同。原 6 staged 樹未變。588/588，12/22 收盤，12/23 10:52:56 盤中，0+7，Edge 390/1050/1440 驗過有效、過期及說明。PowerShell 空白視窗隨工作退出。自動觸發待 18:00 及隔日 09:15 實際紀錄。日常工作與 /update-report 用 pro_ranking-update，勿直接改該目錄交接檔造成 dirty。

## 2026-12-23 07 同源日 K 縮圖、距離排序
查 pro_ranking 型態 排序，讀開發與部署 SOP 的事件日凍結、ENTRY_OPPORTUNITIES_V2。依使用者修正，07 符合優先，候選依收盤距區間百分比、A、setup、具名、原名次，取代舊 A 優先。盤中報價另列。07 共用 Yahoo 快照的完整候選日 K 與同一 detector，縮圖取型態起點至末日，事件後延伸固定價位。手動更新及其他入口 FinMind。舊快照需 --render-existing --refresh-patterns。841026e 資料重新取日 K，588/588 訊號相同。422 C/D、5 風險或資料、151 支撐型態、3 距離排除，0+7。Edge 390/1050/1440、7 圖與期間、1785 雙線方向與價位、模擬 FinMind 及 ETF、過期、四組 Node 測試通過。排程專用 main 需同步。
9057d9e 已同步排程目錄且乾淨，Actions 51235383128 成功，線上首頁及 20261222 日期版皆 200，與 Git 相同，SHA256 0b732fca06909db7f7db8f272a0e0730570d0859f07f2201ff8751635c8b0cb7。行情沿用 10:53 報告，未重跑盤中報價。

## 2026-12-23 前 30 名與完整排名股票欄縮圖
搜尋 pro_ranking 股票欄 縮圖，讀專案 SOP 表格與手機介面防踩坑及事件日固定線說明。保留固定欄、水平捲動與原 Yahoo 連結。依使用者截圖，股票欄右側共用 07 的縮圖，點圖或同欄日 K 先讀同一行情。早期僅 07 候選資料不適用，重繪舊版須 --render-existing --refresh-patterns。以 9057d9e 的 12/22 報告重抓行情，588/588 日 K，signals 與 picks 逐一比對一致。Edge 390、1050、1440 實測 30 與 588 張、搜尋、排序、07 篩選、固定欄、兩表日 K 與光洋科 03、81.58、74.35。Node EarlySignals、PricePatterns、PriceGuide、PositionDecisionRules 通過。發布後同步 pro_ranking-update。

## 2026-12-25 全站日 K 與 KD 縮圖
檢索 pro_ranking 形態 縮圖、PowerShell 中文路徑 編碼。讀專案 SOP 12/23 同源日 K、排程發布及中文編碼防錯。以 b4b70b9、當次截圖與使用者決策為準。04 右側、06 日 K 下方、07／08、評分與精選共用同期間曲線和 80、20。01 單值圖保留，02 重新產生時取既有 ETF 行情，不補假 K 棒。保留評分、名次與部位規則。沿用正式 KD 平滑，完整產生時遇 HLC 與有效 K 棒數量不同，按日期配對。舊快照缺完整歷史，不能冒充最新報告。
本機 UI 測試見 design-qa.md，來源與檢核見 scripts/Test-EarlySignals.js。12/23 失敗推送已保留獨立分支，排程 main 回到遠端基準。發布後以受控更新器完整抓取，核對 Actions、兩個網址、日期與圖表。未執行交易績效測試。PROJECT_ARTIFACT_MAINTENANCE=NOT_APPLICABLE。

### 2026-12-25 受控更新與 ETF 圖表補充
47b8aaa、2d6f4cb 兩次 Actions 成功，受控更新 08:45–08:53 published。12/24 收盤 590 檔。Yahoo 部分 ETF 最新一列收盤為空，另有無配息紀錄者原本略過日線。取既有 Yahoo 日線及交易所同日完整 K 棒供縮圖，不用即時價補值。相同報告可用 --render-existing --refresh-fund-previews 只更新 ETF 圖，必須比對既有標的、行情截止日及線上檔案。已驗 590＋102 檔，詳見 design-qa.md。67 檔舊技術摘要價與圖表不同，已標示，未改原摘要計算或決策。短序列有兩組有效 KD 才畫圖。後續接手查正式 main、當次日誌與 Pages，排程下次自動觸發另驗。

## 2026-12-25 白話量價和承接區
使用者指定小圖旁交代量能對判讀的用途，區分價格入區與買點。檢索 pro_ranking 買點 量價、PowerShell 中文路徑 編碼，採主 SOP 1777–1783 及編碼防錯。以 a1a714d、12/24 快照、early-signals.classify 及 early-ui.entryOpportunities 為準。成交量比前 20 個交易日平均的差異與股價方向分開，無法單獨決定買賣。藍色為區內含邊界，橘色等條件，綠色僅限符合買點。歷史名單無當前動作。更新器不改，純顯示 --render-existing。量價與邊界測試見 Test-EarlySignals.js，瀏覽器驗證見 design-qa.md。未調整投資規則或驗證績效。PROJECT_ARTIFACT_MAINTENANCE=NOT_APPLICABLE。
