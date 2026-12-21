# 上市股票專業選股報告操作規則

## Obsidian 與 OpenCode 自動交接

1. 專案 `opencode.json` 的 `instructions` 已列入 `OPENCODE_HANDOFF.md` 與 Obsidian 的 `Codex操作累積/pro_ranking上市股票專業選股系統-開發與部署SOP.md`；OpenCode 必須在新工作階段啟動時自動載入兩者。
2. Obsidian MCP 只是讀寫工具；若沒有 `instructions` 或本檔明確要求，OpenCode 不會自行掃描整個 vault。更新必讀規則後要開新工作階段，不要假設舊工作階段會回溯替換已載入的指示。
3. 權威層級依序為：可執行的腳本與驗證器、repo `AGENTS.md` / `OPENCODE_HANDOFF.md`、Obsidian 歷史理由與 SOP。若舊筆記與現行腳本衝突，不得依舊筆記操作；必須同步更新這三層。<!-- OBSIDIAN_AUTOREAD_V1 -->

## 專案用途

本專案每日重新抓取 ETF、證交所、公開資訊觀測站與即時行情資料，產生「目前 ETF 持有且經官方主檔辨識的臺灣上市／上櫃普通股」研究排序報告並發布到 GitHub Pages。

## Obsidian 與 OpenCode 自動交接

1. 專案 `opencode.json` 的 `instructions` 已列入 `OPENCODE_HANDOFF.md` 與 Obsidian 的 `Codex操作累積/pro_ranking上市股票專業選股系統-開發與部署SOP.md`；OpenCode 必須在新工作階段啟動時自動載入兩者。
2. Obsidian MCP 只是讀寫工具；若沒有 `instructions` 或本檔明確要求，OpenCode 不會自行掃描整個 vault。更新必讀規則後要開新工作階段，不要假設舊工作階段會回溯替換已載入的指示。
3. 權威層級依序為：可執行的腳本與驗證器、repo `AGENTS.md` / `OPENCODE_HANDOFF.md`、Obsidian 歷史理由與 SOP。若舊筆記與現行腳本衝突，不得依舊筆記操作；必須同步更新這三層。<!-- OBSIDIAN_AUTOREAD_V1 -->
4. Pages 唯一權威部署流程是 `.github/workflows/deploy-pages.yml`；`pages/builds/latest` 的 legacy 紀錄只供歷史稽核，不得單獨決定成敗。預檢必須先等待 active Actions run 結束，不得繞過；更新器推送前也必須等待整個 Pages 佇列排空。工作流不取消執行中部署，deploy timeout 為 15 分鐘；明確失敗只可 rerun 失敗 job 一次，不得重跑資料或製造新 commit。線上 byte match 與 Actions 稽核必須分開回報。Build 可依根因需要直接使用底層腳本；命令列可用 `Invoke-ProfessionalScreenUpdateCommand.ps1` 保留單一控制入口，OpenCode Desktop 則使用下方分段 `Start`／`Get-Status` 可見進度流程；兩者共用相同預檢、資料品質閘門與線上驗證。<!-- PAGES_DEPLOYMENT_LOOP_GUARD_V1 --><!-- PAGES_WORKFLOW_V1 --><!-- PREFLIGHT_BYPASS_GUARD_V1 -->

## 盤中／每日更新入口與 OpenCode 可見進度

日常資料更新的核心發布流程是：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Invoke-ProfessionalScreenUpdateCommand.ps1
```

此控制入口會依序完成預檢、資料抓取、報告產生、輸出驗證、限定檔案提交、推送，以及 GitHub Pages 線上驗證。不要直接手改產出的 HTML、JSON 或 CSV；若流程失敗，Build 可先修正來源、產生器、驗證器或流程，再由相同受控流程重試。

OpenCode Desktop 為避免長時間 Shell 被 UI 緩衝，`/update-report` 採「預檢一次 → `Start` 一次 → 依序每 60 秒讀取 `Get-ProfessionalScreenUpdateStatus.ps1 -WaitSeconds 60`」；每次狀態輸出都必須在主工作階段呈現。終態必須包含 `FINAL_RESULT_READY=true`，否則即使 state 已是 published，也不得宣稱完整完成。這些 Status 呼叫是同一個背景更新的唯讀觀察，不是第二份更新；不得平行輪詢、不得再次 Start，也不得另開競爭中的背景程序。<!-- OPENCODE_PROGRESS_OUTPUT_V3 -->

## 每日自動排程（Windows 工作排程器）

1. 排程只呼叫同一個受控 CLI 入口 `scripts/Invoke-ProfessionalScreenUpdateCommand.ps1`（經 `scripts/Invoke-DailyScreenUpdateScheduled.ps1` 包裝），不得繞過預檢、資料契約、Git 或 Pages 驗證。
2. 現行排程為兩個獨立工作（以 `scripts/Register-DailyScreenUpdateTask.ps1` 建立，參數見下表）：
   - `pro_ranking weekday 0915 update`：週一至週五 09:15，盤中即時報價與當日籌碼。
   - `pro_ranking daily 1800 update`：每天 18:00，收盤後資料與晚間新增新聞。
3. 兩個工作共用同一個控制器，並設 `MultipleInstances=IgnoreNew`；不得再建立第三份同時執行的更新。`StartWhenAvailable` 讓休眠或關機後的排程在恢復時補跑。
4. 排程使用目前使用者的互動登入權杖，不儲存密碼。
5. 排程執行紀錄寫入 `professional-screen-report/logs/scheduled-update-*.log`；回報時仍須揭露 `STATUS`、資料日期、提交、Pages byte match 與 Actions 稽核狀態。
6. 09:15 屬盤中，`quotePhase=intraday`；18:00 為收盤後，若來源尚未更新則照實揭露各來源日期，不得用報告時間冒充。
7. 排程包裝必須以控制器 exit code 判定成敗；不得讓原生命令的 stderr（git 提示、Node `console.warn`、重試診斷）因 `$ErrorActionPreference='Stop'` + `*>&1` 升級成終止錯誤，且必須在啟動前先建立 log，確保失敗也留有證據。
8. 排程工作的成功碼必須代表「本次已發布」，不能只代表控制器已返回；包裝須等待 `.git/professional-screen-update-state.json` 屬於本次啟動的 `published`／`failed` 終態，逾時或 `failed` 一律回傳非 0。
9. 註冊或修改排程後，`Ready` 只代表工作已註冊；必須以 Task Scheduler 實際啟動一次，驗證 log 建立、預檢、同一 runner 與 `published` 終態。手動 `Start-ScheduledTask` 只驗證啟動路徑，不代表指定時刻的自動 trigger 已測；第一個定時 trigger 尚未發生時維持 `PENDING`，不得保證未來排程必然成功。<!-- DAILY_UPDATE_SCHEDULE_V1 -->

## OpenCode 執行規則

1. 先讀 `OPENCODE_HANDOFF.md`。單純每日更新不改動評分權重與硬性條件；但使用者要求修正，或更新流程因來源、產檔、驗證、UI、Git／Pages 失敗時，Build 必須進入跨層級修正流程，不得把每日模式當成編輯權限上限。
2. 不要重新閱讀完整 `index.html` 或 `professional-screen-report/latest.json`；它們很大，腳本已負責驗證。
3. 成功時依腳本狀態回報：`published` 顯示本次檢查時間、資料日期、是否有實質資料變化、股票數、前三名、提交版本與公開網址。
4. 失敗時先讀取狀態檔與紀錄檔尾端，定位根因，修正可修正的程式／來源／流程，再做有界重試；不得只回報失敗、等待使用者或建立競爭中的第二個背景更新。不得猜測、不降低門檻，也不得填造資料。
5. 若工作區原本有未提交變更，腳本會停止。不得清除或覆蓋這些變更。
6. ETF 20 日資料只作背景，10 日確認延續，5 日看轉折；不得把 20 日累積直接寫成買進訊號。
7. ETF 資料日、法人買賣超日、外資持股日、價量估值日與即時報價時間必須分開呈現。
8. 報告是研究排序，不是保證報酬或個人化投資建議。
9. 每次執行都會重新排序；掉出前三名不是賣出訊號。不得用本次排名取代既有部位的續抱、停加碼、減碼與出脫判斷。
10. 每檔股票必須同時輸出 `entryAction`、`holdingAction`、`todayAction` 與 `nextCheck`。新部位只有「可開始承接」才可進入分批布局；既有部位依基本面破壞、技術趨勢與 ETF／外資／投信轉弱程度判斷。
10a. `POSITION_ACTION_PRIORITY_V2`：既有部位的判斷順序固定為「重大事件／基本面硬風險 → 價格技術結構 → 法人籌碼」。ETF、外資、投信中兩項偏弱但價格仍站在20／60日EMA之上時，不得單獨觸發「降低部位」；若盤中漲停或價格已強勢確認且無硬風險，顯示「正常持有」與「續抱／不追價」，籌碼分歧只列為觀察。只有價格結構破壞且法人同步轉弱，或硬風險成立，才可顯示降低部位／優先降低風險。此規則逐檔套用，但每檔仍以自己的即時行情與資料判斷；新部位門檻不因此放寬。<!-- POSITION_ACTION_PRIORITY_V2 -->
11. 使用者標記的布局部位保存在瀏覽器 `proRankingPositionsV1`，不因重跑或掉出前三名自動移除；不得把本地持倉追蹤資料上傳或寫入公開報告。
12. 標準KD（9,3,3）固定只占各技術單元的10%（短期最高3分、中期最高2分），必須使用每日最高、最低與收盤價計算。KD不得用收盤價近似；低檔黃金交叉不可單獨列為買進，高檔死亡交叉不可單獨列為減碼或出脫。
13. 布局追蹤匯出／匯入只處理本機JSON。匯入必須驗證四碼代號與正數成本，採同代號更新、其他原有追蹤保留，不得把持倉寫入Git、公開HTML或網路來源。
14. 報告使用Obsidian既有重用規格的純前端登入遮罩，只保留使用者指定的帳密清單。日常更新不得移除 `loginGate`、`pro-ranking-auth-v1`、任何已設定帳號、記住登入或登出控制；登入遮罩不得宣稱為伺服器端安全驗證。
15. 治理資料排除規則：董監持股設質、內部人轉讓、裁處、資訊申報違規及其他治理查核資料，即使仍存在於原始事件來源，也不得進入評分、排名、風險原因、前三名資格、建立新部位、持有動作或前台顯示；不得產生 G 級、「待查核候選」、「治理查核」或「治理警示」。<!-- GOVERNANCE_EXCLUSION_RULE_V1 -->
16. 所有規劃、執行、錯誤修正、功能新增與發布統一使用 `opencode.json` 的 `build` 主代理；其權限為讀取、編輯、Shell、網路查詢、提問、規劃、子代理、提交、推送與發布均可，外部專案路徑亦可使用。受控入口是品質與發布流程，不是限制 Build 修正程式的權限；不得再把 OpenCode 鎖在每日更新或禁止直接修正的模式。敏感資料、憑證、破壞性刪除與未授權外部操作仍受全域安全政策約束。
17. 每次更新 `AGENTS.md`、`OPENCODE_HANDOFF.md`、`opencode.json` 或 Obsidian 必讀 SOP 後，舊 OpenCode 對話不可視為已更新；必須回到主工作階段開新對話，選擇 Build 主代理，讓 `instructions` 重新載入，才能立即依現行規則接續。<!-- OPENCODE_IMMEDIATE_CONTINUATION_V1 -->
18. 任何任務完成 Obsidian 寫回後，必須在回報完成前執行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\Sync-OpenCodeObsidianHandoff.ps1 -CheckOpenCodeConfig`；只有輸出 `HANDOFF_READY=true` 才可宣稱已完成 Codex→OpenCode 交接。<!-- CODEX_OBSIDIAN_WRITEBACK_HANDOFF_V1 -->
19. 使用者明確要求「任何對話後 to obsidian」、「寫回 Obsidian」或 `/writeback-obsidian` 時，必須依全域 `OPENCODE_OBSIDIAN_WRITEBACK_V1` 執行完整檢索、最終結果萃取、最小寫入、frontmatter 更新、讀回、重複／矛盾反查與終態回報；本專案可直接使用 `.opencode/commands/writeback-obsidian.md`。不得只更新 `OPENCODE_HANDOFF.md` 就宣稱已寫回 Obsidian。<!-- OPENCODE_OBSIDIAN_WRITEBACK_V1 -->

## OpenCode 全能力修正與失敗復原契約

OpenCode Build 與 Codex 在本專案採相同的工程權限與完成責任；`/update-report` 只是日常更新的快捷入口，不是能力邊界。使用者只要要求「修正、完成、補齊、判定、發布」或更新流程出現失敗，Build 就必須自行完成下列閉環：

1. 讀取 `.git/professional-screen-update-state.json`、最後一個 `opencode-update-*.log`／RUN_LOG、工作區狀態與相關原始程式，確認是否有既存背景程序；不得盲目再啟動第二份。
2. 依根因修改必要的資料來源、重試、日期回補、替代來源、已驗證快照、資料契約、判讀邏輯、UI、測試或發布腳本；可跨檔案、跨層級處理，不得只改表面文字。
3. 單一來源失敗不得阻斷整個判讀。只要其餘來源與現有個股資料仍可支持方向，就要輸出偏多／中性偏保守／偏空及新資金／既有持有部位的明確做法；來源健康度、日期與替代來源放在可追溯的資料說明，不得把模糊的「資料不足」當成使用者建議。
4. `MI_QFIIS` 至少 11 個有效交易日、KD 使用真實高低收、官方資料語意、治理排除規則與其他硬性品質門檻均不得降低或補造。補足資料的方式是增加可驗證來源與韌性，不是放寬門檻。
5. 修正後必須執行語法／資料契約／fallback／UI 禁用字眼掃描，必要時做瀏覽器與線上驗證；只有完成 `STATUS=published` 或明確完成修正後的發布驗證，才可宣稱完成。
6. 報告產生階段若在 `1/7` 後無聲結束（exit code 1 但 RUN_LOG 沒有 `GENERATOR_ERROR`），通常屬暫時性來源失敗或未處理 rejection，不是評分／門檻問題。先以 `node .\full-professional-stock-screen.js` 前景重跑確認程式可完整產生，還原該診斷產生的報告檔，再依同一受控 runner 重試。產生器 bootstrapping 已輸出 `GENERATOR_FATAL`（未處理 rejection／例外），任何靜默致命結束都必須能在 RUN_LOG 看到；不得因單次暫時失敗降低 `MI_QFIIS` 11 日等硬性門檻。<!-- OPENCODE_AUTONOMOUS_REPAIR_V1 --><!-- GENERATOR_FATAL_OBSERVABILITY_V1 -->

## 即時報價與報價階段契約

1. TWSE 即時行情（`mis.twse.com.tw`）屬輔助來源：盤前、休市或來源暫時無資料時，允許 `meta.quotePhase=no_live_quote`、`meta.liveDate=null`、`meta.priceLabel=收盤價`；價格與技術訊號以官方收盤／行情資料為準，banner 必須揭露「本次無可驗證即時報價」及官方價格日期。
2. `quotePhase` 固定三態：`close`（最新報價 ≥13:30，收盤確認）、`intraday`（盤中有即時報價）、`no_live_quote`（本次無任何可驗證即時報價）。`liveDate` 在 `no_live_quote` 時必須為 null，其餘兩態必須非 null；不允許其他組合。
3. 不得偽造即時報價日期或把官方收盤價冒充即時報價；缺即時報價不得阻斷官方收盤、事件、法人與其他來源的發布，也不影響 `MI_QFIIS` 11 日等硬性門檻與資料健康度揭露。<!-- NO_LIVE_QUOTE_PHASE_V1 -->

## 三時間尺度評分與資料健康契約

1. 評分模型版本固定輸出 `HORIZON_SCORE_V2`，每檔股票必須有 `horizonScores.short`、`horizonScores.medium`、`horizonScores.long` 與獨立的 `dataHealth`。
2. 只有 `horizonScores.medium.score` 是排名主軸，並向後相容映射到 `score`、`rawScore` 與 `adjustedScore`。短期分數只判斷時機；長期分數只作初篩，不得各自產生另一套排名或直接買賣動作。
3. 短期權重固定為：技術與時機30、ETF／法人短期流向25、事件催化15、風險與流動性15、基本面護欄15。
4. 中期權重固定為：盈餘與營收趨勢25、企業營運品質20、技術趨勢20、估值15、ETF／法人籌碼10、事件／風險／流動性10。
5. 長期初篩目前只覆蓋85%方法權重：企業營運品質25、財務韌性20、成長耐久性15、估值25；資本配置品質15因尚缺完整自由現金流、ROIC與資本配置紀律資料而不計分。輸出須揭露 `methodCoverage=85` 與 `missingWeight=15`，不得冒充完整長期價值評估。
6. `dataHealth` 只判斷資料可用性，不得進入任一時間尺度分數、風險分數或總分乘數；低於65%仍屬硬性品質淘汰，不能進入A級。
7. 反重複計分固定規則：本益比只在估值構面計分，不再以盈餘殖利率重複；營收趨勢不再同時放入事件催化；資料健康度不得同時出現在分數、乘數與硬門檻。
8. 介面顯示分數使用整數，JSON可保留一位小數供稽核；不得用過多小數營造不存在的精準度。<!-- HORIZON_SCORE_V2 -->
9. 季報申報切換期間，本次官方端點有回傳者一律使用本次資料；未回傳者只可沿用既有日期版報告中同季或前一季、已驗證的官方季報快照，且必須輸出實際 `financialPeriod`、`financialSourceMode`、快照檔名與 `freshnessPenalty`。同季快照扣5點資料健康度，前一季快照扣10點；不得跨越一季、不得把歷史快照冒充本次取得資料、不得用中性預設值替缺漏證據加分。
10. 長期初篩除固定的 `methodCoverage=85` 外，每檔股票還必須揭露 `dataCoverage`。當季、歷史快照與無可用季報三類數量之和必須等於股票總數；歷史快照列入 `dataHealth.staleCore`，真正缺漏列入 `missingCore`。

## ETF 母體、證據與新鮮度契約

1. 研究母體固定為當次 B 級籌碼小宇 ETF 快照中，與當日 TWSE／TPEX 官方證券主檔相符的四碼臺灣上市／上櫃普通股；不得只保留 TWSE、以名稱猜市場別，或把先前 473 檔上市子集合稱為完整母體。
2. 來源中的四碼代碼若沒有 TWSE／TPEX 主檔相符項，可能是全球型 ETF 的海外持股；必須保留在來源稽核計數，卻不得補造臺股價格、財報、評分或排名。每次輸出須能驗證 `rawEtfHeldStocks = taiwanEtfHeldStocks + unknownMarketStockCount`。
3. 官方主檔只確認市場別；ETF 持股本身仍屬 B 級快照，未有逐檔基金公司／投信官方對帳前，前台與回報不得宣稱為「所有 ETF 官方持股」。Yahoo RSS 為 C 級待確認資訊，保持不計分。
4. `lagging_etfs` 必須與實際 `etf.updated=false` 清單一致，否則產生器停止。落後 ETF 的持股仍保留在母體避免漏股，但其流向不可宣稱為全體同日完整訊號；個股以 `laggingExposure`／`laggingHolderCount` 揭露資料健康限制，該限制不得進入投資分數或乘數。
5. `activeEtfDataComplete=false` 時，`bucketA` 必須為 0。上櫃若缺官方外資持股 5／10 日歷史，標示 `comparisonStatus=部分可比`、不給該趨勢分，不能把缺值解讀為轉弱。<!-- ETF_UNIVERSE_FRESHNESS_V1 ETF_FRESHNESS_EXPOSURE_V1 -->

## 離線策略驗證契約

1. 任何新因子、權重或核心／衛星配置想法，先執行 `node .\scripts\Backtest-HorizonStrategy.js`；不得直接修改正式 `HORIZON_SCORE_V2`。
2. 回測工具只讀取 `professional-screen-report/backtest-snapshots/` 的 close-only point-in-time 快照；快照必須是 `HORIZON_SCORE_V2` 且 `quotePhase=close`、`liveDate=priceDate`。其他日期版或舊模型檔案必須排除並列出，不得混合舊模型。
3. 回測訊號只能使用 `asOf` 當日已存在的資料，未來價格只能用後續快照；交易成本、快照間隔、樣本長度與 benchmark 缺漏都必須揭露。
4. 工具回傳 `insufficient_data` 時不得宣稱策略有效、優於大盤或已完成樣本外驗證；`shadow-qvm` 只作非生產實驗，不能取代 ROIC、自由現金流或完整長期動能資料。<!-- STRATEGY_VALIDATION_V1 -->

## 官方外資持股歷史完整性

1. 證交所 `MI_QFIIS` 最近 45 個日曆日必須逐日、循序抓取，日期間保留短暫延遲；不得恢復多日期並行，因來源曾在並行查詢時只回傳 10 個有效交易日。
2. 外資持股 10 日變化需要「當日加前 10 個有效交易日」，所以最低完整度固定為 11 日。不得降低門檻、把週末算成交易日、以舊快照補值，或把較短期間仍標示為 10 日。
3. 只有 `trendReliable=true` 的個股，外資持股 5／10 日趨勢才可進入評分、正面理由、風險判斷與持倉動作；期間若有非市場結構異動，維持不可直接計分。
4. 報告必須輸出 `meta.foreignHoldingHistoryDays` 並在頁面揭露有效交易日數；每日管線與交接預檢都必須確認至少 11 日。
5. 再次不足時，先檢查官方最大可查日期、週末／休市日、回應狀態及暫時性限流，再以循序方式重試。這是資料取得故障，不是修改選股權重或放寬品質標準的理由。

## 官方 OpenAPI 非 JSON 回應的重試邊界

1. 證交所／櫃買 OpenAPI 可能以 HTTP 200 回傳維護或錯誤 HTML，而不是 JSON。JSON 解析失敗屬暫時性來源失敗，必須在既有有限重試次數內以 cache-buster 重試，不得第一次就中止整份報告。
2. `full-professional-stock-screen.js` 與 `fetch-events.js` 的 `fetchJson` 都必須把非 JSON 回應視為可重試錯誤；最終失敗訊息必須包含來源標籤、嘗試次數與回應開頭片段，讓 RUN_LOG 可直接定位。
3. `scripts/Test-ProfessionalScreenFetchResilience.js` 必須保留 HTML 200 後轉 JSON 的回歸測試，以及持續 HTML 時 fail-closed 的測試。
4. 重試仍失敗才可停止；不得因此降低官方資料日期、`MI_QFIIS` 11 個有效交易日、主動 ETF 完整度或其他硬性門檻，也不得用舊資料冒充本次更新。<!-- OFFICIAL_OPENAPI_JSON_RETRY_V1 -->

## 官方 T86 抓取與 Windows 執行邊界

1. 證交所 T86 最近 45 個日曆日採逐日循序查詢，保留短暫延遲；暫時失敗日期最多重試三輪。不得恢復 4 路並行，也不得把單一日期失敗直接當成整個來源永久不可用。<!-- OFFICIAL_FETCH_RUNTIME_V2 -->
2. T86 至少保留 5 個官方有效交易日，正式 20 日歷史優先使用官方資料；不足時仍須依現有來源契約與報告驗證器處理，不能降低官方資料門檻或冒充當日新資料。
3. Node 的 stderr 只作為執行紀錄；PowerShell runner 必須以 Node exit code 判斷成功或失敗，不得因 console.warn／console.error 自動產生 NativeCommandError。所有 Node 輸出都要保留在 run log。
4. scripts/Test-ProfessionalScreenPowerShellBoundary.ps1 必須在交接預檢中執行，驗證 stderr 能被記錄、成功 exit code 能成功、失敗 exit code 仍會 fail-closed。
5. `Invoke-NodeLogged` 必須逐行串流 Node stdout／stderr 到 `RUN_LOG`，不得等整個 Node 程序結束後才寫入。命令列控制器 `Invoke-ProfessionalScreenUpdateCommand.ps1` 可在單一 Shell 直接讀取狀態與 `RUN_LOG`；OpenCode Desktop 則必須使用 `Start-ProfessionalScreenUpdate.ps1` 啟動一次，再以 `Get-ProfessionalScreenUpdateStatus.ps1 -WaitSeconds 60` 依序讀取並顯示 `UPDATE_STAGE`／`UPDATE_PROGRESS`。兩種入口都必須在最後輸出 `STATUS=published/failed`、`FINAL_RESULT_READY=true` 與可追溯摘要；若沒有終態封包，Build 必須標示 `OPEN_CODE_FINAL_REPORT_PENDING`，不得把後端 state 單獨當成使用者已收到的完成回報。長時間抓取或報告產生期間，OpenCode 不得只顯示思考中或待辦清單。<!-- OPENCODE_PROGRESS_OUTPUT_V3 -->

## 國際公告內文導讀契約

1. Fed、EIA 與 OFAC 公告不得只保存標題後輸出固定免責句；抓取公告後必須再讀取官方原文，產生 `EVENT_CONTENT_GUIDE_V1` 的內文證據、簡單判讀、對臺股傳導、持股曝險與現在怎麼做。
2. 簡單判讀必須依原文的政策動作、供需／成本變化、制裁名單或許可範圍產生；不能把標題直接翻譯成全面利多或利空，也不能用沒有方向的「先看原文」取代導讀。
3. 原文擷取失敗時，必須明確揭露失敗與下一個核對動作，不得假裝已讀取內容；官方事件內容失敗不得阻斷其他國際資料與臺股報告發布。
4. 國際公告導讀是環境與曝險檢查，不得改寫 `HORIZON_SCORE_V2`、排名、個股 `entryAction`／`holdingAction`／`todayAction` 或硬性門檻。<!-- EVENT_CONTENT_GUIDE_V1 -->

## 持股決策總覽與純 UI 發布規則

1. 「持股決策總覽」必須先回答目前動作，再回答執行時間、部位比例、觸發價、改變條件與原因。排名與新部位分類不得取代既有部位動作。
2. 目前狀態、今天動作與下一次確認必須分開。盤中跌破只顯示「保護持有／盤中待收盤」，不得直接當成已確認減碼；收盤跌破後仍依規則等待下一交易日收盤確認。
3. 摘要固定分為「減碼／出脫、等待確認、正常／保護持有、符合加碼條件」。卡片與摘要必須共同使用 `positionDecisionMeta` 的結果，不得各自建立另一套分類。
4. 每張卡至少顯示：股票與現況、目前狀態、今天動作、下一次確認、執行觀察區、改變條件與主要原因；完整依據必須可展開。手機版改為單欄卡片，不得出現頁面級水平溢出。
4a. 中等寬度（761–1180px）不可讓「主要原因」形成內容稀少的大面積空白欄位：上列應保留標的摘要與今天動作，下列決策區應把下一次確認／執行觀察區／改變條件，與主要原因／持有計畫一起有效使用。持有計畫應直接可見，完整依據仍維持可展開；900px 以下可收為單欄。任何調整必須實測 1050×900 與 390×844，確認無頁面級水平溢出及 console warnings。<!-- POSITION_CARD_RESPONSIVE_DENSITY_V1 -->
5. `proRankingPositionsV1`、成本價、登入狀態與追蹤 JSON 都是瀏覽器私人資料。測試可建立本機狀態，但不得把測試持倉、成本或帳密寫入 Git、公開 HTML、截圖文字或 Obsidian。
6. 純 UI／說明文字修改且使用者明確要求發布時，可用 `node .\full-professional-stock-screen.js --render-existing` 沿用已驗證的 `latest.json`，同步重產日期版 HTML、`latest.html` 與根目錄 `index.html`。既有JSON必須是 `HORIZON_SCORE_V2`；使用前必須確認沒有更動資料、評分、排名、門檻或日期，不得用此模式冒充每日資料更新。
7. 同一日可多次執行受控更新。舊的 `published/YYYYMMDD` 只保留歷史稽核，不得再用來提前停止；每次都必須重新查詢行情、新聞、重大訊息與其他來源。<!-- INTRADAY_REFRESH_V1 -->
8. 更新器以排除 `meta.generatedAt`、`meta.eventCheckedAt` 與 `eventsMeta.fetchedAt` 後的報告資料指紋判斷實質變化，但每次成功檢查都必須提交本次時間戳、發布並建立不可變的 `published/YYYYMMDD-HHmmss` 稽核標籤；`DATA_CHANGED=false` 只表示排除時間戳後沒有實質內容變化。
9. `STATUS=published` 表示本次來源檢查、Git、Pages 與線上驗證都已完成；無論 `DATA_CHANGED` 為何，前台都必須顯示本次「報告產生」與「事件檢查」日期時間。<!-- REFRESH_TIMESTAMP_V1 -->
10. 只要修改資料來源、評分、排名、動作規則、品質門檻或報告日期，就不屬於純 UI 例外；必須走完整受控更新，禁止沿用舊資料冒充新資料。
11. 決策介面發布驗證至少包含 `positionDecisionSummary`、資料日期與既有表格標記。`Update-ProfessionalScreen.ps1` 與 `Test-OpenCodeHandoff.ps1` 必須同步檢查新標記。
12. 視覺修改必須保存 `design-qa.md`：來源與實作並排比較、桌機與手機尺寸、測試狀態、互動清單、console error、差異修正紀錄及 `Final result: passed`。截圖本身不是完成證據，必須實際比較並修正可見差異。

## Codex／OpenCode 統一完成條件

除非使用者明確要求只保留本機、不要提交或不要發布，任何資料更新、錯誤修正、功能新增與判斷規則調整都必須在以下條件全部成立後，才可宣告完成：

1. 所有來源檔、腳本、規則與產出都更新在本專案根目錄 `pro_ranking`，不得另建 Codex 或 OpenCode 專用副本。
2. 執行與變更範圍相符的語法、資料契約及瀏覽器操作驗證；修正匯入、登入、追蹤等功能時，必須使用實際檔案或實際操作流程重現並驗證。
3. 需要更新報告或公開網頁時，命令列執行 `scripts/Invoke-ProfessionalScreenUpdateCommand.ps1`，OpenCode Desktop 依 `/update-report` 執行 `Start`／`Get-Status` 分段流程；不得只修改本機 `index.html` 或只回報程式碼完成。若先修正根因，修正後仍須由相同受控流程完成發布與線上驗證。
4. 只提交本次任務相關檔案，提交並推送至 `origin/main`；不得清除、覆寫或夾帶原有無關變更。
5. 完成前確認 `git status --porcelain` 無輸出，且本機 `HEAD`、`origin/main` 與 GitHub Pages 最新建置提交一致。
6. 實際讀取 GitHub Pages 線上檔案或執行瀏覽器測試，確認本次關鍵功能已上線；只有 Pages 顯示建置成功但線上內容未更新，不算完成。
7. 最終回報必須包含資料日期（資料更新任務）、提交版本、分支與公開網址，讓下一個 Codex 或 OpenCode 可直接從同一資料夾接手。
8. 瀏覽器 `localStorage`、登入狀態與使用者下載的布局追蹤 JSON 屬私人本機資料，不得為了交接寫入 Git 或公開報告；交接只保存功能與資料格式規則。

## 本機 QA 產物與發布守門邊界

1. 專案根目錄的臨時截圖（例如 `live-1440.png`）屬本機 QA 產物，不得提交，也不得成為發布中斷原因；repo 根目錄圖片已在 `.gitignore` 排除，正式設計截圖仍保存於 `output/`。
2. `Update-ProfessionalScreen.ps1` 的「非預期檔案」檢查維持 fail-closed：被追蹤檔案的意外變更、或未列入允許清單的產生檔，仍必須停止發布。
3. 遇到此類中斷時，先確認檔案來源與建立時間；不得自動刪除使用者檔案，也不得為了通過檢查而放寬其他資料品質門檻。<!-- LOCAL_QA_ARTIFACT_IGNORE_V1 -->

## 重要檔案

- `full-professional-stock-screen.js`：資料抓取、評分與報告產生器。
- `fetch-events.js`：事件輔助層抓取、欄位語意驗證與去重；新聞與AI摘要不直接改變三時間尺度分數。
- `scripts/Update-ProfessionalScreen.ps1`：每日更新、驗證與發布入口。
- `scripts/Test-OpenCodeHandoff.ps1`：OpenCode、GitHub、資料契約與線上版本的交接預檢。
- `scripts/Sync-OpenCodeObsidianHandoff.ps1`：每次 Obsidian 寫回後驗證三份指示、Build 權限與現行契約，輸出 `HANDOFF_READY=true`。
- `scripts/Invoke-OpenCodeDailyUpdate.ps1`：先預檢再以 OpenCode CLI 非互動模式執行每日發布；Desktop 直接使用 `/update-report`。
- `scripts/Invoke-DailyScreenUpdateScheduled.ps1`：Windows 工作排程器呼叫的包裝入口，固定從專案根目錄執行受控控制器並逐行寫入 `scheduled-update-*.log`。
- `scripts/Register-DailyScreenUpdateTask.ps1`：建立／更新每日排程工作（預設 08:30，可用 `-WeekdaysOnly` 改成週一至週五）。
- `OPENCODE_HANDOFF.md`：完整交接清單、一次性設定與故障邊界。
- `opencode.json`、`.opencode/commands/update-report.md`：授權 OpenCode Build 完整工程能力並提供 `/update-report`。
- `index.html`：GitHub Pages 首頁，由更新腳本從最新報告複製產生。
- `professional-screen-report/latest.json`：最新完整分析資料。
- `professional-screen-report/full-professional-*`：依 ETF 資料日保存的版本。

## 非日常任務

使用者要求新增欄位、修改評分、調整版面、補足來源、改善判讀或修正任何錯誤時，Build 可直接分析與編輯產生器、資料層、驗證器與發布流程。每日更新遇到可修復失敗時，也必須自動進入同一修正流程。完成後必須遵守「Codex／OpenCode 統一完成條件」，不得留下只有其中一個工具知道的未提交版本。

2026-08-06 使用者已明確授權 OpenCode 的 Build 主代理具備完整專案權限，可自行規劃、編輯、測試、查詢網路、提交、推送與發布，能力不再只限每日更新；本次再次確認此授權適用所有專案工作與所有對話。模型由使用者在 OpenCode 選擇，專案不得鎖死 GPT‑5.6 Luna、Kimi K3 或其他特定模型。完整權限不取消敏感資料與破壞性操作安全邊界，但不得用一般流程規則限制跨層級修正。<!-- OPENCODE_BUILD_FULL_ACCESS_V1 -->

同日使用者也授權 OpenCode 以 `/implement-horizon-ui` 接手短／中／長期評分明細介面的規劃與執行。這次任務必須維持中期為唯一排名主軸，短期為 1–20 個交易日的時機判斷，中期為約 1–6 個月的研究排序，長期為 1 年以上且價值投資宜觀察 3–5 年以上的初篩。三頁籤與跨尺度解讀只能解釋既有分數，不得改變分數、排名、動作或硬門檻；長期資本配置品質 15 分維持尚未計分。完整驗收契約以 `.opencode/commands/implement-horizon-ui.md` 為準。<!-- OPENCODE_HORIZON_UI_HANDOFF_V1 -->

評分明細 UI 契約：同一明細視窗提供「短期時機／中期研究／長期初篩」三頁籤，預設中期；每頁只顯示既有構面、實得／最高、證據、來源、改變條件與下一次檢查時間。短期只解釋進場時機，長期只作企業品質與估值初篩；頁籤、分數入口與跨時間尺度解讀不得覆蓋今天動作、建立新部位、已持有動作、排名或任何硬性門檻。長期資本配置品質維持「尚未計分／15」，方法覆蓋固定85%。<!-- HORIZON_SCORE_DETAIL_UI_V1 -->

## 事件資料契約與限制

1. 已完成的原始事件來源是：籌碼小宇 `events.json` 的庫藏股、處置與內部人異動；證交所／公開資訊觀測站上市公司重大訊息；以及最多 500 檔股票、每檔最多 5 則的 Yahoo Finance RSS 新聞。內部人異動僅可保留於原始事件檔以維持來源契約，不得進入個股評估、風險原因、動作判斷或前台顯示。
2. `material_info` 已接入官方重大訊息；`investor_conf` 只代表重大訊息文字明確出現「法人說明會／法說會」，不得宣稱已取得完整法說會資料庫。
3. 籌碼小宇庫藏股欄位 `f` 是事件起日、`t` 是預定結束日。輸出的 `publishTime` 目前承載可排序的事件日期，但必須等於 `f`，並以 `dateKind=event_start` 說明其不是公告發布時間；不得再把 `t` 映射成發布時間。
4. 抓取器必須保留 `sourceStartDate`、`sourceEndDate` 與 `dateKind`，並在覆寫 `latest-events.json` 前執行資料契約檢查。檢查失敗即退出，不得用猜測修正來源欄位。
5. Yahoo RSS 新聞必須維持 `confirmed=false` 與 `eventType=news_pending`，只供查核，不得直接加減評分。
6. 修改事件來源前，先保存一筆原始資料樣本並確認欄位語意，再新增映射；不得只依欄位名稱、排序或畫面推測。
7. 發布後至少檢查：事件資料契約通過、未出現庫藏股結束日誤標、網頁清楚揭露實際來源與未實作範圍、GitHub Pages 對應本次提交。
8. 每日發布必須重新產生 `latest-events.json`，且包含 `sourceStatus`；ETF股票代號不得少於300，官方重大訊息不得為空。Yahoo RSS 是 C 級待確認資訊；成功率低於80%或完全受限流時，必須以 `complete`、`partial` 或 `unavailable` 揭露狀態與成功率，但不得因此阻斷官方事件、收盤價與報告時間的更新。不得把舊新聞冒充本次新抓取資料。<!-- OPTIONAL_YAHOO_NEWS_V1 -->
9. 更新器在事件抓取實際開始前的預檢失敗（例如髒工作區）不得刪除、還原或覆寫既有 `latest-events.json`；只有事件抓取已開始而後續失敗時，才可還原已驗證的先前版本。維持回歸檢查 `PRECHECK_PRESERVES_EVENT_FILE=PASS`。<!-- EVENT_PREFLIGHT_PRESERVATION_V1 -->

## GitHub Pages byte-match 換行格式防呆

Pages workflow 使用 Jekyll 建置時，可能將 Windows CRLF HTML 正規化為 LF。若 workflow 的 `pages_build_version` 等於本機 HEAD，且 artifact hash 與線上頁面 hash 相同，但本機原始 `index.html` hash 不同，先檢查換行格式；這是已驗證的 `PAGES_LINE_ENDING_FALSE_MISMATCH_V1` 情況，不得當成 CDN 尚未傳播，也不得跳過預檢或直接執行 `Update-ProfessionalScreen.ps1 -Publish`。預檢器應正規化換行後比較內容，並保留 workflow SHA、HTTP、頁面標記與資料契約驗證。產生器 `buildHtml` 輸出已統一為 LF；`Update-ProfessionalScreen.ps1` 的線上位元比對會先正規化 CRLF／BOM 再比較，根治事件／公告內文資料內嵌 CRLF 造成的假性不符。

## 跨 Agent UI 交接規則

1. 國際市場脈動區是獨立的環境方向濾網，不得單獨改變 `HORIZON_SCORE_V2`、排名、`entryAction`、`holdingAction`、`todayAction` 或硬性門檻；但前台必須先給出明確的台股環境結論（偏多／中性偏保守／偏空），再分開說明新資金與已持有部位的具體做法。
2. 國際資料介面必須讓使用者看出三組用途：進場節奏、產業／資金確認、事件風險檢查；每個指標應同時提供一般使用者看得懂的「直接結論」（支持買進、支持維持、支持保守或不可單獨買賣）、實際數值與限制，不得只寫「回看個股條件」或「等待承接」而不說明怎麼做。
3. 跨 Agent 接手的目前任務狀態、已修改檔案、尚待驗證項目與下一步，必須同步記錄於 `OPENCODE_HANDOFF.md`；不得只保留在聊天逐字稿。
4. 本規則標記為 `INTERNATIONAL_CONTEXT_DECISION_GUIDE_V1`。純 UI 修改完成前，必須重產報告並完成 Node 語法、資料契約、桌機／手機版面與 console 檢查；不得直接手改生成 HTML。
5. 國際方向判讀必須先嘗試官方資料；期交所端點失敗時，應使用已驗證的替代來源並揭露證據層級與資料日期。stale 資料可作保守判讀；單一來源失敗時仍須輸出可執行的台股方向、新資金做法與持有做法，不得只留下模糊狀態字眼。<!-- INTERNATIONAL_CONTEXT_FALLBACK_V1 -->

## 國際資料前期比較與營業日回溯契約

1. 所有需要「前期比較」的指標，必須從 `asOf` 往前選取最近一筆已結束且通過欄位驗證的營業日資料；週末、國定假日或盤後資料尚未形成時，不得把當日空白當成沒有歷史資料。
2. 時間序列共用 `seriesMetric` 的最近觀測與前一筆比較欄位；期交所外幣參考匯率保留官方歷史序列，外資臺指期淨部位使用期交所「區分各期貨契約／依日期」官方查詢頁逐日回補，至少取得最新觀測與前一營業日，才可呈現比較值。
3. 來源契約必須保存 `observedAt`、`comparisonDate`、`dateBackfillDays` 與必要的回補終點；畫面要顯示實際資料日期與比較日期／變化值，不得顯示「尚無前期比較」、「日期未知」、「資料不足」或同義的空泛拒答。
4. 若官方端點暫時失敗，依序使用官方日期回補、官方替代端點、第二個已驗證來源或前次已驗證快照；所有替代值都要標示實際日期與證據層級，不得補造數值。<!-- INTERNATIONAL_COMPARISON_BACKFILL_V1 -->

## 股票卡即時報價更新契約

1. 個股快速操作卡與持股決策卡可在頁面開啟期間更新目前顯示的股票報價；使用證交所 MIS 即時行情，經已驗證的 `stock-k-chat-proxy.fricachai.workers.dev/api/twse-quote` Worker 代理，上市用 `tse_{代號}.tw`、上櫃用 `otc_{代號}.tw`。
2. 首次載入後立即查詢，之後每 20 秒自動查詢；提供「立即更新報價」按鈕。只查目前已顯示的快速卡、已追蹤持股卡，以及視窗內的 07 型態觀察卡（最多 10 檔），避免每輪請求全部研究母體；分批、單一執行中請求，頁面隱藏時暫停輪詢。
3. 報價依序使用成交價 `z`、試撮價 `pz`、最佳買賣價中間值，最後才用單側委買／委賣；每張卡揭露 MIS 回傳的交易日期、時間及價位性質。不可把本機查詢時間冒充交易所報價時間。
4. 報價只更新畫面即時價、持股未實現損益與價差；不得改寫報告 JSON、分數、排名、A/B/C/D 分類、進場資格、`holdingAction`、`todayAction`、`nextCheck` 或持倉決策摘要。頁面須明確說明此邊界。
5. 單一股票未回傳有效價、Worker 失敗或格式錯誤時，保留該股前次有效報價／報告快照與原時間，明確回報更新狀態；不得用收盤價或估值推算成即時價。驗證需包含上市、上櫃、失敗保留、手動更新、20 秒輪詢與決策欄位不變。<!-- LIVE_QUOTE_REFRESH_V1 -->

## 持股卡盤中即時觀察契約

1. 持股卡可增加獨立「盤中即時觀察」文字，將即時成交價與該卡既有價格門檻比較；它只提供輔助提醒，不覆蓋報告正式的目前狀態、今天動作、`holdingAction`、`todayAction`、`nextCheck` 或摘要分類。
2. 只有 MIS 成交價 `z`、交易日期等於臺北今日日期、交易所時間位於 09:00–13:30，且最近成交時間距現在不超過 90 秒時，才可觸發門檻提醒。試撮 `pz`、委買／委賣中間價、單側委託價、非今日資料、過期成交都不得觸發。
3. 盤中低於門檻時必須明示「盤中提醒、尚未收盤確認」，不自動改成減碼／出脫、不產生下單指令；收盤後由下一份正式報告依原決策規則確認。非盤中時段或成交報價過期時，說明原因並維持報告正式動作。
4. 位置卡重複出現「目前狀態」時，將外層標籤改為「判斷時點」，保留內層實際狀態值。<!-- POSITION_LIVE_OBSERVATION_V1 -->
5. Worker 失敗或本輪沒有有效報價時，卡片保留前次有效價與交易所時間，但即時觀察改標示「本次未取得有效新報價」，不可將舊盤中提醒當成目前觸發。

## 持股卡觀察區價格位置圖契約

1. 持股決策卡「下一步與條件」欄位內、觀察區價格框正下方可顯示水平「現價相對觀察區」位置圖：色帶＝觀察區，標記＝目前價格；現價位於區間內／上方／下方須以文字直接標示（例如「即時價 280.75｜高於區間」）。
2. 圖只呈現價格相對位置，並隨既有 TWSE MIS 即時價更新標記與文字；不得改寫報告 JSON、分數、排名、`holdingAction`、`todayAction`、`nextCheck`、摘要分類或任何正式決策欄位。
3. 觀察區沿用 `positionDecisionMeta` 已輸出的 `defenseZone`／`addZone`／`recoveryZone` 與 `triggerLabel`，不得另建一套價格或決策邏輯；「下一次確認」與「現價相對觀察區」分開呈現，圖不回答確認時間。
4. 無有效即時價時保留報告快照價並標示「報告快照價」，不以收盤價、估值或本機查詢時間包裝成即時價；來源失敗時圖保留前次有效位置。
5. 純 UI 重產須沿用已驗證 JSON；驗證至少包含 1050×900 與 390×844 無頁面級水平溢出、console errors/warnings 為 0，且決策規則測試通過。<!-- POSITION_ZONE_CHART_V1 -->

## ETF 月月配退休規劃契約

1. `etf-income-planner.js` 提供「ETF 月月配退休規劃」：投資者設定可投入資金，系統依配息頻率、現金殖利率、1／3／5 年含息年化報酬、投入時點與目前大環境，提出「3 支最佳配置」（月配直領或季配錯月，每月都有股息）並估算每月預估股息；使用者可自行勾選標的與權重。
2. 配息頻率一律以 Yahoo 奇摩股市 dividend 頁的實際除息紀錄判定（`period` 前綴 M=月配／Q=季配／H=半年配／FY=年配，並與近 12 個月除息次數交叉驗證），不靠預設；無法判定者標示 `unverified`，不進入月月配建議。ETF 母體為既有 ETF 快照加維護的補充候選清單，清單只作候選，一切頻率與金額以抓取事實為準。
3. 年化報酬為「含息現金流」：期末收盤＋期間現金股利（不再投入）÷ 期初收盤後年化；歷史不足 1／3／5 年的期間輸出 null 並揭露實際可計算區間，不得冒充完整年份。報酬計算方法與資料日期必須在前台揭露。
4. 環境判讀（時空背景）使用既有國際市場脈動資料，只作環境參考與「情境式」未來可能性推演（非走勢預測）；不得因此改寫 `HORIZON_SCORE_V2`、個股排名、動作欄位或硬性門檻。
5. 來源屬 B 級（Yahoo 奇摩股市配息頁＋Yahoo Finance 月收盤／日K）；抓取失敗或部分失敗只讓該區塊標示 `unavailable`／`partial`，不得阻斷主報告發布，也不得補造配息、頻率或報酬數值。
6. 每月預估股息＝配置金額 ÷ 現價 × 近 12 個月每單位配息 ÷ 12；配息會逐月變動、除息使淨值下降、可能含收益平準金或本金，前台必須標示為估算而非保證。<!-- ETF_INCOME_PLANNER_V1 -->

## 消息定價雷達契約

1. `news-pricing-radar.js`（`NEWS_PRICING_RADAR_V1`）是觀察層：只用量價行為與已確認消息判斷「利多是否已被市場定價」，並輸出量比與前高突破；不得寫入 `HORIZON_SCORE_V2`，不得改變排名、`entryAction`／`holdingAction`／`todayAction`／`nextCheck` 或任何硬性門檻。
2. 只有 `confirmed=true` 的官方／結構化事件（重大訊息、法說會、庫藏股、處置、除權息）可進入消息定價判讀；Yahoo RSS（`news_pending`、`confirmed=false`）只列「待確認」，不計入分數。
3. 量比（最新量相對 5／20 日均量）、前高突破（20／60 日前高）與消息後報酬，全部以 Yahoo 日K（含成交量）計算並標示資料日期；日K不足、成交量缺漏等一律標示「資料不足」，不得補造數值或假設。
4. 觀察分數只由「量比＋前高突破＋消息定價」計算，最高 100，僅用於此觀察清單排序；未計入基本面與正式排名，不是買進訊號。
5. 資料不足、來源失敗不得阻斷主報告；失敗時該區塊顯示原因，不影響官方收盤、事件、法人、外資持股與既有品質閘門。
6. 完整版「消息起漲觀察雷達」（`NEWS_BREAKOUT_RADAR_V1`）在同一觀察層之上，另輸出六構面觀察分（消息強度20／基本面驗證20／股價反應20／資金確認15／技術突破15／相對強弱10）、起漲階段、A／B／C／量價觀察／排除分類、過度乖離檢查、每檔 10 項分析與 3–5 檔追蹤清單；基本面、資金與技術構面只重組既有分數與證據，不重複計分、不改正式排名。
7. 分類的「排除」只用於此觀察清單，不得回寫個股 `bucket`、`action`、`entryAction`、`holdingAction`、`todayAction` 或 `nextCheck`；相對強弱、起漲階段與追蹤清單都不得成為買賣指令。<!-- NEWS_PRICING_RADAR_V1 --><!-- NEWS_BREAKOUT_RADAR_V1 -->

## 個股與 ETF 日 K 型態（PRICE_PATTERNS_V1）

日 K 圖只按需讀取選定代號的未還原日行情。保留資料日期、來源、資料不足與回穿狀態，禁用盤中價格替代收盤確認。畫線使用事件日前資料，依實際收盤穿越方向畫箭頭。型態不修改排名、門檻、持股動作及即時報價。變更後執行 `node scripts/Test-PricePatterns.js`，驗證產生器重繪、股票與 ETF 入口、手機及桌機操作和原 Yahoo 連結。

## 快速判讀（PRICE_GUIDE_V2）

新買沿用 entryAction、資料健康與快速操作的 addZone，A 級超出區間不可直接顯示可買。持股卡與日 K 中的部位提示同用 positionDecisionMeta，保留原始 holdingAction 與既有分數。成交價相對交易所參考價、成本損益、收盤相對區間、5／20 日方向及 40／80／120 日報酬分開呈現。切換視窗不重算型態。需跑 scripts/Test-PriceGuide.js 及桌機與手機互動回歸。

## 06–08 支撐轉強觀察（EARLY_SIGNALS_V1）

每日沿用報告內已取得的日 K，在產生器內掃描全排名，核對收盤與基準日。先過資料健康再列出最多 10 檔有命名型態的反彈／接近壓力／初次帶量上穿，普通 20 日區間不補位。純型態觀察可與原系統新買結論相反，須並列原判斷，不能改權重、名次、門檻或持股決策。重繪僅還原同版 HTML 快照，演算法更新或缺快照時用 --render-existing --refresh-patterns。06 及可見 07 卡片沿用分批行情，僅以台北當日 90 秒內實際成交價顯示盤中位置，過時或非成交報價撤除提示，保持收盤資訊。驗收須含 scripts/Test-EarlySignals.js、表格欄位排序、手機及既有日 K 互動。

## 07 買點優先與量價提示（ENTRY_OPPORTUNITIES_V2，取代上一節的 07 排序）

使用者指定先列符合買點者，另列接近承接區的候選，合計最多 10 檔。07 在 early-ui.js 依當次報告及同日型態快照分組。第一組必須通過 price-guide 的 A 級新買、承接區、資料健康及命名型態轉強。第二組僅 A/B，需明示差距及待確認條件，20 日區間不得冒充已確認型態。08 保留原純型態篩選。量比不作為買點排序，區分量價方向。改動上述顯示規則以 --render-existing 重繪，只有更改底層日 K 計算才需要 --refresh-patterns。
