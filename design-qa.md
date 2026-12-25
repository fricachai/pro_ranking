# 持股決策總覽 Design QA

## 2026-09-21 Codex 閱讀導引與操作層級 QA

- Change: 在登入後主內容最上方新增四步「本頁閱讀導引」：先看市場環境、再看新部位、已有持股、資料狀態；每一格都連到對應區塊，直接顯示目前可執行結論，不要求使用者自行解讀分數。
- Change: 快速搜尋／篩選區改為視窗內固定閱讀位置，個股快速卡增加一致的陰影、懸浮與焦點狀態；未修改 `HORIZON_SCORE_V2`、排名、個股動作或任何硬性資料門檻。
- Current source boundary: 本次沿用 2026-09-21 受控報告，股票 578 檔、主動 ETF 19/22 檔已核對；`00991A`、`00993A`、`00984A` 的最新持股快照仍為 2026-09-18，畫面保留落後日期與完整性限制，不補造數值。
- Local browser smoke check: 登入 gate 成功；四步導引均可見；輸入 `6770` 後顯示 `1／1 檔`；展開「改變條件與完整依據」後可見承接區、取消下一批條件與下一次確認；窄版畫面無明顯水平溢出。
- Responsive contract: 本輪新增樣式以 `max-width:900px` 與 `max-width:560px` 明確切換兩欄／單欄；1050×900 與 390×844 的既有完整瀏覽器回歸紀錄仍保留，未改動原本的評分明細、公告導讀、拖曳排序與表格同步捲軸行為。
- Validation: `node --check`、`INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`、`Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty` 均通過；生成 HTML 僅由 `--render-existing` 重產，沒有直接手改。
- Privacy boundary: 未把登入資訊、瀏覽器 localStorage、持股成本或私人排序狀態寫入程式、報告或提交。
- Publication: commit `e6f4836` 已推送；Pages workflow `35602337919` 成功；正式網址 HTTP 200，線上首頁與本機 `index.html` SHA-256 完全一致，四步導引、`0 檔可開始承接`、`19/22` 與 `quick-controls` 標記均已確認。

Final result: passed with existing exact-viewport regression coverage; current narrow-browser smoke check passed.

## Visual truth and evidence

- Source visual truth: `professional-screen-report/qa/source-holding-decision-wireframe.png`
- Source size: 1440 x 1600 px
- Normalized source crop: `professional-screen-report/qa/source-holding-decision-wireframe-top.png` (1440 x 877 px)
- Desktop implementation: `professional-screen-report/qa/decision-board-desktop.png` (1425 x 868 px)
- Mobile implementation: `professional-screen-report/qa/decision-board-mobile.png` (375 x 812 px)
- Full comparison: `professional-screen-report/qa/decision-board-comparison.png` (1425 x 868 px)
- Comparison method: source and implementation are top-aligned and fitted to equal-width columns in one browser-rendered comparison surface.

## Tested state

- Local authenticated session
- Five tracked holdings: 2330, 2382, 2395, 2454, and 3702
- Cost fields stored in browser local storage
- Decision details collapsed for the comparison capture
- Desktop browser viewport request: 1440 x 900 CSS px; captured content: 1425 x 868 px
- Mobile browser viewport request: 390 x 844 CSS px; captured content: 375 x 812 px

## Visual findings

| Severity | Finding | Resolution |
|---|---|---|
| P2 | First iteration used `次日確認` as the visible action badge, which mixed action and timing. | Changed the badge to `持有不動`; retained `下個交易日確認` as timing and `今日 0% → 觸發後 -1/3` as the conditional position change. |
| P3 | The production site uses its existing 1240 px content container, so the decision board is slightly denser than the standalone visual target. | Accepted to preserve the existing site layout and responsive behavior; hierarchy, spacing, colors, and card structure remain aligned. |

No remaining P0, P1, or P2 visual differences were found in the final comparison.

## Interaction and responsive verification

- Login gate completed successfully.
- Tracking checkboxes produced five position cards.
- Summary counts matched the card groups: 2 reduce/exit, 2 next-day confirmation, 1 hold, and 0 add.
- Editable cost persisted after reload.
- `查看完整依據` expanded the full rationale.
- `我尚未持有` navigated to `#fullRankingSection`.
- Mobile layout rendered as one column with no horizontal overflow.
- Desktop and mobile console errors: 0.

## Comparison history

1. Iteration 1: identified the P2 badge-copy mismatch.
2. Iteration 2: corrected the action/timing separation, re-rendered, and re-captured the full comparison.

## 2026-08-06 live horizon-score and filing-transition QA

- Live report commit: `a12fa3308c2902da5d3733c452a3bd6a9b841b82`.
- Desktop viewport: 1440 x 1000 CSS px; `scrollWidth = clientWidth = 1440`.
- Mobile viewport: 390 x 844 CSS px; `scrollWidth = clientWidth = 390`.
- Live header showed report generation `2026/08/06 14:58:48`, event check `2026/08/06 14:58:28`, closing quote freeze `2026-08-06 13:33:00`, and complete Yahoo news coverage.
- Filing-transition banner matched the report contract: 81 current-quarter records, 374 verified prior snapshots, 10 unavailable records, total 465.
- The 2376 score dialog showed short/medium/long scores 82/78/54, data health `91% 可用`, financial period `2026Q1`, verified-snapshot provenance, a 10-point freshness penalty, and 100% stock-level long-screen data coverage.
- The same dialog exposed today action, next check, six medium-term component scores, actual evidence values, and source links without horizontal clipping.
- Tracking 2376 created exactly one `符合加碼條件` position card. The card showed the current state, today action, next close check, 334.5-338.5 pullback zone, and the condition that cancels adding.
- Desktop and mobile console errors and warnings: 0.

| Severity | Finding | Resolution |
|---|---|---|
| P1 | During quarterly filing transition, the current official endpoint contained only companies that had already filed Q2, so non-filers lost previously verified Q1 financial evidence. | Added a maximum-one-quarter verified official snapshot fallback with explicit period, source mode, source file, missing/stale disclosure, and validation counts. |
| P2 | A verified prior-quarter snapshot could still display 100% data health even though its status was `可用`. | Added an independent freshness penalty: 5 points for a same-quarter snapshot and 10 points for a prior-quarter snapshot; investment scores are unchanged. |

## Final result

passed

## 2026-08-06 horizon score detail UI QA

- Source and implementation: existing production report generated by `full-professional-stock-screen.js`; no generated HTML was edited directly.
- Desktop viewport: 1440 x 1000 CSS px; mobile viewport: 390 x 844 CSS px.
- Three score tabs were tested from the top-three card, top-30 table, full ranking table, and tracking score strip. Each entry opened the matching tab and keyboard focus exposed the selected tab with `aria-selected`.
- The medium tab opened by default and remained the only ranking explanation. Short and long tabs showed their existing five-component breakdowns, long-term method coverage 85%, data coverage, and capital allocation "not scored / 15".
- Cross-horizon reading was visible as research interpretation only. Today action, new-position action, holding action, scores, ranking, and hard gates were unchanged.
- Dialog close button, backdrop close, reopen, mobile single-column layout, contained detail-table scrolling, and page horizontal overflow were checked.
- Login state, cost, tracking positions, and test credentials were not included in source, generated report, screenshots, or commit.
- Browser console errors and warnings: 0.

### Visible difference log

| Severity | Finding | Resolution |
|---|---|---|
| P2 | The previous dialog exposed only the medium-term breakdown. | Added one shared dialog with three keyboard-accessible tabs and matching entry links. |
| P2 | Long-term score could be mistaken for a complete value score. | Added explicit 85% method coverage and "not scored / 15" capital allocation disclosure. |

Final result: passed

## 2026-09-21 股票名稱 Yahoo 奇摩股市技術分析超連結 QA

- 問題：個股快速操作卡中的股票名稱（例如 `6770 力積電`）原本是純文字；同一使用者可見的股票名稱必須能直接開啟對應 Yahoo 奇摩股市技術分析頁。
- 修正範圍：`international-ui.js` 的快速操作卡、`full-professional-stock-screen.js` 的持股決策卡與評分視窗標題；完整排名表原有股票連結一併確認。
- URL 契約：上市股票使用 `https://tw.stock.yahoo.com/quote/{代號}.TW/technical-analysis`；上櫃股票使用 `{代號}.TWO`；連結文字包含代號與名稱，並有外部連結提示與鍵盤焦點樣式。
- 瀏覽器 smoke check：`6770 力積電` 在快速操作卡、完整排名表、持股決策卡與評分視窗標題均呈現為連結，目標均為 `https://tw.stock.yahoo.com/quote/6770.TW/technical-analysis`；`8299 群聯` 抽查為 `.TWO`。
- 互動邊界：持股卡仍保留拖曳排序；連結使用 `draggable="false"`，拖曳事件排除 `a`，點擊股票名稱不會誤觸拖曳。
- 驗證：`node --check full-professional-stock-screen.js`、`node --check international-ui.js`、`--render-existing` 與 `git diff --check` 通過；本機實際登入後以 Playwright snapshot 確認四個畫面位置與 URL。

Final result: passed

## 2026-09-21 全頁視覺狀態與互動回饋稽核 QA

- Evidence: 依使用者提供的國際方向／快速卡、三時間尺度評分視窗、資料完整性展開區與持股摘要畫面逐區對照；另在本機登入後預覽實際展開資料稽核、開啟評分視窗、切換評分頁籤並檢查持股摘要。
- Scope: 國際方向卡、快速操作卡、來源稽核警示、持股摘要、持股決策卡、三時間尺度評分視窗、評分頁籤、資料日期標籤、表格列與篩選控制項。
- Visual hierarchy: 來源稽核依資料邊界、收盤確認、外資歷史、主動 ETF、日期落後、季報過渡期與資料邊界分色；評分摘要改為四個具上色頂線的資訊卡；持股摘要保留四種動作色彩與最高優先提示；評分視窗的日期、健康度、今天動作與頁籤分層顯示。
- Hover and focus: 卡片、稽核警示、摘要數字、評分小卡、持股防守區、原因標籤與快速操作標籤加入輕量位移／陰影／邊框回饋；連結、按鈕、選單、輸入框、`summary`、評分頁籤與持股追蹤控制項加入一致的鍵盤焦點環。實際以鍵盤 Tab 在評分頁籤確認焦點可見，焦點能落在下一個頁籤且內容維持可讀。
- Interaction: 「臺股資料完整性與各項限制」可展開，七類資料限制各自保留；評分視窗可開啟、滾動、切換短期頁籤並返回主頁；持股摘要可由閱讀導引跳轉；既有搜尋、篩選、表格排序與持股追蹤控制仍保留。
- Accessibility boundary: 只有可操作元件使用焦點狀態；純文字說明卡不強行加入 tabindex。新增 `prefers-reduced-motion: reduce`，降低動態效果對使用者的干擾。
- Source and implementation: 只修改 `full-professional-stock-screen.js`、`international-ui.js`，再以 `node .\\full-professional-stock-screen.js --render-existing` 重產首頁與報告頁；沒有直接編輯生成 HTML，也沒有改動評分、排名、個股動作、硬性門檻或資料內容。
- Current data boundary: 本次仍沿用 2026-09-21 已確認資料；578 檔股票、主動 ETF 19／22、外資持股歷史 11 個有效交易日；沒有重新抓取資料，也沒有把使用者瀏覽器的私有持股成本寫入檔案。
- Validation: `node --check`（兩個來源檔）、`INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`、`HANDOFF_READY=true`；`git diff --check` 無內容錯誤，僅保留 Windows 換行提示。正式網址發布前仍需執行 commit／Pages workflow／線上 byte match。

Final result: passed

- Publication: commit `585dcb7`、Pages workflow `35605422436` success；正式網址 HTTP 200；線上／本機 bytes 與 SHA-256 完全一致。

## 2026-09-21 官方公告內文導讀 QA

- Source and implementation: Fed FOMC, EIA diesel and OFAC official pages were fetched as the source evidence; `international-context.js` now extracts official article text and produces `EVENT_CONTENT_GUIDE_V1`; `international-ui.js` renders the evidence, Taiwan-stock transmission, exposure checks and current action. Generated through the controlled update, not by editing HTML directly.
- Visible result: the three announcement cards now show different content-derived guidance: Fed rate hike and elevated inflation, diesel supply/cost pressure, and limited sanctions-list / general-license changes. The former fixed headline disclaimer is absent from the generated page.
- Desktop: `1050x900`, implementation screenshot `output/event-guidance-1050x900.png`; announcement details expanded; page `scrollWidth=1035`, no horizontal overflow; console errors/warnings `0`.
- Mobile: `390x844`, implementation screenshot `output/event-guidance-390x844.png`; announcement details expanded; page `scrollWidth=375`, no horizontal overflow; console errors/warnings `0`.
- Online verification: Pages HTTP 200; live page contains `原文是升息`, `全球餾分油供應偏緊`, `特定緊急狀態到期`; live page does not contain the fixed `先不要因標題買進或賣出` sentence.
- Boundary: the guidance is an independent environment and exposure check. It does not change `HORIZON_SCORE_V2`, ranking, individual stock actions, or hard quality gates.

Final result: passed

## 2026-09-21 判讀具體化與介面設計升級 QA

- Source and implementation: `international-ui.js`（國際判讀與個股卡文字、設計樣式層）、`full-professional-stock-screen.js`（主題變數與 header 升級）；以 `node .\full-professional-stock-screen.js --render-existing` 沿用 2026-09-21 已驗證資料重產 `index.html`、`latest.html` 與日期版 HTML，不抓新資料、不改 `HORIZON_SCORE_V2`、排名、動作或門檻。
- Text changes (specific conclusions instead of vague instructions): 能源判讀改為「WTI 93.09 美元、近5日 -8.2%，成本壓力明顯減輕；但 EIA 原文指出柴油供應仍緊，運輸／航空／物流維持、不加碼」；期貨改為「賣壓確認＝收盤跌破 20 日 EMA 且 ETF／外資持股同步轉弱，兩項同時成立才減碼」；美元改為「Fed 廣義美元 118.21（09-11 週資料、本期 +0.25%），週頻率不等待它，以每日美元／臺幣與個股卡為準」；殖利率具體到「高本益比（PE 高於同業）的成長股先不追買」；VIX 具體到數值與動作；亞洲匯率具體到日圓／人民幣 5 日變化與競價意涵；「圖怎麼看」改為「數字已在卡片上，圖只確認方向，買賣只看個股卡」；三步地圖改為帶實際數值與結論；個股卡（以 4967 十銓為例）改為「現在不買：價格 276.50 高於承接區 272.00–275.00（高 1.50）；ETF 近5日持平（尚未轉增）；主動ETF當日持股未完整（19/22）」，展開依據列出具體「開始分批的條件」。
- Design upgrade: header 改為深綠漸層＋金線＋狀態徽章；卡片（前三名、國際卡、個股卡、決策卡）統一柔和陰影、hover 上浮、圓角與左色條；表格表頭深綠、斑馬紋、hover 高亮；區塊標題加裝飾線；按鈕 hover／focus 統一。
- Desktop: `1050x900`，截圖 `output/ui-v2-1050x900.png`；4967 卡展開「改變條件與完整依據」；`scrollWidth=1035`，無水平溢出；console errors/warnings `0`；無 pageerror。
- Mobile: `390x844`，截圖 `output/ui-v2-390x844.png`；4967 卡展開；`scrollWidth=375`，無水平溢出；console errors/warnings `0`；無 pageerror。
- Regression: 登入 gate 保留、`bootstrap` 登入流程正常、個股搜尋 4967 正常、國際公告導讀保留、表格/決策卡既有功能未動。
- Boundary: 本項是純 UI 與說明文字修改，未重新抓取市場資料；歷史日期版 HTML（如 20260918）保留舊版內嵌文字作為歷史稽核，不視為缺失。

Final result: passed

## 2026-09-20 國際資料最近營業日回溯 QA

- 問題：週末報告中的美元／臺幣與外資臺指期卡片錯誤顯示沒有前期比較，且資料日期可能空白。
- 修正：匯率使用官方歷史序列的最近可用營業日；外資臺指期改以期交所官方依日期查詢頁逐日回補，確保最新觀測與前一營業日形成比較。
- 實際結果：匯率資料日 `2026-09-18`；外資臺指期資料日 `2026-09-18`、比較日 `2026-09-17`、變化 `+2,564口`。
- 首頁與 `professional-screen-report/latest.html` 文字契約掃描：`尚無前期比較=0`、`日期未知=0`、`資料不足=0`、`無法判定=0`；兩個產出均包含 `31.808` 與 `2026-09-17 +2,564口`。
- 回歸：`INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`、`FETCH_RESILIENCE_TEST=pass`、`POWERSHELL_BOUNDARY_TEST=pass`。
- 範圍：本次只更新國際資料快照、資料契約與介面；不改 `HORIZON_SCORE_V2`、排名、個股動作、11 日外資持股門檻或其他硬性資料規則。

Final result: passed

## 2026-09-20 OpenCode 自主修正與判讀文字契約 QA

- Change: OpenCode 全域與本專案 Build 改為可規劃、編輯、執行、測試、診斷、修正、提交、發布與線上驗證；`/update-report` 遇到失敗改進入根因修正閉環。敏感資料與破壞性操作安全邊界保留。
- Decision contract: 國際單一來源未回傳時，不再阻斷整體判讀；改用其餘可驗證訊號、日期回補／替代資料／前次已驗證快照與個股條件，輸出中性偏保守及明確的新資金／持有做法。
- Generated output: 以既有 `HORIZON_SCORE_V2` 報告重產首頁與日期版 HTML，沒有重新抓取資料，沒有改排名、分數、11 個有效交易日門檻或個股硬性規則。
- Automated UI text scan: `資料不足=0`、`資料待更新=0`、`無法判定=0`、`暫不提供=0`；首頁與 `latest.html` 均通過。
- Contract tests: `INTERNATIONAL_LIVE_RECONCILIATION=PASS`、`INTERNATIONAL_CONTEXT_TESTS=PASS`、`POSITION_DECISION_RULES_PASS`、`FETCH_RESILIENCE_TEST=pass`、`POWERSHELL_BOUNDARY_TEST=pass`、`HANDOFF_READY=true`。
- Pages workflow `35496218879` succeeded; `PAGES_CONTENT_BYTE_MATCH=True`、線上掃描四項模糊字眼均為 0。版面未新增結構，既有 1050×900／390×844 responsive contract 保留；本次文字契約與發布驗證完成。

Final result: passed

## 2026-09-19 國際區塊新手快速判讀與三組摘要 QA

- Change: `international-ui.js` 新增一個「給不熟投資的人」方向框，分別說明尚未持有與已經持有時的下一步；另新增「市場氣氛／半導體與能源／外資與利率」三組快速摘要卡，以及折線圖的讀法與限制。
- Readability: 現在頁面先給「先觀望／可找個股／先保守／資料不足」等短句，再顯示數值、資料日期與限制；不把外資期貨淨空單當成現貨賣股，也明確揭露目前沒有同口徑全球能源法人持倉資料。
- Source and implementation: 只沿用現有 `HORIZON_SCORE_V2` 報告與 `node .\full-professional-stock-screen.js --render-existing` 重產介面；沒有重新抓資料，也沒有改變評分、排名、個股動作或硬性門檻。
- Desktop viewport: 1050 x 900 CSS px；快速摘要三欄排列，`scrollWidth = clientWidth = 1050`。
- Mobile viewport: 390 x 844 CSS px；快速摘要收為單欄、方向框兩個動作區收為單欄，`scrollWidth = clientWidth = 390`。
- Interaction and errors: 三個國際資料折疊區可正常展開，來源表格共 12 筆；瀏覽器 console errors/warnings：0。
- Boundary: 國際資料仍只是環境濾網；缺少同口徑全球能源法人持倉、場外外匯完整部位與即時逐筆資料，不能由單一圖表直接決定買賣。

Final result: passed

## 2026-09-19 國際簡易判讀句型 QA

- Refinement: the visible judgment key explains the four outcomes, and every primary/expanded card uses the consistent `目前建議：...` sentence form.
- USD/TWD neutral state now explicitly says: `目前建議：先不因匯率買進或賣出，回看外資與個股價格`.
- Expanded SOX, oil, and Asia FX cards were also normalized to the same plain-language sentence form.
- No score, rank, stock action, or hard gate was changed.

Final result: passed

## 2026-09-19 國際指標一般使用者簡易判讀 QA

- Change: every international indicator card now shows a visible `簡單判讀` statement before the technical rationale. The statements use four plain-language outcomes: find qualifying stocks, wait/no new position, raise caution, or do not trade from this indicator alone.
- Example checked: USD/TWD explicitly distinguishes a stronger depreciation pressure from a neutral reading and says existing holdings are not sold from this indicator alone.
- Event guidance: Fed, energy, and sanctions entries now state not to buy or sell from the headline alone; read the source and check exposure first.
- Desktop viewport: 1050 x 900 CSS px; `scrollWidth = clientWidth = 1050`.
- Mobile viewport: 390 x 844 CSS px; `scrollWidth = clientWidth = 390`; decision map remained one column and judgment blocks stayed within card width.
- Browser console errors and warnings: 0 at both tested viewports.
- Boundary: these are environment-level suggestions only; no score, rank, entry action, holding action, today action, next check, or hard gate was changed.

Final result: passed

## 2026-09-19 國際資料與股票決策關聯 UI QA

- Source and implementation: `international-ui.js`; generated through `node .\full-professional-stock-screen.js --render-existing`. No generated HTML was edited directly and no report data, score, rank, or action rule was changed.
- Visible decision map: the international context now explains three uses at a glance: `進場節奏`, `產業／資金確認`, and `事件風險檢查`.
- Card semantics: the primary and expanded context cards show `對決策的作用`; CFTC positions and policy/energy/sanctions announcements explicitly retain their non-signal limitations.
- Desktop viewport: 1050 x 900 CSS px; screenshot `output/international-context-1050x900.png`; `scrollWidth = clientWidth = 1050`.
- Mobile viewport: 390 x 844 CSS px; screenshot `output/international-context-390x844.png`; `scrollWidth = clientWidth = 390`; the decision map collapsed to one column.
- Interaction: all three international details sections were expanded successfully; section guides and card-use explanations were present.
- Browser console errors and warnings: 0 at both tested viewports.
- Privacy boundary: no credentials, localStorage positions, costs, or private user data were used or committed.
- Publication status: published through the Pages workflow; online content markers and normalized byte match were verified at `https://fricachai.github.io/pro_ranking/`.

Final result: passed

## 2026-08-10 持股決策卡滑鼠拖曳排序 QA

- Change: the left stock-title block now supports left-button press and vertical drag. The existing `上移`／`下移` buttons remain available.
- Desktop viewport: 1050 x 900; dragging 8271 above 2347 changed the visible order from `2347, 8271, 2603` to `8271, 2347, 2603` and saved `positionOrder` as `0, 1, 2`.
- Drag scope: only the stock-title block starts a drag; cost inputs, tracking checkbox, buttons, and links remain separate controls.
- Mobile viewport: 390 x 844; drag handles retained the instruction title and the card list remained single-column.
- `document.documentElement.scrollWidth <= window.innerWidth`: true at both tested viewports.
- Browser console errors and warnings: 0.
- Dragging state cleanup: no cards remained marked `.is-dragging` or `.is-drag-over` after release.

Final result: passed

## 2026-08-10 持股決策卡上下排序 QA

- Change: added keyboard-accessible `上移`／`下移` controls to each tracked position card. The first card disables `上移`; the last card disables `下移`.
- Privacy boundary: ordering is stored only in browser `proRankingPositionsV1.positionOrder`; report JSON, scores, ranking, actions, costs, and credentials are unchanged and not committed.
- Desktop viewport: 1050 x 900; moving 2347 upward changed card order from `8271, 2347, 2603` to `2347, 8271, 2603`, and persisted the swapped order after render.
- Mobile viewport: 390 x 844; controls remained available with accessible labels and the card list stayed single-column.
- `document.documentElement.scrollWidth <= window.innerWidth`: true at both tested viewports.
- Browser console errors and warnings: 0.
- Visual evidence: `output/playwright/position-reorder-desktop.png`, `output/playwright/position-reorder-mobile.png`.

Final result: passed

## 2026-08-10 持股決策卡縮放與手機版 QA

- 問題來源：原本 `max-width:1100px` 僅把四欄格線改為兩欄，DOM 的第三欄「下一次確認」因自動排版落到股票欄下方；此時「目前狀態／今天動作」欄也可能過窄而難以完整閱讀。
- 修正：761–1180px 改採三欄語意格線：股票與現況／目前狀態與今天動作／下一次確認與條件；主要原因置於中欄下方。761–900px 再改為股票左欄、其餘資訊依閱讀順序排列於右欄；760px 以下維持單欄直排。
- 以追蹤中的 2382 廣達卡片驗證，1050×900 視窗的卡片截圖：`.playwright-cli/element-2026-08-10T00-53-34-483Z.png`；「目前狀態｜收盤已跌破」、「今天動作」、「下一次確認」、防守區與主要原因均完整可見。
- 390×844 手機視窗的卡片截圖：`.playwright-cli/element-2026-08-10T00-54-05-948Z.png`；資訊依股票現況 → 目前狀態／今天動作 → 下一次確認與條件 → 主要原因順序直排，無欄位裁切。
- 在 1050px 與 390px 寬度分別驗證 `document.documentElement.scrollWidth <= window.innerWidth`，結果皆為 true；瀏覽器 console errors/warnings：0。

Final result: passed

## 2026-08-06 horizon table sorting QA

- The `前30名與主要風險` and `完整 465 檔上市股票排名` tables expose keyboard-accessible sort buttons for short, medium, and long score headers.
- Each header sorts ascending on first activation and descending on the next activation; the visible arrow and `aria-sort` identify the active direction.
- Sorting changes display order only. Report JSON, original rank, scores, entry action, holding action, today action, and hard gates are unchanged.
- Sorting was checked after search and filter changes, with contained horizontal scrolling and mobile single-column behavior preserved.
- Console errors and warnings: 0.

Final result: passed

## 2026-08-10 position decision card empty-space QA

- Issue: the previous medium-width two-by-two layout isolated `Primary reasons` in its own lower-right panel. A short reasons list left most of that panel empty.
- Change: at 761-1180px the card now has a stock-summary/action row followed by one full-width decision zone. In that zone, next confirmation, operating range, and change conditions sit beside primary reasons and the holding plan. Narrow tablet width collapses that decision zone safely to one column.
- Information completeness: the existing `holdingPlan` is now visible inside the reasons pane; the expandable detail keeps the current decision basis available on demand. Rendering still uses the established report fields (`holdingPlan`, `basis`, and `reasonChips`) without changing screening or decision logic.
- Desktop viewport: 1050 x 900; tracked 2382 card used the lower area for next confirmation on the left and reasons plus holding plan on the right, with no large isolated blank pane.
- Mobile viewport: 390 x 844; the card reads as one column in the order summary, today action, next confirmation/operating range, reasons, holding plan, and detail. `document.documentElement.scrollWidth <= window.innerWidth` was `true`.
- Interaction and errors: expandable detail still worked; console warnings were 0 at both desktop and mobile sizes.
- Visual evidence: `.playwright-cli/element-2026-08-10T01-18-31-925Z.png` (1050 x 900) and `.playwright-cli/element-2026-08-10T01-18-25-836Z.png` (390 x 844).

Final result: passed

## 2026-09-01 強勢價格與持股動作即時判斷 QA

- Source comparison: the attached 2454 screenshot showed a limit-up price while the card incorrectly presented `降低部位`; the corrected source rule is `POSITION_ACTION_PRIORITY_V2`, implemented in `full-professional-stock-screen.js` and applied to every ranking row with that row's own data.
- Decision display: the refreshed 2454 row now shows `正常持有`, `漲停先續抱；不追價`, `強勢確認`, and two concise reasons: `今日漲停／趨勢站穩` plus `ETF／投信偏弱，先觀察`.
- Desktop viewport: 1050 x 900 CSS px; the tracked card displayed the action first, followed by next confirmation, observation zone, change condition, reasons, and holding plan without a sparse reasons panel.
- Mobile viewport: 390 x 844 CSS px; the card collapsed to one column and remained readable. `document.documentElement.scrollWidth` was 375, so page-level horizontal overflow was false.
- Interaction and privacy: QA used a temporary browser-only tracking row with no real cost; the temporary `proRankingPositionsV1` state was removed after capture. No credentials or private position data were committed.
- Browser console errors and warnings: 0.
- Visual evidence: `output/playwright/20260901-2454-card-1050x900.png` and `output/playwright/20260901-2454-card-390x844.png`.

Final result: passed

## 2026-09-19 台股大方向與個股具體操作 QA

- Change: 國際區塊改為先顯示「台股執行結論：偏多／中性偏保守／偏空」，再分開說明尚未持有與已經持有的具體做法；不再只顯示「回看個股條件」或「等待承接」。
- Current report result: `中性偏保守`；頁面直接顯示「台股現在不適合追買，也沒有足夠證據全面賣出」，並列出支持訊號（市場不緊張、半導體上升）與壓力訊號（臺幣轉弱、殖利率上升、外資期貨偏空）。
- Individual card result: 搜尋 6770 力積電後，卡片顯示「現在不追價：等回到 70.10–70.90 再分批買」，並列出 ETF 5 日增加 4,054 張、外資持股 5 日增加 107,118 張，標示兩項籌碼偏強；不再使用未定義的「等待承接條件」。
- Operation legend: `可開始承接＝可以分批買`、`等待確認／不建立部位＝現在不買`、`正常持有＝維持`、`降低部位／優先降低風險＝減碼`。
- Desktop viewport: 1050 x 900；方向結論、支持／壓力摘要、個股操作文字均可見，`scrollWidth = clientWidth = 1050`。
- Mobile viewport: 390 x 844；方向框、操作對照與個股卡均無頁面級水平溢出，`scrollWidth = clientWidth = 390`。
- Browser console errors and warnings: 0 at both tested viewports. `INTERNATIONAL_CONTEXT_TESTS=PASS` and `POSITION_DECISION_RULES_PASS`.
- Boundary: 這是環境方向與個股既有決策欄位的白話呈現；沒有改變 `HORIZON_SCORE_V2`、排名、評分、硬性門檻或個股決策計算。

Final result: passed

## 2026-09-19 長期初篩直接結論 QA

- Change: `crossHorizonReading` 改為直接回答「長期結論：可列入長期研究／不列入長期優先／目前不買／依個股卡維持或減碼」，保留三時間尺度分數與原本決策規則。
- Boundary: 長期初篩仍不是完整價值評分，也沒有改分數、排名、買賣欄位或硬性門檻。
- Validation: Node 語法、國際資料契約與個股決策規則均通過；純 UI 重產完成。

Final result: passed

## 2026-09-19 個股 entryPlan 數值化 QA

- `entryPlanText` 未來更新會直接寫出目前價格、20日EMA觀察區、ETF／主動ETF／外資持股 5 日數值與偏強／偏弱結論。
- `6770` 現行快速卡已驗證「74.00 高於 70.10–70.90，現在不追價」，並顯示 ETF 與外資持股實際增加數值。
- 沒有改變 HORIZON_SCORE_V2、排名、門檻或個股動作計算。

Final result: passed

## 2026-09-22 國際卡「5筆／20筆」改為「近5日／近20日」QA

- Source and implementation: `international-ui.js`（市場氣氛、產業、資金、匯率、殖利率、費半、油價卡與快速面板的「5筆／20筆」全部改為「近5日／近20日」；`formatMethodText` 把「觀察規則」句的 20筆／5筆在顯示時轉為近20日／近5日；折線圖 aria-label 改為「最近 N 日」）；`international-context.js` summarize method 原文同步改為近5日／近20日；`full-professional-stock-screen.js` 宏觀區「20筆變化」改為「近20日變化」。
- 效果：`近20日 +1.2%｜近5日 +1.9%`、`近5日 +0.2%｜上升＝臺幣貶值`、`S&P 500 近20日變動；美元／臺幣近5日±0.5%`、`最近21日觀察值走勢`、`近20日變化 -2.38%`；頁面不再出現「5筆／20筆／最近21筆」。
- 純 UI／文案修改：以 `--render-existing` 沿用 2026-09-21 資料重產，未重抓資料、未改評分／排名／門檻；`formatMethodText` 只影響顯示，JSON 的 `summary.method` 原文保留可追溯，下次完整受控更新會使用新原文。
- 驗證：`node --check` 三支、`Test-InternationalContext.js`、`git diff --check` 通過；index.html 掃描新字 True、舊字 False；瀏覽器本機登入後國際區塊無「5筆／20筆」、無水平溢出、console 0、無 pageerror。

Final result: passed

## 2026-09-29 個股卡即時報價更新 QA

- Reference and implementation: 參考 `https://fricachai.github.io/4ETF-buy-point/` 的公開載入程式與 Obsidian 即時報價筆記；參考頁登入遮罩維持未操作。確認其使用 Cloudflare Worker `/api/twse-quote` 代理 TWSE MIS 與 20 秒輪詢；本專案快速操作卡與已追蹤持股卡沿用相同來源策略。
- Scope: `international-ui.js` 新增手動更新與 20 秒輪詢，僅查詢目前顯示的快速卡及已追蹤持股卡；`full-professional-stock-screen.js` 對持股卡價格、未實現損益與門檻價差增加 DOM 更新標記。只沿用 2026-09-24 已驗證 JSON 重產，未重新抓取或改評分、排名、進場資格、持股動作與報告資料。
- Quote selection: 成交價 `z` → 試撮價 `pz` → 最佳買賣中間價 → 單側委買／委賣；每張卡顯示 MIS 交易日期、時間及價位性質。頁面隱藏時跳過輪詢；沒有有效新價時保留前次有效值與原交易所時間。
- Browser integration: 本機 HTTP 網頁 1050×900 與 390×844 均無頁面級水平溢出；桌機 `documentElement.scrollWidth=1035 <= 1050`，手機 `375 <= 390`。手機卡片為單欄，手動更新按鈕及狀態訊息均可見。
- Actual source check: 從瀏覽器以 TWSE 與 TPEX 通道呼叫 Worker 均取得 HTTP 200；目前畫面 12 張卡中 11 張上市、1 張上櫃，12/12 均顯示有效報價及交易所日期時間。觀察到自動查詢間隔約 20 秒；手動按鈕立即完成另一輪查詢。
- Online release check: commit `34fc0a9dc5b54bb5e3eb35dec0ced8a157d3cba4`、Pages workflow `36526288609` success；正式網址 HTTP 200 且 `PAGES_CONTENT_BYTE_MATCH=True`。線上瀏覽器同樣完成 12/12 報價，1050×900 與 390×844 均無頁面級水平溢出，console errors/warnings 0。
- Failure paths: 模擬 Worker 請求失敗及來源回應無有效成交／試撮／委買賣價格，兩種情況都保留先前價格與交易所時間並顯示狀態；按鈕完成後恢復可用。
- Decision boundary: 以本機臨時測試追蹤資料驗證持股卡即時價、損益與門檻價差更新；`holdingAction` 與持股摘要維持不變。快速卡報告動作與依據明確標示為報告快照，避免與最新價位混淆。測試追蹤資料已從 localStorage 清除。
- Console and evidence: Browser console errors/warnings 0（本機測試伺服器 favicon request 已由瀏覽器測試路由處理）；桌機截圖 `.playwright-mcp/page-2026-09-29T05-15-28-333Z.png`、手機截圖 `.playwright-mcp/page-2026-09-29T05-16-39-493Z.png`。截圖只含公開報告內容，不含私人持倉資料。
- Automated checks: `node --check` 兩支 JavaScript、`Test-PositionDecisionRules.js`、`Test-ProfessionalScreenFetchResilience.js`、`Test-InternationalContext.js`、`Test-ProfessionalScreenPowerShellBoundary.ps1` 通過；`Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty` 回傳 `HANDOFF_READY=true`。
- Boundary: `LIVE_QUOTE_REFRESH_V1`；報價只刷新畫面欄位，不回寫 JSON／localStorage／公開報告資料，也不重算正式分數、排名或動作。

Final result: passed

## 2026-09-29 持股卡盤中即時觀察與重複標籤修正 QA

- Change: 持股卡重複的外層「目前狀態」標籤改為「判斷時點」；新增獨立「盤中即時觀察」，不覆蓋正式狀態、今天動作、持股摘要或 `nextCheck`。
- Safety boundary: 只有 MIS 成交價 `z`、交易日期是臺北今日、交易所時間 09:00–13:30 且成交時間距今不超過 90 秒，才比較卡片門檻。試撮、委買／委賣參考價、非今日、盤外與過期成交均顯示不觸發原因。
- Interaction tests: 模擬今日盤中成交價低於門檻，顯示「盤中提醒，尚未收盤確認」與交易所時間；`holdingAction`、今天動作與摘要均未改變。試撮價、90 秒以上成交、盤外成交及本次沒有有效新報價都不觸發，且缺報價保留前次價格與時間。
- Viewports: 1050×900 `scrollWidth=1035`，390×844 `scrollWidth=375`；兩者均無頁面級水平溢出。`判斷時點｜目前狀態` 唯一顯示，不再重複。
- Evidence: 桌機觀察列截圖 `.playwright-mcp/element-2026-09-29T07-45-09-318Z.png`；手機持股卡截圖 `.playwright-mcp/page-2026-09-29T07-51-50-008Z.png`。截圖隱藏測試追蹤代號、成本、損益與門檻成本差；觀察列中的報價為合成測試輸入，不是市場行情。localStorage 測試資料已清除。
- Boundary: 即時觀察僅作盤中提醒；不產生下單指令、不把單筆波動視為收盤確認，也不改 `HORIZON_SCORE_V2`、排名、正式持有動作或硬性門檻。
- Automated checks: Node syntax、`Test-PositionDecisionRules.js`、`Test-InternationalContext.js`、`Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty` 與 PowerShell boundary checks 通過。
- Online release: commit `9bce977d9529f2a32def9bafeb011bb5b3a65c01`、最新資料提交 `ae9ea72c955c5c9140655c439eb9eb1927e8a318`；Pages workflow `36796778496` success，正式網址 HTTP 200，`PAGES_CONTENT_BYTE_MATCH=True`。線上持股卡確認「判斷時點｜目前狀態」與盤中觀察標記。

Final result: passed

## 2026-10-01 持股卡觀察區價格位置圖 QA

- Change: 持股決策卡「下一步與條件」欄位內、`position-trigger-box` 價格框正下方新增水平「現價相對觀察區」位置圖；色帶＝觀察區、標記＝目前價格，現價在區間內／上方／下方以文字直接標示。`positionDecisionMeta` 回傳 `zoneLow/zoneHigh/zoneDigits`；新增 `positionZoneChartMetrics`、`positionZoneChartHtml`、`updatePositionZoneChart`；「下一次確認：」改為「下一次確認｜」；`international-ui.js` 的 `updateQuoteDom` 即時價更新時同步 `[data-position-zone-chart]`。
- Safety boundary: 圖只顯示價格相對位置，隨 TWSE MIS 即時價更新；不改 `holdingAction`、`todayAction`、`nextCheck`、摘要分類、評分、排名或任何正式報告資料。觀察區沿用 `positionDecisionMeta` 的 `defenseZone`／`addZone`／`recoveryZone`，不另建一套價格邏輯；無有效即時價時標示「報告快照價」，不以收盤價、估值或本機時間包裝成即時價。
- Browser tests: 以測試追蹤資料 3006（防守觀察區 258.0–261.0）與 2347（回測承接區 90.3–91.3）驗證圖形正常；現價標記隨即時報價自動更新（280.75→281.25），狀態文字正確標示「即時價 281.25｜高於區間」。`下一次確認｜今天收盤後` 標籤正確。console errors/warnings 為 0。
- Viewports: 1050×900 `scrollWidth=1035`、390×844 `scrollWidth=375` 均無頁面級水平溢出；手機圖形 291px 完整落在 325px 卡內。桌機截圖 `.playwright-mcp/zone-chart-desktop-1050.png`、手機截圖 `.playwright-mcp/zone-chart-mobile-390.png`。
- Automated checks: Node 語法、`Test-PositionDecisionRules.js`、`Test-ProfessionalScreenFetchResilience.js`、`Test-InternationalContext.js`、PowerShell boundary 與 `Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty` 全數通過。
- Privacy: 測試追蹤資料與登入狀態已自 localStorage 清除；未保存任何成本、帳號或私人持倉。
- Boundary: `POSITION_ZONE_CHART_V1`；純 UI 重產沿用 2026-09-30 已驗證 JSON，未重抓資料、未改 `HORIZON_SCORE_V2`、排名、門檻或正式動作。

Final result: passed

## 2026-10-01 ETF 月月配退休規劃（ETF_INCOME_PLANNER_V1）QA

- Change: 新增「ETF 月月配退休規劃」區塊：可投入資金輸入（10／20／30／50／100 萬快捷）、月配直領／季配錯月模式、3 支最佳配置（自動評分：殖利率45%＋1年報酬20%＋3年報酬15%＋流動性10%＋歷史10%）、可勾選標的與權重、每月預估股息即時試算、環境判讀（國際脈動）與情境推演、風險揭露。
- Data contract: 配息頻率逐檔以 Yahoo 奇摩 dividend 頁實際除息紀錄判定（period 前綴 M/Q/H/FY＋近12個月除息次數交叉驗證）；上櫃用 .TWO、上市用 .TW（由 title 偵測）；1／3／5 年報酬為含息現金流年化（配息不再投入），歷史不足期間輸出 null 並揭露實際區間。
- Browser tests: 資金快捷 10/20 萬即時重算（10萬→511、20萬→1,023）；模式切換載入該模式最佳 3 檔；月配最佳 00929/00961/00934、季配錯月 00888(1/4/7/10)/00891(2/5/8/11)/00918(3/6/9/12) 每月都有配息；勾選 00929 權重 100%→630 元/月；localStorage 保存後重載恢復；環境判讀顯示真實 regime；console errors/warnings 0。
- Viewports: 1050×900 scrollWidth=1035、390×844 scrollWidth=375，etfi 區塊 351=351；兩種尺寸均無頁面級水平溢出。截圖：C:\Users\user\AppData\Local\Temp\opencode\etfi-desktop-1050.png、etfi-mobile-390.png（不進 repo）。
- Online release: 受控更新 STATUS=published、FINAL_RESULT_READY=true；commit 95ca9b5dbea0c3b24530e6ca341aece3ebbbc4e8；稽核標籤 published/20261001-115325；Pages PAGES_AUDIT_STATUS=complete；線上正式網址 HTTP 200、月月配區塊「完整」、101 檔候選（月配21/季配35/半年配16/年配12/無配息17）；線上 1050×900 與 390×844 無溢出、console 0；環境 regime「訊號分歧」；10 萬資金月配最佳 3 檔約 669 元/月、季配錯月約 943 元/月。
- Privacy: 本機測試後已清除 localStorage 測試資料；無帳密、成本或持倉寫入 repo。
- Boundary: 不改 HORIZON_SCORE_V2、排名、個股動作或硬性門檻；來源 B 級揭露；失敗只讓區塊 unavailable 不阻斷報告；月配息為估算非保證。

Final result: passed

## 2026-10-01 ETF 月月配規劃：篩選／摘要浮動／投入結論／位置圖修正 QA

- Change: 1) 篩選變更現在會立即重新套用（「僅月配」只顯示月配 ETF）；2) 右側「每月預估股息」移除 position:sticky，改為正常欄位排列，不再浮動遮擋；3) 投入時點改為二分明確結論：現在可投入第一批／現在不投入（附等待原因：站回20日EMA／回測／降溫／低檔確認），並建議先投 1／3；4) 每檔新增「近一年價格位置圖」：低點→高點漸層色帶＋現價標記點＋「位於區間 X%（低位／中段／高位）」文字。
- Browser tests: 篩選「僅月配」21 檔（無季配）、「僅季配」34 檔、全部 55 檔；0056 顯示「現在可投入第一批」＋位置圖「目前價 56.70｜近一年區間約 95%｜位於近一年區間高位」（標記點 left:95%）；00919/00918 顯示「現在不投入」（價格在 20日EMA 下方）；結果區 position=static；console errors/warnings 0。
- Viewports: 1050×900 scrollWidth=1035、390×844 scrollWidth=375（etfi 區塊 351=351），無頁面級水平溢出。
- Data: 受控更新重抓後 84 檔有技術判讀（55 檔 invest／29 檔 wait）；範圍資料來自 1 年日K 真實最高最低。
- Online release: commit 3f17ad5；稽核標籤 published/20261001-123404；Pages PAGES_AUDIT_STATUS=complete；線上驗證徽章、位置圖、篩選、版面與 console 0 全數通過。
- Boundary: 不改 HORIZON_SCORE_V2、排名、個股動作或硬性門檻；位置圖只顯示價格相對位置，不產生買賣指令。

Final result: passed

## 2026-10-01 ETF 月月配規劃：三檔最佳配置改為績效權重 QA

- Change: 「3 支最佳配置」權重不再平均 33%，改為透明加權：近1年報酬15%＋3年25%＋5年30%＋殖利率20%＋資料完整度5%＋流動性5%，歷史不足期間不補造、該檔權重自動保守；權重正規化後限制單檔 20–50%；季配錯月另加入「每月領息平衡」微調。前端顯示建議權重、權重依據文字（模型建議非保證）。
- Data logic: allocationScore 取代舊 etfScore；normalizeWeights 迭代確保合計 100% 且每檔 20–50%；planBestThree 回傳 picks[{code,weight,score,parts,missing,method}]；render 端 normalizeBestPicks 相容舊格式；localStorage key 升版為 proRankingEtfiSelectionV2。
- Browser tests: 月配最佳 00730(38%)／00929(33%)／00900(29%)、權重合計 100%；季配錯月 00888(34%)／00891(35%)／00896(31%)，除息月 1/4/7/10、2/5/8/11、3/6/9/12 錯開；勾選與權重輸入與建議一致；權重依據文字顯示；console 0。
- Viewports: 1050×900 scrollWidth=1035、390×844 scrollWidth=375（etfi 351=351），無溢出。
- Online release: commit c0609f6；稽核標籤 published/20261001-131429；Pages PAGES_AUDIT_STATUS=complete；線上驗證權重、月份錯開、版面與 console 0 全數通過。
- Boundary: 權重為模型建議非保證最適解；不改 HORIZON_SCORE_V2、排名、個股動作或硬性門檻。

Final result: passed

## 2026-10-01 ETF 月月配規劃：方案點選與三檔明細卡 QA

- Change: 1) 月配直領／季配錯月為可點選方案，點選即套用該組三檔與建議權重；2) 下方新增「本組三檔資料」專區：三張明細卡顯示權重、除息月、現價、投入金額、本檔預估月均股息、1/3/5 年報酬、殖利率、投入判斷；3) 點選任一明細卡跳到該 ETF 完整資料卡並暫時高亮（is-focus）；4) 右側每檔明確標示「權重｜現價｜投入金額」與「本檔預估月均股息」，並說明公式與非保證；5) 標題區分「模型建議配置／自訂配置」；6) 修正 init 從 localStorage 恢復模式時未同步模式按鈕 active 的既有 bug。
- Browser tests: 乾淨狀態首次載入＝月配直領｜模型建議配置（00730/00929/00900）；資金 10→20 萬明細卡投入金額與月均股息同步 2 倍（33,000→66,000、207→415）；切換季配錯月明細卡變 00891/00888/00896（2/5/8/11、1/4/7/10、3/6/9/12 錯月）；點明細卡 scrollIntoView＋is-focus 高亮；console errors/warnings 0。
- Viewports: 1050×900 scrollWidth=1035、390×844 scrollWidth=375（detail grid 351=351 單欄卡全寬），無溢出。
- Online release: commit 8206a44；Pages workflow success；線上 HTTP 200；首次載入模型建議配置與明細卡、資金同步、模式切換、console 0 均通過。
- Boundary: 純 UI／互動改善，沿用既有已驗證 JSON（--render-existing），未重抓資料、未改 HORIZON_SCORE_V2、排名或硬性門檻。

Final result: passed

## 2026-10-01 ETF 月月配規劃：現金流優先模式與 200/300/500 萬按鈕 QA

- Change: 1) 月配拆成「現金流優先」（殖利率60%＋1y/3y/5y報酬各10%＋歷史5%＋流動性5%，預設）與「長期平衡」（1y/3y/5y報酬15/25/30%＋殖利率20%＋歷史5%＋流動性5%）兩種模式；季配錯月維持；2) 資金快捷新增 200萬/300萬/500萬（共 10/20/30/50/100/200/300/500 萬）；3) 修正模式切換後「模型建議配置」標籤誤判為「自訂配置」的權重容差邊界（0.005→0.011）；4) 產生器改輸出 bestMonthlyIncome/bestMonthlyBalanced/bestStaggered 三組。
- Data logic: 500萬試算＝月配現金流優先 00929/00961/00964（殖利率7.54/8.67/8.44%）約 34,147 元/月；月配長期平衡 00929/00900/00730 約 23,278 元/月；季配錯月 00891(10.97%)/00888(10.42%)/00896(14.37%) 約 49,265 元/月。高殖利率不等於保證，季配高息含平準金／本金與未填息風險，前台揭露。
- Browser tests: 8 個資金按鈕正常；三模式切換、明細卡、權重依據、模型建議/自訂標籤正確；console errors/warnings 0。
- Viewports: 1050×900 scrollWidth=1035、390×844 scrollWidth=375，無溢出。
- Online release: 受控更新 STATUS=published；commit 2a07b4e；稽核標籤 published/20261001-165311；Pages PAGES_AUDIT_STATUS=complete；線上 HTTP 200、三模式與 500 萬按鈕、金額試算、版面與 console 0 全數通過。
- Boundary: 不改 HORIZON_SCORE_V2、排名、個股動作或硬性門檻；配置為模型建議非保證。

Final result: passed

## 2026-10-01 ETF 月月配規劃：可拖曳本組配置面板 QA

- Change: 新增「本組配置」面板：候選 ETF 可勾選或拖曳加入、配置卡可拖曳排序、可拖到「移出區」或按「移出」按鈕移出、每檔權重可自行輸入；權重為 0 自動視為移出（不再殘留 0% 項目）；加入時重新平均分配、移出時剩餘平均分配至 100%；手動修改權重不自動正規化，合計非 100% 顯示警告「目前權重合計 X%」；右側與摘要同步顯示每檔權重／投入金額／本檔預估月均股息與合計；模型建議／自訂配置標籤依權重合計與選取判定。
- Browser tests: 乾淨載入月配現金流優先 00929/00961/00964（7.54/8.67/8.43%）；勾選與原生 DragEvent 加入 00934 → 4 檔各 25%；權重設 0 → 卡片與 badge 移除；移出按鈕 → 剩餘平均；權重改 60% → 「權重合計 135%」警告；拖曳排序（00929→00964 後）正確；localStorage 保存/恢復；console errors/warnings 0。
- Viewports: 1050×900 scrollWidth=1035、390×844 scrollWidth=375（config grid 317=317），無溢出。
- Online release: commit 5362fa（拖曳面板）＋e6f0706（修正使用正確 income-priority 資料重產，先前的 HTML 誤用舊備份資料）；Pages workflow success；線上 HTTP 200、拖曳加入／移出／排序、權重警告、版面與 console 0 均通過。
- Boundary: 純 UI／互動改造，沿用既有已驗證 JSON；未改 HORIZON_SCORE_V2、排名、個股動作或硬性門檻。

Final result: passed

## 2026-10-08 消息定價雷達（NEWS_PRICING_RADAR_V1）QA

- Change: 新增 `news-pricing-radar.js` 觀察層與報告 `report.pricingRadar`，只用量價與已確認消息判斷「利多是否已被市場定價」，輸出量比（5／20日）、前高突破（20／60日）、最新K上影線與消息後報酬；`fetchYahooOhlc` 增加 `open`／`volume`（不影響既有 `technicalFromCloses`，其只依 high／low／close）。UI 於國際區塊後新增「📡 消息定價雷達（觀察層）」表格與前5名展開證據。
- Boundary: 不寫入 `HORIZON_SCORE_V2`、不改排名、`entryAction`／`holdingAction`／`todayAction`／`nextCheck`、A/B/C/D 分類或硬性門檻；只採 `confirmed=true` 官方／結構化事件進入判讀，Yahoo RSS 只列待確認；缺資料標示「資料不足」不補造。
- Automated checks: `node --check` 兩支、`Test-PositionDecisionRules.js`（POSITION_DECISION_RULES_PASS）、`Test-InternationalContext.js`（INTERNATIONAL_CONTEXT_TESTS=PASS）、`Test-ProfessionalScreenFetchResilience.js`（FETCH_RESILIENCE_TEST=pass）、`Test-ProfessionalScreenPowerShellBoundary.ps1`（POWERSHELL_BOUNDARY_TEST=pass）、`Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty`（HANDOFF_READY=true）全數通過；另以合成日K離線單元測試量比、前高突破、消息定價與資料不足路徑。
- Data result (本次快照): 研究母體 518 檔、近20日有可驗證消息 36 檔、符合量價或消息條件 109 檔、資料不足 1 檔；價量／市場資料日 2026-10-07。
- Viewports: 線上 1050×900 `scrollWidth=1035<=1050`；390×844 `scrollWidth=375<=390`，表格在手機以自身容器水平捲動、無頁面級溢出。
- Console: 線上瀏覽器 errors / warnings 0。
- Online release: 受控更新 `STATUS=published`、`FINAL_RESULT_READY=true`；commit `16225ad687aac6c1a30afa61f511f28d58dd15cb`；稽核標籤 `published/20261008-090234`；Pages `PAGES_AUDIT_STATUS=complete`；線上 HTTP 200、`NEWS_PRICING_RADAR_V1` 與 `data-news-pricing-radar` 標記存在。
- Privacy: 瀏覽器 QA 以 DOM 解除登入遮罩顯示，未輸入或重述任何帳密；未提交成本、持倉或登入狀態。

Final result: passed

## 2026-10-08 消息起漲觀察雷達完整版（NEWS_BREAKOUT_RADAR_V1）QA

- Change: 在 `news-pricing-radar.js` 上擴充為完整六構面觀察：消息強度20／基本面驗證20／股價反應20／資金確認15／技術突破15／相對強弱10（共100）；新增起漲階段（①消息→②注意→③量增→④突破→⑤籌碼→⑥回測不破→⑦再攻）、A／B／C／量價觀察／排除分類、過度乖離檢查、每檔10項分析與3–5檔追蹤清單；頁面加入「消息→基本面→股價→籌碼→突破」流程圖與最值得追蹤卡片。
- Boundary: 六構面除新的量價與消息外，基本面（`earningsTrend`＋`businessQuality`）、資金（外資／投信／自營／ETF）、技術（均線／MACD／RSI／KD）只**重組既有分數與證據**；不寫入 `HORIZON_SCORE_V2`、不改排名、`entryAction`／`holdingAction`／`todayAction`／`nextCheck`、A/B/C/D 或硬性門檻；「排除」分類與追蹤清單不回寫個股，也不是買賣指令。
- Root-cause fix: 本次更新在 Pages 線上 byte-match 因 5 個內嵌 CRLF 被 Jekyll 正規化而假性不符（`PAGES_LINE_ENDING_FALSE_MISMATCH_V1`）。修正：`buildHtml` 輸出統一為 LF；`Update-ProfessionalScreen.ps1` 線上位元比對改為先正規化 CRLF／BOM 再比較 SHA-256。
- Viewports: 線上 1050×900 `scrollWidth=1035<=1050`；390×844 `scrollWidth=375<=390`；手機表格用自身容器水平捲動、無頁面級溢出，追蹤卡 349px 全寬於 351px 區塊內。
- Console: 線上瀏覽器 errors / warnings 0。
- Data result (本次快照): 研究母體 518 檔、近20日有可驗證消息 36 檔、進入觀察 62 檔、資料不足 0 檔、追蹤清單 5 檔（A級與B級）；市場5日/20日中位數報酬 0.5%／1.45%；價量／市場資料日 2026-10-07。
- Online release: 受控更新 `STATUS=published`、`FINAL_RESULT_READY=true`；程式提交 `fe1470b`（完整版）＋`2554e8e`（換行正規化修復）；報告發布提交 `ba924560bd4bc4aaeeb65ffb9b2308f831df3490`；稽核標籤 `published/20261008-094434`；Pages `PAGES_AUDIT_STATUS=complete`、線上 HTTP 200，`NEWS_BREAKOUT_RADAR_V1` 與 `data-news-breakout-radar` 標記存在。
- Privacy: 瀏覽器 QA 以 DOM 解除登入遮罩顯示，未輸入或重述任何帳密；未提交成本、持倉或登入狀態。

Final result: passed

## 2026-10-20 左側浮動／收合快速跳轉導覽（PAGE_JUMP_NAV_V1）QA

- Change: `full-professional-stock-screen.js` 新增常駐左側導覽（`#pageJumpNav`，契約標記 `PAGE_JUMP_NAV_V1`）。桌機（≥901px）以固定左欄佔位並把 header／`main` 內容往右推，內容與導覽不重疊；欄寬展開 200–232px、收合 54–56px（只留 01–09 編號，hover 有完整名稱提示）。手機（≤900px）改為左下角膠囊按鈕，面板向上展開、點選後自動收合。
- Sections: 依頁面順序連結 9 個實際錨點 `#internationalContext`、`#etfIncomePlanner`、`#newsPricingRadar`、`#quickGuide`、`#sourceAudit`、`#positionSection`、`#top30Section`、`#fullRankingSection`、`#horizonFramework`；本次為原本沒有 id 的「前30名與主要風險」、「三時間尺度評分架構」補上 `top30Section`／`horizonFramework`。
- Behavior: 點選連結以 `scrollTo` 平滑捲動並保留 16px 上緣；目標為 `<details>`（資料完整性）時自動展開；捲動時以 `requestAnimationFrame` 節流更新目前區塊高亮（`aria-current="location"`）；`Escape` 收合；手機點面板外部收合；`prefers-reduced-motion` 時改為立即跳轉。
- Boundary: 只改導覽、錨點、CSS 與前端事件；未改動 `HORIZON_SCORE_V2`、排名、`entryAction`／`holdingAction`／`todayAction`、`MI_QFIIS` 11 日等硬性門檻或任何報告 JSON 數值。以 `node .\full-professional-stock-screen.js --render-existing` 沿用 2026-10-14 已驗證資料重產，非資料更新。
- Viewports: 1440×900 導覽 232px、內容起點 256px、`scrollWidth=1425<=1440`、無重疊；1050×900 導覽 200px（收合 54px）、header 內距 224px 與內容對齊、`scrollWidth=1035<=1050`、無重疊；390×844 膠囊 104×41、面板 268×430 完整落在 844 內、`scrollWidth=375<=390`。
- Interaction tests: 1050 點「完整股票排名」後該區塊 top=16、hash 與高亮同步；點「資料完整性」會自動展開 `<details>`；`Escape` 由 200px 收合為 54px、`aria-expanded=false`；390 點「個股快速操作」跳轉後面板自動收合。
- Console: 本機瀏覽器 errors / warnings 0。
- Privacy: QA 僅以 localStorage 登入旗標載入頁面，未輸入或保存任何帳號、密碼、成本或持股；未把任何私人狀態寫入 repo 或公開頁面。
- Automated checks: `node --check full-professional-stock-screen.js`、`Test-PositionDecisionRules.js`（POSITION_DECISION_RULES_PASS）、`Test-InternationalContext.js`（INTERNATIONAL_CONTEXT_TESTS=PASS）、`Test-OpenCodeHandoff.ps1 -SkipOpenCode -SkipLive -AllowDirty`（HANDOFF_READY=true）。

Final result: passed

## 2026-12-25 日 K 型態與 KD 縮圖

| 來源畫面 | 實作與實測 |
|---|---|
| 04 承接區右側留白 | 右側顯示實際日 K、原型態線、下方同期間 K/D 與 80、20 虛線。窄卡左欄上下排列價格。 |
| 06 原有短折線 | 日 K 控制列下改用共用圖，保留支撐、壓力、量價、狀態與追蹤控制。 |
| 07、08 固定股票欄與掃描 | 共用交易日座標，保留代號、Yahoo 連結與原排序。 |
| 02 與評分視窗 | ETF 有完整日線才加圖，測試資料獨立。評分視窗手機標題曾被縮圖拆開，改成獨立欄後複查。 |

Edge 本機隔離測試 360、390×844、1050、1440、1880 寬。12/22 快照 588 檔、前 30 與 7 張掃描卡，檢查 SVG 的寬度、上下位置、點數、數值、刻度虛線及無頁面水平溢出。搜尋、篩選、排序、模擬追蹤、開關明細、40／80／120 日切換通過。390、1050、1440 的 ETF 模擬日線與評分視窗測試通過。主控台錯誤與警告均 0。未使用個人帳號或持股。歷史快照僅含有效 K 棒，新完整更新另依日期對齊報告的高低收序列，實際資料覆蓋以當次更新為準。

Final result: passed

### 12/24 收盤資料驗收

受控完整更新 2d6f4cb 後，以原報告及相同官方日行情來源補齊 ETF 圖表。同日交易所完整 K 棒優先，與缺值的歷史行情分開。67 檔既有技術摘要基準價與同日收盤不同，在摘要前明示兩者。保留既有報告與決策。009835 有效 14 根，顯示最後 6 根及 6 組 KD，型態資料不足，不畫虛構支撐或壓力。
Edge 390×844、1050×900、1440×900 檢查 590 檔股票、102 檔 ETF 的圖、日期、K／D 路徑與兩條參考線，16,508 組日期點。搜尋、追蹤、開關、切換、排序與 ETF 短序列通過，無頁面溢出及主控台警告或錯誤。增列價差提示後再驗三種尺寸的數值與提示。590 檔收盤 KD 與正式報告的差距都小於 0.005。正式股票序列、訊號、排序及 JSON 未因 ETF 介面補強改變。

Final result: passed

## 2026-12-25 成交量與承接區判讀

原 07 截圖僅列倍數及區內文字。改為白話量價、前 20 日均量增減幅、價格位置色標與分開的新買指示，06 與排名共用，04 依各次報價更新承接區顏色。未改資料、分數與買點篩選。台積電 12/24 成交量 13,556,200 股，前 20 日平均 32,489,590.35 股，少約 58%。收盤 2,120 在 2,120–2,145 下緣，尚待外資資料，維持先觀望。
Edge 390×844、1050／1440／1880×900 實際查詢、開關日 K、模擬追蹤、已符合及過期情境通過。修正手機「下緣」拆行。各尺寸無頁面溢出，主控台錯誤及警告均 0。Node 驗上下界、區外、量縮、放量、收平及缺值，原日 K 快照逐欄相同。

Final result: passed

## 2026-12-25 消息雷達日 K、KD 和 01～09 導覽

| 來源與需求 | 實作 | 驗證 |
|---|---|---|
| 使用者截圖 1 的同檔日 K、KD 和日期，截圖 2 的追蹤清單 | 03 左側參考價、前高、成交量與法人，右側沿用 early-ui 的 rankingPreview，觀察排名逐列展開 | 83961c3 資料，12/24 收盤，5 卡和 20 列。逐檔驗 2 個 SVG、型態、K/D 對齊當日未四捨五入值，再對正式兩位小數誤差 ≤ 0.00501，另和完整排名的圖組核對。00 無明確型態，3703 雙底 W 型、2634 上升楔形。 |
| 原卡證據長，容易把公告當利多 | 保留事件原文、觀察分數及入選依據，點查個股至 04 | 點卡片、表格縮圖核對放大代號，Esc、選單、展開理由、查個股、保留已持有及清空查詢。量比前 5 日，07 仍用前 20 日。 |
| 01～09 操作用語與手機 | 市場方向、配息、消息、查詢、資料、持股、買點、排名和評分先看用途和下一步。09 小螢幕直排 | Edge 模擬 390×844、1050／1440／1880×900，四個尺寸各實按九個跳轉、05 展開、08 搜尋和型態篩選。09 原 1050 寬表格內需捲動 34px，改直排後四尺寸區塊水平差 0，卡片及頁面未溢出，主控台警告、錯誤及頁面例外 0。 |

最早比較先取到 SVG 線條而非 K、D 文字，改驗數值標籤。先把已取兩位的值再取一位可能造成 0.1 差異，驗收使用原始最後一點直接取一位。指標和決策沿用原計算。以隔離測試帳號操作，介面截圖可在開發目錄 output/playwright 的 qa03- 與 nine- 系列對照。另驗空名單、無候選、缺值、公告跳脫、六項 Node 測試與市場資料核對。重繪 --render-existing，latest.json 與 origin/main 83961c3 一致，三個 HTML 內容一致。

Final result: passed

## 2026-12-25｜01～09 表格間距與最右欄驗收

來源為使用者提供的 03 觀察排名截圖，基準 7a61c96。沿用 12/24 快照與相同字級檢查表格，不用整頁寬度代替欄位驗收。

| 區塊 | 修改前 | 修改後與實測 |
| --- | --- | --- |
| 03 | 1531px 視窗內表格 1262px，可用 1188px，右欄超出 74px | 左右內距各 5px，日期、量比各自分行。表寬 1188px，8 欄含「偏離均線程度」及「高度乖離（不宜追高）」完整。窄版改成兩欄標值，展開日 K、KD 後仍能看見最右欄。 |
| 01、09 | 01 手機證據表 660px，可用 364px。09 桌機留白大 | 01 手機依欄名分組，09 減少內距保留窄版直排。展開兩張證據表和 09 逐格量測，左右越界 0。 |
| 02、04、05、06 | 卡片與文字區塊 | 保留原配置，四尺寸跳轉及查詢檢查，頁面水平溢出 0。 |
| 07、08 | 21、28 欄，桌機寬度原為 2536、4418px | 縮小間距，風險換行，桌機表寬 2036、2545px。保留左右捲動。按「看風險」到末端，「回左側」歸零。初版手機殘留前欄尾字，改以容器減股票欄計算風險欄寬。390 與 320px 實測無重疊或殘字。 |

Edge 模擬 320、390、768、910、1050、1280、1440、1531px，01、03、09 各表容器水平溢出 0。1531、1050、390、320px 逐一按兩表來回按鈕。評分視窗三分頁另測 390、850、940、1440px。390×844、1050／1440／1880×900 操作 01～09、05 展開、排名搜尋與篩選、個股帶碼、放大與關閉，03 共 5 卡和 20 列圖形及 KD 比對。主控台警告、錯誤及頁面例外 0。截圖見本機 output/playwright/t1531-1531.png、t390-1531.png、r390-1531.png。三支程式語法、六組 Node 測試通過，latest.json 未變。

Final result: passed

### 07、08 捲動補測

初版快速往返通過後，另測一般左右箭頭，發現 390px 模擬手機按右鍵只前進 3px。上方捲軸延遲觸發事件會中斷表格平滑捲動。改成略過已同步的位置，尊重減少動態效果設定。Edge 的平滑與減少動態兩模式，兩表 390px 前進 218px、1531px 前進 714px，上方捲軸一致，左鍵歸零。直接調整上方捲軸、看風險及回左側均通過。八寬度表格重測無右側越界，console 警告與錯誤 0。

Final result: passed
