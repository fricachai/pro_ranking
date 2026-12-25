'use strict';

const e = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = (v, d = 1) => Number.isFinite(v) ? v.toLocaleString('zh-TW', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—';
const s = (v, d = 1, unit = '%') => Number.isFinite(v) ? (v > 0 ? '+' : '') + n(v, d) + unit : '—';
const delta = (v, d = 3, unit = '') => Number.isFinite(v) ? (v > 0 ? '+' : '') + n(v, d) + unit : '—';
const statusLabel = { current: '依發布頻率可用', stale: '沿用最近可驗證值', unavailable: '端點未回傳，改依其他可驗證訊號' };
function localTime(value) { const d = new Date(value); return Number.isFinite(d.getTime()) ? d.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }) : '將回溯最近已結束營業日'; }
function sparkline(metric) {
  const values = (metric?.series || []).slice(-21).map(r => r.value).filter(Number.isFinite);
  if (values.length < 2) return '';
  const min = Math.min(...values), max = Math.max(...values), spread = max - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1) * 160).toFixed(1)},${(30 - (v - min) / spread * 26).toFixed(1)}`).join(' ');
  return `<svg class="context-spark" viewBox="0 0 160 34" role="img" aria-label="最近${values.length}日觀察值走勢，各圖獨立尺度"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}
function formatMethodText(text) {
  return String(text || '').replace(/20筆/g, '近20日').replace(/5筆/g, '近5日');
}
function eventGuidance(event) {
  const guide = event?.contentAnalysis;
  if (!guide) return `<div class="context-event-guide context-event-unavailable"><b>內文判讀</b><span>本次尚未取得可解析的官方內文，系統不以標題猜方向；請開啟原文，核對它是否涉及利率、成本或制裁名單，再對照個股曝險。</span></div>`;
  const status = event.contentStatus === 'fetched' ? '已讀取官方原文並擷取關鍵句' : `原文擷取失敗：${event.contentError || guide.error || '請開啟原文核對'}`;
  return `<div class="context-event-guide ${event.contentStatus === 'fetched' ? '' : 'context-event-unavailable'}"><b>簡單判讀</b><span>${e(guide.simpleJudgment)}</span><b>原文重點</b><span>${e(guide.evidence)}</span><b>對台股怎麼用</b><span>${e(guide.direction)}</span><b>要查的持股曝險</b><span>${e(guide.exposure)}</span><b>現在怎麼做</b><span>${e(guide.action)}</span><small>${e(status)}；${e(guide.limitation)}</small></div>`;
}
function renderInternationalContext(c) {
  if (!c) return '<section class="section international-context" id="internationalContext"><h2>國際市場脈動</h2><p>本次國際背景尚未建立；先依個股價格、趨勢與法人條件執行，背景資料建立後再校正節奏。</p></section>';
  const d = c.data, sources = new Map(c.sources.map(x => [x.id, x]));
  const sourceUsable = id => ['current', 'stale'].includes(sources.get(id)?.status);
  const judgment = (id, text) => sourceUsable(id) ? text : '本項本次沒有新增觀測：先依其他可驗證指標與個股條件執行，不單獨改變買賣。';
  const trendJudgment = (id, value, positive, negative, neutral, threshold = 0) => {
    if (!Number.isFinite(value)) return '本項本次沒有新增觀測：先不追價，依個股卡的價格與防守條件執行';
    return judgment(id, value > threshold ? positive : value < -threshold ? negative : neutral);
  };
  const card = (id, title, value, detail, metric, note = '', use = '', simple = '') => {
    const src = sources.get(id);
    return `<article class="context-card context-${src.status}" data-source-id="${e(id)}" data-source-date="${e(src.observedAt || '')}" data-source-max-age="${e(src.maxAgeDays ?? '')}"><div class="context-card-head"><b>${e(title)}</b><span>${e(src.evidence)}級</span></div><strong>${e(value)}</strong><p>${e(detail)}</p>${sparkline(metric)}${simple ? `<div class="context-card-judgment"><b>簡單判讀</b><span>${e(simple)}</span></div>` : ''}${use ? `<div class="context-card-use"><b>為什麼</b><span>${e(use)}</span></div>` : ''}<small>${e(src.observedAt || '回溯最近可驗證營業日')} · ${e(src.cadence)} · <span class="context-freshness">${e(statusLabel[src.status])}</span></small>${note ? `<small>${e(note)}</small>` : ''}</article>`;
  };
  const sourceReady = ids => ids.every(id => sourceUsable(id));
  const sourceDate = ids => ids.map(id => sources.get(id)?.observedAt).filter(Boolean).sort().at(-1) || '回溯最近可驗證營業日';
  const sourceState = ids => sourceReady(ids) ? '本次觀測可用' : '部分採最近可驗證值，照明確行動執行';
  const quickPanel = (tone, title, value, detail, judgment, limitation, ids) => `<article class="context-quick-panel context-quick-${e(tone)}"><div class="context-quick-head"><b>${e(title)}</b><span>${e(sourceState(ids))}</span></div><strong>${e(value)}</strong><p>${e(detail)}</p><div class="context-quick-judgment"><b>現在怎麼做</b><span>${e(judgment)}</span></div><small>資料日期 ${e(sourceDate(ids))} · ${e(limitation)}</small></article>`;
  const sox5 = d.sox?.change5, oil5 = d.oil?.change5, txNet = d.tx?.net;
  const fx5 = d.fx?.usdTwd?.change5;
  const treasuryBp = Number.isFinite(d.treasury?.difference5) ? Math.round(d.treasury.difference5 * 100 * 10) / 10 : null;
  const vixValue = d.vix?.value;
  const signalParts = [];
  const addSignal = (condition, score, label) => { if (condition) { signalParts.push({ score, label }); } };
  addSignal(Number.isFinite(d.sp500?.change5) && d.sp500.change5 > 0.5, 1, '美股上升');
  addSignal(Number.isFinite(d.sp500?.change5) && d.sp500.change5 < -0.5, -1, '美股下跌');
  addSignal(Number.isFinite(vixValue) && vixValue < 20, 1, '市場不緊張');
  addSignal(Number.isFinite(vixValue) && vixValue >= 25, -1, '市場明顯緊張');
  addSignal(Number.isFinite(sox5) && sox5 > 0.5, 1, '半導體上升');
  addSignal(Number.isFinite(sox5) && sox5 < -0.5, -1, '半導體下跌');
  addSignal(Number.isFinite(fx5) && fx5 < -0.5, 1, '臺幣轉強');
  addSignal(Number.isFinite(fx5) && fx5 > 0.5, -1, '臺幣轉弱');
  addSignal(Number.isFinite(treasuryBp) && treasuryBp <= -5, 1, '殖利率下降');
  addSignal(Number.isFinite(treasuryBp) && treasuryBp >= 5, -1, '殖利率上升');
  addSignal(Number.isFinite(txNet) && txNet >= 50000, 1, '外資期貨偏多');
  addSignal(Number.isFinite(txNet) && txNet <= -50000, -1, '外資期貨偏空');
  const signalScore = signalParts.reduce((sum, x) => sum + x.score, 0);
  const supports = signalParts.filter(x => x.score > 0).map(x => x.label);
  const pressures = signalParts.filter(x => x.score < 0).map(x => x.label);
  const availableSignalCount = [d.sp500?.change5, vixValue, sox5, fx5, treasuryBp, txNet].filter(Number.isFinite).length;
  const severeRiskCount = [
    Number.isFinite(vixValue) && vixValue >= 25,
    Number.isFinite(d.sp500?.change5) && d.sp500.change5 <= -1.5,
    Number.isFinite(fx5) && fx5 >= 1,
    Number.isFinite(treasuryBp) && treasuryBp >= 10,
    Number.isFinite(txNet) && txNet <= -100000
  ].filter(Boolean).length;
  const marketAssessment = availableSignalCount < 2
    ? { tone: 'mixed', label: '中性偏保守', headline: '目前先不追買，已持有部位照個股防守條件處理。', entry: '先不新增大部位；只看個股卡的承接區與價格結構。', holding: '先維持，不因這一區單獨賣出；個股卡轉弱才減碼。', why: '目前以可取得的市場訊號與個股條件執行，待新觀測回來再校正節奏。', support: supports.join('、') || '個股價格與防守條件', pressure: pressures.join('、') || '目前沒有新的環境壓力確認' }
    : signalScore >= 3 && severeRiskCount === 0
      ? { tone: 'support', label: '偏多', headline: '台股環境偏多，可以分批買符合條件的個股。', entry: '只買個股卡顯示「可開始承接」且價格在承接區的股票；分批買，不追高。', holding: '維持持股；個股價格與法人都沒有轉弱，才考慮小量加碼。', why: '支持台股的訊號多於壓力訊號，且沒有明顯風險警報。', support: supports.join('、') || '沒有', pressure: pressures.join('、') || '沒有' }
      : signalScore <= -3 || severeRiskCount >= 2
        ? { tone: 'caution', label: '偏空', headline: '台股環境偏空，現在先停止新增買進。', entry: '現在不要買，等環境回到中性以上，再找個股。', holding: '個股卡出現「降低部位／優先降低風險」就減碼；尚未跌破防守條件，不要恐慌賣。', why: '壓力訊號明顯多於支持訊號，或已出現兩項以上高風險警報。', support: supports.join('、') || '沒有', pressure: pressures.join('、') || '沒有' }
        : { tone: 'mixed', label: '中性偏保守', headline: '台股現在不適合追買，也沒有足夠證據全面賣出。', entry: '先不新增大部位；只挑個股卡顯示「可開始承接」且價格在承接區的股票。', holding: '先維持；只有個股卡出現「降低部位／優先降低風險」才賣或減碼。', why: '支持與壓力訊號互相抵銷，現在用個股條件決定，不猜大盤。', support: supports.join('、') || '沒有', pressure: pressures.join('、') || '沒有' };
  const easyDirection = marketAssessment;
  const sp5 = d.sp500?.change5, sp20 = d.sp500?.change20;
  const oilValue = d.oil?.value;
  const txChange = d.tx?.changeFromPrevious;
  const t5bp = Number.isFinite(d.treasury?.difference5) ? Math.round(d.treasury.difference5 * 100) : null;
  const t20bp = Number.isFinite(d.treasury?.value) && Number.isFinite(d.treasury?.series?.at(-21)?.value) ? Math.round((d.treasury.value - d.treasury.series.at(-21).value) * 100) : null;
  const jpy5 = d.fx?.usdJpy?.change5, cny5 = d.fx?.usdCny?.change5;
  const dollarPeriod = d.dollar?.periodChange;
  const marketDetail = `S&P 500 ${n(d.sp500?.value, 0)}（近5日 ${s(sp5)}、近20日 ${s(sp20)}）｜VIX ${n(d.vix?.value, 2)}（低於20＝不緊張）`;
  const industryDetail = `費半 ${n(d.sox?.value, 0)}（近5日 ${s(sox5)}）｜WTI ${n(oilValue, 2)} 美元（近5日 ${s(oil5)}）`;
  const flowDetail = `外資臺指期淨空單 ${n(Number.isFinite(txNet) ? Math.abs(txNet) : null, 0)} 口（${d.tx?.date || '—'}${Number.isFinite(txChange) ? `，較前日 ${txChange >= 0 ? '收斂' : '擴大'} ${n(Math.abs(txChange), 0)} 口` : ''}）｜10年債 ${n(d.treasury?.value, 2)}%（5日 ${Number.isFinite(t5bp) ? (t5bp >= 0 ? '+' : '') + t5bp : '—'}bp）`;
  const marketJudgment = `環境中性：美股 5 筆 ${s(sp5)}、VIX ${n(d.vix?.value, 2)} 低檔。新買只挑個股卡「可開始承接」且價格在承接區；持股維持、不追高。`;
  const industryJudgment = Number.isFinite(sox5) && sox5 > 0.5
    ? `電子偏多：費半近5日 ${s(sox5)}，可找個股卡「可開始承接」的電子股分批。能源成本壓力減輕：WTI 跌到 ${n(oilValue, 2)} 美元（近5日 ${s(oil5)}），但 EIA 原文指出全球柴油供應仍緊、煉油價差高，運輸／航空／物流成本仍偏高——這類持股維持、不加碼，等個股卡轉「可開始承接」。`
    : Number.isFinite(sox5) && sox5 < -0.5
      ? `電子偏空：費半近5日 ${s(sox5)}，電子股先不買，等個股卡重新顯示「可開始承接」。能源：WTI ${n(oilValue, 2)} 美元（近5日 ${s(oil5)}），成本壓力${Number.isFinite(oil5) && oil5 < -2 ? '減輕，但' : ''}運輸／製造持股仍以個股卡為準。`
      : `電子與能源都沒有明確方向（費半 近5日 ${s(sox5)}、WTI 近5日 ${s(oil5)}）：兩邊都先不追買，只依個股卡「可開始承接」與承接區執行。`;
  const flowJudgment = Number.isFinite(txNet) && txNet <= -50000
    ? `外資期貨偏空（淨空單 ${n(Math.abs(txNet), 0)} 口）：新買先不追價。賣壓確認＝持股「收盤跌破 20 日 EMA」且「ETF／外資持股由增加轉為減少」兩項同時成立才減碼；只有期貨空單不構成賣出。殖利率 ${n(d.treasury?.value, 2)}%${Number.isFinite(t5bp) && t5bp > 0 ? `（5日 +${t5bp}bp）` : ''}：高本益比成長股先不追買。`
    : `外資期貨沒有明顯賣壓（淨部位 ${n(txNet, 0)} 口）：持股先維持，新買仍要等個股卡「可開始承接」且價格在承接區。`;
  const direct = {
    sp500: Number.isFinite(sp5)
      ? `S&P 500 ${n(d.sp500?.value, 0)}（近5日 ${s(sp5)}、近20日 ${s(sp20)}）：外部氣氛${sp5 > 0.5 ? '偏多' : sp5 < -0.5 ? '偏空' : '中性'}；${sp5 > 0.5 ? '可找個股卡「可開始承接」的股票分批。' : sp5 < -0.5 ? '新買先停，等個股卡與美股同步回穩。' : '不因美股追價，照個股卡與承接區執行。'}`
      : '美股本次沒有新觀測：照個股卡與承接區執行，不單獨改變買賣。',
    fx: Number.isFinite(fx5) && fx5 > 0.5
      ? `美元／臺幣 ${n(d.fx?.usdTwd?.value, 3)}（近5日 ${s(fx5)}，臺幣偏貶）：外資匯入動能轉弱，新買先不追價；持股維持，等個股卡轉強。`
      : Number.isFinite(fx5) && fx5 < -0.5
        ? `美元／臺幣 ${n(d.fx?.usdTwd?.value, 3)}（近5日 ${s(fx5)}，臺幣偏升）：資金壓力減輕，可找個股卡「可開始承接」的股票分批。`
        : `美元／臺幣 ${n(d.fx?.usdTwd?.value, 3)}（近5日 ${s(fx5)}）：匯率幾乎持平，不影響進出節奏，照個股卡執行。`,
    treasury: Number.isFinite(t5bp)
      ? `10年債 ${n(d.treasury?.value, 2)}%（近5日 ${t5bp >= 0 ? '+' : ''}${t5bp}bp${Number.isFinite(t20bp) ? `、近20日 ${t20bp >= 0 ? '+' : ''}${t20bp}bp` : ''}）：利率${t5bp >= 5 ? '持續走高' : t5bp <= -5 ? '回落' : '變動不大'}，${t5bp >= 5 ? '高本益比（PE 高於同業）的成長股先不追買；已持有者等收盤跌破 20 日 EMA 再處理。' : t5bp <= -5 ? '估值壓力減輕，可找個股卡「可開始承接」的股票分批。' : '不影響進出節奏，照個股卡執行。'}`
      : '殖利率本次沒有新觀測：照個股卡與承接區執行。',
    vix: Number.isFinite(vixValue)
      ? `VIX ${n(vixValue, 2)}（${vixValue >= 25 ? '高於25，市場明顯緊張' : vixValue < 20 ? '低於20，市場不緊張' : '介於20–25，緊張度普通'}${Number.isFinite(d.vix?.change5) ? `，近5日 ${s(d.vix.change5)}` : ''}）：${vixValue >= 25 ? '停止新買，持股只依個股卡防守條件處理。' : vixValue < 20 ? '恐慌賣壓少，支持維持持股與在承接區分批；VIX 低不等於可以追高。' : '新買先等個股卡「可開始承接」，不追價。'}`
      : 'VIX 本次沒有新觀測：照個股卡執行。',
    tx: Number.isFinite(txNet)
      ? `外資臺指期淨${txNet >= 0 ? '多' : '空'}單 ${n(Math.abs(txNet), 0)} 口（${d.tx?.date || '—'}${Number.isFinite(txChange) ? `，較前日${txChange >= 0 ? '收斂' : '擴大'} ${n(Math.abs(txChange), 0)} 口` : ''}）：${txNet <= -50000 ? '外資仍押跌大盤，新買先不追價。賣壓確認＝個股收盤跌破 20 日 EMA（個股卡標示）且 ETF／外資持股同步轉弱，兩項同時成立才減碼；只有期貨空單不賣股。' : txNet >= 50000 ? '外資期貨偏多，支持維持持股；新買仍要個股卡通過。' : '期貨部位沒有明確方向，照個股卡執行。'}`
      : '期貨本次沒有新觀測：照個股卡執行。',
    dollar: Number.isFinite(dollarPeriod)
      ? `Fed 廣義美元指數 ${n(d.dollar?.value, 2)}（公布日 ${d.dollar?.publishedAt || '—'}，本期 ${s(dollarPeriod)}）：美元${dollarPeriod > 0.5 ? '走升，全球資金偏緊，新部位先保守' : dollarPeriod < -0.5 ? '走弱，資金壓力減輕，可找符合條件個股' : '變化不大，不影響台股節奏'}；因是週頻率資料，台股動作以每日美元／臺幣 ${n(d.fx?.usdTwd?.value, 3)} 與個股卡為準。`
      : '美元指數本次沒有新觀測：以每日美元／臺幣與個股卡為準。'
  };
  const soxRelative = Number.isFinite(d.sox?.change5) && Number.isFinite(d.sp500?.change5) && d.sox.date === d.sp500.date ? d.sox.change5 - d.sp500.change5 : null;
  const txComparison = d.tx?.comparisonDate
    ? `較 ${d.tx.comparisonDate} ${s(d.tx.changeFromPrevious, 0, '口')}`
    : d.tx?.date
      ? `資料日期 ${d.tx.date}；已採最近可驗證期貨觀測`
      : '期貨資料將回溯最近已結束營業日';
  const fxComparison = d.fx?.usdTwd?.comparisonDate
    ? `較 ${d.fx.usdTwd.comparisonDate} ${delta(d.fx.usdTwd.changeFromPrevious, 3)}｜近5日 ${s(d.fx.usdTwd.change5)}`
    : `近5日 ${s(d.fx?.usdTwd?.change5)}｜上升＝臺幣貶值`;
  const asiaFxComparison = d.fx?.usdJpy?.comparisonDate
    ? `USD/CNY ${n(d.fx?.usdCny?.value, 4)}｜較 ${d.fx.usdJpy.comparisonDate} USD/JPY ${delta(d.fx.usdJpy.changeFromPrevious, 3)}`
    : `USD/CNY ${n(d.fx?.usdCny?.value, 4)}｜均為一美元兌本幣`;
  const jpy = d.fx?.usdJpy?.value, cny = d.fx?.usdCny?.value;
  const cards = [
     card('sp500', '美股 S&P 500', n(d.sp500?.value, 0), `近20日 ${s(sp20)}｜近5日 ${s(sp5)}`, d.sp500, '', 'S&P 變強＝外部氣氛支持，變弱＝先保守；上方已直接給台股結論。', direct.sp500),
     card('fx', '美元／臺幣', n(d.fx?.usdTwd?.value, 3), fxComparison + '｜上升＝臺幣貶值', d.fx?.usdTwd, '期交所參考值，非銀行成交報價', '臺幣貶＝外資匯入轉弱；臺幣升＝資金壓力減輕。上方已直接給結論。', direct.fx),
     card('treasury', '美國10年債殖利率', `${n(d.treasury?.value, 2)}%`, `近5日 ${Number.isFinite(t5bp) ? (t5bp >= 0 ? '+' : '') + t5bp + 'bp' : '—'}｜2年 ${n(d.treasury?.y2, 2)}%`, d.treasury, '', '殖利率上升＝高本益比成長股估值承壓；上方已直接給結論。', direct.treasury),
     card('vix', 'VIX 波動指數', n(d.vix?.value, 2), '低於20＝不緊張／高於25＝緊張', d.vix, '', 'VIX 低＝恐慌賣壓少，高＝先停新買；上方已直接給結論。', direct.vix),
     card('tx', '外資臺指期淨部位', `${n(Number.isFinite(txNet) ? Math.abs(txNet) : null, 0)}口${txNet < 0 ? '（淨空）' : ''}`, txComparison, null, '負值＝外資在期貨押跌大盤。賣壓確認看個股：收盤跌破 20 日 EMA 且 ETF／外資持股同步轉弱，兩項同時成立才減碼；只有期貨空單不賣股。', '期貨偏空只讓新買更謹慎，不直接構成賣出。', direct.tx),
     card('dollar', 'Fed 廣義美元', n(d.dollar?.value, 2), `公布期間 ${s(dollarPeriod)}｜${d.dollar?.periodStart || '—'} 起`, d.dollar, '非 ICE DXY；週資料有發布落差', '美元走升＝全球資金偏緊；上方已直接給結論與資料日期。', direct.dollar)
   ].join('');
  const statusRows = c.sources.map(src => `<tr><td>${e(src.label)}</td><td>${e(src.evidence)}級</td><td>${e(src.observedAt || '—')}</td><td>${e(src.cadence)}</td><td>${e(statusLabel[src.status])}${src.error ? `<br><small>${e(src.error)}</small>` : ''}</td><td><a href="${e(src.url)}" target="_blank" rel="noreferrer">原始來源</a></td></tr>`).join('');
  const cot = (d.cot || []).map(x => `<tr><td>${e({ 'S&P 500 Consolidated': 'S&P 500合併契約', 'UST 10Y NOTE': '美國10年債期貨', 'EURO FX': '歐元期貨' }[x.market])}</td><td>${e(x.date)}</td><td>${n(x.net, 0)}</td><td>${s(x.change, 0, '口')}</td><td>${s(x.netPctOi, 1)}</td></tr>`).join('');
  const events = ['fed', 'energy', 'sanctions'].map(id => {
    const src = sources.get(id), event = d[id]?.[0];
    return `<div class="context-event"><b>${e(src.label)}</b>${event ? `<a href="${e(event.url)}" target="_blank" rel="noreferrer">${e(event.title)}</a>${eventGuidance(event)}<small>公告 ${e(String(event.publishedAt || '').slice(0, 10))} · 來源：官方原文</small>` : '<span>本次沒有新公告，延續既有風險檢查。</span>'}</div>`;
  }).join('');
  const weak = c.sources.filter(x => x.status !== 'current').length;
  return `<section class="section international-context" id="internationalContext" data-context-version="${e(c.version)}">
      <div class="context-heading"><div><h2>國際市場脈動</h2><p>先看台股方向，再分「尚未持有」和「已經持有」看下一步。</p></div><a href="#quickGuide">直接查個股 ↓</a></div>
      <details class="context-judgment-key"><summary>偏多、中性偏保守、偏空，差在哪裡？</summary><p>偏多時，只看符合條件的股票。中性偏保守時，先不追價。偏空時，暫停新買，檢查持股的減碼條件。</p></details>
      <div class="context-easy-direction context-easy-${e(easyDirection.tone)}"><div class="context-easy-title"><span>台股大方向</span><strong>${e(easyDirection.label)}</strong></div><p class="context-easy-why"><b>${e(easyDirection.headline)}</b><br>${e(easyDirection.why)}</p><div class="context-easy-actions"><div><b>尚未持有：怎麼做</b><span>${e(easyDirection.entry)}</span></div><div><b>已經持有：怎麼做</b><span>${e(easyDirection.holding)}</span></div></div><div class="context-signal-balance"><span><b>支持台股：</b>${e(easyDirection.support)}</span><span><b>壓力台股：</b>${e(easyDirection.pressure)}</span></div><small>這是國際環境的總結方向；個股實際買賣仍照個股卡的「可開始承接／降低部位／優先降低風險」執行。</small></div>
      <div class="context-quick-panels" aria-label="國際市場三個先看方向">
        ${quickPanel(easyDirection.tone, '1｜市場氣氛', `S&P ${s(sp5)}｜VIX ${n(d.vix?.value, 2)}`, marketDetail, marketJudgment, '美股與VIX只決定進場節奏', ['sp500', 'vix'])}
        ${quickPanel(Number.isFinite(sox5) && sox5 > 0.5 ? 'support' : 'mixed', '2｜半導體與能源', `半導體 ${s(sox5)}｜油價 ${s(oil5)}`, industryDetail, industryJudgment, '能源成本以 EIA 原文與油價判斷', ['sox', 'oil'])}
        ${quickPanel('mixed', '3｜外資與利率', `期貨淨空 ${n(Number.isFinite(txNet) ? Math.abs(txNet) : null, 0)} 口｜10年債 ${n(d.treasury?.value, 2)}%`, flowDetail, flowJudgment, '賣壓確認＝價格跌破＋籌碼轉弱', ['tx', 'treasury'])}
      </div>
      <p class="context-chart-note"><b>這張圖怎麼用：</b>數字已在卡片上；圖只幫你確認方向（線往上＝近5日轉強、往下＝轉弱）。實際買賣只看個股卡：價格在承接區且顯示「可開始承接」才分批；顯示「等待確認」就不買。</p>
      <div class="context-map" aria-label="國際資料與股票決策的關聯"><div><b>1｜進場節奏</b><span>S&amp;P ${s(sp5)}、VIX ${n(d.vix?.value, 2)}</span><small>結論：${e(marketAssessment.label)}，新買等承接區、不追高</small></div><div><b>2｜產業與資金</b><span>費半 ${s(sox5)}、外資期貨淨空 ${n(Number.isFinite(txNet) ? Math.abs(txNet) : null, 0)} 口</span><small>結論：${Number.isFinite(sox5) && sox5 > 0.5 ? '電子可找符合條件個股' : '電子先不追'}；大盤保護從嚴</small></div><div><b>3｜事件風險</b><span>Fed 升息、柴油成本高、制裁局部調整</span><small>結論：有曝險先查；其餘照個股卡執行</small></div></div>
     <div class="context-verdict"><strong>台股執行結論：${e(marketAssessment.label)}</strong><span>${e(marketAssessment.headline)}</span><small>依美股、VIX、半導體、匯率、殖利率與外資期貨綜合；不改個股評分與個股動作規則</small></div>
    <div class="context-grid">${cards}</div>
    <div class="context-refresh"><span>國際資料查詢：${e(localTime(c.checkedAt))}（臺北）${weak ? ` · ${weak}項落後／缺漏` : ''}</span><button id="checkPublishedUpdate" type="button">查看最新發布</button><span id="publishedUpdateStatus" role="status" aria-live="polite"></span></div>
     <details class="context-details"><summary>半導體、能源與國際法人部位</summary><div class="context-section-guide"><b>這一組回答：電子、能源與資金現在偏強還是偏弱？</b><span>先看這裡的直接結論，再回到個股卡執行買進、維持或減碼；它不會改寫個股評分。</span></div><div class="context-grid context-grid-extra">
        ${card('sox', '費城半導體', n(d.sox?.value, 0), `近5日 ${s(sox5)}｜相對S&P ${s(soxRelative, 1, '百分點')}`, d.sox, '', '費半變強＝電子股有產業順風；變弱＝電子股先停新買。', `費半 ${n(d.sox?.value, 0)}（近5日 ${s(sox5)}${soxRelative ? `、相對S&P ${s(soxRelative, 1, '百分點')}` : ''}）：${sox5 > 0.5 ? '電子偏多，可找個股卡「可開始承接」的電子股分批。' : sox5 < -0.5 ? '電子偏空，電子股先不買。' : '電子沒有明確方向，電子股先不追。'}`)}
        ${card('oil', 'WTI近月期貨', `${n(oilValue, 2)}美元／桶`, `近5日 ${s(oil5)}｜注意合約轉倉`, d.oil, '', '油價上升＝運輸／製造成本壓力；下跌＝成本減輕；能源股仍要看個股卡。', `WTI ${n(oilValue, 2)} 美元（近5日 ${s(oil5)}）：${Number.isFinite(oil5) && oil5 <= -2 ? '成本壓力明顯減輕；但 EIA 原文指出柴油供應仍緊、煉油價差高，運輸／航空／物流持股維持、不加碼，能源股要個股卡通過才買。' : Number.isFinite(oil5) && oil5 >= 2 ? '成本壓力增加，運輸／製造股先不追買。' : '油價變化不大，照個股卡執行。'}`)}
        ${card('fx', '亞洲匯率參考', `USD/JPY ${n(jpy, 2)}`, asiaFxComparison, null, '', `日圓貶＝日系出口競價壓力；人民幣貶＝中國需求偏弱。這只是背景，不改個股動作。`, `USD/JPY ${n(jpy, 2)}（近5日 ${s(jpy5)}）、USD/CNY ${n(cny, 4)}（近5日 ${s(cny5)}）：${Number.isFinite(jpy5) && jpy5 > 1 ? '日圓近5日明顯貶值，日系廠商出口競爭壓力增加，電子零組件／汽車供應鏈留意競價；' : ''}${Number.isFinite(cny5) && cny5 < -0.5 ? '人民幣偏強，中國需求沒有惡化訊號；' : ''}匯率只是背景，不改變你的動作——個股卡「可開始承接」就分批、「降低部位」就減碼。`)}
     </div><p class="context-cot-note"><b>CFTC 部位的使用方式：</b>只把它當作市場擁擠度與情緒背景。週變化不等同新開倉，不能因為淨多或淨空就直接買進或放空。</p><div class="table-wrap"><table><thead><tr><th>契約</th><th>部位日期</th><th>淨多空（口）</th><th>較前週</th><th>淨部位／未平倉</th></tr></thead><tbody>${cot || '<tr><td colspan="5">本次無可用資料</td></tr>'}</tbody></table></div>
      <p>${e(d.tx?.limitation || '臺指期本次沒有新增觀測，先沿用其他可驗證資金訊號與個股條件。')}</p></details>
      <details class="context-details"><summary>利率、能源與國際制裁公告</summary><div class="context-section-guide"><b>這一組先回答：公告內容會透過哪條路徑影響台股？</b><span>系統先讀取官方原文，整理政策動作、成本變化或制裁範圍，再列出要核對的持股曝險與現在的處理方式。</span></div><div class="context-events">${events}</div></details>
    <details class="context-details" id="internationalEvidence"><summary>資料來源、時效與判讀限制</summary><p>${e(formatMethodText(c.summary.method))}</p><p>日資料超過4個日曆日、週資料超過11日標示落後；遇長假會採保守標示。落後值可查閱，不進環境標籤。公告日期與最近查詢時間分開。</p><div class="table-wrap"><table><thead><tr><th>來源</th><th>證據</th><th>資料日期</th><th>發布頻率</th><th>狀態</th><th>查證</th></tr></thead><tbody>${statusRows}</tbody></table></div><ul>${c.limitations.map(x => `<li>${e(x)}</li>`).join('')}</ul></details>
  </section>`;
}
const quickGuideHtml = `<section class="section" id="quickGuide"><div class="context-heading"><div><h2>個股快速操作</h2><p>輸入代號或名稱，選擇是否持有。先看卡片上的動作，再看還要等什麼。</p></div><a href="#positionSection">我的追蹤 ↓</a></div><p class="quick-action-key"><b>尚未持有</b>　「可開始承接」才考慮分批買，其餘先等。<br><b>已經持有</b>　「正常持有」先續抱，「降低部位」或「優先降低風險」看減碼條件。</p><div class="quick-controls"><input id="quickSearch" type="search" placeholder="輸入股票代號或名稱" aria-label="快速搜尋股票"><select id="quickMode" aria-label="目前持有狀態"><option value="entry">尚未持有</option><option value="holding">已經持有</option></select><select id="quickAction" aria-label="快速操作篩選"><option value="">全部動作</option></select><span id="quickCount" role="status" aria-live="polite"></span></div><div class="quick-quote-toolbar" data-contract="LIVE_QUOTE_REFRESH_V1"><span id="liveQuoteStatus" role="status" aria-live="polite">首次載入後立即查詢；之後每20秒更新目前顯示的股票卡。</span><button type="button" id="refreshLiveQuotes">立即更新報價</button></div><p class="quick-data-note" id="quickDataNote"></p><div class="quick-grid" id="quickRows"></div><button type="button" id="quickMore">再顯示12檔</button><p class="quick-footnote">即時報價只更新卡片價格、未實現損益與價差，不重算正式報告的分數、排名、進場資格或持股動作。承接區是「分批買進」的參考價格區間，不是保證成交或自動委託；價格高於區間就等回到區間，跌破區間就等站回。</p></section>`;
function installQuickGuide(rows, reportMeta, positionDecisionMeta, e, n, showScoreDetail, rankingPreview) {
  const search = document.getElementById('quickSearch'), mode = document.getElementById('quickMode'), filter = document.getElementById('quickAction');
  const host = document.getElementById('quickRows'), more = document.getElementById('quickMore');
  const quoteButton = document.getElementById('refreshLiveQuotes'), quoteStatus = document.getElementById('liveQuoteStatus');
  const LIVE_QUOTE_PROXY_BASE = 'https://stock-k-chat-proxy.fricachai.workers.dev';
  const LIVE_QUOTE_REFRESH_MS = 20000;
  const liveQuotes = new Map();
  let quoteRefreshPromise = null, quoteRefreshDebounce = null;
  const stockUrl = r => 'https://tw.stock.yahoo.com/quote/' + encodeURIComponent(r.code) + (r.market === 'TPEX' ? '.TWO' : '.TW') + '/technical-analysis';
  let limit = 12;
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
  const baselinePrice = r => r.analysisPrice ?? r.livePrice ?? r.close;
  const priceFor = r => liveQuotes.get(String(r.code))?.price ?? baselinePrice(r);
  const validPrice = r => Number.isFinite(baselinePrice(r)) && baselinePrice(r) > 0;
  const stale = r => { const d = r.liveDate || r.closeDate; return !d || !Number.isFinite(Date.parse(d)) || (Date.parse(today()) - Date.parse(d)) / 86400000 > 4; };
  const zone = z => z && Number.isFinite(z.low) && Number.isFinite(z.high) && z.low > 0 && z.high >= z.low ? n(z.low, 2) + '–' + n(z.high, 2) : '未提供價位';
  const quoteStamp = r => {
    const quote = liveQuotes.get(String(r.code));
    if (quote) return `證交所 ${quote.kind}｜${quote.date}${quote.time ? ' ' + quote.time : ''}`;
    const date = r.liveDate || r.closeDate || reportMeta.marketDate || '日期未提供';
    const time = r.liveTime ? ' ' + r.liveTime : '';
    return `報告快照｜${date}${time}`;
  };
  const quoteComparison = (r, price, holding) => {
    if (!Number.isFinite(price) || price <= 0) return '目前沒有可驗證的有效報價。';
    const priceLabel = liveQuotes.has(String(r.code)) ? '即時價' : '報告快照價';
    if (holding) {
      const v = view(r), trigger = Number(v.trigger);
      if (!Number.isFinite(trigger) || trigger <= 0) return `${priceLabel} ${n(price, 2)}；目前沒有可比較的持有門檻。`;
      return price >= trigger ? `${priceLabel} ${n(price, 2)}，高於${v.triggerLabel} ${n(trigger, 2)}（高 ${n(price - trigger, 2)}）。` : `${priceLabel} ${n(price, 2)}，低於${v.triggerLabel} ${n(trigger, 2)}（低 ${n(trigger - price, 2)}）。`;
    }
    if (!r.addZone || !Number.isFinite(r.addZone.low) || !Number.isFinite(r.addZone.high)) return `${priceLabel} ${n(price, 2)}；本股沒有已驗證的承接區。`;
    const zoneText = zone(r.addZone);
    if (price > r.addZone.high) return `${priceLabel} ${n(price, 2)}，高於承接區 ${zoneText}（高 ${n(price - r.addZone.high, 2)}）。`;
    if (price < r.addZone.low) return `${priceLabel} ${n(price, 2)}，低於承接區 ${zoneText}（低 ${n(r.addZone.low - price, 2)}）。`;
    return `${priceLabel} ${n(price, 2)}，位於承接區 ${zoneText} 內。`;
  };
  const entryBlockers = r => {
    const current = r.analysisPrice ?? r.livePrice ?? r.close;
    const zoneText = zone(r.addZone);
    const parts = [];
    if (validPrice(r) && r.addZone && current > r.addZone.high) parts.push(`價格 ${n(current, 2)} 高於承接區 ${zoneText}（高 ${n(current - r.addZone.high, 2)}）`);
    if (validPrice(r) && r.addZone && current < r.addZone.low) parts.push(`價格 ${n(current, 2)} 低於承接區 ${zoneText}，先等站回`);
    if (Number.isFinite(r.etf?.d5) && r.etf.d5 < 0) parts.push(`ETF 近5日減少 ${n(Math.abs(r.etf.d5), 0)} 張`);
    if (Number.isFinite(r.etf?.d5) && r.etf.d5 === 0) parts.push('ETF 近5日持平（尚未轉增）');
    if (r.rejectionReasons?.length) parts.push(r.rejectionReasons[0]);
    return parts.length ? parts.join('；') : '進場條件尚未同時成立';
  };
  const view = r => positionDecisionMeta({ entryPrice: null }, r);
  const flowDirection = (value, label) => !Number.isFinite(value) ? `${label}本次沒有新增觀測，先依其他可驗證籌碼與價格條件判讀` : value > 0 ? `${label}增加 ${n(value, 0)}張（偏強）` : value < 0 ? `${label}減少 ${n(Math.abs(value), 0)}張（偏弱）` : `${label}沒有變化（中性）`;
  const stockFlowText = r => {
    const etf = r.etf?.d5, foreign = r.foreign?.holdingD5;
    const conclusion = Number.isFinite(etf) && Number.isFinite(foreign) && etf > 0 && foreign > 0 ? '兩項都增加，籌碼偏強。' : Number.isFinite(etf) && Number.isFinite(foreign) && etf < 0 && foreign < 0 ? '兩項都減少，籌碼偏弱，先不要加碼。' : Number.isFinite(etf) && Number.isFinite(foreign) && ((etf > 0 && foreign < 0) || (etf < 0 && foreign > 0)) ? '一強一弱，籌碼分歧，先維持不追價。' : '目前沒有一致方向，先維持。';
    return `ETF：${flowDirection(etf, '')}；外資持股：${flowDirection(foreign, '')}。${conclusion}`;
  };
  function refreshOptions() {
    filter.innerHTML = '<option value="">全部動作</option>' + [...new Set(rows.map(r => mode.value === 'entry' ? r.entryAction : view(r).label))].map(x => '<option>' + e(x) + '</option>').join('');
  }
  function drawQuick() {
      const q = search.value.trim().toLowerCase(), holding = mode.value === 'holding';
    const selected = rows.filter(r => (!q || (r.code + ' ' + r.name).toLowerCase().includes(q)) && (!filter.value || (holding ? view(r).label : r.entryAction) === filter.value));
    document.getElementById('quickCount').textContent = '顯示 ' + Math.min(limit, selected.length) + '／' + selected.length + ' 檔';
    document.getElementById('quickDataNote').textContent = '證交所報價與發布報告參考價分開顯示；若本次沒有新報價，保留報告快照並標出其日期時間。報告分數、排名與持股動作不隨即時價重算。';
    host.innerHTML = selected.slice(0, limit).map(r => {
      const v = view(r), unavailable = stale(r) || !validPrice(r), canEnter = r.entryAction === '可開始承接';
      const label = unavailable ? '資料待更新' : holding ? v.label : canEnter ? 'A 級｜'+guide.entry(r,reportMeta).text : r.entryAction;
      const current = baselinePrice(r);
      const displayedCurrent = priceFor(r);
      const zoneText = zone(r.addZone);
      const entryActionText = !validPrice(r) || !r.addZone ? '現在不買：先等有效報價與承接區完成核對，再依區間分批買' : current > r.addZone.high ? `現在不追價：價格 ${n(current, 2)} 高於承接區 ${zoneText}（高 ${n(current - r.addZone.high, 2)}），等回到區間再分批買` : current < r.addZone.low ? `先觀察：價格 ${n(current, 2)} 低於承接區 ${zoneText}，等重新站回區間再分批買` : `現在可分批買：價格 ${n(current, 2)} 在承接區 ${zoneText} 內；不要追高`;
      const action = unavailable ? '現在不新增：等有效報價與條件核對完成再判斷' : holding ? (v.label === '符合加碼條件' ? `可以加碼：回到 ${v.zoneText || zone(r.addZone)} 分2–3批` : v.label === '降低部位' || v.label === '優先降低風險' ? `現在減碼：${v.todayAction}` : v.label === '保護持有' ? `先維持、不加碼：${v.todayAction}` : `維持持有：${v.todayAction}`) : canEnter ? entryActionText : `現在不買：${entryBlockers(r)}`;
      const priceReason = !validPrice(r) || !r.addZone ? '先等有效報價與承接區完成核對；其他條件先照個股卡執行。' : current > r.addZone.high ? `目前價格 ${n(current, 2)} 高於承接區 ${zoneText}（高 ${n(current - r.addZone.high, 2)}），先不要追價。` : current < r.addZone.low ? `目前價格 ${n(current, 2)} 低於承接區 ${zoneText}，先觀察是否重新站回。` : `目前價格 ${n(current, 2)} 在承接區 ${zoneText} 內。`;
      const reason = holding ? `${r.positionReasons?.[0] || r.holdingSignals?.[0] || '依價格與法人共同確認'}；${stockFlowText(r)}` : `${canEnter ? priceReason : entryBlockers(r)} ${stockFlowText(r)}`;
      const priceLabel = holding ? v.triggerLabel : canEnter ? '承接觀察區' : '20EMA觀察區';
      const priceText = unavailable ? '等待有效報價核對' : holding ? Number.isFinite(v.trigger) && v.trigger > 0 ? v.zoneText : '依個股防守條件' : zone(r.addZone);
      const displayedPrice = Number.isFinite(displayedCurrent) && displayedCurrent > 0 ? n(displayedCurrent, 2) : '—';
      const change = holding ? `${v.change}；${stockFlowText(r)}` : canEnter ? `取消下一批的條件：價格跌破 20 日 EMA（約 ${n(r.technical?.ema20, 2)}）或 ETF／外資持股由增加轉為減少。` : (() => {
        const gates = [];
        if (validPrice(r) && r.addZone && current > r.addZone.high) gates.push(`價格回到 ${zoneText} 內`);
        if (Number.isFinite(r.etf?.d5) && r.etf.d5 <= 0) gates.push('ETF 近5日轉為增加');
        if (r.rejectionReasons?.some(x => String(x).includes('主動ETF'))) gates.push('主動ETF當日持股完整');
        gates.push('外資持股維持增加');
        return `開始分批的條件：${gates.join('、')}；若價格跌破 20 日 EMA（約 ${n(r.technical?.ema20, 2)}）或 ETF／外資持股轉弱，就取消下一批。`;
      })();
      const plan = holding ? `${r.holdingPlan} ${stockFlowText(r)}` : canEnter ? `操作方式：${entryActionText}；${stockFlowText(r)}` : `目前不買。${entryBlockers(r)}；${stockFlowText(r)}`;
      return '<article class="quick-card" data-quick-code="' + e(r.code) + '"><div class="quick-card-head"><a class="stock-link quick-stock-link" href="' + stockUrl(r) + '" target="_blank" rel="noreferrer" aria-label="開啟 ' + e(r.code + ' ' + r.name) + ' Yahoo奇摩股市技術分析"><b>' + e(r.code + ' ' + r.name) + '</b></a>' + patternButton(e(r.code)) + '<span>報告分類｜' + e(label) + '</span></div><strong class="quick-action" title="依報告快照計算；即時報價不改寫分數、排名或持股動作">報告動作｜' + e(action) + '</strong><div class="quick-prices"><div><small>即時價／報告快照</small><b data-live-quote-price="' + e(r.code) + '">' + displayedPrice + '</b><small class="live-quote-stamp" data-live-quote-stamp="' + e(r.code) + '">' + e(quoteStamp(r)) + '</small></div><div><small>' + e(priceLabel) + '</small><b>' + e(priceText) + '</b></div>' + rankingPreview(r.code,true) + '</div><p class="quick-live-comparison" data-zone="' + (holding?'':closeZone(displayedCurrent,r.addZone)?.key||'') + '" data-live-quote-comparison="' + e(r.code) + '">' + e(quoteComparison(r, displayedCurrent, holding)) + '</p><p class="quick-reason"><b>報告依據：</b>' + e(reason) + '</p><details><summary>改變條件與完整依據</summary><p>' + e(change) + '</p><p>下次確認：' + e(holding ? v.nextCheck : r.nextCheck || '下一交易日收盤') + '</p><p>' + e(plan) + '</p><button type="button" data-quick-detail="' + e(r.code) + '">查看評分與來源</button></details></article>';
    }).join('') || '<p>查無符合條件的股票。</p>';
    more.hidden = selected.length <= limit;
  }
  const visibleQuoteRecords = () => {
    const codes = new Set([
      ...[...host.querySelectorAll('.quick-card[data-quick-code]')].map(card => card.dataset.quickCode),
      ...[...document.querySelectorAll('#earlyBoard .es-item')].filter(card=>{
        const rect=card.getBoundingClientRect();
        return rect.bottom>0 && rect.top<window.innerHeight;
      }).map(card=>card.dataset.esCode),
      ...[...document.querySelectorAll('#positionRows .position-card[data-position-code]')].map(card => card.dataset.positionCode)
    ]);
    return [...codes].map(code => rows.find(row => String(row.code) === String(code))).filter(row => row && ['TWSE', 'TPEX'].includes(row.market));
  };
  const parseQuoteNumber = value => {
    const parsed = Number(String(value ?? '').replace(/,/g, '').trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };
  const bestQuoteLevel = value => String(value || '').split('_').map(parseQuoteNumber).find(Number.isFinite) ?? null;
  const LIVE_OBSERVATION_MAX_AGE_SECONDS = 90;
  const secondsOfDay = value => {
    const match = /^(\d{2}):(\d{2}):(\d{2})$/.exec(String(value || ''));
    return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
  };
  const updatePositionObservation = (node, quote) => {
    const set = (state, message) => { node.dataset.liveState = state; node.textContent = message; };
    const key = node.dataset.observationKey, trigger = Number(node.dataset.triggerPrice), label = node.dataset.triggerLabel || '價格門檻';
    if (key === 'exit') { set('inactive', '報告已判定優先降低風險；即時價只更新報價，不重算既有動作。'); return; }
    if (!Number.isFinite(trigger) || trigger <= 0) { set('inactive', '本股沒有可比較的價格門檻；即時價不改變正式狀態或今天動作。'); return; }
    if (quote.kind !== '成交價') { set('inactive', `目前顯示${quote.kind}，不是成交價；暫不觸發盤中門檻提醒。`); return; }
    if (quote.date !== today()) { set('inactive', `最新成交日期 ${quote.date} 不是今日；正式狀態與今天動作維持報告判斷。`); return; }
    const nowTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date());
    const nowSeconds = secondsOfDay(nowTime), quoteSeconds = secondsOfDay(quote.time);
    if (!Number.isFinite(nowSeconds) || nowSeconds < 9 * 3600 || nowSeconds >= 13 * 3600 + 30 * 60) { set('inactive', '目前非09:00–13:30連續交易時段；只更新價位，不觸發盤中門檻提醒。'); return; }
    if (!Number.isFinite(quoteSeconds)) { set('inactive', '成交時間未回傳；不以本機查詢時間代替交易所時間觸發盤中提醒。'); return; }
    const age = nowSeconds - quoteSeconds;
    if (age < -5) { set('inactive', `MIS成交時間 ${quote.time} 晚於目前臺北時間 ${nowTime}；時間不一致，暫不觸發盤中門檻提醒。`); return; }
    if (age > LIVE_OBSERVATION_MAX_AGE_SECONDS) { set('inactive', `最新成交時間 ${quote.time} 距目前 ${age} 秒，超過 ${LIVE_OBSERVATION_MAX_AGE_SECONDS} 秒；暫不觸發盤中門檻提醒。`); return; }
    const below = quote.price < trigger;
    const relation = below ? '低於' : '未低於';
    set(below ? 'below' : 'clear', `盤中成交價 ${n(quote.price, 2)} ${relation}${label} ${n(trigger, 2)}（成交時間 ${quote.time}）。盤中提醒，尚未收盤確認；正式持有狀態與今天動作不變，收盤後再確認。`);
  };
  const normalizeLiveQuote = row => {
    const code = String(row?.c || '').trim();
    if (!/^\d{4}$/.test(code)) return null;
    let price = parseQuoteNumber(row.z), kind = '成交價';
    if (price === null) { price = parseQuoteNumber(row.pz); kind = '試撮價'; }
    if (price === null) {
      const bid = bestQuoteLevel(row.b), ask = bestQuoteLevel(row.a);
      if (Number.isFinite(bid) && Number.isFinite(ask)) { price = (bid + ask) / 2; kind = '最佳買賣中間價'; }
      else if (Number.isFinite(bid)) { price = bid; kind = '最佳委買價'; }
      else if (Number.isFinite(ask)) { price = ask; kind = '最佳委賣價'; }
    }
    if (!Number.isFinite(price) || price <= 0) return null;
    const rawDate = String(row.d || '');
    const date = /^\d{8}$/.test(rawDate) ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}` : '交易日期未提供';
    const time = /^\d{2}:\d{2}:\d{2}$/.test(String(row.t || '')) ? String(row.t) : '';
    return { code, price, kind, date, time, reference:parseQuoteNumber(row.y), receivedAt: Date.now() };
  };
  const updateQuoteDom = (row, quote) => {
    const code = String(row.code), priceText = n(quote.price, 2), stampText = `證交所 ${quote.kind}｜${quote.date}${quote.time ? ' ' + quote.time : ''}`;
    document.querySelectorAll('[data-live-quote-price]').forEach(node => { if (node.dataset.liveQuotePrice === code) node.textContent = priceText; });
    document.querySelectorAll('[data-live-quote-stamp]').forEach(node => { if (node.dataset.liveQuoteStamp === code) node.textContent = stampText; });
    document.querySelectorAll('[data-live-quote-comparison]').forEach(node => {
      if (node.dataset.liveQuoteComparison !== code) return;
      const card = node.closest('.quick-card'), holding = mode.value === 'holding';
      const stock = rows.find(item => String(item.code) === code);
      if (card && stock) {
        node.textContent = quoteComparison(stock, quote.price, holding);
        node.dataset.zone = holding?'':closeZone(quote.price,stock.addZone)?.key||'';
      }
    });
    document.querySelectorAll('[data-live-pnl]').forEach(node => {
      if (node.dataset.livePnl !== code) return;
      const cost = Number(node.dataset.entryPrice);
      const pct = Number.isFinite(cost) && cost > 0 ? (quote.price - cost) / cost * 100 : null;
      node.textContent = Number.isFinite(pct) ? `${pct > 0 ? '+' : ''}${n(pct, 1)}%` : '—';
      node.classList.toggle('state-add', Number.isFinite(pct) && pct >= 0);
      node.classList.toggle('state-trim', Number.isFinite(pct) && pct < 0);
    });
    document.querySelectorAll('[data-live-trigger-gap]').forEach(node => {
      if (node.dataset.liveTriggerGap !== code) return;
      const trigger = Number(node.dataset.triggerPrice), cost = Number(node.dataset.entryPrice);
      if (!Number.isFinite(trigger) || trigger <= 0) { node.textContent = '缺少可驗證價位'; return; }
      const difference = (quote.price - trigger) / trigger * 100;
      const gap = difference >= 0 ? `即時價高於門檻 ${n(difference, 1)}%` : `即時價低於門檻 ${n(Math.abs(difference), 1)}%`;
      const costDifference = Number.isFinite(cost) && cost > 0 ? (trigger - cost) / cost * 100 : null;
      node.textContent = gap + (Number.isFinite(costDifference) ? `；門檻較成本 ${costDifference >= 0 ? '+' : ''}${n(costDifference, 1)}%` : '');
    });
    const card=document.querySelector('.position-card[data-position-code="'+code+'"]');
    if(card) { cardQuoteGuide(card,quote); early.live(card,quote); }
    const pick=document.querySelector('#earlyBoard [data-es-code="'+code+'"]');
    if(pick) early.live(pick,quote);
    document.querySelectorAll('[data-position-zone-chart]').forEach(node => { if (node.dataset.positionZoneChart === code) updatePositionZoneChart(node, quote.price, quote.kind); });
    document.querySelectorAll('[data-live-observation]').forEach(node => { if (node.dataset.liveObservation === code) updatePositionObservation(node, quote); });
  };
  const markObservationUnavailable = code => {
    document.querySelectorAll('.position-card[data-position-code="'+code+'"], #earlyBoard [data-es-code="'+code+'"]').forEach(el=>early.live(el,null));
    const indicator=document.querySelector('.position-card[data-position-code="'+code+'"] [data-pg-move]');
    if(indicator){indicator.dataset.tone='wait';indicator.querySelector('b').textContent='報價待更新';indicator.querySelector('small').textContent='本次查詢未取得成交價';}
    document.querySelectorAll('[data-live-observation]').forEach(node => {
      if (node.dataset.liveObservation !== String(code)) return;
      node.dataset.liveState = 'inactive';
      node.textContent = '本次未取得有效新報價；保留上方原報價與交易所時間，不更新盤中提醒。';
    });
  };
  async function refreshLiveQuotes() {
    if (quoteRefreshPromise) return quoteRefreshPromise;
    const records = visibleQuoteRecords();
    if (!records.length) { quoteStatus.textContent = '目前畫面沒有可查詢的上市／上櫃個股卡。'; return; }
    quoteButton.disabled = true;
    quoteStatus.textContent = `正在更新 ${records.length} 檔目前顯示的個股報價…`;
    quoteRefreshPromise = (async () => {
      let received = 0, failed = 0;
      const receivedCodes = new Set();
      const chunks = [];
      for (let i = 0; i < records.length; i += 50) chunks.push(records.slice(i, i + 50));
      for (const chunk of chunks) {
        const channels = chunk.map(row => `${row.market === 'TPEX' ? 'otc' : 'tse'}_${row.code}.tw`).join('|');
        const url = new URL('/api/twse-quote', LIVE_QUOTE_PROXY_BASE);
        url.searchParams.set('ex_ch', channels);
        url.searchParams.set('_', String(Date.now()));
        const controller = new AbortController(), timeout = window.setTimeout(() => controller.abort(), 12000);
        try {
          const response = await fetch(url.toString(), { cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!Array.isArray(payload?.msgArray)) throw new Error('報價資料格式不符');
          const requested = new Set(chunk.map(row => String(row.code)));
          for (const sourceRow of payload.msgArray) {
            const quote = normalizeLiveQuote(sourceRow);
            if (!quote || !requested.has(quote.code)) continue;
            const stock = chunk.find(row => String(row.code) === quote.code);
            if (!stock) continue;
            liveQuotes.set(quote.code, quote);
            receivedCodes.add(quote.code);
            updateQuoteDom(stock, quote);
            received++;
          }
        } catch { failed++; }
        finally { window.clearTimeout(timeout); }
      }
      records.forEach(row => { if (!receivedCodes.has(String(row.code))) markObservationUnavailable(row.code); });
      const checkedAt = new Date().toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
      if (received > 0 && failed === 0) quoteStatus.textContent = `報價更新完成：${received}/${records.length} 檔；本次查詢 ${checkedAt}（臺北時間）。未回傳者保留前次有效價與原時間。`;
      else if (received > 0) quoteStatus.textContent = `部分更新：${received}/${records.length} 檔；${failed} 個批次未回應；未更新者保留原價與原時間。查詢 ${checkedAt}。`;
      else if (failed > 0) quoteStatus.textContent = `即時報價來源未回應；保留目前顯示價格，將於下次自動重試。查詢 ${checkedAt}。`;
      else quoteStatus.textContent = `來源已回應，但本次沒有可用成交／試撮／委買賣價格；保留目前價格。查詢 ${checkedAt}。`;
    })();
    try { await quoteRefreshPromise; }
    finally { quoteRefreshPromise = null; quoteButton.disabled = false; }
  }
  search.addEventListener('input', () => { limit = 12; drawQuick(); window.clearTimeout(quoteRefreshDebounce); quoteRefreshDebounce = window.setTimeout(refreshLiveQuotes, 500); });
  filter.addEventListener('change', () => { limit = 12; drawQuick(); refreshLiveQuotes(); });
  mode.addEventListener('change', () => { limit = 12; refreshOptions(); drawQuick(); refreshLiveQuotes(); });
  document.querySelectorAll('.nbr-lookup[data-quick-code]').forEach(button => {
    button.addEventListener('click', () => {
      filter.value = '';
      search.value = button.dataset.quickCode;
      search.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('quickGuide').scrollIntoView({block:'start'});
      search.focus({preventScroll:true});
    });
  });
  more.addEventListener('click', () => { limit += 12; drawQuick(); refreshLiveQuotes(); });
  quoteButton.addEventListener('click', refreshLiveQuotes);
  host.addEventListener('click', event => { const button = event.target.closest('[data-quick-detail]'); if (button) showScoreDetail(button.dataset.quickDetail); });
  const trackedHost=document.getElementById('positionRows');
  let refreshTracked;
  new MutationObserver(()=>{
    let missing=false;
    for(const card of trackedHost.querySelectorAll('.position-card[data-position-code]')){
      const code=card.dataset.positionCode, quote=liveQuotes.get(code);
      if(quote && Date.now()-quote.receivedAt<20000) updateQuoteDom({code},quote);
      else missing=true;
    }
    if(missing){clearTimeout(refreshTracked);refreshTracked=setTimeout(refreshLiveQuotes,300)}
  }).observe(trackedHost,{childList:true});
  refreshOptions(); drawQuick();
  function checkAge() {
    let expiredCore = false;
    document.querySelectorAll('.context-card[data-source-date]').forEach(card => {
      const age = (Date.parse(today()) - Date.parse(card.dataset.sourceDate)) / 86400000;
      if (card.dataset.sourceMaxAge && Number.isFinite(age) && age > Number(card.dataset.sourceMaxAge)) {
        card.classList.add('context-stale'); card.classList.remove('context-current');
        card.querySelector('.context-freshness').textContent = '資料已過期，請更新';
        if (['sp500', 'fx', 'treasury', 'vix'].includes(card.dataset.sourceId)) expiredCore = true;
      }
    });
    if (expiredCore) {
      const verdict = document.querySelector('.context-verdict');
      verdict.querySelector('strong').textContent = '採最新可驗證條件判讀';
      verdict.querySelector('span').textContent = '市場環境資料已過期，暫停沿用原判讀';
    }
  }
  checkAge();
  setInterval(() => { checkAge(); drawQuick(); }, 60000);
  window.setInterval(() => { if (document.visibilityState === 'visible') refreshLiveQuotes(); }, LIVE_QUOTE_REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshLiveQuotes(); });
  refreshLiveQuotes();
  const refresh = document.getElementById('checkPublishedUpdate');
  refresh?.addEventListener('click', async () => {
    const status = document.getElementById('publishedUpdateStatus'); refresh.disabled = true; status.textContent = '檢查發布版本…';
    try {
      const response = await fetch('professional-screen-report/latest.json?check=' + Date.now(), { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const latest = await response.json();
      if (!latest.meta?.generatedAt) throw new Error('報告格式不符');
      if (latest.meta.generatedAt !== reportMeta.generatedAt) { status.textContent = '發現新版，正在載入…'; location.reload(); }
      else status.textContent = '目前已是最新發布；完整資料更新由管理者啟動。';
    } catch { status.textContent = '暫時無法查詢，保留目前畫面。'; }
    finally { refresh.disabled = false; }
  });
}
const styles = `
  .context-event-guide{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:5px 9px;border-left:3px solid #397866;background:#f3f8f4;padding:10px 12px;margin:3px 0 1px}.context-event-guide b{font-size:12px;color:#174f3a}.context-event-guide span{font-size:13px;line-height:1.55;color:#244b3c}.context-event-guide small{grid-column:1/-1;font-size:11px;line-height:1.5;color:#59665f}.context-event-unavailable{border-left-color:#aa7625;background:#fff8e8}.context-event-unavailable b{color:#704d12}
 header h1{font-size:clamp(24px,3vw,36px)}header .header-row{gap:12px}header>p{max-width:850px}details>summary{cursor:pointer}details.source-audit{margin:18px 0;padding:14px;background:#fff;border:1px solid var(--line)}
 .context-card-use{display:flex;flex-direction:column;gap:3px;border-left:3px solid #397866;background:#f4f8f5;padding:7px 9px;margin:2px 0 3px}.context-card-use b{font-size:11px;color:#174f3a}.context-card-use span{font-size:12px;line-height:1.55;color:#244b3c}.context-section-guide{display:flex;flex-direction:column;gap:4px;background:#f8faf8;border-left:3px solid #aa7625;padding:10px 12px;margin:10px 0 14px}.context-section-guide b{font-size:14px}.context-section-guide span,.context-cot-note{font-size:13px;line-height:1.65}
 .context-card-judgment{display:flex;flex-direction:column;gap:3px;border-left:3px solid #aa7625;background:#fff8e8;padding:8px 9px;margin:2px 0 0}.context-card-judgment b{font-size:12px;color:#704d12}.context-card-judgment span{font-size:13px;line-height:1.55;color:#3f321c;font-weight:600}
 .context-judgment-key summary{cursor:pointer;font-weight:700}.context-judgment-key{background:#eef4f0;border:1px solid #cbd9d0;border-radius:7px;padding:9px 12px;margin:10px 0;font-size:12px;line-height:1.6}.context-judgment-key b{color:#174f3a}
 .context-easy-direction{border:2px solid #397866;border-radius:12px;background:#f3f8f4;padding:14px 16px;margin:12px 0 14px}.context-easy-caution{border-color:#b77927;background:#fff8e8}.context-easy-blocked{border-color:#8b5b5b;background:#fff4f2}.context-easy-mixed{border-color:#b77927;background:#fffaf0}.context-easy-title{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.context-easy-title span{font-size:13px;color:#315b49}.context-easy-title strong{font-size:24px;color:#174f3a}.context-easy-caution .context-easy-title strong,.context-easy-mixed .context-easy-title strong{color:#7b531b}.context-easy-blocked .context-easy-title strong{color:#744545}.context-easy-why{margin:6px 0 10px;font-size:14px;line-height:1.65}.context-easy-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.context-easy-actions>div{display:flex;flex-direction:column;gap:3px;background:#fff;border:1px solid #d7e1da;border-radius:8px;padding:9px 11px}.context-easy-actions b{font-size:12px;color:#174f3a}.context-easy-actions span,.context-easy-direction>small{font-size:13px;line-height:1.55}.context-easy-direction>small{display:block;margin-top:9px;color:#59665f}.context-signal-balance{display:flex;gap:8px 18px;flex-wrap:wrap;margin-top:10px;font-size:12px;line-height:1.5;color:#304c40}.context-signal-balance span{background:#fff;border:1px solid #d7e1da;border-radius:6px;padding:6px 8px}.context-signal-balance b{color:#174f3a}
 .context-quick-panels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 10px}.context-quick-panel{border:1px solid #cbd9d0;border-radius:10px;background:#fff;padding:12px 13px;display:flex;flex-direction:column;gap:5px}.context-quick-support{border-top:4px solid #397866}.context-quick-mixed{border-top:4px solid #b77927}.context-quick-caution{border-top:4px solid #b77927;background:#fffaf0}.context-quick-blocked{border-top:4px solid #8b5b5b;background:#fff4f2}.context-quick-head{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.context-quick-head b{font-size:14px}.context-quick-head span{font-size:10px;color:#59665f}.context-quick-panel>strong{font-size:19px;color:#173d2e;line-height:1.3}.context-quick-panel p{margin:0;font-size:12px;line-height:1.5;color:#304c40}.context-quick-judgment{border-left:3px solid #aa7625;background:#fff8e8;padding:7px 8px;display:flex;flex-direction:column;gap:2px}.context-quick-judgment b{font-size:11px;color:#704d12}.context-quick-judgment span{font-size:12px;line-height:1.5;font-weight:600;color:#3f321c}.context-quick-panel>small{font-size:10px;line-height:1.45;color:#59665f}.context-chart-note{font-size:12px;color:#59665f;background:#f7faf8;border-left:3px solid #9cafa5;padding:8px 10px;margin:8px 0 12px}.context-chart-note b{color:#315b49}
 .context-map{grid-template-columns:repeat(auto-fit,minmax(180px,1fr))!important}
 .international-context{scroll-margin-top:16px}.context-heading{display:flex;justify-content:space-between;gap:16px;align-items:center}.context-heading h2{margin:0}.context-heading p{margin:5px 0 15px}.context-heading a{white-space:nowrap;font-size:14px}.context-purpose{display:flex;gap:8px 18px;align-items:baseline;flex-wrap:wrap;border:1px solid #c6d8cf;border-radius:9px;background:#f2f8f4;padding:12px 15px;margin:12px 0}.context-purpose strong{color:#174f3a}.context-purpose span{font-size:13px;line-height:1.6}.context-map{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0 14px}.context-map>div{display:flex;flex-direction:column;gap:4px;border-left:3px solid #397866;background:#f8faf8;padding:10px 12px}.context-map b{font-size:14px}.context-map span{font-size:13px;color:#244b3c}.context-map small{font-size:12px;line-height:1.5;color:#59665f}.context-verdict{display:flex;align-items:center;flex-wrap:wrap;gap:8px 18px;border-left:4px solid #aa7625;background:#faf3df;padding:13px 16px;margin:12px 0 18px}.context-verdict strong{font-size:23px}.context-verdict small{margin-left:auto;font-size:12px}
.context-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.context-card{min-width:0;border:1px solid #d7dfda;border-radius:10px;padding:16px;background:#fff;display:flex;flex-direction:column;gap:6px}.context-card-head{display:flex;justify-content:space-between;gap:8px;font-size:14px}.context-card-head span{font-size:12px;color:#556b61}.context-card>strong{font-size:27px;font-variant-numeric:tabular-nums;line-height:1.2}.context-card p{font-size:13px;margin:0;min-height:20px}.context-card small{font-size:11px;color:#59665f;line-height:1.6}.context-stale{border-color:#bb8432;background:#fffaf0}.context-unavailable{border-style:dashed;background:#f4f5f4}.context-spark{width:100%;height:34px;color:#397866;margin:4px 0}.context-refresh{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:14px 0;font-size:12px}.context-refresh button,.quick-controls select,.quick-controls input,#quickMore,.quick-card button{border:1px solid #bacac1;background:white;padding:9px 12px;border-radius:7px;color:#153e2e;min-height:40px}.context-details{border-top:1px solid var(--line);padding:12px 0}.context-details summary{font-weight:650}.context-details p,.context-details li{font-size:13px;line-height:1.7}.context-details .table-wrap{container-type:inline-size}
.context-details table{width:100%}
.context-details td,.context-details th{padding:8px 6px;text-align:left;white-space:normal;overflow-wrap:anywhere}
@container (max-width:600px){
 .context-details table,.context-details tbody{display:block}
 .context-details thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 .context-details tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:8px 10px;gap:6px 12px}
 .context-details td{display:block;padding:0;border:0}
 .context-details td::before{content:attr(data-label);display:block;color:#466858;font-size:12px;font-weight:700}
 .context-details td[colspan]{grid-column:1/-1}
}
.context-events{display:grid;gap:14px}.context-event{display:flex;flex-direction:column;gap:5px;line-height:1.6}.context-event a{overflow-wrap:anywhere;font-size:14px}.context-event small{color:#59665f}.quick-controls{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:16px 0 8px}.quick-controls input{flex:1;min-width:170px}.quick-controls span{font-size:13px}.quick-data-note,.quick-footnote{color:#5d6c64;font-size:12px}.quick-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:14px 0}.quick-card{min-width:0;border:1px solid #cad7cf;border-radius:10px;padding:16px;background:white}.quick-card-head{display:flex;gap:6px;flex-wrap:wrap;justify-content:space-between;font-size:15px}.quick-card-head span{font-size:12px;background:#eef3ef;border-radius:4px;padding:3px 5px}.quick-action{display:block;font-size:20px;line-height:1.5;margin:12px 0;color:#153e2e}.quick-prices{display:grid;grid-template-columns:.7fr 1.3fr;gap:8px;border-top:1px solid #e4eae6;border-bottom:1px solid #e4eae6;padding:10px 0}.quick-prices small{display:block;font-size:11px;color:#59665f}.quick-prices b{font-size:16px;font-variant-numeric:tabular-nums}.quick-reason{font-size:13px;line-height:1.6}.quick-card details{font-size:12px}.quick-card details p{line-height:1.7}#quickGuide{scroll-margin-top:14px}.freeze-details{margin-top:10px}.freeze-details summary{font-size:12px}.header-status{font-size:13px;margin-top:12px}.quick-gate{padding:10px 14px;background:#eff5f1;border:1px solid #c4d6ca;font-size:13px;margin:14px 0}.quick-gate.is-warning{background:#fff4dc;border-color:#d5b372}
 .context-signal-balance{display:flex;gap:8px 18px;flex-wrap:wrap;margin-top:10px;font-size:12px;line-height:1.5;color:#304c40}.context-signal-balance span{background:#fff;border:1px solid #d7e1da;border-radius:6px;padding:6px 8px}.context-signal-balance b{color:#174f3a}.quick-action-key{font-size:13px;line-height:1.6;background:#f8faf8;border-left:3px solid #397866;padding:8px 10px;margin:8px 0}.quick-action-key b{color:#174f3a}.quick-action{line-height:1.45}
@media(max-width:900px){.context-grid,.quick-grid,.context-quick-panels{grid-template-columns:repeat(2,minmax(0,1fr))}.context-heading{align-items:flex-start}.context-verdict small{margin-left:0;width:100%}}@media(max-width:540px){.context-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.context-card{padding:11px}.context-card>strong{font-size:22px}.context-card-head{font-size:12px}.context-card p{font-size:12px}.context-card small{font-size:10px}.context-grid-extra,.quick-grid,.context-quick-panels{grid-template-columns:1fr}.context-easy-actions{grid-template-columns:1fr}.quick-controls input{width:100%;flex-basis:100%}.quick-controls select{min-width:0;flex:1}.context-heading a{font-size:12px}.context-heading p{font-size:13px}.quick-card{padding:15px}.context-verdict strong{font-size:20px}.context-verdict span{font-size:14px}.context-easy-title strong{font-size:21px}}
  /* ===== 設計升級層：卡片、表格、按鈕與版面質感 ===== */
  .section h2{font-size:24px;letter-spacing:.5px;display:flex;align-items:center;gap:10px}.section h2::before{content:'';width:5px;height:22px;border-radius:3px;background:linear-gradient(180deg,#c9a85b,#14603f);display:inline-block;flex:0 0 auto}
  .pick,.context-card,.quick-card,.position-card{transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}
  .pick{box-shadow:var(--shadow);border-radius:var(--radius);border-color:#d3dcd6}
  .pick:hover,.context-card:hover,.quick-card:hover,.position-card:hover{transform:translateY(-2px);box-shadow:var(--shadow-hover)}
  .context-card,.quick-card{border-radius:var(--radius);box-shadow:var(--shadow);border-color:#d5ded8;position:relative;overflow:hidden}
  .context-card::before{content:'';position:absolute;left:0;top:0;bottom:0;width:4px;background:linear-gradient(180deg,#14603f,#c9a85b);opacity:.85}
  .context-card>strong{letter-spacing:.3px}
  .context-card-judgment{border-left:0;border-radius:8px;background:linear-gradient(90deg,#fdf6e6,#fffaf0)}
  .context-card-use{border-left:0;border-radius:8px}
  .quick-card{border-top:4px solid #c9a85b}
  .quick-card-head b{font-size:15px}
  .quick-action{display:block;padding:9px 11px;border-radius:8px;background:var(--green-soft);border:1px solid #cfe3d6;color:#0f4a33;font-size:14px}
   .context-quick-panel{border-radius:var(--radius);box-shadow:var(--shadow)}
   .context-quick-judgment{border-left:0;border-radius:8px;background:linear-gradient(90deg,#fdf6e6,#fffaf0)}
   .context-easy-direction{border-radius:var(--radius-lg);background:linear-gradient(180deg,#f4faf6,#eef7f1);box-shadow:var(--shadow)}
   .context-easy-direction,.context-quick-panel,.context-easy-actions>div,.context-signal-balance span{transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease,background-color .18s ease}
   .context-easy-direction:hover{border-color:#8eaf9d;box-shadow:var(--shadow-hover)}
   .context-quick-panel:hover,.context-easy-actions>div:hover,.context-signal-balance span:hover{transform:translateY(-3px);border-color:#8eaf9d;box-shadow:var(--shadow-hover)}
   .context-quick-panel:hover{background:linear-gradient(180deg,#fff 0%,#f8fcf9 100%)}
   .context-heading a:focus-visible,.context-event a:focus-visible,.context-details summary:focus-visible,.context-refresh button:focus-visible{outline:3px solid var(--gold);outline-offset:3px;border-radius:4px}
   .context-purpose,.context-judgment-key,.context-section-guide,.context-map>div{transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.context-purpose:hover,.context-judgment-key:hover,.context-section-guide:hover,.context-map>div:hover{transform:translateY(-2px);border-color:#8eaf9d;box-shadow:var(--shadow-hover)}
   .context-map>div{border-left:0;border-radius:10px;box-shadow:var(--shadow);border:1px solid #dbe4dd}
  .context-details table{border-radius:10px;overflow:hidden;border:1px solid var(--line);box-shadow:var(--shadow)}
  .context-details thead th,.source-audit thead th,.position-table thead th{background:#14382a;color:#fff;border-bottom:0;font-size:12.5px;letter-spacing:.4px}
  .context-details tbody tr:nth-child(even),.source-audit tbody tr:nth-child(even),.position-table tbody tr:nth-child(even){background:#f2f7f3}
  .context-details tbody tr:hover,.source-audit tbody tr:hover,.position-table tbody tr:hover{background:#e8f2ea}
  .context-refresh button,.quick-controls select,.quick-controls input,#quickMore,.quick-card button{transition:border-color .15s ease,box-shadow .15s ease,background .15s ease}
  .context-refresh button:hover,.quick-controls select:hover,.quick-controls input:hover,#quickMore:hover,.quick-card button:hover{border-color:var(--green);box-shadow:0 2px 8px rgba(20,96,63,.14)}
  .context-refresh button:focus-visible,.quick-controls select:focus-visible,.quick-controls input:focus-visible,#quickMore:focus-visible,.quick-card button:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
  .warning{border-radius:10px;box-shadow:0 3px 10px rgba(150,103,15,.08)}
  .position-board-body{background:var(--white);border-radius:var(--radius-lg);box-shadow:var(--shadow)}
  .position-summary-card{border-radius:var(--radius);box-shadow:var(--shadow)}
   .quick-data-note{padding:9px 12px;border-radius:8px;background:#eef5f0;border:1px solid #d8e4db}
   .quick-quote-toolbar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:10px 0;padding:10px 12px;border:1px solid #cbd9d0;border-radius:8px;background:#fff}.quick-quote-toolbar span{font-size:12px;line-height:1.5;color:#315b49}.quick-quote-toolbar button{border:1px solid #8ba999;border-radius:7px;background:#f4f8f5;color:#153e2e;padding:8px 12px;min-height:38px;font:inherit;font-weight:750;cursor:pointer}.quick-quote-toolbar button:disabled{opacity:.6;cursor:wait}.quick-quote-toolbar button:hover:not(:disabled){border-color:var(--green);box-shadow:0 2px 8px rgba(20,96,63,.14)}.quick-quote-toolbar button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}.quick-live-comparison{margin:2px 0 0;padding:7px 9px;border-left:3px solid #397866;background:#f4f8f5;color:#244b3c;font-size:12px;line-height:1.5;font-weight:650}.live-quote-stamp{display:block;margin-top:3px;color:#59665f;font-size:10px;line-height:1.35}
   .position-zone-chart{margin:10px 0 0;padding:10px 11px;border:1px solid #d4e0d8;border-radius:8px;background:linear-gradient(180deg,#fbfdfb,#f1f7f3);font-variant-numeric:tabular-nums}.position-zone-chart-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}.position-zone-chart-head b{font-size:12px;color:#174f3a}.position-zone-chart-head span{font-size:11px;color:#315b49;font-weight:750}.position-zone-plot{position:relative;height:35px;margin:13px 7px 3px}.position-zone-track,.position-zone-band{position:absolute;top:12px;height:10px;border-radius:999px}.position-zone-track{left:0;right:0;background:#dbe7df}.position-zone-band{background:linear-gradient(90deg,#7bb394,#2f8058);box-shadow:0 0 0 2px rgba(47,128,88,.12)}.position-zone-marker{position:absolute;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;transform:translateX(-50%);z-index:2}.position-zone-marker i{display:block;width:3px;height:26px;border-radius:3px;background:#b65a35;box-shadow:0 0 0 2px rgba(182,90,53,.14)}.position-zone-marker b{padding:2px 5px;border-radius:4px;background:#b65a35;color:#fff;font-size:10px;line-height:1;white-space:nowrap}.position-zone-axis{display:grid;grid-template-columns:1fr auto 1fr;gap:5px;color:#5d6a63;font-size:10px;line-height:1.3}.position-zone-axis span:last-child{text-align:right}.position-zone-axis-zone{text-align:center;color:#286b4b;font-weight:750}.position-zone-note{display:block;margin-top:7px;color:#59665f;font-size:10px;line-height:1.45}.position-zone-chart-empty{display:flex;flex-direction:column;gap:4px;color:#59665f;font-size:11px;line-height:1.45}.position-zone-chart-empty b{color:#174f3a}
   @media(max-width:760px){.position-zone-chart{padding:9px 10px}.position-zone-chart-head span{font-size:10px}.position-zone-axis{font-size:9px}}
`;
module.exports = { renderInternationalContext, quickGuideHtml, installQuickGuide, styles };
