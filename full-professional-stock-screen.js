#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { fetchInternationalContext, validateContext, freshness } = require('./international-context');
const internationalUi = require('./international-ui');
// ETF_INCOME_PLANNER_V1: ETF 月月配退休規劃（配息頻率逐檔以實際除息紀錄確定；B級來源失敗不阻斷主報告）
const priceGuide = require('./price-guide');
const pricePatterns = require('./price-patterns');
const earlySignals = require('./early-signals');
const earlyUi = require('./early-ui');
const patternUi = require('./price-pattern-ui');
const etfIncomePlanner = require('./etf-income-planner');
// NEWS_PRICING_RADAR_V1: 消息定價雷達（觀察層，只用量價與已確認消息判斷利多是否已被定價，不改排名與動作）
const newsPricingRadar = require('./news-pricing-radar');

const ROOT = __dirname;
const OUT_DIR = path.join(ROOT, 'professional-screen-report');
const XIAOYU = 'https://xiaoyu-etf.pages.dev';
const TODAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());

  const EVENTS_DIR = path.join(OUT_DIR, 'events');
  const LATEST_EVENTS_PATH = path.join(EVENTS_DIR, 'latest-events.json');

  const SOURCES = {
    etf: `${XIAOYU}/data.js`,
    institution: `${XIAOYU}/data/inst_byday.json`,
    events: `${XIAOYU}/data/events.json`,
    twseValuation: 'https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL',
    twseRevenue: 'https://openapi.twse.com.tw/v1/opendata/t187ap05_L',
    twseEps: 'https://openapi.twse.com.tw/v1/opendata/t187ap14_L',
    twseMargin: 'https://openapi.twse.com.tw/v1/opendata/t187ap17_L',
    twseMaterialInfo: 'https://openapi.twse.com.tw/v1/opendata/t187ap04_L',
    twseMarginTrading: 'https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN',
    twseBorrowedShort: 'https://www.twse.com.tw/rwd/zh/marginTrading/TWT93U',
    tdccHoldingLevels: 'https://openapi.tdcc.com.tw/v1/opendata/1-5',
    moeaExportOrders: 'https://service.moea.gov.tw/EE520/opendata/b.csv',
    moeaIndustrialProduction: 'https://service.moea.gov.tw/EE520/opendata/d.csv',
    cbcExchangeRate: 'https://cpx.cbc.gov.tw/API/DataAPI/Get?FileName=BP01D01',
    cbcPolicyRate: 'https://cpx.cbc.gov.tw/API/DataAPI/Get?FileName=EG28D01',
    cbcMoneySupply: 'https://cpx.cbc.gov.tw/API/DataAPI/Get?FileName=EF01M01',
    twseDaily: 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL',
    twseForeignHolding: 'https://www.twse.com.tw/rwd/zh/fund/MI_QFIIS',
    twseInstitutional: 'https://www.twse.com.tw/rwd/zh/fund/T86?response=html',
    tpexDaily: 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes',
    tpexValuation: 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis',
    tpexRevenue: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O',
    tpexEps: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap14_O',
    tpexMargin: 'https://www.tpex.org.tw/openapi/v1/mopsfin_187ap17_O',
    tpexForeignHolding: 'https://www.tpex.org.tw/openapi/v1/tpex_3insti_qfii',
    tpexInstitutional: 'https://www.tpex.org.tw/openapi/v1/tpex_3insti_daily_trading',
    tpexMarginTrading: 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_margin_balance',
    twseSecurities: 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L',
    tpexSecurities: 'https://www.tpex.org.tw/openapi/v1/tpex_securities',
    tpex: 'https://www.tpex.org.tw/',
    twse: 'https://www.twse.com.tw/',
    mops: 'https://mops.twse.com.tw/',
    yahooChart: 'https://query1.finance.yahoo.com/v8/finance/chart/',
    yahooFinanceRss: 'https://finance.yahoo.com/rss/headline'
  };

const HORIZON_MODELS = Object.freeze({
  short: {
    label: '短期時機',
    weights: { technicalTiming: 30, ownershipFlow: 25, eventCatalyst: 15, riskLiquidity: 15, fundamentalGuardrail: 15 }
  },
  medium: {
    label: '中期研究',
    primary: true,
    weights: { earningsTrend: 25, businessQuality: 20, technical: 20, valuation: 15, ownership: 10, eventRisk: 10 }
  },
  long: {
    label: '長期初篩',
    preliminary: true,
    weights: { businessQuality: 25, financialResilience: 20, growthDurability: 15, valuation: 25, capitalAllocation: 15 },
    scoredWeight: 85,
    missingWeight: 15
  }
});

const DATA_HEALTH_HARD_GATE = 65;
// 原始事件檔可保留內部人異動以維持來源契約；公開報告與投資判讀一律排除。
const PUBLIC_EXCLUDED_EVENT_TYPES = new Set(['insider_transfer']);

const BALANCE_ENDPOINTS = {
  TWSE: ['ci', 'fh', 'basi', 'ins', 'mim', 'bd'].map(type => `https://openapi.twse.com.tw/v1/opendata/t187ap07_L_${type}`),
  TPEX: ['ci', 'fh', 'basi', 'ins', 'mim', 'bd'].map(type => `https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap07_O_${type}`)
};

const INCOME_ENDPOINTS = {
  TWSE: ['ci', 'fh', 'basi', 'ins', 'mim', 'bd'].map(type => `https://openapi.twse.com.tw/v1/opendata/t187ap06_L_${type}`),
  TPEX: ['ci', 'fh', 'basi', 'ins', 'mim', 'bd'].map(type => `https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap06_O_${type}`)
};

const FOREIGN_HOLDING_REQUIRED_DAYS = 11;
const FOREIGN_HOLDING_LOOKBACK_CALENDAR_DAYS = 45;
const FOREIGN_HOLDING_MAX_PASSES = 3;
const FOREIGN_HOLDING_REQUEST_DELAY_MS = 700;
const FOREIGN_HOLDING_RETRY_DELAY_MS = 2500;
const FETCH_DEFAULT_ATTEMPTS = 4;
const FETCH_TIMEOUT_MS = 30000;
const FETCH_RETRY_BASE_DELAY_MS = 1000;
const FETCH_RETRY_MAX_DELAY_MS = 8000;
const REQUIRED_SOURCE_ATTEMPTS = 5;
const REQUIRED_SOURCE_TIMEOUT_MS = 30000;
const REQUIRED_SOURCE_RETRY_DELAY_MS = 1200;
const REQUIRED_SOURCE_CONCURRENCY = 3;
const REQUIRED_BATCH_CONCURRENCY = 2;
const T86_LOOKBACK_CALENDAR_DAYS = 45;
const T86_REQUIRED_OFFICIAL_DAYS = 20;
const T86_MAX_PASSES = 3;
const T86_REQUEST_DELAY_MS = 700;
const T86_RETRY_DELAY_MS = 2500;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function formatFetchError(error) {
  if (!error) return 'unknown error';
  const clean = value => String(value).replace(/\s+/g, ' ').trim();
  const parts = [];
  if (error.name) parts.push('name=' + clean(error.name));
  if (error.code) parts.push('code=' + clean(error.code));
  if (error.status) parts.push('status=' + clean(error.status));
  if (error.message) parts.push('message=' + clean(error.message));
  const cause = error.cause;
  if (cause && cause !== error) {
    if (cause.name) parts.push('causeName=' + clean(cause.name));
    if (cause.code) parts.push('causeCode=' + clean(cause.code));
    if (cause.message && cause.message !== error.message) parts.push('causeMessage=' + clean(cause.message));
  }
  return parts.join(' ') || clean(error);
}

function isExpectedTwseCalendarGap(error) {
  const seen = new Set();
  const inspect = current => {
    if (!current || seen.has(current)) return false;
    seen.add(current);
    // TWSE returns stat!=OK or zero rows for real market holidays; a 307 is a
    // transient redirect/rate-limit signal and must be retried, not skipped.
    if (/redirect count exceeded/i.test(String(current.message || ''))) return true;
    return inspect(current.cause);
  };
  return inspect(error);
}

function isJsonParseFetchError(error) {
  return !!error && (error.isJsonParseError === true || error.name === 'SyntaxError');
}

function isRetryableFetchError(error) {
  // TWSE/TPEX OpenAPI occasionally answers HTTP 200 with a maintenance HTML
  // page instead of JSON. That is a transient source failure, not a fatal one,
  // so it must go through the same bounded retry loop as 5xx responses.
  if (isJsonParseFetchError(error)) return true;
  const status = Number(error?.status);
  if (!Number.isFinite(status)) return true;
  if (status === 307) return true;
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function appendFetchRetryMarker(url, attempt) {
  if (attempt <= 0) return url;
  const separator = url.includes('?') ? '&' : '?';
  return url + separator + '_fetchRetry=' + attempt + '-' + Date.now();
}

async function fetchText(url, attempts = FETCH_DEFAULT_ATTEMPTS, options = {}) {
  const config = options || {};
  const requestedAttempts = Number(attempts);
  const maxAttempts = Number.isInteger(requestedAttempts) && requestedAttempts > 0
    ? requestedAttempts : FETCH_DEFAULT_ATTEMPTS;
  const timeoutMs = Number.isFinite(Number(config.timeoutMs)) && Number(config.timeoutMs) > 0
    ? Number(config.timeoutMs) : FETCH_TIMEOUT_MS;
  const retryBaseDelayMs = Number.isFinite(Number(config.retryBaseDelayMs)) && Number(config.retryBaseDelayMs) >= 0
    ? Number(config.retryBaseDelayMs) : FETCH_RETRY_BASE_DELAY_MS;
  const retryMaxDelayMs = Number.isFinite(Number(config.retryMaxDelayMs)) && Number(config.retryMaxDelayMs) >= retryBaseDelayMs
    ? Number(config.retryMaxDelayMs) : FETCH_RETRY_MAX_DELAY_MS;
  const label = config.label || url;
  let lastError;
  let lastAttempt = 0;
  for (let i = 0; i < maxAttempts; i += 1) {
    const controller = new AbortController();
    let timeoutId;
    let timedOut = false;
    const startedAt = Date.now();
    try {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      const requestUrl = appendFetchRetryMarker(url, i);
      const response = await fetch(requestUrl, {
        headers: {
          'user-agent': 'Mozilla/5.0 Codex Taiwan equity research screen',
          accept: 'application/json,text/plain,*/*'
        },
        signal: controller.signal
      });
      if (!response.ok) {
        const httpError = new Error(String(response.status) + ' ' + response.statusText);
        httpError.status = response.status;
        throw httpError;
      }
      const body = await response.text();
      if (config.parseJson === true) {
        try {
          return JSON.parse(body);
        } catch (parseError) {
          const preview = String(body).replace(/\s+/g, ' ').slice(0, 120);
          const jsonError = new SyntaxError('non-JSON response: ' + parseError.message +
            '; body starts with "' + preview + '"');
          jsonError.isJsonParseError = true;
          throw jsonError;
        }
      }
      return body;
    } catch (error) {
      const normalizedError = timedOut
        ? Object.assign(new Error('timeout after ' + timeoutMs + 'ms'), { name: 'TimeoutError', cause: error })
        : error;
      lastError = normalizedError;
      lastAttempt = i + 1;
      const retryable = isRetryableFetchError(normalizedError);
      if (config.logAttempts === true || !retryable || i === maxAttempts - 1) {
        console.log('[fetch] ' + label + ' attempt ' + (i + 1) + '/' + maxAttempts +
          ' failed after ' + (Date.now() - startedAt) + 'ms; retryable=' + retryable +
          '; ' + formatFetchError(normalizedError));
      }
      if (!retryable || i === maxAttempts - 1) break;
      const delay = Math.min(retryMaxDelayMs, retryBaseDelayMs * (2 ** i));
      await sleep(delay);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }
  const failure = new Error('Fetch failed [' + label + '] after ' + lastAttempt + '/' + maxAttempts +
    ': ' + url + ': ' + formatFetchError(lastError));
  failure.source = label;
  failure.url = url;
  failure.attempts = lastAttempt;
  failure.cause = lastError;
  throw failure;
}

async function fetchJson(url, attempts = FETCH_DEFAULT_ATTEMPTS, options = {}) {
  const config = Object.assign({}, options || {}, { parseJson: true });
  const label = config.label || url;
  try {
    return await fetchText(url, attempts, config);
  } catch (error) {
    const parseCause = [error.cause, error].find(item => isJsonParseFetchError(item));
    if (!parseCause) throw error;
    const parseError = new Error('JSON parse failed [' + label + '] after ' +
      (error.attempts || '?') + ' attempts: ' + parseCause.message);
    parseError.source = label;
    parseError.url = url;
    parseError.attempts = error.attempts;
    parseError.cause = parseCause;
    throw parseError;
  }
}

function requiredFetchOptions(label) {
  return {
    label,
    timeoutMs: REQUIRED_SOURCE_TIMEOUT_MS,
    retryBaseDelayMs: REQUIRED_SOURCE_RETRY_DELAY_MS,
    retryMaxDelayMs: 10000,
    logAttempts: true
  };
}

function fetchRequiredJson(url, label) {
  return fetchJson(url, REQUIRED_SOURCE_ATTEMPTS, requiredFetchOptions(label));
}

function fetchRequiredText(url, label) {
  return fetchText(url, REQUIRED_SOURCE_ATTEMPTS, requiredFetchOptions(label));
}

async function runRequiredTasks(tasks, concurrency = REQUIRED_SOURCE_CONCURRENCY) {
  const results = new Array(tasks.length);
  let cursor = 0;
  async function run() {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= tasks.length) return;
      results[index] = await tasks[index]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, run));
  return results;
}

function fetchRequiredJsonBatch(urls, label) {
  return runRequiredTasks(
    urls.map((url, index) => () => fetchRequiredJson(url, label + ' ' + (index + 1) + '/' + urls.length)),
    REQUIRED_BATCH_CONCURRENCY
  );
}

function startRequiredTask(task, label) {
  return Promise.resolve().then(task).then(
    value => ({ label, value }),
    error => {
      console.log('[required-task] ' + label + ' failed: ' + formatFetchError(error));
      return { label, error };
    }
  );
}

function unwrapRequiredTask(result) {
  if (!result?.error) return result.value;
  const failure = new Error('Required source failed [' + result.label + ']: ' + formatFetchError(result.error));
  failure.source = result.label;
  failure.cause = result.error;
  throw failure;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        results[index] = { __error: error.message };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

function number(value) {
  if (value === null || value === undefined || value === '' || value === '-' || value === 'N/A') return null;
  const parsed = Number(String(value).replace(/,/g, '').replace(/%/g, '').trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function twseTick(price) {
  if (!Number.isFinite(price) || price <= 0) return null;
  if (price < 10) return 0.01;
  if (price < 50) return 0.05;
  if (price < 100) return 0.1;
  if (price < 500) return 0.5;
  if (price < 1000) return 1;
  return 5;
}

function roundToTwseTick(price, direction = 'nearest') {
  const tick = twseTick(price);
  if (!tick) return null;
  const scaled = price / tick;
  const rounded = direction === 'down' ? Math.floor(scaled) : direction === 'up' ? Math.ceil(scaled) : Math.round(scaled);
  return round(rounded * tick, tick < 0.1 ? 2 : tick < 1 ? 1 : 0);
}

function triggerPriceZone(price) {
  if (!Number.isFinite(price) || price <= 0) return null;
  const halfWidth = Math.max(price * 0.005, (twseTick(price) || 0) * 2);
  return {
    low: roundToTwseTick(price - halfWidth, 'down'),
    high: roundToTwseTick(price + halfWidth, 'up'),
    center: roundToTwseTick(price)
  };
}

function sum(values) {
  return values.reduce((total, value) => total + (Number.isFinite(value) ? value : 0), 0);
}

function mean(values) {
  const valid = values.filter(Number.isFinite);
  return valid.length ? sum(valid) / valid.length : null;
}

function stddev(values) {
  const valid = values.filter(Number.isFinite);
  if (valid.length < 2) return null;
  const avg = mean(valid);
  return Math.sqrt(mean(valid.map(value => (value - avg) ** 2)));
}

function pctChange(current, base) {
  if (!Number.isFinite(current) || !Number.isFinite(base) || base === 0) return null;
  return (current / base - 1) * 100;
}

function smaSeries(values, period) {
  return values.map((_, index) => {
    if (index + 1 < period) return null;
    return mean(values.slice(index + 1 - period, index + 1));
  });
}

function emaSeries(values, period) {
  if (!values.length) return [];
  const alpha = 2 / (period + 1);
  const output = [];
  let ema = values[0];
  for (const value of values) {
    ema = alpha * value + (1 - alpha) * ema;
    output.push(ema);
  }
  return output;
}

function rsi(values, period = 14) {
  if (values.length <= period) return null;
  const changes = values.slice(1).map((value, index) => value - values[index]);
  let gain = mean(changes.slice(0, period).map(value => Math.max(value, 0)));
  let loss = mean(changes.slice(0, period).map(value => Math.max(-value, 0)));
  for (const change of changes.slice(period)) {
    gain = (gain * (period - 1) + Math.max(change, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-change, 0)) / period;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

// Smooth the full series before trimming either chart to the detected pattern.
function stochasticPoints(valid, period = 9) {
  let k = 50;
  let d = 50;
  const points = [];
  for (let index = period - 1; index < valid.length; index += 1) {
    const window = valid.slice(index - period + 1, index + 1);
    const highest = Math.max(...window.map(row => row.high));
    const lowest = Math.min(...window.map(row => row.low));
    const rsv = highest === lowest ? 50 : (valid[index].close - lowest) / (highest - lowest) * 100;
    k = (2 * k + rsv) / 3;
    d = (2 * d + k) / 3;
    points.push({ k, d, j: 3 * k - 2 * d, rsv });
  }
  return points;
}

// A valid HLC may lack the open or volume required for a chart candle.
// Preserve the report's smoothing history in that case, then join by Taipei date.
function alignedKd(charts, byCode) {
  const overrides = {};
  for (const [code,bars] of Object.entries(charts)) {
    const raw = byCode.get(code);
    if (!raw || raw.length === bars.length) continue;
    const points = stochasticPoints(raw);
    const daily = new Map(points.map(({k,d},i) => [
      new Date(raw[i+8].timestamp*1000+28800000).toISOString().slice(0,10), {k,d}
    ]));
    overrides[code] = bars.slice(8).map(([date]) => daily.get(date));
  }
  return overrides;
}

function stochasticKd(rows, period = 9) {
  const valid = rows.filter(row => Number.isFinite(row.high) && Number.isFinite(row.low) && Number.isFinite(row.close));
  if (valid.length < period + 2) return null;
  const points = stochasticPoints(valid, period);
  const last = points.length - 1;
  let goldenIndex = -1;
  let deathIndex = -1;
  for (let index = 1; index < points.length; index += 1) {
    if (points[index - 1].k <= points[index - 1].d && points[index].k > points[index].d) goldenIndex = index;
    if (points[index - 1].k >= points[index - 1].d && points[index].k < points[index].d) deathIndex = index;
  }
  return {
    kdK: points[last].k,
    kdD: points[last].d,
    kdJ: points[last].j,
    kdRsv: points[last].rsv,
    kdKDelta: points[last].k - points[last - 1].k,
    kdDDelta: points[last].d - points[last - 1].d,
    kdGoldenCrossRecent: goldenIndex >= last - 2,
    kdDeathCrossRecent: deathIndex >= last - 2
  };
}

function technicalFromCloses(rawCloses, rawOhlc = []) {
  const ohlc = rawOhlc.filter(row => Number.isFinite(row.high) && Number.isFinite(row.low) && Number.isFinite(row.close));
  const closes = (ohlc.length >= 21 ? ohlc.map(row => row.close) : rawCloses).filter(Number.isFinite);
  if (closes.length < 21) return null;
  const ema5s = emaSeries(closes, 5);
  const ema20s = emaSeries(closes, 20);
  const ema60s = emaSeries(closes, 60);
  const ema12 = emaSeries(closes, 12);
  const ema26 = emaSeries(closes, 26);
  const macd = closes.map((_, index) => ema12[index] - ema26[index]);
  const signal = emaSeries(macd, 9);
  const histogram = macd.map((value, index) => value - signal[index]);
  const ma20s = smaSeries(closes, 20);
  const dailyReturns = closes.slice(1).map((value, index) => pctChange(value, closes[index]));
  const last = closes.length - 1;
  const vol20 = stddev(dailyReturns.slice(-20));
  return {
    close: closes[last],
    ema5: ema5s[last],
    ema20: ema20s[last],
    ema60: ema60s[last],
    ma20Slope5: pctChange(ma20s[last], ma20s[Math.max(0, last - 5)]),
    ema60Slope: pctChange(ema60s[last], ema60s[Math.max(0, last - 1)]),
    rsi14: rsi(closes, 14),
    macdHistogram: histogram[last],
    macdHistogramDelta: last > 0 ? histogram[last] - histogram[last - 1] : null,
    distanceEma20: pctChange(closes[last], ema20s[last]),
    return5: last >= 5 ? pctChange(closes[last], closes[last - 5]) : null,
    return10: last >= 10 ? pctChange(closes[last], closes[last - 10]) : null,
    return20: last >= 20 ? pctChange(closes[last], closes[last - 20]) : null,
    return60: last >= 60 ? pctChange(closes[last], closes[last - 60]) : null,
    dailyVolatility20: vol20,
    ...stochasticKd(ohlc)
  };
}

// Yahoo includes today's unfinished bar during the session. Keep all close-based
// features on the same Taipei trading date as the report's closeDate.
function barsThroughClose(series,closeDate) {
  const cutoff=Date.parse(closeDate+'T00:00:00+08:00')/1000+86400;
  if (!Number.isFinite(cutoff)) throw new Error('Invalid technical close date');
  return series.filter(bar=>Number.isFinite(bar.timestamp) && bar.timestamp<cutoff);
}

async function fetchYahooOhlc(code, market = 'TWSE') {
  const suffix = market === 'TPEX' ? '.TWO' : '.TW';
  const url = `${SOURCES.yahooChart}${encodeURIComponent(code)}${suffix}?range=6mo&interval=1d&events=div%2Csplits`;
  const payload = await fetchJson(url, 2);
  const result = payload?.chart?.result?.[0];
  const quote = result?.indicators?.quote?.[0];
  if (!result?.timestamp?.length || !quote) throw new Error(`Yahoo daily OHLC missing for ${code}`);
  return result.timestamp.map((timestamp, index) => ({
    timestamp,
    open: number(quote.open?.[index]),
    high: number(quote.high?.[index]),
    low: number(quote.low?.[index]),
    close: number(quote.close?.[index]),
    volume: number(quote.volume?.[index])
  })).filter(row => Number.isFinite(row.high) && Number.isFinite(row.low) && Number.isFinite(row.close));
}

function percentile(values, target, higherIsBetter = true) {
  const valid = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!Number.isFinite(target) || !valid.length) return 0.35;
  let below = 0;
  let equal = 0;
  for (const value of valid) {
    if (value < target) below += 1;
    else if (value === target) equal += 1;
  }
  const rank = (below + equal * 0.5) / valid.length;
  return higherIsBetter ? rank : 1 - rank;
}

function formatDateTimeTaipei(date = new Date()) {
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).format(date);
}

function rocDateToIso(value) {
  const text = String(value || '');
  if (!/^\d{7}$/.test(text)) return null;
  return `${Number(text.slice(0, 3)) + 1911}-${text.slice(3, 5)}-${text.slice(5, 7)}`;
}

function yyyymmddToIso(value) {
  const text = String(value || '');
  if (!/^\d{8}$/.test(text)) return null;
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
}

function isoToYyyymmdd(value) {
  return String(value || '').replace(/-/g, '');
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function latestUsableSourceDate(...dates) {
  const candidates = dates.filter(isIsoDate).filter(date => date <= TODAY).sort();
  return candidates.at(-1) || TODAY;
}

function calendarDatesEnding(asOfIso, count = 45) {
  const end = new Date(`${asOfIso}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(end.getTime() - index * 86400000);
    return date.toISOString().slice(0, 10);
  });
}

function cleanForeignChangeReason(value) {
  return String(value || '').replace(/<[^>]*>/g, '').trim();
}

async function fetchTwseForeignHoldingHistory(asOfIso) {
  if (!isIsoDate(asOfIso)) throw new Error(`外資持股日期錨點無效：${asOfIso || 'missing'}`);
  const calendarDates = calendarDatesEnding(asOfIso, FOREIGN_HOLDING_LOOKBACK_CALENDAR_DAYS);
  const snapshotsByDate = new Map();
  const completedRequestDates = new Set();
  const passDiagnostics = [];

  // MI_QFIIS has no trading-calendar endpoint. Query calendar dates sequentially:
  // weekend/holiday dates return no rows and are skipped, while valid official
  // trading dates are collected until the 10-day comparison has 11 snapshots.
  for (let pass = 1; pass <= FOREIGN_HOLDING_MAX_PASSES; pass += 1) {
    const diagnostics = { pass, requested: 0, empty: 0, errors: [] };
    const retryDates = calendarDates.filter(iso => !completedRequestDates.has(iso));

    await mapLimit(retryDates, 1, async iso => {
      if (snapshotsByDate.size >= FOREIGN_HOLDING_REQUIRED_DAYS) return null;
      diagnostics.requested += 1;
      await sleep(FOREIGN_HOLDING_REQUEST_DELAY_MS);
      const url = `${SOURCES.twseForeignHolding}?date=${isoToYyyymmdd(iso)}&selectType=ALLBUT0999&response=json`;
      try {
        const payload = await fetchJson(url, 5);
        if (payload.stat !== 'OK' || !payload.data?.length) {
          diagnostics.empty += 1;
          return null;
        }
        const rows = payload.data.map(row => ({
          code: String(row[0]),
          shares: number(row[5]),
          ratio: number(row[7]),
          changeReason: cleanForeignChangeReason(row[10])
        })).filter(row => /^\d{4}$/.test(row.code) && Number.isFinite(row.shares));
        const date = yyyymmddToIso(payload.date);
        if (!date || !rows.length) {
          diagnostics.empty += 1;
          return null;
        }
        completedRequestDates.add(iso);
        snapshotsByDate.set(date, { date, rows: new Map(rows.map(row => [row.code, row])) });
      } catch (error) {
        if (isExpectedTwseCalendarGap(error)) {
          completedRequestDates.add(iso);
          diagnostics.empty += 1;
        } else {
          diagnostics.errors.push(`${iso}: ${error.message || error}`);
        }
      }
      return null;
    });

    passDiagnostics.push(diagnostics);
    if (snapshotsByDate.size >= FOREIGN_HOLDING_REQUIRED_DAYS) {
      const snapshots = [...snapshotsByDate.values()].sort((a, b) => b.date.localeCompare(a.date));
      console.log(`  MI_QFIIS：以 ${asOfIso} 為錨點，取得 ${snapshots.length} 個有效交易日；最新 ${snapshots[0].date}`);
      return { snapshots, dates: snapshots.map(snapshot => snapshot.date) };
    }
    if (pass < FOREIGN_HOLDING_MAX_PASSES) {
      console.log(`  MI_QFIIS 第 ${pass} 輪僅取得 ${snapshotsByDate.size}/${FOREIGN_HOLDING_REQUIRED_DAYS} 個有效交易日；重試暫時失敗日期。`);
      await sleep(FOREIGN_HOLDING_RETRY_DELAY_MS * pass);
    }
  }

  const diagnosticText = passDiagnostics.map(item =>
    `第${item.pass}輪：查詢${item.requested}日、休市或空回應${item.empty}日、錯誤${item.errors.length}日${item.errors.length ? `（${item.errors.slice(0, 3).join(' | ')}）` : ''}`
  ).join('；');
  throw new Error(`外資持股交易日不足：僅 ${snapshotsByDate.size} 日（需要至少 ${FOREIGN_HOLDING_REQUIRED_DAYS} 日；資料錨點 ${asOfIso}；${diagnosticText}）`);
}

function foreignHoldingFeatures(history, code) {
  const rows = history.snapshots.map(snapshot => snapshot.rows.get(code) || null);
  const current = rows[0];
  const structuralChanges = rows.slice(0, Math.min(21, rows.length)).flatMap((row, index) => row?.changeReason
    ? [{ date: history.dates[index], reason: row.changeReason }] : []);
  const trendReliable = Boolean(current && rows[10] && structuralChanges.length === 0);
  const lotsChange = index => current && rows[index] ? (current.shares - rows[index].shares) / 1000 : null;
  const ratioChange = index => current && rows[index] && Number.isFinite(current.ratio) && Number.isFinite(rows[index].ratio)
    ? current.ratio - rows[index].ratio : null;
  return {
    date: history.dates[0] || null,
    heldShares: current?.shares ?? null,
    heldLots: Number.isFinite(current?.shares) ? current.shares / 1000 : null,
    ratio: current?.ratio ?? null,
    d1Lots: lotsChange(1), d5Lots: lotsChange(5), d10Lots: lotsChange(10), d20Lots: lotsChange(20),
    d1RatioPp: ratioChange(1), d5RatioPp: ratioChange(5), d10RatioPp: ratioChange(10), d20RatioPp: ratioChange(20),
    trendReliable,
    structuralChanges
  };
}

function tpexForeignHoldingFeatures(row, fallbackDate) {
  const shares = number(row?.['CurrentlySharesOC/FIHeld']);
  return {
    date: rocDateToIso(row?.Date) || fallbackDate || null,
    heldShares: shares,
    heldLots: Number.isFinite(shares) ? shares / 1000 : null,
    ratio: number(row?.['PercentageOfSharesOC/FMIHeld']),
    d1Lots: null, d5Lots: null, d10Lots: null, d20Lots: null,
    d1RatioPp: null, d5RatioPp: null, d10RatioPp: null, d20RatioPp: null,
    trendReliable: false,
    structuralChanges: []
  };
}

function fieldIndex(fields, pattern, fallback) {
  const index = (fields || []).findIndex(field => pattern.test(String(field)));
  return index >= 0 ? index : fallback;
}

async function fetchTwseInstitutionalHistory(asOfIso, fallbackData = null) {
  if (!isIsoDate(asOfIso)) throw new Error('法人資料日期錨點無效：' + (asOfIso || 'missing'));
  const calendarDates = calendarDatesEnding(asOfIso, T86_LOOKBACK_CALENDAR_DAYS);
  const snapshotsByDate = new Map();
  const completedRequestDates = new Set();
  const passDiagnostics = [];

  for (let pass = 1; pass <= T86_MAX_PASSES; pass += 1) {
    const diagnostics = { pass, requested: 0, empty: 0, errors: [] };
    const retryDates = calendarDates.filter(iso => !completedRequestDates.has(iso));

    await mapLimit(retryDates, 1, async iso => {
      if (snapshotsByDate.size >= T86_REQUIRED_OFFICIAL_DAYS) return null;
      diagnostics.requested += 1;
      if (diagnostics.requested > 1) await sleep(T86_REQUEST_DELAY_MS);
      const url = 'https://www.twse.com.tw/rwd/zh/fund/T86?date=' +
        isoToYyyymmdd(iso) + '&selectType=ALLBUT0999&response=json';
      try {
        const payload = await fetchJson(url, REQUIRED_SOURCE_ATTEMPTS, {
          label: 'TWSE T86 ' + iso,
          timeoutMs: REQUIRED_SOURCE_TIMEOUT_MS,
          retryBaseDelayMs: REQUIRED_SOURCE_RETRY_DELAY_MS,
          retryMaxDelayMs: 10000,
          logAttempts: true
        });
        if (payload.stat !== 'OK' || !payload.data?.length) {
          completedRequestDates.add(iso);
          diagnostics.empty += 1;
          return null;
        }
        const fields = payload.fields || [];
        const foreignIndex = fieldIndex(fields, /^外陸資買賣超股數\(不含外資自營商\)$/, 4);
        const trustIndex = fieldIndex(fields, /^投信買賣超股數$/, 10);
        const dealerIndex = fieldIndex(fields, /^自營商買賣超股數$/, 11);
        const totalIndex = fieldIndex(fields, /^三大法人買賣超股數$/, 18);
        const rows = new Map(payload.data.map(row => [String(row[0]).trim(), {
          foreign: (number(row[foreignIndex]) || 0) / 1000,
          trust: (number(row[trustIndex]) || 0) / 1000,
          dealer: (number(row[dealerIndex]) || 0) / 1000,
          total: (number(row[totalIndex]) || 0) / 1000
        }]).filter(([code]) => /^\d{4}$/.test(code)));
        const date = yyyymmddToIso(payload.date) || iso;
        if (!date || !rows.size) {
          completedRequestDates.add(iso);
          diagnostics.empty += 1;
          return null;
        }
        completedRequestDates.add(iso);
        snapshotsByDate.set(date, { date, rows });
      } catch (error) {
        if (isExpectedTwseCalendarGap(error)) {
          completedRequestDates.add(iso);
          diagnostics.empty += 1;
        } else {
          diagnostics.errors.push(iso + ': ' + formatFetchError(error));
        }
      }
      return null;
    });

    passDiagnostics.push(diagnostics);
    if (snapshotsByDate.size >= T86_REQUIRED_OFFICIAL_DAYS) {
      const snapshots = [...snapshotsByDate.values()]
        .sort((a, b) => b.date.localeCompare(a.date));
      console.log('  TWSE T86：以 ' + asOfIso + ' 為錨點，取得 ' +
        snapshots.length + ' 個官方交易日；最新 ' + snapshots[0].date);
      return {
        snapshots: snapshots.slice(0, 20),
        dates: snapshots.slice(0, 20).map(snapshot => snapshot.date),
        primaryDays: snapshots.length,
        sourceMode: 'TWSE T86 direct'
      };
    }
    if (pass < T86_MAX_PASSES) {
      console.log('  TWSE T86 第 ' + pass + ' 輪僅取得 ' +
        snapshotsByDate.size + '/' + T86_REQUIRED_OFFICIAL_DAYS +
        ' 個官方交易日；重試暫時失敗日期。');
      await sleep(T86_RETRY_DELAY_MS * pass);
    }
  }

  const seen = new Set();
  const snapshots = [...snapshotsByDate.values()]
    .filter(snapshot => snapshot && !seen.has(snapshot.date) && seen.add(snapshot.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  const primaryDays = snapshots.length;
  if (snapshots.length < 20 && fallbackData?.dates && fallbackData?.days) {
    for (const rawDate of fallbackData.dates) {
      const date = String(rawDate).replace(/\//g, '-');
      if (seen.has(date)) continue;
      const fallbackRows = fallbackData.days[rawDate] || fallbackData.days[date] || [];
      const rows = new Map(fallbackRows.map(row => [String(row[0]), {
        foreign: number(row[4]) || 0,
        trust: number(row[5]) || 0,
        dealer: number(row[6]) || 0,
        total: number(row[7]) || 0
      }]).filter(([code]) => /^\d{4}$/.test(code)));
      if (!rows.size) continue;
      snapshots.push({ date, rows, fallback: true });
      seen.add(date);
      if (snapshots.length >= 20) break;
    }
    snapshots.sort((a, b) => b.date.localeCompare(a.date));
  }
  if (primaryDays < 5 || snapshots.length < 20) {
    const diagnosticText = passDiagnostics.map(item =>
      'pass ' + item.pass + ': requested=' + item.requested +
      ', empty=' + item.empty + ', errors=' + item.errors.length +
      (item.errors.length ? ' (' + item.errors.slice(0, 3).join(' | ') + ')' : '')
    ).join('; ');
    throw new Error('TWSE T86 history is incomplete: official=' + primaryDays +
      ', combined=' + snapshots.length + '; ' + diagnosticText);
  }
  return {
    snapshots: snapshots.slice(0, 20),
    dates: snapshots.slice(0, 20).map(snapshot => snapshot.date),
    primaryDays,
    sourceMode: primaryDays >= 20 ? 'TWSE T86 direct' : `TWSE T86 direct (${primaryDays}d) + Xiaoyu older history fallback`
  };
}

function institutionalFeatures(history, code) {
  const rows = history.snapshots.map(snapshot => snapshot.rows.get(code) || { foreign: 0, trust: 0, dealer: 0, total: 0 });
  const rolling = (field, days) => sum(rows.slice(0, days).map(row => row[field]));
  const consecutive = field => {
    let count = 0;
    const direction = Math.sign(rows[0]?.[field] || 0);
    if (!direction) return 0;
    for (const row of rows) {
      if (Math.sign(row[field] || 0) !== direction) break;
      count += direction;
    }
    return count;
  };
  return {
    total1: rolling('total', 1), total5: rolling('total', 5), total10: rolling('total', 10), total20: rolling('total', 20),
    foreign1: rolling('foreign', 1), foreign5: rolling('foreign', 5), foreign10: rolling('foreign', 10), foreign20: rolling('foreign', 20),
    trust1: rolling('trust', 1), trust5: rolling('trust', 5), trust10: rolling('trust', 10), trust20: rolling('trust', 20),
    dealer1: rolling('dealer', 1), dealer5: rolling('dealer', 5), dealer10: rolling('dealer', 10), dealer20: rolling('dealer', 20),
    trustConsecutive: consecutive('trust')
  };
}

function mergeTpexInstitutionalSnapshot(history, rows) {
  const date = rocDateToIso(rows?.[0]?.Date);
  if (!date || !Array.isArray(rows) || !rows.length) return history;
  const tpexRows = rows.map(row => {
    const value = keys => number(keys.map(key => row?.[key]).find(item => item !== undefined));
    return [String(row?.SecuritiesCompanyCode || '').trim(), {
      foreign: (value(['ForeignInvestorsInclude MainlandAreaInvestors-Difference']) || 0) / 1000,
      trust: (value(['SecuritiesInvestmentTrustCompanies-Difference']) || 0) / 1000,
      dealer: (value(['Dealers-Difference']) || 0) / 1000,
      total: (value(['TotalDifference']) || 0) / 1000
    }];
  }).filter(([code]) => /^\d{4}$/.test(code));
  if (!tpexRows.length) return history;
  const snapshots = history.snapshots.map(snapshot => ({ ...snapshot, rows: new Map(snapshot.rows) }));
  const existingIndex = snapshots.findIndex(snapshot => snapshot.date === date);
  if (existingIndex >= 0) {
    for (const [code, value] of tpexRows) snapshots[existingIndex].rows.set(code, value);
  } else {
    snapshots.unshift({ date, rows: new Map(tpexRows), officialTpex: true });
  }
  snapshots.sort((a, b) => b.date.localeCompare(a.date));
  return { ...history, snapshots: snapshots.slice(0, 20), dates: snapshots.slice(0, 20).map(snapshot => snapshot.date) };
}

async function fetchTwseCreditHistory(asOfIso) {
  const payloads = await mapLimit(calendarDatesEnding(asOfIso, 22), 4, async iso => {
    const date = isoToYyyymmdd(iso);
    const [margin, borrowed] = await Promise.all([
      fetchJson(`${SOURCES.twseMarginTrading}?date=${date}&selectType=ALL&response=json`),
      fetchJson(`${SOURCES.twseBorrowedShort}?date=${date}&response=json`)
    ]);
    const marginRows = margin.tables?.[1]?.data || [];
    if (!marginRows.length) return null;
    const rows = new Map();
    for (const row of marginRows) {
      const code = String(row[0]).trim();
      if (!/^\d{4}$/.test(code)) continue;
      rows.set(code, { financingBalance: number(row[6]), shortBalance: number(row[12]), borrowedShortSell: 0, borrowedShortBalance: 0 });
    }
    for (const row of (borrowed.data || [])) {
      const code = String(row[0]).trim();
      if (!rows.has(code)) rows.set(code, { financingBalance: null, shortBalance: null, borrowedShortSell: 0, borrowedShortBalance: 0 });
      rows.get(code).borrowedShortSell = (number(row[9]) || 0) / 1000;
      rows.get(code).borrowedShortBalance = (number(row[12]) || 0) / 1000;
    }
    return { date: yyyymmddToIso(margin.date) || iso, rows };
  });
  const seen = new Set();
  const snapshots = payloads.filter(payload => payload && !payload.__error && !seen.has(payload.date) && seen.add(payload.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (snapshots.length < 6) throw new Error(`TWSE credit history is incomplete: ${snapshots.length} trading days`);
  return { snapshots, dates: snapshots.map(snapshot => snapshot.date) };
}

function creditFeatures(history, code, return5 = null, dailyVolumeLots = null) {
  const rows = history.snapshots.map(snapshot => snapshot.rows.get(code) || null);
  const current = rows[0] || {};
  const base = rows[5] || {};
  const diff = field => Number.isFinite(current[field]) && Number.isFinite(base[field]) ? current[field] - base[field] : null;
  const borrowedShortSell5 = sum(rows.slice(0, 5).map(row => row?.borrowedShortSell));
  const financingD5 = diff('financingBalance');
  const borrowedShortD5 = diff('borrowedShortBalance');
  return {
    date: history.dates[0] || null,
    financingBalance: current.financingBalance ?? null,
    financingD5,
    shortBalance: current.shortBalance ?? null,
    shortD5: diff('shortBalance'),
    borrowedShortBalance: current.borrowedShortBalance ?? null,
    borrowedShortD5,
    borrowedShortSell5,
    financingCrowding: Number.isFinite(financingD5) && financingD5 > Math.max(1000, (current.financingBalance || 0) * 0.1) && return5 > 8,
    shortPressure: Number.isFinite(borrowedShortD5) && (
      borrowedShortD5 > Math.max(1000, (current.borrowedShortBalance || 0) * 0.15, (dailyVolumeLots || 0) * 0.05) ||
      borrowedShortSell5 > Math.max(2000, (current.borrowedShortBalance || 0) * 0.25, (dailyVolumeLots || 0) * 0.15)
    )
  };
}

function tpexCreditFeatures(row, fallbackDate) {
  return {
    date: rocDateToIso(row?.Date) || fallbackDate || null,
    financingBalance: number(row?.MarginPurchaseBalance),
    financingD5: null,
    shortBalance: number(row?.ShortSaleBalance),
    shortD5: null,
    borrowedShortBalance: null,
    borrowedShortD5: null,
    borrowedShortSell5: null,
    financingCrowding: false,
    shortPressure: false
  };
}

function tdccFeatures(rows) {
  const byCode = new Map();
  let date = null;
  for (const row of rows || []) {
    const code = String(row['證券代號'] || '').trim();
    if (!/^\d{4}$/.test(code)) continue;
    const level = number(row['持股分級']);
    const ratio = number(row['占集保庫存數比例%']);
    const people = number(row['人數']);
    date = date || yyyymmddToIso(row['﻿資料日期'] || row['資料日期']);
    if (!byCode.has(code)) byCode.set(code, { date: null, largeHolderRatio: 0, retailRatio: 0, shareholderCount: 0 });
    const item = byCode.get(code);
    item.date = date;
    if (level >= 13 && level <= 15) item.largeHolderRatio += ratio || 0;
    if (level >= 1 && level <= 5) item.retailRatio += ratio || 0;
    if (level >= 1 && level <= 15) item.shareholderCount += people || 0;
  }
  for (const item of byCode.values()) {
    item.largeHolderRatio = round(item.largeHolderRatio, 2);
    item.retailRatio = round(item.retailRatio, 2);
  }
  return { date, byCode };
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell); if (row.some(value => value !== '')) rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const headers = rows.shift() || [];
  return rows.map(values => Object.fromEntries(headers.map((header, index) => [header.replace(/^\uFEFF/, ''), values[index] || ''])));
}

function rocMonthKey(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 5) return null;
  return `${Number(digits.slice(0, 3)) + 1911}-${digits.slice(3, 5)}`;
}

async function fetchMacroOverlay(twseDailyRows, securitiesRows = []) {
  const results = await Promise.allSettled([
    fetchText(SOURCES.moeaExportOrders), fetchText(SOURCES.moeaIndustrialProduction),
    fetchJson(SOURCES.cbcExchangeRate), fetchJson(SOURCES.cbcPolicyRate), fetchJson(SOURCES.cbcMoneySupply)
  ]);
  const [exportCsv, productionCsv, fx, rate, money] = results.map((r, i) => r.status === 'fulfilled' ? r.value : i < 2 ? '' : {});
  const exportRows = parseCsv(exportCsv).filter(row => Number.isFinite(number(row['統計值(美元)'])));
  exportRows.sort((a, b) => Number(a['資料期(民國年)']) - Number(b['資料期(民國年)']));
  const exportLatest = exportRows.at(-1);
  const exportPeriod = exportLatest?.['資料期(民國年)'];
  const exportPrevious = exportRows.find(row => String(row['資料期(民國年)']) === String(Number(exportPeriod) - 100));
  const productionRows = parseCsv(productionCsv).filter(row => String(row['行業代碼'] || '').trim() === 'C' && Number.isFinite(number(row['統計值(指數)'])));
  productionRows.sort((a, b) => Number(a['資料期(民國年)']) - Number(b['資料期(民國年)']));
  const productionLatest = productionRows.at(-1);
  const productionPeriod = productionLatest?.['資料期(民國年)'];
  const productionPrevious = productionRows.find(row => String(row['資料期(民國年)']) === String(Number(productionPeriod) - 100));
  const fxRows = [...(fx.data?.dataSets || [])].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const fxLatest = fxRows.at(-1) || [];
  const fxBase = fxRows.at(-21) || [];
  const rateLatest = [...(rate.data?.dataSets || [])].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).at(-1) || [];
  const moneyLatest = [...(money.data?.dataSets || [])].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).at(-1) || [];
  const commonCodes = new Set(securitiesRows.map(row => String(row['公司代號'] || row.Code || '')));
  const commonStocks = (twseDailyRows || []).filter(row => commonCodes.has(String(row.Code || '')));
  const advances = commonStocks.filter(row => number(row.Change) > 0).length;
  const declines = commonStocks.filter(row => number(row.Change) < 0).length;
  const breadth = advances + declines ? advances / (advances + declines) * 100 : null;
  const metrics = {
    exportOrdersPeriod: rocMonthKey(exportPeriod),
    exportOrdersYoy: pctChange(number(exportLatest?.['統計值(美元)']), number(exportPrevious?.['統計值(美元)'])),
    manufacturingPeriod: rocMonthKey(productionPeriod),
    manufacturingYoy: pctChange(number(productionLatest?.['統計值(指數)']), number(productionPrevious?.['統計值(指數)'])),
    m1bPeriod: /^\d{4}M\d{2}$/.test(moneyLatest[0] || '') ? moneyLatest[0].replace('M', '-') : moneyLatest[0] || null,
    m1bYoy: number(moneyLatest[16]),
    usdTwdDate: yyyymmddToIso(fxLatest[0]),
    usdTwd: number(fxLatest[1]),
    usdTwdChange20: pctChange(number(fxLatest[1]), number(fxBase[1])),
    policyRateDate: yyyymmddToIso(rateLatest[0]),
    policyRate: number(rateLatest[1]),
    marketBreadth: breadth,
    advances, declines
  };
  const monthFresh = value => /^\d{4}-\d{2}$/.test(value || '') && freshness(`${value}-01`, TODAY, 100) === 'current';
  const usable = [Number.isFinite(metrics.exportOrdersYoy) && monthFresh(metrics.exportOrdersPeriod),
    Number.isFinite(metrics.manufacturingYoy) && monthFresh(metrics.manufacturingPeriod),
    Number.isFinite(metrics.m1bYoy) && monthFresh(metrics.m1bPeriod), Number.isFinite(metrics.marketBreadth)];
  let signalScore = 0;
  if (usable[0]) { if (metrics.exportOrdersYoy > 5) signalScore += 1; else if (metrics.exportOrdersYoy < -5) signalScore -= 1; }
  if (usable[1]) { if (metrics.manufacturingYoy > 3) signalScore += 1; else if (metrics.manufacturingYoy < -3) signalScore -= 1; }
  if (usable[2]) { if (metrics.m1bYoy > 4) signalScore += 1; else if (metrics.m1bYoy < 0) signalScore -= 1; }
  if (usable[3]) { if (metrics.marketBreadth > 55) signalScore += 1; else if (metrics.marketBreadth < 45) signalScore -= 1; }
  return { status: usable.some(x => !x) ? '環境訊號部分未更新，個股照既有門檻判斷' : signalScore >= 2 ? '環境支持' : signalScore <= -2 ? '環境逆風' : '訊號分歧', signalScore, metrics,
    checkedAt: new Date().toISOString(), availableSignals: usable.filter(Boolean).length,
    sourceStatus: results.map((r, i) => ({ source: ['moeaExportOrders', 'moeaIndustrialProduction', 'cbcExchangeRate', 'cbcPolicyRate', 'cbcMoneySupply'][i], status: r.status === 'fulfilled' ? 'retrieved' : 'unavailable' })),
    fxStatus: freshness(metrics.usdTwdDate, TODAY, 4), note: '缺值不當成零或負向訊號；月資料僅作慢變背景，政策利率日期是生效日。' };
}

function broadSector(industry = '') {
  if (/金融|銀行|保險|證券/.test(industry)) return '金融';
  if (/半導體/.test(industry)) return '半導體';
  if (/電腦|週邊|電子零組件|通信|光電|資訊服務|電子通路|其他電子/.test(industry)) return '電子科技';
  if (/食品|觀光|百貨|居家|運動|貿易|生技|醫療/.test(industry)) return '民生消費';
  if (/航運|汽車|電機|機械|營建|電器電纜/.test(industry)) return '工業';
  if (/塑膠|化學|鋼鐵|橡膠|水泥|玻璃|造紙|油電燃氣/.test(industry)) return '原物料';
  return industry || '其他';
}

function isFinancial(industry = '') {
  return /金融|銀行|保險|證券/.test(industry);
}

function snapshotMap(rows = []) {
  return new Map(rows.map(row => [String(row[0]), { lots: number(row[1]) || 0, weight: number(row[2]) || 0 }]));
}

function changeFromSeries(series, days) {
  if (!Array.isArray(series) || series.length <= days) return null;
  return (number(series.at(-1)) || 0) - (number(series.at(-1 - days)) || 0);
}

function stockEtfFeatures(stock, detail, activeSet, activeSignalSet, activeCoverage, laggingSet) {
  const dates = detail?.snap_dates || [];
  const latestDate = dates[0];
  const current = snapshotMap(detail?.snaps?.[latestDate] || []);
  const snapshots = {};
  for (const days of [1, 3, 5, 10, 20]) {
    const date = dates[Math.min(days, Math.max(0, dates.length - 1))];
    snapshots[days] = snapshotMap(detail?.snaps?.[date] || []);
  }
  const activeLots = map => sum([...map.entries()].filter(([code]) => activeSignalSet.has(code)).map(([, row]) => row.lots));
  const currentActiveLots = activeLots(current);
  const activeChanges = {};
  const activeBreadth = {};
  for (const days of [1, 3, 5, 10, 20]) {
    const base = snapshots[days];
    activeChanges[days] = currentActiveLots - activeLots(base);
    let buyers = 0;
    let sellers = 0;
    for (const code of new Set([...current.keys(), ...base.keys()])) {
      if (!activeSignalSet.has(code)) continue;
      const delta = (current.get(code)?.lots || 0) - (base.get(code)?.lots || 0);
      if (delta > 0) buyers += 1;
      if (delta < 0) sellers += 1;
    }
    activeBreadth[days] = { buyers, sellers };
  }
  const totalLots = number(stock.tot_lots) || sum([...current.values()].map(row => row.lots));
  const totalChanges = Object.fromEntries([1, 3, 5, 10, 20].map(days => [days, changeFromSeries(stock.series, days)]));
  const holderLots = (stock.holders || []).map(holder => number(holder.lots) || 0).sort((a, b) => b - a);
  const laggingHolders = (stock.holders || []).filter(holder => laggingSet.has(holder.etf));
  const laggingLots = sum(laggingHolders.map(holder => number(holder.lots) || 0));
  const flowPct = {};
  const activePct = {};
  for (const days of [1, 3, 5, 10, 20]) {
    const baseLots = totalLots - (totalChanges[days] || 0);
    flowPct[days] = baseLots > 0 ? totalChanges[days] / baseLots * 100 : null;
    const baseActive = currentActiveLots - activeChanges[days];
    activePct[days] = baseActive > 0 ? activeChanges[days] / baseActive * 100 : (activeChanges[days] > 0 ? 100 : 0);
  }
  const topHolders = (stock.holders || []).slice(0, 5).map(holder => ({
    code: holder.etf,
    name: holder.etfname,
    lots: number(holder.lots) || 0,
    weight: number(holder.weight),
    d1: number(holder.d1),
    active: activeSet.has(holder.etf),
    activeSignalEligible: activeSignalSet.has(holder.etf),
    lagging: laggingSet.has(holder.etf)
  }));
  return {
    totalLots,
    etfCount: number(stock.etf_count) || current.size,
    totalChanges,
    flowPct,
    activeLots: currentActiveLots,
    activeChanges,
    activePct,
    activeBreadth,
    activeCoverage,
    passiveChanges: Object.fromEntries([1, 3, 5, 10, 20].map(days => [days, (totalChanges[days] || 0) - activeChanges[days]])),
    top1Concentration: totalLots > 0 ? (holderLots[0] || 0) / totalLots * 100 : null,
    top3Concentration: totalLots > 0 ? sum(holderLots.slice(0, 3)) / totalLots * 100 : null,
    laggingExposure: totalLots > 0 ? laggingLots / totalLots * 100 : 0,
    laggingHolderCount: laggingHolders.length,
    topHolders
  };
}

function createLookup(rows, codeKeys) {
  const lookup = new Map();
  for (const row of rows || []) {
    const code = codeKeys.map(key => row[key]).find(Boolean);
    if (code) lookup.set(String(code).trim(), row);
  }
  return lookup;
}

function financialPeriodFromRow(row) {
  const year = row?.['年度'] ?? row?.Year;
  const quarter = row?.['季別'] ?? row?.Quarter;
  if (!year || !quarter) return null;
  const numericYear = Number(year);
  const westernYear = numericYear < 1911 ? numericYear + 1911 : numericYear;
  return `${westernYear}Q${Number(quarter)}`;
}

function financialPeriodOrdinal(period) {
  const match = /^(\d{4})Q([1-4])$/.exec(String(period || ''));
  return match ? Number(match[1]) * 4 + Number(match[2]) : null;
}

function loadPriorFinancialSnapshots(currentPeriod) {
  const currentOrdinal = financialPeriodOrdinal(currentPeriod);
  const snapshots = new Map();
  if (!Number.isFinite(currentOrdinal) || !fs.existsSync(OUT_DIR)) return snapshots;
  const files = fs.readdirSync(OUT_DIR)
    .filter(name => /^full-professional-screen-\d{8}\.json$/.test(name))
    .sort()
    .reverse();
  for (const name of files) {
    try {
      const report = JSON.parse(fs.readFileSync(path.join(OUT_DIR, name), 'utf8'));
      for (const row of report.ranking || []) {
        const fundamentals = row.fundamentals || {};
        const period = fundamentals.financialPeriod;
        const ordinal = financialPeriodOrdinal(period);
        if (!Number.isFinite(ordinal) || ordinal > currentOrdinal || currentOrdinal - ordinal > 1) continue;
        const values = {
          operatingMargin: number(fundamentals.operatingMargin),
          grossMargin: number(fundamentals.grossMargin),
          netMargin: number(fundamentals.netMargin),
          nonOperatingContributionPct: number(fundamentals.nonOperatingContributionPct),
          eps: number(fundamentals.eps),
          debtRatio: number(fundamentals.debtRatio),
          currentRatio: number(fundamentals.currentRatio)
        };
        if (!Object.values(values).some(Number.isFinite)) continue;
        const existing = snapshots.get(String(row.code));
        if (!existing || ordinal > existing.ordinal) {
          snapshots.set(String(row.code), {
            ...values,
            period,
            ordinal,
            sourceFile: name,
            sourceGeneratedAt: report.meta?.generatedAt || null
          });
        }
      }
    } catch (_) {
      // A malformed historical derivative is ignored; current official data remains authoritative.
    }
  }
  return snapshots;
}

function flowLabel(record) {
  const f = record.etf;
  if (f.flowPct[5] > 0 && f.flowPct[10] > 0 && f.activeChanges[5] >= 0) return '5/10日延續加碼';
  if (f.flowPct[20] > 0 && f.flowPct[5] < 0) return '20日仍正、5日已轉減';
  if (f.flowPct[5] < 0 && f.flowPct[10] < 0) return '短中期同步減碼';
  return '籌碼分歧';
}

function idealRsiScore(value) {
  if (!Number.isFinite(value)) return 0;
  if (value >= 48 && value <= 66) return 1;
  if (value >= 42 && value < 48) return 0.75;
  if (value > 66 && value <= 72) return 0.65;
  if (value >= 35 && value < 42) return 0.45;
  if (value > 72 && value <= 78) return 0.25;
  return 0.1;
}

function inRangeScore(value, idealLow, idealHigh, outerLow, outerHigh) {
  if (!Number.isFinite(value)) return 0;
  if (value >= idealLow && value <= idealHigh) return 1;
  if (value < outerLow || value > outerHigh) return 0;
  if (value < idealLow) return (value - outerLow) / (idealLow - outerLow);
  return (outerHigh - value) / (outerHigh - idealHigh);
}

function kdTimingScore(technical) {
  if (!technical || !Number.isFinite(technical.kdK) || !Number.isFinite(technical.kdD)) return 0;
  const { kdK: k, kdD: d } = technical;
  const trendConfirmed = technical.close >= technical.ema20 && technical.ma20Slope5 > 0;
  if (technical.kdDeathCrossRecent && Math.max(k, d) >= 80) return 0.05;
  if (technical.kdGoldenCrossRecent && k >= 20 && k <= 70 && trendConfirmed) return 1;
  if (k > d && technical.kdDDelta > 0 && k <= 80 && trendConfirmed) return 0.78;
  if (k > 80 && k > d && trendConfirmed) return 0.5;
  if (k < 20 && !technical.kdGoldenCrossRecent) return 0.2;
  if (technical.kdGoldenCrossRecent && k < 20) return 0.55;
  return 0.45;
}

function scoreRecords(records) {
  const fields = ['revenueYoy', 'revenueYtdYoy', 'operatingMargin', 'grossMargin', 'netMargin', 'debtRatio', 'currentRatio', 'pe', 'pb', 'yield',
    'etfFlow5', 'etfFlow10', 'etfFlow20', 'activeFlow5', 'foreignNetValue5',
    'trustValue5', 'trustValue10', 'dealerValue5',
    'foreignHoldingD5Value', 'foreignHoldingD10Value', 'dailyValue'];
  const bySector = new Map();
  for (const record of records) {
    if (!bySector.has(record.sector)) bySector.set(record.sector, []);
    bySector.get(record.sector).push(record);
  }
  const globalValues = Object.fromEntries(fields.map(field => [field, records.map(record => record.metrics[field]).filter(Number.isFinite)]));
  const sectorValues = new Map();
  for (const [sector, rows] of bySector) {
    sectorValues.set(sector, Object.fromEntries(fields.map(field => [field, rows.map(row => row.metrics[field]).filter(Number.isFinite)])));
  }
  const p = (record, field, higher = true, sector = false) => {
    if (!Number.isFinite(record.metrics[field])) return 0;
    return percentile(sector ? sectorValues.get(record.sector)[field] : globalValues[field], record.metrics[field], higher);
  };

  for (const record of records) {
    const m = record.metrics;
    const t = record.technical;
    const analysisPrice = record.live?.analysisPrice ?? t?.close;
    const financial = isFinancial(record.industry);
    const growthConsistency = Number.isFinite(m.revenueYoy) && Number.isFinite(m.revenueYtdYoy)
      ? (m.revenueYoy > 0 && m.revenueYtdYoy > 0 ? 1 : (m.revenueYoy > 0 || m.revenueYtdYoy > 0 ? 0.55 : 0.1)) : 0;
    let operatingQuality = Number.isFinite(m.operatingMargin)
      ? (0.4 * p(record, 'operatingMargin', true, true) + 0.3 * p(record, 'grossMargin', true, true) + 0.3 * p(record, 'netMargin', true, true))
      : (financial && Number.isFinite(m.eps) ? (m.eps > 0 ? 0.65 : 0.2) : 0);
    if (!financial && Number.isFinite(m.nonOperatingContributionPct) && m.nonOperatingContributionPct > 50) operatingQuality *= 0.8;
    const balanceQuality = financial
      ? (Number.isFinite(m.eps) ? (m.eps > 0 ? 0.6 : 0.2) : 0)
      : 0.62 * p(record, 'debtRatio', false, true) + 0.38 * p(record, 'currentRatio', true, true);
    const profitabilityContinuity = Number.isFinite(m.eps) ? (m.eps > 0 ? 1 : 0.05) : 0;
    const earningsTrendUnit = (
      0.38 * p(record, 'revenueYoy', true, true) +
      0.38 * p(record, 'revenueYtdYoy', true, true) +
      0.24 * growthConsistency
    );
    const businessQualityUnit = 0.72 * operatingQuality + 0.28 * profitabilityContinuity;
    const valuationUnit = (
      0.47 * p(record, 'pe', false, true) +
      0.27 * p(record, 'pb', false, true) +
      0.26 * p(record, 'yield', true, true)
    );
    const acceleration = Number.isFinite(m.etfFlow5) && Number.isFinite(m.etfFlow10)
      ? clamp(0.5 + (m.etfFlow5 - m.etfFlow10 / 2) / 8, 0, 1) : 0;
    const activeBreadth = record.etf.activeBreadth[5];
    const breadthScore = activeBreadth.buyers + activeBreadth.sellers > 0
      ? activeBreadth.buyers / (activeBreadth.buyers + activeBreadth.sellers) : 0;
    const trustConsistency = Number.isFinite(m.trustConsistency10) ? m.trustConsistency10 : 0.5;
    const ownershipUnit = (
      0.14 * p(record, 'etfFlow5', true) +
      0.10 * p(record, 'etfFlow10', true) +
      0.06 * p(record, 'etfFlow20', true) +
      0.04 * acceleration +
      0.10 * p(record, 'activeFlow5', true) +
      0.06 * breadthScore +
      0.08 * p(record, 'foreignNetValue5', true) +
      0.10 * p(record, 'foreignHoldingD5Value', true) +
      0.08 * p(record, 'foreignHoldingD10Value', true) +
      0.10 * p(record, 'trustValue5', true) +
      0.05 * p(record, 'trustValue10', true) +
      0.04 * trustConsistency +
      0.05 * p(record, 'dealerValue5', true)
    );
    const shortOwnershipUnit = (
      0.18 * p(record, 'etfFlow5', true) +
      0.12 * p(record, 'etfFlow10', true) +
      0.12 * p(record, 'activeFlow5', true) +
      0.08 * breadthScore +
      0.14 * p(record, 'foreignNetValue5', true) +
      0.14 * p(record, 'foreignHoldingD5Value', true) +
      0.12 * p(record, 'trustValue5', true) +
      0.06 * trustConsistency +
      0.04 * p(record, 'dealerValue5', true)
    );
    const trendScore = t ? (
      (analysisPrice > t.ema60 ? 0.3 : 0) +
      (analysisPrice > t.ema20 ? 0.2 : 0) +
      (t.ema5 > t.ema20 ? 0.15 : 0) +
      (t.ma20Slope5 > 0 ? 0.2 : 0) +
      (t.ema60Slope > 0 ? 0.15 : 0)
    ) : 0.35;
    const macdScore = t && Number.isFinite(t.macdHistogramDelta)
      ? clamp(0.5 + t.macdHistogramDelta / Math.max(Math.abs(t.close) * 0.002, 0.01), 0, 1) : 0;
    const extensionScore = t ? inRangeScore(pctChange(analysisPrice, t.ema20), -2, 5, -10, 13) : 0.35;
    const technicalUnit = t ? (
      0.40 * trendScore +
      0.20 * idealRsiScore(t?.rsi14) +
      (2 / 15) * macdScore +
      0.10 * kdTimingScore(t) +
      (1 / 6) * extensionScore
    ) : 0;

    const supportiveBuyback = record.events.buyback && /維護公司信用|股東權益/.test(record.events.buyback.why || '');
    const eventCatalystUnit = supportiveBuyback ? 0.9 : (record.events.buyback ? 0.42 : (record.events.disposal ? 0.15 : 0.5));

    const volatilityScore = t ? inRangeScore(t.dailyVolatility20, 0, 2.5, 0, 7) : 0;
    const concentrationScore = Number.isFinite(record.etf.top1Concentration)
      ? clamp(1 - Math.max(0, record.etf.top1Concentration - 35) / 65, 0, 1) : 0;
    const riskLiquidityUnit = (
      0.45 * p(record, 'dailyValue', true) +
      0.35 * volatilityScore +
      0.20 * concentrationScore
    );
    const mediumEventRiskUnit = (
      0.45 * eventCatalystUnit +
      0.30 * p(record, 'dailyValue', true) +
      0.25 * volatilityScore
    );
    const fundamentalGuardrailUnit = 0.65 * earningsTrendUnit + 0.35 * businessQualityUnit;

    const shortComponents = {
      technicalTiming: round(30 * technicalUnit, 1),
      ownershipFlow: round(25 * shortOwnershipUnit, 1),
      eventCatalyst: round(15 * eventCatalystUnit, 1),
      riskLiquidity: round(15 * riskLiquidityUnit, 1),
      fundamentalGuardrail: round(15 * fundamentalGuardrailUnit, 1)
    };
    const mediumComponents = {
      earningsTrend: round(25 * earningsTrendUnit, 1),
      businessQuality: round(20 * businessQualityUnit, 1),
      technical: round(20 * technicalUnit, 1),
      valuation: round(15 * valuationUnit, 1),
      ownership: round(10 * ownershipUnit, 1),
      eventRisk: round(10 * mediumEventRiskUnit, 1)
    };
    const longComponents = {
      businessQuality: round(25 * businessQualityUnit, 1),
      financialResilience: round(20 * balanceQuality, 1),
      growthDurability: round(15 * earningsTrendUnit, 1),
      valuation: round(25 * valuationUnit, 1),
      capitalAllocation: null
    };
    const longAvailablePoints = sum(Object.values(longComponents));
    const operatingCoverage = financial
      ? (Number.isFinite(m.eps) ? 1 : 0)
      : 0.4 * Number(Number.isFinite(m.operatingMargin)) + 0.3 * Number(Number.isFinite(m.grossMargin)) + 0.3 * Number(Number.isFinite(m.netMargin));
    const businessCoverage = 0.72 * operatingCoverage + 0.28 * Number(Number.isFinite(m.eps));
    const resilienceCoverage = financial
      ? 0.5 * Number(Number.isFinite(m.eps))
      : 0.62 * Number(Number.isFinite(m.debtRatio)) + 0.38 * Number(Number.isFinite(m.currentRatio));
    const growthCoverage = 0.38 * Number(Number.isFinite(m.revenueYoy)) + 0.38 * Number(Number.isFinite(m.revenueYtdYoy)) + 0.24 * Number(Number.isFinite(m.revenueYoy) && Number.isFinite(m.revenueYtdYoy));
    const valuationCoverage = 0.47 * Number(Number.isFinite(m.pe)) + 0.27 * Number(Number.isFinite(m.pb)) + 0.26 * Number(Number.isFinite(m.yield));
    const longDataCoverage = round((25 * businessCoverage + 20 * resilienceCoverage + 15 * growthCoverage + 25 * valuationCoverage) / HORIZON_MODELS.long.scoredWeight * 100, 0);
    const missingCore = [];
    if (!Number.isFinite(m.revenueYoy) || !Number.isFinite(m.revenueYtdYoy)) missingCore.push('月營收趨勢');
    if (!record.financialPeriod || !Number.isFinite(m.eps) || (!financial && !Number.isFinite(m.operatingMargin))) missingCore.push('季報獲利品質');
    if (!financial && (!Number.isFinite(m.debtRatio) || !Number.isFinite(m.currentRatio))) missingCore.push('資產負債資料');
    if (![m.pe, m.pb, m.yield].some(Number.isFinite)) missingCore.push('估值資料');
    if (!t) missingCore.push('技術資料');
    if (!record.foreignHolding?.trendReliable) missingCore.push('外資持股趨勢');
    const fallbackFinancialNote = record.financialPeriod === record.financialCurrentPeriod
      ? `本次官方端點未回傳個股季報，沿用 ${record.financialPeriod} 已驗證官方快照`
      : `季報沿用 ${record.financialPeriod} 已驗證官方快照；官方最新申報季為 ${record.financialCurrentPeriod}，等待公司完成申報`;
    const staleCore = record.financialSourceMode === 'prior_verified_official_snapshot' ? [fallbackFinancialNote] : [];
    const comparisonLimits = [];
    if (!record.foreignHolding?.trendReliable) {
      comparisonLimits.push('外資持股只有當日快照、缺少5／10日趨勢；此項不給分，也不能解讀為轉弱，跨市場籌碼比較受限');
    }
    const freshnessLimits = [];
    const hasLaggingEtfExposure = record.etf.laggingExposure > 0;
    if (hasLaggingEtfExposure) {
      freshnessLimits.push(`ETF持股中約 ${fmt(record.etf.laggingExposure, 1)}% 來自資料日期非當日的ETF；持股母體仍保留避免漏股，ETF流向不可視為全體ETF同日完整訊號`);
    }
    const healthStatus = record.confidence >= 85 && missingCore.length === 0 && staleCore.length === 0 && !hasLaggingEtfExposure
      ? '完整'
      : record.confidence >= 70 ? '可用' : record.confidence >= DATA_HEALTH_HARD_GATE ? '最低門檻' : '需補強，暫不列入A級新部位';
    record.horizonScores = {
      short: {
        label: HORIZON_MODELS.short.label,
        score: round(sum(Object.values(shortComponents)), 1),
        components: shortComponents
      },
      medium: {
        label: HORIZON_MODELS.medium.label,
        score: round(sum(Object.values(mediumComponents)), 1),
        primary: true,
        components: mediumComponents
      },
      long: {
        label: HORIZON_MODELS.long.label,
        score: round(longAvailablePoints / HORIZON_MODELS.long.scoredWeight * 100, 1),
        preliminary: true,
        methodCoverage: HORIZON_MODELS.long.scoredWeight,
        dataCoverage: longDataCoverage,
        missingWeight: HORIZON_MODELS.long.missingWeight,
        availablePoints: round(longAvailablePoints, 1),
        components: longComponents
      }
    };
    record.dataHealth = {
      score: round(record.confidence, 1),
      status: healthStatus,
      eligible: record.confidence >= DATA_HEALTH_HARD_GATE,
      hardGate: DATA_HEALTH_HARD_GATE,
      affectsScore: false,
      freshnessPenalty: record.financialFreshnessPenalty || 0,
      financialPeriod: record.financialPeriod || null,
      financialSourceMode: record.financialSourceMode || 'unavailable',
      missingCore,
      staleCore,
      comparisonStatus: comparisonLimits.length ? '部分可比' : '可比',
      comparisonLimits,
      freshnessLimits,
      note: '只判斷資料可用性，不加減投資分數；缺少個別計分證據時該證據不給分，低於門檻不得進入A級。'
    };
    record.components = mediumComponents;
    record.primaryScore = record.horizonScores.medium.score;
    record.rawScore = record.primaryScore;
    record.adjustedScore = record.primaryScore;
    record.flowState = flowLabel(record);
    classifyRecord(record);
  }
}

function classifyRecord(record) {
  const m = record.metrics;
  const t = record.technical;
  const reasons = [];
  let action = '觀察';
  let bucket = 'C';
  const activeEtfDataComplete = Boolean(record.etf.activeCoverage?.complete);
  if (!activeEtfDataComplete) {
    reasons.push(`主動ETF當日持股未完整（${record.etf.activeCoverage.updated}/${record.etf.activeCoverage.total}）`);
  }
  if (!record.dataHealth?.eligible) reasons.push('資料健康度低於65%門檻');
  if (!Number.isFinite(m.dailyValue) || m.dailyValue < 50_000_000) reasons.push('單日成交金額低於5,000萬元');
  if (record.events.disposal) reasons.push('處置或交易限制風險');
  if (Number.isFinite(m.revenueYoy) && Number.isFinite(m.revenueYtdYoy) && m.revenueYoy < -10 && m.revenueYtdYoy < 0) reasons.push('營收動能同步衰退');
  if (Number.isFinite(m.revenueYoy) && Number.isFinite(m.revenueYtdYoy) && m.revenueYoy < 10 && m.revenueYtdYoy <= 0) reasons.push('累計營收負成長且當月改善不足');
  if (t && t.close < t.ema60 && t.ma20Slope5 <= 0) reasons.push('中期趨勢仍向下');
  if (record.etf.flowPct[5] < 0 && record.etf.flowPct[10] < 0) reasons.push('ETF短中期同步減碼');
  if (record.etf.flowPct[20] > 0 && record.etf.flowPct[5] < 0) reasons.push('20日累積後5日轉為調節');
  if (record.etf.totalChanges[1] < 0 && record.etf.totalChanges[3] < 0) reasons.push('ETF 1/3日已轉為減碼');
  if (record.etf.activeChanges[5] < 0 && record.etf.activeBreadth[5].sellers >= record.etf.activeBreadth[5].buyers) reasons.push('主動ETF 5日轉為減碼');
  const trustSellMaterial = m.trust5 < 0 && m.trust10 < 0 && m.trustNegativeDays5 >= 3 && m.trustValue5 <= -10_000_000;
  const trustRecentReversal = m.trust20 > 0 && m.trust5 < 0 && m.trustNegativeDays5 >= 3 && m.trustValue5 <= -10_000_000;
  if (trustSellMaterial) reasons.push('投信5/10日持續且具金額意義的賣超');
  else if (trustRecentReversal) reasons.push('投信20日買超後近5日轉賣');
  const foreign = record.foreignHolding;
  const foreignHoldingDown = foreign?.trendReliable && foreign.d5Lots < 0 && foreign.d10Lots < 0;
  if (foreignHoldingDown && m.foreignNet5 < 0) reasons.push('外資持股5/10日下降，且外資5日賣超');
  else if (foreignHoldingDown && record.etf.flowPct[5] > 0) reasons.push('ETF加碼，但外資持股5/10日同步下降');
  if (!foreign?.trendReliable) reasons.push('外資持股尚未完成5／10日可比核對或期間有非市場異動；此項不給分，不解讀為轉弱');
  if (t && t.ma20Slope5 <= 0) reasons.push('20日趨勢尚未上彎');
  const analysisPrice = record.live?.analysisPrice ?? t?.close;
  if (t && Number.isFinite(analysisPrice) && analysisPrice < t.ema20) reasons.push('當下除權息調整價未守20日EMA');
  const currentDistance = t && Number.isFinite(analysisPrice) ? pctChange(analysisPrice, t.ema20) : t?.distanceEma20;
  const liveChangeFromClose = t && Number.isFinite(analysisPrice) ? pctChange(analysisPrice, t.close) : null;
  if (t) t.currentDistanceEma20 = currentDistance;
  if (t && (t.rsi14 > 76 || currentDistance > 12 || t.return5 > 20)) reasons.push('短線過熱或乖離過大');
  if (t && !Number.isFinite(t.kdK)) reasons.push('KD高低收尚未完成核對；此項不給分，不用收盤價替代');
  if (t && t.kdDeathCrossRecent && Math.max(t.kdK, t.kdD) >= 80) reasons.push('KD高檔死亡交叉，等待動能確認');
  if (t && t.dailyVolatility20 > 4.5 && t.return5 > 10) reasons.push('高波動且5日漲幅過大');
  if (t && liveChangeFromClose < -5 && t.return5 > 10) reasons.push('強勢上漲後盤中急跌反轉');
  if (record.events.daysToExDividend > 0 && record.events.daysToExDividend <= 2) reasons.push('2日內除權息，等待價格重置');
  const signalRobust = (
    record.etf.activeBreadth[5].buyers >= 2 && m.activeEtfD5Value >= 30_000_000
  ) || (
    record.etf.etfCount >= 10 && m.etfD5Value >= 80_000_000 && record.etf.activeChanges[5] >= 0
  );
  record.signalRobust = signalRobust;
  if (record.adjustedScore >= 67 && record.etf.flowPct[5] > 0 && record.etf.flowPct[10] >= 0 && !signalRobust) reasons.push('ETF加碼金額或跨基金共識尚未同時成立');
  if (Number.isFinite(m.pe) && m.pe > 80 && Number.isFinite(m.revenueYoy) && m.revenueYoy < 25) reasons.push('估值高，現有成長幅度尚未支撐目前估值');

  const hardReject = reasons.some(reason => /資料健康度|成交金額|處置|營收動能/.test(reason));
  const trendReject = reasons.some(reason => /趨勢仍向下|同步減碼/.test(reason));
  const timingReject = reasons.some(reason => /改善不足|調節|1\/3日|主動ETF|投信|外資持股|尚未上彎|未守20日|過熱|KD|高波動|急跌反轉|除權息|共識不足|估值高/.test(reason));
  if (record.credit?.financingCrowding) reasons.push('融資增幅與短線漲幅同步偏高');
  if (record.credit?.shortPressure) reasons.push('借券賣出與借券賣出餘額壓力升高');
  if (record.officialMaterialRisk) reasons.push('官方重大訊息出現高風險關鍵字，須查原文');
  if (Number.isFinite(m.nonOperatingContributionPct) && m.nonOperatingContributionPct > 50) reasons.push('單季稅前獲利對營業外貢獻依賴偏高');
  const overlayTimingReject = reasons.some(reason => /融資增幅|借券賣出|官方重大訊息|營業外貢獻/.test(reason));
  const foreignAligned = foreign?.trendReliable && foreign.d5Lots >= 0 && foreign.d10Lots >= 0 && m.foreignNet5 >= 0;
  const trustAligned = !trustSellMaterial && !trustRecentReversal;
  if (hardReject) {
    action = '排除';
    bucket = 'D';
  } else if (trendReject) {
    action = '等待轉強';
    bucket = 'C';
  } else if (timingReject || overlayTimingReject) {
    action = '等回測或確認';
    bucket = 'B';
  } else if (activeEtfDataComplete && record.adjustedScore >= 67 && analysisPrice >= t?.ema20 && t?.ma20Slope5 > 0 && t?.ema60Slope >= 0 && record.etf.flowPct[5] > 0 && record.etf.flowPct[10] >= 0 && record.etf.activeChanges[5] >= 0 && foreignAligned && trustAligned) {
    action = '可分批布局';
    bucket = 'A';
  } else if (record.adjustedScore >= 60) {
    action = '列入觀察';
    bucket = 'B';
  }
  record.action = action;
  record.bucket = bucket;
  record.rejectionReasons = reasons;
  Object.assign(record, positionDecision(record));
}

function positionDecision(record) {
  const m = record.metrics;
  const t = record.technical;
  const price = record.live?.analysisPrice ?? t?.close;
  const foreign = record.foreignHolding;
  const technicalBreak = Boolean(t && Number.isFinite(price) && price < t.ema60 && t.ma20Slope5 <= 0);
  const etfBreak = record.etf.flowPct[5] < 0 && record.etf.flowPct[10] < 0;
  const foreignBreak = Boolean(foreign?.trendReliable && foreign.d5Lots < 0 && foreign.d10Lots < 0 && m.foreignNet5 < 0);
  const trustBreak = m.trust5 < 0 && m.trust10 < 0 && m.trustNegativeDays5 >= 3 && m.trustValue5 <= -10_000_000;
  const kdRisk = Boolean(t?.kdDeathCrossRecent && Math.max(t.kdK, t.kdD) >= 80);
  const fundamentalBreak = Number.isFinite(m.revenueYoy) && Number.isFinite(m.revenueYtdYoy) && m.revenueYoy < -10 && m.revenueYtdYoy < 0;
  const eventBreak = Boolean(record.events.disposal);
  const sellSignals = [];
  if (technicalBreak) sellSignals.push('價格跌破60日EMA且20日趨勢向下');
  if (etfBreak) sellSignals.push('ETF 5/10日同步減碼');
  if (foreignBreak) sellSignals.push('外資持股5/10日下降且外資5日賣超');
  if (trustBreak) sellSignals.push('投信5/10日持續且具金額意義地賣超');
  if (kdRisk) sellSignals.push('KD高檔死亡交叉（僅屬時機警示）');
  if (fundamentalBreak) sellSignals.push('單月與累計營收同步明顯衰退');
  if (eventBreak) sellSignals.push('處置或交易限制事件');

  const entryAction = record.bucket === 'A' ? '可開始承接'
    : record.bucket === 'B' ? '等待確認'
      : record.bucket === 'C' ? '暫不承接' : '不建立部位';
  const recoveryPrice = t ? Math.max(t.ema20, t.ema60) : null;
  const defensePrice = t?.ema60 ?? null;
  const priceAboveTrend = Boolean(t && Number.isFinite(price) && price >= t.ema20 && price >= t.ema60 && t.ma20Slope5 > 0);
  const strongPriceConfirmation = Boolean(
    priceAboveTrend &&
    !record.officialMaterialRisk &&
    (record.live?.isLimitUp === true || (Number.isFinite(record.live?.changePct) && record.live.changePct >= 7) || (Number.isFinite(t?.return5) && t.return5 >= 10))
  );
  const flowCaution = [etfBreak ? 'ETF' : null, foreignBreak ? '外資' : null, trustBreak ? '投信' : null].filter(Boolean);
  const positionReasons = strongPriceConfirmation
    ? [record.live?.isLimitUp ? '今日漲停／趨勢站穩' : '價格強勢站上20／60日EMA', flowCaution.length ? `${flowCaution.join('／')}偏弱，先觀察` : '法人未同步轉弱']
    : sellSignals.slice(0, 3);

  const quoteIsClose = String(record.live?.time || '') >= '13:30:00';
  let decisionMode = 'standard';
  let holdingAction = '正常持有';
  let holdingState = 'hold';
  let todayAction = '今天不下單';
  let nextCheck = '每個交易日收盤後，檢查趨勢與法人籌碼';
  let holdingPlan = '已有部位不因排名變動直接賣出；持續檢查基本面、法人籌碼與趨勢。';
  if (eventBreak || fundamentalBreak) {
    decisionMode = 'risk';
    holdingAction = '優先降低風險';
    holdingState = 'exit';
    todayAction = '依風險與流動性分批降低部位';
    nextCheck = '風險解除且基本面與趨勢重新確認後';
    holdingPlan = `已有部位應優先降低曝險；目前觸發「${sellSignals[0]}」。待事件解除或基本面重新確認後再評估。`;
  } else if (strongPriceConfirmation && record.bucket !== 'D') {
    decisionMode = 'strong';
    holdingAction = '正常持有';
    holdingState = 'hold';
    todayAction = record.live?.isLimitUp ? '漲停先續抱；不追價' : '強勢續抱；不追高';
    nextCheck = quoteIsClose ? '下一交易日收盤，確認是否守住20日EMA' : '今日收盤確認是否守住20日EMA';
    holdingPlan = `價格仍在20／60日EMA之上${record.live?.isLimitUp ? '且今日漲停' : '且短線強勢'}；${flowCaution.length ? `${flowCaution.join('／')}偏弱先觀察，不因分歧減碼` : '法人未同步轉弱'}。若收盤跌破20日EMA約 ${fmt(t?.ema20, 2)} 且法人續弱，再轉為保護持有。`;
  } else if (technicalBreak && (etfBreak || foreignBreak || trustBreak)) {
    decisionMode = 'trim';
    holdingAction = '降低部位';
    holdingState = 'trim';
    todayAction = '停止加碼；反彈未站回恢復區時分批減碼';
    nextCheck = '每個交易日收盤後，確認是否站回恢復區';
    holdingPlan = `已有部位先停止加碼。反彈若仍未站回 ${fmt(recoveryPrice, 2)}，分批降低部位；只有站回且ETF／外資賣壓收斂後才重新評估。`;
  } else if (sellSignals.length > 0 || record.bucket === 'C' || record.bucket === 'D') {
    decisionMode = 'protect';
    holdingAction = '保護持有';
    holdingState = 'protect';
    todayAction = '今天不新增部位；未完成確認前不機械式賣出';
    nextCheck = quoteIsClose ? '下一交易日收盤，確認是否收復防守區' : '今天收盤後；若跌破，再看下一交易日是否收復';
    holdingPlan = `已有部位暫停加碼；若收盤跌破60日EMA約 ${fmt(defensePrice, 2)}，且下一交易日仍未收復，先減碼三分之一；若ETF或外資繼續轉弱，再分批降低部位。`;
  } else if (record.bucket === 'A') {
    decisionMode = 'add';
    holdingAction = '符合加碼條件';
    holdingState = 'add';
    todayAction = '只在回測承接區且法人未轉弱時分2–3批';
    nextCheck = '回測時與每個交易日收盤後';
    holdingPlan = `已有部位可續抱；回測20日EMA約 ${fmt(t?.ema20, 2)} 且ETF、外資與投信未轉弱時，才考慮下一批。`;
  } else {
    holdingPlan = `已有部位可續抱觀察，但暫不追價；若收盤跌破60日EMA約 ${fmt(defensePrice, 2)} 且法人籌碼轉弱，先減碼三分之一。`;
  }

  return {
    entryAction,
    decisionMode,
    holdingAction,
    holdingState,
    todayAction,
    nextCheck,
    holdingPlan,
    holdingSignals: sellSignals,
    positionReasons: positionReasons.length ? positionReasons : ['未觸發明確減碼訊號'],
    defensePrice: round(defensePrice, 2),
    recoveryPrice: round(recoveryPrice, 2),
    defenseZone: triggerPriceZone(defensePrice),
    recoveryZone: triggerPriceZone(recoveryPrice),
    addZone: triggerPriceZone(t?.ema20)
  };
}

function eventFeatures(events, code, asOfIso) {
  const asOf = new Date(`${asOfIso}T00:00:00+08:00`);
  const futureLimit = new Date(asOf.getTime() + 30 * 86400000);
  const xd = (events.xd || []).filter(row => row.c === code).sort((a, b) => String(a.d).localeCompare(String(b.d)));
  const nextXd = xd.find(row => {
    const date = new Date(`${String(row.d).replace(/\//g, '-')}T00:00:00+08:00`);
    return date >= asOf && date <= futureLimit;
  });
  const nextXdDate = nextXd ? new Date(`${String(nextXd.d).replace(/\//g, '-')}T00:00:00+08:00`) : null;
  const disposal = (events.dispose || []).find(row => row.c === code && new Date(`${String(row.t || row.f).replace(/\//g, '-')}T00:00:00+08:00`) >= asOf);
  const buyback = (events.buyback || []).find(row => row.c === code && row.st === '進行中');
  return {
    exDividendSoon: Boolean(nextXd),
    nextExDividend: nextXd || null,
    daysToExDividend: nextXdDate ? Math.round((nextXdDate - asOf) / 86400000) : null,
    todayCashDividend: String(nextXd?.d || '').replace(/\//g, '-') === TODAY ? number(nextXd.cash) || 0 : 0,
    disposal: disposal || null,
    buyback: buyback || null
  };
}

function currentQuotePrice(row) {
  const direct = number(row?.z) ?? number(row?.pz);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const asks = String(row?.a || '').split('_').map(number).filter(value => Number.isFinite(value) && value > 0);
  const bids = String(row?.b || '').split('_').map(number).filter(value => Number.isFinite(value) && value > 0);
  if (asks.length && bids.length) return (asks[0] + bids[0]) / 2;
  return asks[0] ?? bids[0] ?? null;
}

async function fetchMisQuotes(records) {
  const requests = [];
  for (let i = 0; i < records.length; i += 70) {
    const chunk = records.slice(i, i + 70);
    const exCh = chunk.map(record => `${record.market === 'TPEX' ? 'otc' : 'tse'}_${record.code}.tw`).join('|');
    requests.push(`https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${encodeURIComponent(exCh)}&json=1&delay=0&_=${Date.now() + i}`);
  }
  const payloads = await mapLimit(requests, 3, url => fetchJson(url));
  const quotes = new Map();
  for (const payload of payloads) {
    for (const row of payload?.msgArray || []) {
      const match = /_(\w+)\.tw$/i.exec(String(row.c || ''));
      quotes.set(match?.[1] || String(row.c), row);
    }
  }
  return quotes;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

function yahooTechnicalUrl(code, market = 'TWSE') {
  const suffix = market === 'TPEX' ? '.TWO' : '.TW';
  return `https://tw.stock.yahoo.com/quote/${encodeURIComponent(code)}${suffix}/technical-analysis`;
}

function fmt(value, digits = 1, fallback = '—') {
  return Number.isFinite(value) ? value.toLocaleString('zh-TW', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : fallback;
}

function signed(value, digits = 1, suffix = '') {
  return Number.isFinite(value) ? `${value > 0 ? '+' : ''}${fmt(value, digits)}${suffix}` : '—';
}

function money(value) {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 100_000_000) return `${fmt(value / 100_000_000, 1)} 億`;
  if (Math.abs(value) >= 10_000) return `${fmt(value / 10_000, 0)} 萬`;
  return fmt(value, 0);
}

function thesisText(record) {
  const m = record.metrics;
  const t = record.technical;
  const positives = [];
  if (m.revenueYoy > 15 && m.revenueYtdYoy > 10) positives.push(`月營收年增 ${fmt(m.revenueYoy)}%，累計年增 ${fmt(m.revenueYtdYoy)}%`);
  if (record.etf.flowPct[5] > 0 && record.etf.flowPct[10] > 0) positives.push(`ETF 5/10日持股同步增加，5日 ${signed(record.etf.totalChanges[5], 0, ' 張')}`);
  if (record.etf.activeChanges[5] > 0) positives.push(`主動ETF 5日增加 ${signed(record.etf.activeChanges[5], 0, ' 張')}`);
  if (record.foreignHolding?.trendReliable && record.foreignHolding.d5Lots > 0 && record.foreignHolding.d10Lots > 0) {
    positives.push(`外資實際持股5/10日同步增加，5日 ${signed(record.foreignHolding.d5Lots, 0, ' 張')}`);
  }
  if (m.foreignNet5 > 0) positives.push(`外資5日買超 ${signed(m.foreignNet5, 0, ' 張')}`);
  if (m.trust5 > 0 && m.trustPositiveDays5 >= 3 && m.trustValue5 >= 10_000_000) positives.push(`投信5日買超 ${signed(m.trust5, 0, ' 張')}，買超${m.trustPositiveDays5}日`);
  if (t?.close > t?.ema20 && t?.close > t?.ema60) positives.push('價格位於20與60日EMA之上');
  return positives.slice(0, 4).join('；') || '目前沒有形成足夠強的多因子共振。';
}

function pricedInText(record) {
  const pe = record.metrics.pe;
  const growth = record.metrics.revenueYtdYoy;
  if (!Number.isFinite(pe)) return '缺少可比本益比，無法判定市場已反映程度。';
  if (pe >= 35) return `本益比約 ${fmt(pe)} 倍，市場已給予明顯成長溢價，後續若成長失速，估值壓縮風險較高。`;
  if (pe <= 20 && growth > 20) return `本益比約 ${fmt(pe)} 倍，相對目前累計營收成長 ${fmt(growth)}% 並未呈現極端溢價，但可能已折價反映景氣循環或獲利率疑慮。`;
  return `本益比約 ${fmt(pe)} 倍，估值已反映部分成長；是否仍有空間取決於營收能否轉成可持續獲利。`;
}

function possibleUnderestimateText(record) {
  const m = record.metrics;
  const active = record.etf.activeBreadth[5];
  const foreignAligned = record.foreignHolding?.trendReliable && record.foreignHolding.d5Lots > 0 && record.foreignHolding.d10Lots > 0;
  if (m.revenueYtdYoy > 20 && record.etf.activeChanges[5] > 0 && active.buyers >= 2 && foreignAligned) {
    return `營收成長仍在，${active.buyers} 檔主動ETF近5日共同加碼，外資實際持股5/10日也同步增加，但價格尚未明顯過熱；這可能是市場仍未完全反映的部分。`;
  }
  return '目前證據只支持趨勢或籌碼觀察，不能列為明顯低估。';
}

function entryPlanText(record) {
  const t = record.technical;
  if (!t) return '目前沒有可核對的價格結構，現在不建立部位；先依其他可驗證條件維持觀察，價格結構回來後再規劃承接區。';
  const price = record.live?.analysisPrice ?? t.close;
  const zoneLow = t.ema20 * 0.98, zoneHigh = t.ema20 * 1.02;
  const etf5 = record.etf?.totalChanges?.[5], activeEtf5 = record.etf?.activeChanges?.[5], foreign5 = record.foreignHolding?.trendReliable ? record.foreignHolding.d5Lots : null;
  const flowText = (value, label) => !Number.isFinite(value) ? `${label}本次沒有新增觀測，改依其他可驗證籌碼與價格條件判讀` : value > 0 ? `${label}增加 ${fmt(value, 0)} 張（偏強）` : value < 0 ? `${label}減少 ${fmt(Math.abs(value), 0)} 張（偏弱）` : `${label}沒有變化（中性）`;
  const flowConclusion = Number.isFinite(etf5) && Number.isFinite(foreign5) && etf5 > 0 && foreign5 > 0 ? 'ETF與外資都增加，籌碼偏強。' : Number.isFinite(etf5) && Number.isFinite(foreign5) && etf5 < 0 && foreign5 < 0 ? 'ETF與外資都減少，籌碼偏弱，先不要加碼。' : 'ETF與外資方向不一致，先維持、不追價。';
  const flowSummary = `${flowText(etf5, 'ETF總持有')}；${flowText(activeEtf5, '主動ETF')}；${flowText(foreign5, '外資持股')}。${flowConclusion}`;
  if (record.bucket === 'A') {
    const priceAction = Number.isFinite(price) && price > zoneHigh ? `目前價格 ${fmt(price, 2)} 高於區間，現在不追價，等回到 ${fmt(zoneLow, 2)}–${fmt(zoneHigh, 2)} 再分批買` : Number.isFinite(price) && price < zoneLow ? `目前價格低於區間，先觀察是否站回 ${fmt(zoneLow, 2)}–${fmt(zoneHigh, 2)}` : `目前價格在 ${fmt(zoneLow, 2)}–${fmt(zoneHigh, 2)} 區間，可分2至3批買`;
    return `${priceAction}；20日EMA約 ${fmt(t.ema20, 2)}。${flowSummary}`;
  }
  const firstRisk = record.rejectionReasons[0] || '尚未形成足夠多因子共識';
  let confirmation = `價格守住20日EMA約 ${fmt(t.ema20, 2)}，且ETF與外資持股5/10日維持非負`;
  if (/尚未上彎/.test(firstRisk)) confirmation = `20日均線轉為上彎，且價格連續守住20日EMA約 ${fmt(t.ema20, 2)}`;
  if (/未守20日EMA/.test(firstRisk)) confirmation = `收盤重新站回20日EMA約 ${fmt(t.ema20, 2)}，並至少再維持一個交易日`;
  if (/除權息/.test(firstRisk)) confirmation = `除權息後完成價格重置，再確認調整後價格守住20日EMA約 ${fmt(t.ema20, 2)}`;
  if (/外資持股/.test(firstRisk)) confirmation = '外資持股5日不再下降，且外資5日買賣超轉為非負';
  if (/投信/.test(firstRisk)) confirmation = '投信5日不再持續賣超，且10日累積買賣超回到非負';
  return `現在不買：${firstRisk}。具體要看到${confirmation}，再評估是否分批。${flowSummary}`;
}

function riskActionText(record) {
  const t = record.technical;
  const rules = [];
  if (t) rules.push(`收盤跌破60日EMA約 ${fmt(t.ema60)}，且20日線轉下`);
  rules.push('ETF 5日與10日同步減碼');
  rules.push('外資實際持股5日與10日同步下降，且外資5日賣超');
  rules.push('投信5日與10日持續賣超，且賣超金額具有影響性');
  if (Number.isFinite(record.metrics.revenueYoy)) rules.push('月營收與累計營收同時轉為負成長');
  return rules.join('；');
}

function selectTopThree(records) {
  const eligible = records.filter(record => record.bucket === 'A').sort((a, b) => b.adjustedScore - a.adjustedScore || b.confidence - a.confidence);
  const selected = [];
  const sectorCounts = new Map();
  for (const record of eligible) {
    const count = sectorCounts.get(record.sector) || 0;
    if (count >= 2) continue;
    selected.push(record);
    sectorCounts.set(record.sector, count + 1);
    if (selected.length === 3) break;
  }
  if (selected.length < 3) {
    const watchlist = records.filter(record => record.bucket === 'B' && record.signalRobust && record.adjustedScore >= 65)
      .sort((a, b) => {
        const penalty = record => sum(record.rejectionReasons.map(reason => /2日內除權息/.test(reason) ? 0.5 : (/尚未上彎|投信/.test(reason) ? 2 : 3)));
        return (b.adjustedScore - penalty(b)) - (a.adjustedScore - penalty(a));
      });
    for (const record of watchlist) {
      if (selected.some(row => row.code === record.code)) continue;
      selected.push(record);
      if (selected.length === 3) break;
    }
  }
  return selected;
}

function assignSectorContext(records) {
  const valid = records.map(record => record.technical?.return20).filter(Number.isFinite).sort((a, b) => a - b);
  const median = values => values.length ? values[Math.floor(values.length / 2)] : null;
  const marketMedian = median(valid);
  const sectorRows = new Map();
  for (const record of records) {
    if (!sectorRows.has(record.sector)) sectorRows.set(record.sector, []);
    if (Number.isFinite(record.technical?.return20)) sectorRows.get(record.sector).push(record.technical.return20);
  }
  const summary = [...sectorRows.entries()].map(([sector, values]) => {
    values.sort((a, b) => a - b);
    const sectorMedian = median(values);
    const relative = Number.isFinite(sectorMedian) && Number.isFinite(marketMedian) ? sectorMedian - marketMedian : null;
    return { sector, sample: values.length, return20Median: round(sectorMedian, 2), relativeToSample: round(relative, 2), status: relative > 3 ? '相對領先' : relative < -3 ? '相對落後' : '接近樣本' };
  }).sort((a, b) => (b.relativeToSample || 0) - (a.relativeToSample || 0));
  const lookup = new Map(summary.map(row => [row.sector, row]));
  for (const record of records) record.sectorContext = lookup.get(record.sector) || null;
  return { marketMedianReturn20: round(marketMedian, 2), sectors: summary };
}

function recordForOutput(record, rank) {
  return {
    rank,
    code: record.code,
    name: record.name,
    market: record.market,
    industry: record.industry,
    sector: record.sector,
    action: record.action,
    bucket: record.bucket,
    entryAction: record.entryAction,
    decisionMode: record.decisionMode,
    holdingAction: record.holdingAction,
    holdingState: record.holdingState,
    todayAction: record.todayAction,
    nextCheck: record.nextCheck,
    holdingPlan: record.holdingPlan,
    holdingSignals: record.holdingSignals,
    positionReasons: record.positionReasons,
    defensePrice: record.defensePrice,
    recoveryPrice: record.recoveryPrice,
    defenseZone: record.defenseZone,
    recoveryZone: record.recoveryZone,
    addZone: record.addZone,
    score: record.adjustedScore,
    rawScore: record.rawScore,
    confidence: record.confidence,
    horizonScores: record.horizonScores,
    dataHealth: record.dataHealth,
    closeDate: record.closeDate,
    close: round(record.technical?.close ?? record.metrics.price, 2),
    liveDate: record.live?.date || null,
    liveTime: record.live?.time || null,
    livePrice: round(record.live?.price, 2),
    liveReference: round(record.live?.reference, 2),
    liveChangePct: round(record.live?.changePct, 2),
    liveLimitUpPrice: round(record.live?.limitUpPrice, 2),
    isLimitUp: Boolean(record.live?.isLimitUp),
    analysisPrice: round(record.live?.analysisPrice, 2),
    components: record.components,
    fundamentals: {
      revenueYoy: round(record.metrics.revenueYoy, 2),
      revenueYtdYoy: round(record.metrics.revenueYtdYoy, 2),
      operatingMargin: round(record.metrics.operatingMargin, 2),
      grossMargin: round(record.metrics.grossMargin, 2),
      netMargin: round(record.metrics.netMargin, 2),
      nonOperatingContributionPct: round(record.metrics.nonOperatingContributionPct, 2),
      financialPeriod: record.financialPeriod || null,
      financialCurrentPeriod: record.financialCurrentPeriod || null,
      financialSourceMode: record.financialSourceMode || 'unavailable',
      financialSnapshotSourceFile: record.financialSnapshotSourceFile || null,
      financialSnapshotGeneratedAt: record.financialSnapshotGeneratedAt || null,
      eps: round(record.metrics.eps, 2),
      debtRatio: round(record.metrics.debtRatio, 2),
      currentRatio: round(record.metrics.currentRatio, 2)
    },
    valuation: { pe: round(record.metrics.pe, 2), pb: round(record.metrics.pb, 2), yield: round(record.metrics.yield, 2) },
    etf: {
      etfCount: record.etf.etfCount,
      totalLots: record.etf.totalLots,
      d1: record.etf.totalChanges[1], d3: record.etf.totalChanges[3], d5: record.etf.totalChanges[5],
      d10: record.etf.totalChanges[10], d20: record.etf.totalChanges[20],
      activeD5: record.etf.activeChanges[5], activeD10: record.etf.activeChanges[10],
      activeBuyers5: record.etf.activeBreadth[5].buyers, activeSellers5: record.etf.activeBreadth[5].sellers,
      activeCoverage: record.etf.activeCoverage,
      d5Value: round(record.metrics.etfD5Value, 0), activeD5Value: round(record.metrics.activeEtfD5Value, 0),
      laggingExposure: round(record.etf.laggingExposure, 2), laggingHolderCount: record.etf.laggingHolderCount, topHolders: record.etf.topHolders
    },
    institution: {
      d1: record.metrics.institution1, d5: record.metrics.institution5,
      d10: record.metrics.institution10, d20: record.metrics.institution20
    },
    investmentTrust: {
      netBuy1: record.metrics.trust1, netBuy5: record.metrics.trust5,
      netBuy10: record.metrics.trust10, netBuy20: record.metrics.trust20,
      buyDays5: record.metrics.trustPositiveDays5, buyDays10: record.metrics.trustPositiveDays10,
      sellDays5: record.metrics.trustNegativeDays5, sellDays10: record.metrics.trustNegativeDays10,
      estimatedValue5: round(record.metrics.trustValue5, 0),
      estimatedValue10: round(record.metrics.trustValue10, 0)
    },
    dealer: {
      netBuy1: record.metrics.dealer1, netBuy5: record.metrics.dealer5,
      netBuy10: record.metrics.dealer10, netBuy20: record.metrics.dealer20
    },
    foreign: {
      date: record.foreignHolding?.date || null,
      heldLots: round(record.foreignHolding?.heldLots, 0),
      holdingRatio: round(record.foreignHolding?.ratio, 2),
      holdingD1: round(record.foreignHolding?.d1Lots, 0),
      holdingD5: round(record.foreignHolding?.d5Lots, 0),
      holdingD10: round(record.foreignHolding?.d10Lots, 0),
      holdingD20: round(record.foreignHolding?.d20Lots, 0),
      ratioD5Pp: round(record.foreignHolding?.d5RatioPp, 2),
      ratioD10Pp: round(record.foreignHolding?.d10RatioPp, 2),
      netBuy1: record.metrics.foreignNet1,
      netBuy5: record.metrics.foreignNet5,
      netBuy10: record.metrics.foreignNet10,
      netBuy20: record.metrics.foreignNet20,
      trendReliable: Boolean(record.foreignHolding?.trendReliable),
      structuralChanges: record.foreignHolding?.structuralChanges || []
    },
    technical: Object.fromEntries(Object.entries(record.technical || {}).map(([key, value]) => [
      key, typeof value === 'boolean' ? value : round(value, 2)
    ])),
    riskInputs: {
      dailyValue: round(record.metrics.dailyValue, 0),
      dailyVolatility20: round(record.technical?.dailyVolatility20, 2),
      etfTop1Concentration: round(record.etf.top1Concentration, 2),
      etfLaggingExposure: round(record.etf.laggingExposure, 2),
      dataConfidence: record.confidence
    },
    credit: record.credit || null,
    tdcc: record.tdcc || null,
    officialMaterialRisk: Boolean(record.officialMaterialRisk),
    sectorContext: record.sectorContext || null,
    events: record.events,
    eventsLayer: (record.eventsLayer || []).map(ev => ({
      eventType: ev.eventType, title: ev.title, publishTime: ev.publishTime,
      sourceUrl: ev.sourceUrl, source: ev.source, confirmed: ev.confirmed,
      dateKind: ev.dateKind || 'published', sourceStartDate: ev.sourceStartDate || null,
      sourceEndDate: ev.sourceEndDate || null,
      aiSummary: ev.aiSummary || null, importance: ev.importance || null
    })),
    flowState: record.flowState,
    signalRobust: record.signalRobust,
    rejectionReasons: record.rejectionReasons,
    thesis: thesisText(record),
    pricedIn: pricedInText(record),
    possibleUnderestimate: possibleUnderestimateText(record),
    entryPlan: entryPlanText(record),
    riskAction: riskActionText(record)
  };
}

function csvEscape(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv(rows) {
  const columns = [
    ['排名', 'rank'], ['代號', 'code'], ['名稱', 'name'], ['市場', 'market'], ['產業', 'industry'],
    ['新部位建議', 'entryAction'], ['既有部位狀態', 'holdingAction'], ['持有判斷模式', 'decisionMode'], ['今天動作', 'todayAction'], ['下一次確認', 'nextCheck'], ['既有部位說明', 'holdingPlan'], ['主要原因', 'positionReasons'],
    ['短期時機分數', 'horizonScores.short.score'], ['中期研究分數', 'horizonScores.medium.score'], ['長期初篩分數', 'horizonScores.long.score'],
    ['長期方法覆蓋率%', 'horizonScores.long.methodCoverage'], ['資料健康度', 'dataHealth.score'], ['資料健康狀態', 'dataHealth.status'],
    ['收盤價', 'close'], ['即時價', 'livePrice'],
    ['營收YoY%', 'fundamentals.revenueYoy'], ['累計營收YoY%', 'fundamentals.revenueYtdYoy'], ['營益率%', 'fundamentals.operatingMargin'],
    ['負債比%', 'fundamentals.debtRatio'], ['流動比率%', 'fundamentals.currentRatio'],
    ['EPS', 'fundamentals.eps'], ['本益比', 'valuation.pe'], ['股價淨值比', 'valuation.pb'], ['殖利率%', 'valuation.yield'],
    ['ETF家數', 'etf.etfCount'], ['ETF_1日增減張', 'etf.d1'], ['ETF_3日增減張', 'etf.d3'], ['ETF_5日增減張', 'etf.d5'],
    ['ETF_10日增減張', 'etf.d10'], ['ETF_20日增減張', 'etf.d20'], ['主動ETF_5日增減張', 'etf.activeD5'],
    ['法人1日張', 'institution.d1'], ['法人5日張', 'institution.d5'], ['法人10日張', 'institution.d10'], ['法人20日張', 'institution.d20'],
    ['投信買賣超1日張', 'investmentTrust.netBuy1'], ['投信買賣超5日張', 'investmentTrust.netBuy5'],
    ['投信買賣超10日張', 'investmentTrust.netBuy10'], ['投信買賣超20日張', 'investmentTrust.netBuy20'],
    ['投信5日買超天數', 'investmentTrust.buyDays5'], ['投信5日賣超天數', 'investmentTrust.sellDays5'],
    ['投信5日估算金額', 'investmentTrust.estimatedValue5'],
    ['自營商買賣超5日張', 'dealer.netBuy5'], ['自營商買賣超10日張', 'dealer.netBuy10'],
    ['外資持股比率%', 'foreign.holdingRatio'], ['外資持股1日增減張', 'foreign.holdingD1'], ['外資持股5日增減張', 'foreign.holdingD5'],
    ['外資持股10日增減張', 'foreign.holdingD10'], ['外資持股20日增減張', 'foreign.holdingD20'],
    ['外資買賣超1日張', 'foreign.netBuy1'], ['外資買賣超5日張', 'foreign.netBuy5'], ['外資買賣超10日張', 'foreign.netBuy10'], ['外資買賣超20日張', 'foreign.netBuy20'],
    ['RSI14', 'technical.rsi14'], ['KD-K', 'technical.kdK'], ['KD-D', 'technical.kdD'], ['KD-J', 'technical.kdJ'],
    ['KD近3日黃金交叉', 'technical.kdGoldenCrossRecent'], ['KD近3日死亡交叉', 'technical.kdDeathCrossRecent'],
    ['距20EMA%', 'technical.distanceEma20'], ['5日報酬%', 'technical.return5'], ['淘汰原因', 'rejectionReasons']
  ];
  const get = (row, dotted) => dotted.split('.').reduce((value, key) => value?.[key], row);
  const lines = [columns.map(([label]) => csvEscape(label)).join(',')];
  for (const row of rows) {
    lines.push(columns.map(([, key]) => {
      const value = get(row, key);
      return csvEscape(Array.isArray(value) ? value.join('；') : value);
    }).join(','));
  }
  return `\ufeff${lines.join('\n')}`;
}

function refreshPositionLanguage(report) {
  const rows = [
    ...(Array.isArray(report?.ranking) ? report.ranking : []),
    ...(Array.isArray(report?.topThree) ? report.topThree : [])
  ];
  for (const row of rows) {
    if (row.holdingState === 'protect') {
      row.holdingAction = '保護持有';
      row.todayAction ||= '今天不新增部位；未完成確認前不機械式賣出';
      row.nextCheck ||= report.meta.quotePhase === 'close' ? '下一交易日收盤，確認是否收復防守區' : '今天收盤後；若跌破，再看下一交易日是否收復';
    } else if (row.holdingState === 'trim') {
      row.holdingAction = '降低部位';
      row.todayAction ||= '停止加碼；反彈未站回恢復區時分批減碼';
      row.nextCheck ||= '每個交易日收盤後，確認是否站回恢復區';
    } else if (row.holdingState === 'hold') {
      row.holdingAction = '正常持有';
      row.todayAction ||= '今天不下單';
      row.nextCheck ||= '每個交易日收盤後，檢查趨勢與法人籌碼';
    } else if (row.holdingState === 'add') {
      row.holdingAction = '符合加碼條件';
    } else if (row.holdingState === 'exit') {
      row.holdingAction = '優先降低風險';
    }
    const rewrite = value => String(value ?? '')
      .replaceAll('外資持股趨勢資料不足或期間有非市場異動', '外資持股尚未完成5／10日可比核對或期間有非市場異動；此項不給分，不解讀為轉弱')
      .replaceAll('KD高低收資料不足', 'KD高低收尚未完成核對；此項不給分，不用收盤價替代')
      .replaceAll('資料不足', '本次沒有新增觀測，改依其他可驗證條件判讀')
      .replaceAll('尚不足以判定市場明顯低估。', '目前證據只支持趨勢或籌碼觀察，不能列為明顯低估。')
      .replaceAll('缺少足夠價格資料，暫不規劃布局。', '目前沒有可核對的價格結構，現在不建立部位；先依其他可驗證條件維持觀察，價格結構回來後再規劃承接區。')
      .replaceAll('缺少可比本益比，無法判定市場已反映程度。', '目前沒有可比本益比，估值改依營收、資產與價格結構判斷。')
      .replaceAll('無法判定市場已反映程度', '改依營收、資產與價格結構判斷市場是否已反映')
      .replaceAll('尚未形成足夠多因子共識', '目前價格與多項條件尚未同時轉強，先不建立部位')
      .replaceAll('資料健康度低於65%門檻', '證據覆蓋低於65%門檻，暫不列入A級新部位')
      .replaceAll('估值高且成長不足以支撐', '估值高，現有成長幅度尚未支撐目前估值');
    row.rejectionReasons = (row.rejectionReasons || []).map(rewrite);
    if (typeof row.pricedIn === 'string') row.pricedIn = rewrite(row.pricedIn);
    if (typeof row.thesis === 'string') row.thesis = rewrite(row.thesis);
    if (typeof row.possibleUnderestimate === 'string') row.possibleUnderestimate = rewrite(row.possibleUnderestimate);
    if (typeof row.entryPlan === 'string') row.entryPlan = rewrite(row.entryPlan);
    if (row.dataHealth?.status === '不足') row.dataHealth.status = '需補強，暫不列入A級新部位';
  }
  return report;
}

function buildHtml(report, snapshot = earlySignals.scan(report,new Map())) {
  const signalJson = JSON.stringify(snapshot).replace(/</g, '\\u003c');
  const patternButton = code => '<button type="button" data-pattern="' + code + '" aria-label="查看 ' + code + ' 日 K 型態">日 K</button>';
  refreshPositionLanguage(report);
  const marketScopeNotice = report.meta.unknownMarketStockCount > 0
    ? `<div class="warning warning-scope"><b>ETF 持股範圍提醒：</b>來源快照另含 ${report.meta.unknownMarketStockCount} 筆無法由當日 TWSE／TPEX 官方市場清單辨識的數字代碼（其中可能是海外 ETF 持有的海外股票）；本報告保留在來源稽核計數中，但不納入臺股上市／上櫃排名、不補造價格或評分。</div>`
    : '';
  const newsStatusLabels = {
    complete: '完整',
    partial: '部分成功',
    unavailable: '本次未回傳，官方事件仍照常檢查'
  };
  const newsStatusLabel = newsStatusLabels[report.meta.yahooNewsStatus] || '未確認';
  const degradedNewsNotice = report.meta.yahooNewsStatus === 'complete' ? '' : `
<div class="warning warning-news"><b>新聞來源狀態：</b>Yahoo Finance RSS 本次${newsStatusLabel}（成功率 ${fmt(report.meta.yahooNewsCoverageRate, 1)}%）。官方重大訊息與結構化事件已重新檢查，報告照常更新；Yahoo 新聞僅屬待確認資訊，不直接計分。</div>`;
  const quotePhaseNotice = report.meta.quotePhase === 'close'
    ? `<div class="quote-phase-banner is-close" id="quotePhaseBanner"><b>收盤資料已確認</b><span>股價和技術指標以 ${escapeHtml(report.meta.liveFreeze)} 收盤為準。持股是否達到調整條件，要等下一個交易日收盤再確認。</span></div>`
    : report.meta.quotePhase === 'no_live_quote'
      ? `<div class="quote-phase-banner is-intraday" id="quotePhaseBanner"><b>本次無可驗證即時報價</b><span>抓取時點未取得即時行情，價格與技術訊號以官方收盤資料（${escapeHtml(report.meta.priceDate || '資料日期未提供')}）為準；盤中變動無法確認，請等待今日收盤後再確認持倉動作。</span></div>`
      : `<div class="quote-phase-banner is-intraday" id="quotePhaseBanner"><b>盤中訊號，尚未定案</b><span>報價時間為 ${escapeHtml(report.meta.liveFreeze)}。盤中跌破或站回都先觀察，等收盤再確認。</span></div>`;
  const staleEtfs = Array.isArray(report.meta.staleEtfs) ? report.meta.staleEtfs : [];
  const staleEtfDateSummary = [...new Set(staleEtfs.map(etf => yyyymmddToIso(etf.date) || etf.date || '日期未提供'))].join('、');
  const staleEtfList = staleEtfs.map(etf => `${etf.code} ${etf.name}（${yyyymmddToIso(etf.date) || etf.date || '日期未提供'}）`).join('、');
  const staleEtfNotice = staleEtfs.length
    ? `<div class="warning warning-stale"><b>ETF持股日期覆蓋：</b>${report.meta.etfUpdated}/${report.meta.etfCount} 檔標示為本次日期；${staleEtfs.length} 檔仍為 ${escapeHtml(staleEtfDateSummary)}。為避免漏掉其臺股持有，本報告保留於研究母體；受影響個股會依「ETF資料落後曝險」降低資料健康度，ETF流向不可解讀為全體ETF同日完整訊號。<details><summary>查看 ${staleEtfs.length} 檔日期落後ETF</summary><p>${escapeHtml(staleEtfList)}</p></details></div>`
    : '';
  const entryReadyCount = report.ranking.filter(row => row.entryAction === '可開始承接').length;
  const holdingRiskCount = report.ranking.filter(row => ['降低部位', '優先降低風險'].includes(row.holdingAction)).length;
  const regime = report.internationalContext?.summary?.regime || '採個股條件判讀';
  const regimeAction = report.internationalContext?.summary?.action || '新部位先依個股條件與承接區確認';
  const decisionRail = `<nav class="decision-rail" aria-label="本頁閱讀導引">
  <a class="decision-rail-item is-primary" href="#internationalContext"><span class="decision-rail-step">01</span><span><small>先看市場環境</small><strong>${escapeHtml(regime)}</strong><em>${escapeHtml(regimeAction)}</em></span></a>
  <a class="decision-rail-item ${entryReadyCount ? 'is-positive' : 'is-caution'}" href="#quickGuide"><span class="decision-rail-step">02</span><span><small>再看新部位</small><strong>${entryReadyCount ? `${entryReadyCount} 檔可開始承接` : '目前 0 檔可開始承接'}</strong><em>${entryReadyCount ? '只挑價格在承接區的標的' : '目前先不新增，等待條件同時成立'}</em></span></a>
  <a class="decision-rail-item" href="#positionSection"><span class="decision-rail-step">03</span><span><small>已有持股</small><strong>依個股卡維持或減碼</strong><em>${holdingRiskCount} 檔目前列為降低風險訊號</em></span></a>
  <a class="decision-rail-item is-data" href="#sourceAudit"><span class="decision-rail-step">04</span><span><small>資料狀態</small><strong>${report.meta.activeUpdated}/${report.meta.activeEtfs} 檔主動ETF已核對</strong><em>${report.meta.activeEtfDataComplete ? '資料完整，可照個股條件執行' : '新部位只採資料完整的個股門檻'}</em></span></a>
</nav>`;
  const scoreLink = row => `<a class="score-link" href="#score-${escapeHtml(row.code)}" data-score-code="${escapeHtml(row.code)}" title="查看 ${escapeHtml(row.name)} 的三時間尺度評分、判斷資料與來源">${fmt(row.score, 0)}</a>`;
  const scoreValueLink = (row, tab, value) => `<a class="score-link" href="#score-${escapeHtml(row.code)}" data-score-code="${escapeHtml(row.code)}" data-score-tab="${tab}" title="開啟${tab === 'short' ? '短期' : tab === 'long' ? '長期' : '中期'}評分明細">${fmt(value, 0)}</a>`;
  const sortButton = (label, key) => `<button class="table-sort-button" type="button" data-table-sort="${key}" aria-label="${escapeHtml(label)}排序">${escapeHtml(label)} <span class="sort-indicator" aria-hidden="true">↕</span></button>`;
  const horizonScoreStripHtml = row => `<div class="horizon-score-strip" aria-label="短中長期研究分數"><span><small>短期時機</small><b>${scoreValueLink(row, 'short', row.horizonScores?.short?.score)}</b></span><span class="is-primary"><small>中期研究／排名</small><b>${scoreValueLink(row, 'medium', row.horizonScores?.medium?.score)}</b></span><span><small>長期初篩</small><b>${scoreValueLink(row, 'long', row.horizonScores?.long?.score)}</b><em>方法 ${fmt(row.horizonScores?.long?.methodCoverage, 0)}%／個股資料 ${fmt(row.horizonScores?.long?.dataCoverage, 0)}%</em></span></div>`;
  const topCards = report.topThree.map((row, index) => `
    <article class="pick">
      <div class="pick-head"><span class="rank">${index + 1}</span><div><h3><a class="stock-link" href="${yahooTechnicalUrl(row.code, row.market)}" target="_blank" rel="noreferrer" title="開啟 ${escapeHtml(row.name)} Yahoo技術分析">${escapeHtml(row.code)} ${escapeHtml(row.name)}</a>${patternButton(escapeHtml(row.code))}</h3><p>${escapeHtml(row.market === 'TPEX' ? '上櫃' : '上市')}｜${escapeHtml(row.industry)}</p></div><strong class="primary-score"><small>中期排名分</small>${scoreLink(row)}</strong></div>
      <div class="decision-strip"><span><small>建立新部位</small><b data-pg-entry="${escapeHtml(row.code)}">${escapeHtml(row.entryAction)}</b></span><span class="state-${escapeHtml(row.holdingState)}"><small>已經持有</small><b>${escapeHtml(row.holdingAction)}</b></span></div>
      ${horizonScoreStripHtml(row)}
      <div class="es-pick-preview" data-es-preview="${escapeHtml(row.code)}"></div>
      <div class="metrics"><span>${escapeHtml(report.meta.priceLabel || '最新報價')}<b>${fmt(row.livePrice ?? row.close, 2)}</b></span><span>資料健康<b>${fmt(row.dataHealth?.score, 0)}% ${escapeHtml(row.dataHealth?.status || '')}${row.dataHealth?.comparisonStatus === '部分可比' ? '／部分可比' : ''}</b></span><span>本益比<b>${fmt(row.valuation.pe)}</b></span><span>RSI／K／D<b>${fmt(row.technical.rsi14, 0)}／${fmt(row.technical.kdK, 0)}／${fmt(row.technical.kdD, 0)}</b></span></div>
      <label class="position-toggle"><input type="checkbox" data-position-toggle="${escapeHtml(row.code)}"> <span>我已開始布局，持續追蹤</span></label>
      <dl><dt>值得布局的理由</dt><dd>${escapeHtml(row.thesis)}</dd><dt>市場可能已經反映的部分</dt><dd>${escapeHtml(row.pricedIn)}</dd><dt>市場可能低估的地方</dt><dd>${escapeHtml(row.possibleUnderestimate)}</dd><dt>最先要注意的風險</dt><dd>${escapeHtml(row.rejectionReasons[0] || '目前未觸發硬性風險，但仍不適合一次買足。')}</dd><dt>尚未持有怎麼做</dt><dd>${escapeHtml(row.entryPlan)}</dd><dt>已經持有怎麼做</dt><dd>${escapeHtml(row.holdingPlan)}</dd></dl>
      <div class="flow"><span>ETF 5日 ${signed(row.etf.d5, 0, '張')}</span><span>主動ETF 5日 ${signed(row.etf.activeD5, 0, '張')}</span><span>外資持股5日 ${signed(row.foreign.holdingD5, 0, '張')}</span><span>外資買賣超5日 ${signed(row.foreign.netBuy5, 0, '張')}</span><span>投信買賣超5日 ${signed(row.investmentTrust.netBuy5, 0, '張')}</span></div>
    </article>`).join('');

  const topRows = report.ranking.slice(0, 30).map(row => `
    <tr><td>${row.rank}</td><td><div class="es-stock-cell"><div><a class="stock-link" href="${yahooTechnicalUrl(row.code, row.market)}" target="_blank" rel="noreferrer" title="開啟 ${escapeHtml(row.name)} Yahoo技術分析"><b>${escapeHtml(row.code)}</b> ${escapeHtml(row.name)}</a>${patternButton(escapeHtml(row.code))}</div><span data-es-preview="${escapeHtml(row.code)}"></span></div></td><td data-es-top="${escapeHtml(row.code)}"></td><td><input class="table-position-check" type="checkbox" data-position-toggle="${escapeHtml(row.code)}" aria-label="追蹤 ${escapeHtml(row.code)} ${escapeHtml(row.name)}"></td><td data-pg-entry="${escapeHtml(row.code)}">${escapeHtml(row.entryAction)}</td><td class="state-${escapeHtml(row.holdingState)}">${escapeHtml(row.holdingAction)}</td><td>${scoreValueLink(row, 'short', row.horizonScores?.short?.score)}</td><td>${scoreLink(row)}</td><td>${scoreValueLink(row, 'long', row.horizonScores?.long?.score)}</td><td>${fmt(row.dataHealth?.score, 0)}% ${escapeHtml(row.dataHealth?.status || '')}${row.dataHealth?.comparisonStatus === '部分可比' ? '／部分可比' : ''}</td><td>${signed(row.fundamentals.revenueYoy, 1, '%')}</td><td>${fmt(row.valuation.pe)}</td><td>${signed(row.etf.d5, 0)}</td><td>${signed(row.etf.activeD5, 0)}</td><td>${signed(row.foreign.holdingD5, 0)}</td><td>${signed(row.foreign.holdingD10, 0)}</td><td>${signed(row.foreign.netBuy5, 0)}</td><td>${signed(row.investmentTrust.netBuy5, 0)}</td><td>${fmt(row.technical.rsi14)}</td><td>${fmt(row.technical.kdK, 1)}／${fmt(row.technical.kdD, 1)}</td><td>${escapeHtml(row.rejectionReasons[0] || '—')}</td></tr>`).join('');

  const patternFile = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
  const patternFunds = JSON.stringify((report.etfIncome?.etfs || []).map(f=>[f.code,f.name])).replace(/</g, '\\u003c');
  const dataJson = JSON.stringify(report.ranking).replace(/</g, '\\u003c');
  const sourceGroupsJson = JSON.stringify(report.sourceGroups).replace(/</g, '\\u003c');
  const metaJson = JSON.stringify(report.meta).replace(/</g, '\\u003c');
  const sourceRows = Object.entries(report.sources).map(([label, url]) => `<li><a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a></li>`).join('');
  const html = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
<title>ETF持有普通股多因子研究報告</title>
<style>
:root{--ink:#16221c;--muted:#5d6a63;--line:#d9e0db;--paper:#f3f7f4;--white:#fff;--green:#14603f;--green-deep:#0d3f2b;--green-soft:#eaf3ee;--gold:#c9a85b;--gold-soft:#fbf4e2;--red:#a13b32;--amber:#96670f;--blue:#255f85;--radius:10px;--radius-lg:16px;--shadow:0 6px 20px rgba(18,37,29,.08);--shadow-hover:0 12px 28px rgba(18,37,29,.15);--ring:0 0 0 3px rgba(201,168,91,.4)}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif;letter-spacing:0}a{color:var(--blue)}.stock-link{color:#174f73;text-decoration:none}.stock-link:hover,.stock-link:focus-visible{text-decoration:underline;text-underline-offset:3px}.pick h3 .stock-link::after{content:' ↗';font-size:.72em;font-weight:600}header{background:linear-gradient(135deg,#0d3f2b 0%,#14603f 55%,#1b7a52 100%);color:#fff;padding:36px max(24px,calc((100vw - 1240px)/2)) 32px;border-bottom:5px solid #c9a85b;position:relative;overflow:hidden}header::after{content:'';position:absolute;inset:0;background:radial-gradient(900px 280px at 85% -40%,rgba(201,168,91,.28),transparent 62%);pointer-events:none}header h1{font-size:clamp(28px,4vw,44px);margin:0 0 10px;letter-spacing:0;position:relative}header p{margin:5px 0;color:#d8e6df;line-height:1.6;position:relative}.header-row{position:relative;z-index:1}.header-status{position:relative;display:inline-flex;align-items:center;gap:8px;margin-top:14px;padding:9px 14px;border:1px solid rgba(255,255,255,.22);border-radius:999px;background:rgba(255,255,255,.1);backdrop-filter:blur(4px);color:#eef6f1;font-size:12.5px;line-height:1.5}.freeze-details{position:relative;z-index:1;margin-top:14px}.freeze-details>summary{color:#cfe2d8;font-size:12.5px;cursor:pointer}.freeze{display:flex;gap:18px;flex-wrap:wrap;margin-top:18px;font-size:14px}.freeze b{color:#fff}main{max-width:1240px;margin:auto;padding:26px 24px 70px}.warning{border-left:5px solid var(--amber);background:#fff8e6;padding:16px 18px;margin-bottom:24px;line-height:1.7}.quote-phase-banner{display:flex;gap:12px;align-items:flex-start;margin-bottom:24px;padding:15px 18px;border:1px solid #b8c9c0;border-left:6px solid var(--green);background:#f1f7f4;line-height:1.65}.quote-phase-banner.is-intraday{border-left-color:var(--amber);background:#fff8e7}.quote-phase-banner b{flex:0 0 auto}.section{margin:30px 0}.section h2{font-size:23px;margin:0 0 8px}.section-lead{color:var(--muted);margin:0 0 18px;line-height:1.65}.picks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.pick{background:var(--white);border:1px solid var(--line);border-radius:6px;padding:18px;min-width:0}.pick-head{display:grid;grid-template-columns:34px 1fr auto;gap:10px;align-items:center;border-bottom:1px solid var(--line);padding-bottom:13px}.pick-head .rank{width:32px;height:32px;display:grid;place-items:center;background:#c9a85b;color:#12251d;font-weight:800}.pick h3{font-size:20px;margin:0}.pick h3+p{font-size:13px;color:var(--muted);margin:4px 0 0}.pick-head .primary-score{display:grid;gap:2px;text-align:right;color:var(--green)}.pick-head .primary-score small{color:var(--muted);font-size:10px;font-weight:700}.pick-head .primary-score .score-link{font-size:25px}.horizon-score-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 0;border:1px solid var(--line);border-radius:5px;background:#fff;overflow:hidden}.horizon-score-strip span{padding:9px 10px;text-align:center}.horizon-score-strip span+span{border-left:1px solid var(--line)}.horizon-score-strip .is-primary{background:#edf7f1}.horizon-score-strip small,.horizon-score-strip em{display:block;color:var(--muted);font-size:10px;font-style:normal}.horizon-score-strip b{display:block;margin-top:2px;font-size:20px}.horizon-score-strip em{margin-top:2px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:14px 0}.metrics span{font-size:11px;color:var(--muted);border-right:1px solid var(--line)}.metrics span:last-child{border:0}.metrics b{display:block;color:var(--ink);font-size:15px;margin-top:3px}.pick dl{margin:0}.pick dt{font-size:12px;text-transform:uppercase;color:var(--green);font-weight:800;margin-top:12px}.pick dd{margin:3px 0 0;line-height:1.58;font-size:14px}.flow{display:flex;gap:7px;flex-wrap:wrap;margin-top:14px}.flow span{font-size:12px;background:#eef3f0;padding:5px 7px;border-radius:3px}.summary-grid{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);background:#fff}.summary-grid div{padding:16px;border-right:1px solid var(--line)}.summary-grid div:last-child{border:0}.summary-grid b{display:block;font-size:25px;color:var(--green);margin-bottom:4px}.summary-grid span{font-size:13px;color:var(--muted)}.table-wrap{overflow:auto;border:1px solid var(--line);background:#fff}table{border-collapse:separate;border-spacing:0;width:100%;font-size:13px;white-space:nowrap}th,td{padding:10px 11px;border-bottom:1px solid #e7ebe8;text-align:right}th{position:sticky;top:0;background:#edf2ef;color:#35433d;z-index:1}th:nth-child(2),td:nth-child(2),th:last-child,td:last-child{text-align:left}tr:hover td{background:#f7faf8}.filters{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px}.filters input,.filters select{height:38px;border:1px solid #bfc9c3;background:#fff;padding:0 10px;font:inherit;border-radius:3px}.filters input{min-width:240px}.table-scroll-tools{position:sticky;top:0;z-index:9;display:grid;grid-template-columns:38px minmax(0,1fr) 38px auto;align-items:center;gap:6px;padding:7px 0;background:var(--paper)}.scroll-button{width:38px;height:38px;border:1px solid #aebbb4;background:#fff;color:var(--ink);font:700 20px/1 sans-serif;border-radius:4px;cursor:pointer}.scroll-button:hover,.scroll-button:focus-visible{background:#e9f0ec;border-color:var(--green)}.top-scroll{height:18px;overflow-x:auto;overflow-y:hidden;border:1px solid #c9d2cd;background:#fff}.top-scroll-sizer{height:1px}.top-scroll,.full-table-wrap{scrollbar-color:#71857a #edf2ef;scrollbar-width:auto}.top-scroll::-webkit-scrollbar,.full-table-wrap::-webkit-scrollbar{height:14px;width:12px}.top-scroll::-webkit-scrollbar-track,.full-table-wrap::-webkit-scrollbar-track{background:#edf2ef}.top-scroll::-webkit-scrollbar-thumb,.full-table-wrap::-webkit-scrollbar-thumb{background:#71857a;border:3px solid #edf2ef;border-radius:7px}.full-table-wrap{max-height:72vh;overscroll-behavior:contain}.full-table th:nth-child(1),.full-table td:nth-child(1){position:sticky;left:0;min-width:54px;width:54px;background:#fff;z-index:3}.full-table th:nth-child(2),.full-table td:nth-child(2){position:sticky;left:54px;min-width:178px;background:#fff;z-index:3;box-shadow:5px 0 7px -7px #425048}.full-table thead th:nth-child(1),.full-table thead th:nth-child(2){background:#edf2ef;z-index:6}.full-table tbody tr:hover td:nth-child(1),.full-table tbody tr:hover td:nth-child(2){background:#f7faf8}.method{display:grid;grid-template-columns:1.2fr .8fr;gap:24px}.method article{background:#fff;border-top:3px solid var(--green);padding:18px}.method h3{margin:0 0 10px;font-size:17px}.method p,.method li{line-height:1.7;color:#3f4b46}.weights{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.weights span{background:#eef3f0;padding:10px}.weights b{display:block;font-size:19px}.sources{columns:2;line-height:1.8}.small{font-size:12px;color:var(--muted)}.tag-A{color:var(--green);font-weight:700}.tag-B{color:var(--amber);font-weight:700}.tag-C,.tag-D{color:var(--red);font-weight:700}@media(max-width:950px){.picks{grid-template-columns:1fr}.summary-grid{grid-template-columns:repeat(2,1fr)}.method{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(2,1fr)}}@media(max-width:560px){main{padding:18px 12px 50px}header{padding:26px 16px}.quote-phase-banner{display:block}.summary-grid{grid-template-columns:1fr}.summary-grid div{border-right:0;border-bottom:1px solid var(--line)}.filters input{min-width:100%}.sources{columns:1}.full-table th:nth-child(2),.full-table td:nth-child(2){min-width:145px}.table-scroll-tools{grid-template-columns:36px minmax(0,1fr) 36px auto}.scroll-button{width:36px;height:36px}}
</style>
<style>
.system-credit{display:inline-block;margin-left:.6em;font-size:.48em;font-weight:600;color:#c9d4ce;vertical-align:.16em;white-space:nowrap}
@media(max-width:560px){.system-credit{display:block;margin:6px 0 0;font-size:.58em;vertical-align:baseline}}
.framework-wrap{overflow:auto;border:1px solid var(--line);background:#fff}
.framework-table{min-width:980px;white-space:normal}
.framework-table th,.framework-table td{text-align:left;vertical-align:top;line-height:1.55;padding:10px 8px}
.framework-table th{position:static;background:#e7eee9}
.framework-table td:first-child{font-size:20px;font-weight:800;color:var(--green);white-space:nowrap}
.framework-table td:nth-child(2){font-weight:700;min-width:150px}
.framework-table td:nth-child(3){min-width:330px}
.framework-table ul{margin:0;padding-left:18px}
.framework-table li{margin:2px 0}
@media(max-width:1200px){
 .framework-wrap .framework-table,.framework-table tbody,.framework-table tr{display:block;min-width:0;width:100%}
 .framework-table thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 .framework-wrap .framework-table td{display:block;min-width:0;white-space:normal;padding:7px 9px;text-align:left}
 .framework-table td:first-child{background:#e7eee9;font-size:17px}
 .framework-table td:not(:first-child)::before{display:block;color:#215747;font-size:13px;font-weight:700}
 .framework-table td:nth-child(2)::before{content:"看哪些項目"}
 .framework-table td:nth-child(3)::before{content:"能回答什麼"}
 .framework-table td:nth-child(4)::before{content:"使用限制"}
}
.framework-note{color:var(--muted);font-size:12px;margin:10px 0 0;line-height:1.6}

.top30-table-wrap{max-height:60vh;overscroll-behavior:contain;scrollbar-color:#71857a #edf2ef;scrollbar-width:auto}
.top30-table-wrap::-webkit-scrollbar{height:14px;width:12px}.top30-table-wrap::-webkit-scrollbar-track{background:#edf2ef}.top30-table-wrap::-webkit-scrollbar-thumb{background:#71857a;border:3px solid #edf2ef;border-radius:7px}
.risk-jump{font:700 13px/1.35 system-ui,sans-serif;cursor:pointer;border:1px solid #a7c6b4;border-radius:5px;background:#f6fbf7;color:#14533a;padding:7px 10px;min-height:36px}
.risk-jump:hover,.risk-jump:focus-visible{color:white;background:#14533a}
:is(.top30-table,.full-table) :is(th,td){padding:7px 5px}
:is(.top30-table,.full-table) :is(th,td):last-child:not([colspan]){
 width:240px;min-width:240px;max-width:240px;white-space:normal;overflow-wrap:anywhere;line-height:1.55;text-align:left;padding-right:10px
}
@media(max-width:600px){
 :is(.full-table-wrap,.top30-table-wrap){container-type:inline-size}
 .table-wrap :is(.top30-table,.full-table) :is(th,td):first-child{left:auto}
 .table-wrap :is(.top30-table,.full-table) td:first-child{position:static}
 .table-wrap :is(.top30-table,.full-table) :is(th,td):nth-child(2){min-width:110px;width:110px;left:0}
 .table-wrap .es-stock-cell{grid-template-columns:100px;gap:3px}
 .table-wrap .es-stock-cell [data-pattern]{margin:3px 0}
 :is(.top30-table,.full-table) :is(th,td):last-child:not([colspan]){
   --risk-width:calc(100cqw - 110px);width:var(--risk-width);min-width:var(--risk-width);max-width:var(--risk-width)
 }
}
.top30-table th:nth-child(1),.top30-table td:nth-child(1){position:sticky;left:0;min-width:54px;width:54px;background:#fff;z-index:3}
.top30-table th:nth-child(2),.top30-table td:nth-child(2){position:sticky;left:54px;min-width:178px;background:#fff;z-index:3;box-shadow:5px 0 7px -7px #425048}
.top30-table thead th:nth-child(1),.top30-table thead th:nth-child(2){background:#edf2ef;z-index:6}
.top30-table tbody tr:hover td:nth-child(1),.top30-table tbody tr:hover td:nth-child(2){background:#f7faf8}
.filters .position-toggle{height:38px;margin:0;padding:0 10px;white-space:nowrap}
.empty-state{text-align:left!important;padding:28px 18px!important;color:var(--muted);font-size:14px;line-height:1.7;white-space:normal}
.score-dialog-head{color:var(--ink)}
.decision-strip{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border:1px solid var(--line);margin:14px 0 10px}.decision-strip span{padding:9px 10px;min-width:0}.decision-strip span+span{border-left:1px solid var(--line)}.decision-strip small{display:block;color:var(--muted);font-size:11px}.decision-strip b{display:block;margin-top:3px;font-size:14px;overflow-wrap:anywhere}.position-toggle{display:flex;align-items:center;gap:7px;margin:10px 0 14px;padding:9px 10px;border:1px solid #b9c6bf;background:#f7faf8;font-size:13px;cursor:pointer}.position-toggle input,.table-position-check{width:18px;height:18px;accent-color:var(--green);cursor:pointer}.state-add{color:var(--green);font-weight:800}.state-hold{color:var(--blue);font-weight:800}.state-protect{color:var(--amber);font-weight:800}.state-trim,.state-exit{color:var(--red);font-weight:800}.position-table{min-width:1040px}.position-table th,.position-table td{text-align:left;vertical-align:top}.position-table input[type=number]{width:108px;height:34px;border:1px solid #aebbb4;padding:0 7px;font:inherit}.position-value{min-width:0;overflow-wrap:anywhere}.tracking-toggle{display:flex;align-items:center;gap:5px;margin-top:8px;color:var(--muted);font-size:12px;cursor:pointer}.tracking-toggle input{width:17px;height:17px;accent-color:var(--green)}.position-empty{padding:18px!important;white-space:normal!important;color:var(--muted)}.operation-reminder{display:block;min-width:210px;white-space:normal}.operation-reminder small,.operation-reminder em{display:block;font-style:normal;line-height:1.45}.operation-reminder b{display:block;margin:2px 0;font-size:16px}.operation-reminder em{color:var(--ink);font-size:12px}.operation-safe{color:var(--green)}.operation-near{color:var(--amber)}.operation-triggered{color:var(--red)}.operation-buy{color:var(--blue)}.decision-legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border:1px solid var(--line);background:#fff;margin:12px 0 0}.decision-legend div{padding:12px 14px}.decision-legend div+div{border-left:1px solid var(--line)}.decision-legend b{display:block;margin-bottom:5px}.decision-legend p{margin:0;color:var(--muted);font-size:13px;line-height:1.6}
.position-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 12px}.position-action-button{height:38px;border:1px solid #9eada5;background:#fff;color:var(--ink);padding:0 12px;font:inherit;font-weight:700;cursor:pointer}.position-action-button:hover,.position-action-button:focus-visible{background:#e9f0ec;border-color:var(--green)}.position-backup-status{font-size:12px;color:var(--muted);line-height:1.5}.position-backup-status.is-error{color:var(--red);font-weight:700}
.position-board{border:1px solid #cfd8d3;border-radius:10px;background:#f3f6f4;overflow:hidden;box-shadow:0 18px 42px rgba(18,37,29,.09)}.position-board-head{display:flex;justify-content:space-between;gap:24px;align-items:center;padding:24px 28px;background:#123f30;color:#fff}.position-board-kicker{margin:0 0 6px;color:#d7c17e;font-size:12px;font-weight:900;letter-spacing:.13em}.position-board-head h2{margin:0;font-size:29px}.position-board-head p:last-child{margin:6px 0 0;color:#d9e6df;font-size:14px;line-height:1.55}.position-view-switch{display:grid;grid-template-columns:1fr 1fr;flex:0 0 auto;border:1px solid rgba(255,255,255,.28);border-radius:8px;padding:4px;background:rgba(255,255,255,.08)}.position-view-switch span,.position-view-switch a{min-width:104px;padding:9px 12px;border-radius:5px;color:#fff;font-size:14px;font-weight:800;text-align:center;text-decoration:none}.position-view-switch .is-active{background:#fff;color:#123f30}.position-view-switch a:hover,.position-view-switch a:focus-visible{background:rgba(255,255,255,.14);outline:2px solid #d7c17e;outline-offset:1px}.position-board-body{padding:20px 28px 18px}.position-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.position-summary-card{padding:14px 16px;border:1px solid var(--line);border-top:4px solid var(--blue);border-radius:7px;background:#fff}.position-summary-card.is-trim{border-top-color:#b94b42}.position-summary-card.is-check{border-top-color:#a77517}.position-summary-card.is-hold{border-top-color:#2a6687}.position-summary-card.is-add{border-top-color:#257b56}.position-summary-card b{display:block;font-size:25px;line-height:1}.position-summary-card strong{display:inline-block;margin-top:7px;font-size:14px}.position-summary-card small{margin-left:5px;color:var(--muted);font-size:12px}.position-priority-note{display:flex;gap:12px;align-items:center;margin:12px 0 16px;padding:11px 14px;border:1px solid #dcc994;border-radius:7px;background:#fff8e7;color:#704b0d;font-size:13px;line-height:1.55}.position-priority-note b{flex:0 0 auto;padding:5px 8px;border-radius:3px;background:#86590b;color:#fff;font-size:12px}.position-list-head{display:grid;grid-template-columns:190px 180px minmax(0,1fr) 250px;gap:18px;padding:0 18px 8px;color:#53645c;font-size:12px;font-weight:800}.position-card-list{display:grid;gap:12px}.position-card{display:grid;grid-template-columns:190px 180px minmax(0,1fr) 250px;gap:18px;align-items:stretch;padding:16px 18px;border:1px solid var(--line);border-left:6px solid var(--blue);border-radius:8px;background:#fff}.position-card.tone-trim,.position-card.tone-exit{border-left-color:#b94b42}.position-card.tone-check{border-left-color:#a77517}.position-card.tone-hold{border-left-color:#2a6687}.position-card.tone-add{border-left-color:#257b56}.position-card section{min-width:0}.position-card section+section{padding-left:18px;border-left:1px solid var(--line)}.position-stock-title{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.position-stock-title .stock-link{font-size:17px;font-weight:800}.position-stock-title .score-link{font-size:13px}.position-metrics{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}.position-metrics small,.position-action-pane small,.position-trigger-box small,.position-card-note{display:block;color:var(--muted);font-size:11px}.position-metrics b{display:block;margin-top:3px;font-size:17px}.position-cost{display:flex;align-items:center;gap:7px;margin-top:11px;color:var(--muted);font-size:12px}.position-cost input{width:92px;height:30px;border:1px solid #aebbb4;border-radius:4px;padding:0 7px;background:#fff;font:inherit;color:var(--ink)}.position-card-note{margin:10px 0 0;line-height:1.5}.tracking-toggle{display:flex;align-items:center;gap:5px;margin-top:8px;color:var(--muted);font-size:12px;cursor:pointer}.tracking-toggle input{width:17px;height:17px;accent-color:var(--green)}.position-action-pane{display:flex;flex-direction:column;align-items:flex-start;justify-content:center}.position-action-badge{display:inline-block;padding:7px 12px;border:1px solid currentColor;border-radius:999px;background:#f5f8f6;font-size:15px;font-weight:900}.position-action-badge.action-trim,.position-action-badge.action-exit{color:#aa3d34;background:#fff3f1}.position-action-badge.action-check{color:#8c5d0a;background:#fff8e7}.position-action-badge.action-hold{color:#205d82;background:#f1f7fa}.position-action-badge.action-add{color:#176b49;background:#eff8f3}.position-action-pane small{margin-top:12px}.position-action-pane strong{margin-top:5px;font-size:15px;line-height:1.45}.position-trigger-pane>strong{display:block;font-size:16px;line-height:1.5}.position-trigger-box{display:grid;grid-template-columns:minmax(120px,.55fr) minmax(0,1fr);gap:12px;align-items:center;margin-top:9px;padding:10px 12px;border-radius:6px;background:#f3f6f4}.position-trigger-box b{display:block;font-size:25px;line-height:1.1}.position-trigger-box span{color:var(--muted);font-size:12px;line-height:1.5}.position-trigger-pane p{margin:9px 0 0;color:var(--muted);font-size:12px;line-height:1.55}.position-reasons-pane>strong{font-size:12px;color:#52635b}.position-reason-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.position-reason-chips span{padding:5px 7px;border:1px solid #d6dfda;border-radius:4px;background:#f8faf9;color:#4f5f57;font-size:11px;line-height:1.35}.position-reasons-pane details{margin-top:14px}.position-reasons-pane summary{color:#155979;font-size:12px;font-weight:800;cursor:pointer}.position-reasons-pane details p{margin:8px 0 0;color:#4f5f57;font-size:12px;line-height:1.6}.position-empty{padding:24px;border:1px dashed #9fb0a7;border-radius:7px;background:#fff;color:var(--muted);font-size:14px;line-height:1.7}.position-board-footer{display:flex;justify-content:space-between;gap:20px;align-items:flex-end;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}.position-board-footer .position-actions{margin:0}.position-board-disclaimer{max-width:620px;margin:0;color:var(--muted);font-size:11px;line-height:1.6;text-align:right}
.score-link{color:var(--blue);font-weight:800;text-decoration:none;border-bottom:1px dotted currentColor;cursor:pointer}.score-link:hover,.score-link:focus-visible{color:var(--green);border-bottom-style:solid}.pick-head strong .score-link{font-size:25px;color:var(--green)}
.score-dialog{width:min(1120px,calc(100vw - 28px));max-width:none;max-height:92vh;padding:0;border:1px solid #94a59c;background:#fff;color:var(--ink);box-shadow:0 20px 70px rgba(18,37,29,.28)}.score-dialog::backdrop{background:rgba(12,25,20,.58)}.score-dialog-shell{display:grid;grid-template-rows:auto minmax(0,1fr);max-height:92vh}.score-dialog-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:start;padding:18px 20px;border-bottom:1px solid var(--line);background:#edf2ef}.score-dialog-head h2{font-size:22px;margin:0}.score-dialog-head p{margin:5px 0 0;color:var(--muted);font-size:13px;line-height:1.5}.score-close{width:38px;height:38px;border:1px solid #9daaa3;background:#fff;color:var(--ink);font:400 28px/1 sans-serif;cursor:pointer}.score-close:hover,.score-close:focus-visible{background:#dfe9e3;border-color:var(--green)}.score-dialog-body{overflow:auto;padding:18px 20px 24px}.score-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line);margin-bottom:16px}.score-summary div{padding:12px 14px;border-right:1px solid var(--line)}.score-summary div:last-child{border-right:0}.score-summary span{display:block;color:var(--muted);font-size:12px}.score-summary b{display:block;margin-top:4px;font-size:19px}.score-detail-wrap{overflow:auto;border:1px solid var(--line)}.score-breakdown{white-space:normal;overflow-wrap:anywhere}.score-breakdown th,.score-breakdown td{text-align:left;vertical-align:top;line-height:1.55;padding:9px 7px}.score-breakdown th{position:static}.score-breakdown td:first-child{font-weight:800;min-width:150px}.score-breakdown:not(.score-events) td:nth-child(2){white-space:nowrap;font-size:17px;color:var(--green);font-weight:800}.evidence-list{margin:0;padding-left:18px}.evidence-list li{margin:2px 0}.source-links{display:grid;gap:5px;min-width:210px}.source-links a{font-size:12px;line-height:1.35}.score-judgment{margin:16px 0 0;padding:14px 16px;border-left:4px solid var(--amber);background:#fff8e6;line-height:1.65}.score-formula{color:var(--muted);font-size:12px;line-height:1.65;margin:12px 0 0}.score-dates{display:flex;gap:8px 16px;flex-wrap:wrap;margin:0 0 14px;color:var(--muted);font-size:12px}
@media(max-width:1100px){#positionSection .table-wrap{overflow:visible;border:0;background:transparent}.position-table{display:block;min-width:0;white-space:normal}.position-table thead{display:none}.position-table tbody,.position-table tr,.position-table td{display:block;width:100%}.position-table tr{margin-bottom:14px;padding:10px 0;border:1px solid var(--line);background:#fff}.position-table td{display:grid;grid-template-columns:125px minmax(0,1fr);gap:10px;padding:7px 12px;border-bottom:0;text-align:left}.position-table td::before{content:attr(data-label);color:var(--muted);font-size:12px;font-weight:700}.position-table td[data-label="目前依據"]{min-width:0!important}.position-table input[type=number]{width:100%;max-width:160px}.operation-reminder{min-width:0}.position-empty{display:block!important;padding:18px 12px!important}.position-empty::before{content:none}}
@media(max-width:700px){.score-dialog-body{padding:14px 12px 20px}.score-dialog-head{padding:15px 12px}.score-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.score-summary div:nth-child(2){border-right:0}.score-summary div:nth-child(-n+2){border-bottom:1px solid var(--line)}.decision-legend{grid-template-columns:1fr}.decision-legend div+div{border-left:0;border-top:1px solid var(--line)}.position-table td{grid-template-columns:100px minmax(0,1fr);padding:7px 10px}}
@media(max-width:1100px){.position-list-head{display:none}.position-card{grid-template-columns:190px minmax(0,1fr)}.position-card section:nth-child(3){border-left:0;padding-left:0}.position-card .position-trigger-pane,.position-card .position-reasons-pane{padding-top:14px;border-top:1px solid var(--line)}.position-board-footer{align-items:flex-start;flex-direction:column}.position-board-disclaimer{text-align:left}}
@media(max-width:760px){.position-board-head{display:block;padding:21px 18px}.position-board-head h2{font-size:25px}.position-view-switch{margin-top:16px;width:100%}.position-view-switch span,.position-view-switch a{min-width:0}.position-board-body{padding:16px 12px}.position-summary{grid-template-columns:1fr 1fr;gap:8px}.position-summary-card{padding:12px}.position-priority-note{align-items:flex-start}.position-card{grid-template-columns:1fr;gap:14px;padding:15px 14px}.position-card section+section{padding:14px 0 0;border-left:0;border-top:1px solid var(--line)}.position-action-pane{align-items:flex-start}.position-trigger-box{grid-template-columns:1fr}.position-board-footer{gap:10px}.position-board-footer .position-actions{width:100%}.position-action-button{flex:1 1 140px}.position-board-disclaimer{font-size:10px}}
</style>
<style>
.score-events td:nth-child(2){white-space:normal}
@media(max-width:900px){.score-detail-wrap{overflow:visible;border:0}.score-breakdown{display:block;min-width:0}.score-breakdown thead{display:none}.score-breakdown tbody,.score-breakdown tr,.score-breakdown td{display:block;width:100%}.score-breakdown tr{padding:12px 0;border-bottom:1px solid var(--line)}.score-breakdown tr:first-child{border-top:1px solid var(--line)}.score-breakdown td{padding:4px 6px;border-bottom:0}.score-breakdown td:first-child{font-size:15px;min-width:0}.score-breakdown td:nth-child(2){font-size:18px;margin-bottom:5px}.source-links{min-width:0;margin-top:6px}.source-links a{overflow-wrap:anywhere}}
.position-quote-stamp{display:block;margin-top:3px;color:var(--muted);font-size:10px;line-height:1.3}
.position-live-observation{display:block;width:100%;margin:8px 0 0;padding:8px 9px;border-left:3px solid #aa7625;border-radius:4px;background:#fff8e8;color:#694d17;font-size:11px;line-height:1.45;overflow-wrap:anywhere}.position-live-observation[data-live-state="clear"]{border-left-color:#397866;background:#f3f8f4;color:#244b3c}.position-live-observation[data-live-state="below"]{border-left-color:#b85c3a;background:#fff1ec;color:#783b2b}.position-live-observation[data-live-state="inactive"]{border-left-color:#8b9c92;background:#f4f6f5;color:#52625a}
</style>
<style>
body.auth-locked{overflow:hidden}.app-shell--hidden{visibility:hidden;height:100vh;overflow:hidden}.login-gate{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:20px;background:rgba(7,14,11,.97);color:#f4f7f5}.login-gate--hidden{display:none}.login-frame{position:relative;width:min(100%,400px);padding:2px;border-radius:8px;background:#111c17;box-shadow:0 24px 70px rgba(0,0,0,.5);overflow:hidden}.login-border-svg{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}.login-border-stroke{fill:none;stroke:url(#loginBorderGradient);stroke-width:3;stroke-linecap:round;opacity:.95;filter:drop-shadow(0 0 7px rgba(201,168,91,.28)) drop-shadow(0 0 11px rgba(82,178,136,.22))}.login-panel{position:relative;z-index:1;padding:28px;border-radius:6px;background:#102219;border:1px solid rgba(255,255,255,.06)}.login-panel h2{margin:0;font-size:24px;text-align:center}.login-panel>p:first-of-type{margin:8px 0 0;color:#b9c8c0;text-align:center;font-size:13px}.login-form{display:grid;gap:13px;margin-top:22px}.login-field{display:grid;gap:6px;color:#d8e2dc;font-size:13px;font-weight:700}.login-form input[type=text],.login-form input[type=password]{width:100%;height:42px;border:1px solid rgba(255,255,255,.16);border-radius:4px;padding:0 12px;background:#0b1711;color:#fff;font:inherit}.login-form input:focus{outline:2px solid #6fb591;outline-offset:1px}.login-submit{height:42px;border:1px solid #c9a85b;border-radius:4px;background:#c9a85b;color:#102219;font:inherit;font-weight:800;cursor:pointer}.login-submit:hover,.login-submit:focus-visible{background:#e0c477;border-color:#e0c477}.remember-me{display:flex;align-items:center;gap:7px;color:#b9c8c0;font-size:13px;cursor:pointer}.remember-me input{width:17px;height:17px;accent-color:#c9a85b}.login-status{min-height:20px;margin:14px 0 0;color:#aebcb5;font-size:13px;text-align:center}.login-status.error{color:#ffb9b2}.header-row{display:flex;align-items:flex-start;justify-content:space-between;gap:18px}.header-row h1{min-width:0}.logout-button{flex:0 0 auto;height:38px;border:1px solid #83988d;border-radius:4px;padding:0 12px;background:transparent;color:#fff;font:inherit;font-weight:700;cursor:pointer}.logout-button:hover,.logout-button:focus-visible{border-color:#c9a85b;background:rgba(201,168,91,.13)}@media(max-width:560px){.login-panel{padding:24px 18px}.login-panel h2{font-size:21px}.header-row{display:block}.logout-button{margin-top:8px}}
</style>
<style>
 .horizon-mini{display:flex;gap:5px;flex-wrap:wrap;margin-top:10px}.horizon-mini span{padding:4px 6px;border:1px solid var(--line);border-radius:4px;color:var(--muted);font-size:10px}.horizon-mini span.is-primary{border-color:#91b5a1;background:#edf7f1;color:var(--green)}.horizon-mini b{font-size:11px}.position-action-pane>small:first-child{margin:0 0 8px}.position-action-pane .position-action-badge+small{margin-top:13px}.position-trigger-pane>p:first-of-type{margin-top:7px}.score-horizon-note{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 16px}.score-horizon-note div{padding:11px 12px;border:1px solid var(--line);border-radius:5px;background:#f8faf9;color:var(--muted);font-size:12px;line-height:1.55}.score-horizon-note b{display:block;margin-bottom:3px;color:var(--ink)}.score-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:18px 0 12px;border-bottom:1px solid var(--line)}.score-tabs button{border:1px solid var(--line);border-bottom:0;border-radius:5px 5px 0 0;background:#f3f6f4;color:var(--muted);padding:10px 13px;font:inherit;font-weight:800;cursor:pointer}.score-tabs button.is-active,.score-tabs button:focus-visible{background:var(--green);color:#fff;border-color:var(--green);outline:2px solid #c9a85b;outline-offset:2px}.score-tab-intro{display:flex;justify-content:space-between;gap:18px;align-items:center;padding:14px 16px;border:1px solid var(--line);background:#f8faf9}.score-tab-intro div{display:grid;gap:4px}.score-tab-intro span,.score-tab-facts span{color:var(--muted);font-size:12px}.score-tab-intro strong{font-size:30px;color:var(--green);white-space:nowrap}.score-tab-intro strong small{font-size:13px;color:var(--muted)}.score-tab-facts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 14px}.score-tab-facts span{padding:10px 12px;border:1px solid var(--line);background:#fff;line-height:1.55}.score-tab-facts b{display:block;color:var(--ink);margin-bottom:2px}.score-detail-meta{display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin:14px 0 7px}.score-detail-meta span{color:var(--muted);font-size:12px}.long-coverage-note{display:grid;gap:3px;margin:12px 0;padding:11px 13px;border-left:4px solid var(--amber);background:#fff8e6;line-height:1.55}.long-coverage-note span{font-size:12px;color:var(--muted)}.cross-horizon-reading{margin-top:16px;padding:14px 16px;border:1px solid #b9cdbf;background:#f1f7f4;line-height:1.6}.cross-horizon-reading p{margin:5px 0 0}.score-link{color:var(--blue)}@media(max-width:700px){.score-horizon-note{grid-template-columns:1fr}.score-tab-facts{grid-template-columns:1fr}.score-detail-meta{display:block}.score-detail-meta span{display:block;margin-top:4px}}
 .horizon-mini{display:flex;gap:5px;flex-wrap:wrap;margin-top:10px}.horizon-mini span{padding:4px 6px;border:1px solid var(--line);border-radius:4px;color:var(--muted);font-size:10px}.horizon-mini span.is-primary{border-color:#91b5a1;background:#edf7f1;color:var(--green)}.horizon-mini b{font-size:11px}.position-action-pane>small:first-child{margin:0 0 8px}.position-action-pane .position-action-badge+small{margin-top:13px}.position-trigger-pane>p:first-of-type{margin-top:7px}.score-horizon-note{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 16px}.score-horizon-note div{padding:11px 12px;border:1px solid var(--line);border-radius:5px;background:#f8faf9;color:var(--muted);font-size:12px;line-height:1.55}.score-horizon-note b{display:block;margin-bottom:3px;color:var(--ink)}.score-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:18px 0 12px;border-bottom:1px solid var(--line)}.score-tabs button{border:1px solid var(--line);border-bottom:0;border-radius:5px 5px 0 0;background:#f3f6f4;color:var(--muted);padding:10px 13px;font:inherit;font-weight:800;cursor:pointer}.score-tabs button.is-active,.score-tabs button:focus-visible{background:var(--green);color:#fff;border-color:var(--green);outline:2px solid #c9a85b;outline-offset:2px}.score-tab-intro{display:flex;justify-content:space-between;gap:18px;align-items:center;padding:14px 16px;border:1px solid var(--line);background:#f8faf9}.score-tab-intro div{display:grid;gap:4px}.score-tab-intro span,.score-tab-facts span{color:var(--muted);font-size:12px}.score-tab-intro strong{font-size:30px;color:var(--green);white-space:nowrap}.score-tab-intro strong small{font-size:13px;color:var(--muted)}.score-tab-facts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 14px}.score-tab-facts span{padding:10px 12px;border:1px solid var(--line);background:#fff;line-height:1.55}.score-tab-facts b{display:block;color:var(--ink);margin-bottom:2px}.score-detail-meta{display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin:14px 0 7px}.score-detail-meta span{color:var(--muted);font-size:12px}.long-coverage-note{display:grid;gap:3px;margin:12px 0;padding:11px 13px;border-left:4px solid var(--amber);background:#fff8e6;line-height:1.55}.long-coverage-note span{font-size:12px;color:var(--muted)}.cross-horizon-reading{margin-top:16px;padding:14px 16px;border:1px solid #b9cdbf;background:#f1f7f4;line-height:1.6}.cross-horizon-reading p{margin:5px 0 0}.score-link{color:var(--blue)}.table-sort-button{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;color:inherit;padding:2px 3px;font:inherit;font-weight:800;cursor:pointer;white-space:nowrap}.table-sort-button:hover,.table-sort-button:focus-visible{color:var(--green);text-decoration:underline;text-underline-offset:3px;outline:2px solid #c9a85b;outline-offset:2px}.sort-indicator{font-size:12px;color:var(--green)}@media(max-width:700px){.score-horizon-note{grid-template-columns:1fr}.score-tab-facts{grid-template-columns:1fr}.score-detail-meta{display:block}.score-detail-meta span{display:block;margin-top:4px}}
</style>
<style>
/* Keep decision information compact and useful as the browser narrows. */
.position-card{grid-template-columns:190px 190px minmax(0,1fr)}
 .position-stock-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;cursor:grab;user-select:none}.position-stock-title:active{cursor:grabbing}.position-stock-title a{cursor:pointer;user-select:text}.position-card.is-dragging{opacity:.45}.position-card.is-drag-over{outline:3px solid #c9a85b;outline-offset:2px}.position-reorder{display:inline-flex;gap:4px;margin-left:auto}.position-reorder-button{min-width:34px;height:30px;padding:0 7px;border:1px solid #9eada5;border-radius:4px;background:#fff;color:var(--blue);font:inherit;font-weight:800;cursor:pointer}.position-reorder-button span{font-size:11px}.position-reorder-button:hover,.position-reorder-button:focus-visible{background:#e9f0ec;border-color:var(--green);outline:2px solid #c9a85b;outline-offset:1px}.position-reorder-button:disabled{color:#9aa7a0;border-color:#d8dfdb;background:#f3f6f4;cursor:not-allowed;outline:0}
.position-action-pane small,.position-action-pane strong,.position-trigger-pane>strong,.position-reasons-pane>strong{max-width:100%;overflow-wrap:anywhere}
.position-decision-pane{display:grid;grid-template-columns:minmax(260px,1.15fr) minmax(210px,.85fr);gap:18px;align-items:start}
.position-decision-pane .position-trigger-pane,.position-decision-pane .position-reasons-pane{padding:0;border:0}
.position-decision-pane .position-reasons-pane{min-width:0}
.position-holding-plan{margin:12px 0 0;padding:10px 11px;border-left:3px solid #91b5a1;background:#f3f8f5;color:#405249;font-size:12px;line-height:1.58}
.position-holding-plan b{display:block;margin-bottom:3px;color:var(--ink)}
@media (min-width:761px) and (max-width:1180px){
  .position-card{grid-template-columns:minmax(190px,.8fr) minmax(0,1.5fr);grid-template-areas:"stock action" "decision decision";align-items:start}
  .position-card>section:nth-child(1){grid-area:stock}
  .position-card>section:nth-child(2){grid-area:action}
  .position-card>section:nth-child(3){grid-area:decision;padding:14px 0 0;border-left:0;border-top:1px solid var(--line)}
  .position-card .position-decision-pane{grid-template-columns:minmax(260px,1.15fr) minmax(210px,.85fr)}
}
@media (min-width:761px) and (max-width:900px){
  .position-card .position-decision-pane{grid-template-columns:1fr}
  .position-decision-pane .position-reasons-pane{padding-top:14px;border-top:1px solid var(--line)}
}
@media (max-width:760px){
  .position-card{grid-template-columns:1fr;gap:14px}
  .position-card .position-action-pane,.position-card .position-decision-pane{min-width:0}
  .position-card .position-decision-pane{grid-template-columns:1fr}
  .position-decision-pane .position-reasons-pane{padding-top:14px;border-top:1px solid var(--line)}
  .position-action-pane small,.position-action-pane strong,.position-trigger-pane>strong{overflow-wrap:anywhere}
}
.decision-rail{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 28px;padding:12px;border:1px solid #d4e0d8;border-radius:var(--radius-lg);background:linear-gradient(135deg,#eaf4ed 0%,#f8fbf8 68%,#f8f1df 100%);box-shadow:var(--shadow)}
.decision-rail-item{display:grid;grid-template-columns:30px minmax(0,1fr);gap:9px;align-items:start;min-width:0;padding:12px 11px;border:1px solid rgba(20,96,63,.13);border-radius:10px;background:rgba(255,255,255,.84);color:var(--ink);text-decoration:none;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}
.decision-rail-item:hover,.decision-rail-item:focus-visible{transform:translateY(-2px);border-color:var(--green);box-shadow:0 8px 18px rgba(18,37,29,.12);outline:none}
.decision-rail-step{display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:var(--green-deep);color:#fff;font-size:11px;font-weight:800;letter-spacing:.5px}
.decision-rail-item.is-caution .decision-rail-step{background:#a8731d}.decision-rail-item.is-positive .decision-rail-step{background:#207b52}.decision-rail-item.is-data .decision-rail-step{background:#316b8a}
.decision-rail-item small{display:block;color:#5d6a63;font-size:11px;font-weight:700;line-height:1.35}.decision-rail-item strong{display:block;margin-top:3px;color:#153e2e;font-size:14px;line-height:1.35}.decision-rail-item em{display:block;margin-top:4px;color:#53655b;font-size:12px;font-style:normal;line-height:1.45}
.decision-rail-item.is-caution{border-color:#e4c98f;background:#fffaf0}.decision-rail-item.is-caution strong{color:#7a5516}.decision-rail-item.is-data{border-color:#c8dbe4}
.quick-gate{border-radius:10px;box-shadow:0 3px 10px rgba(18,37,29,.06)}
.quick-controls{position:sticky;top:0;z-index:8;margin:18px 0 8px;padding:10px 0;background:linear-gradient(180deg,var(--paper) 70%,rgba(243,247,244,.82));backdrop-filter:blur(7px)}
.quick-controls input,.quick-controls select{border-radius:9px;min-height:42px}.quick-controls input{box-shadow:inset 0 1px 2px rgba(18,37,29,.04)}
.quick-card{box-shadow:0 5px 18px rgba(18,37,29,.07)}.quick-card:hover{transform:translateY(-3px)}
.quick-count-badge{font-weight:800;color:var(--green-deep)}
.score-dates span{padding:6px 9px;border:1px solid #d7e1da;border-radius:7px;background:#f8faf9;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.score-dates span:hover{transform:translateY(-1px);border-color:#8eaf9d;box-shadow:0 5px 12px rgba(18,37,29,.08)}
.score-summary{gap:8px;border:0;background:transparent}.score-summary div{border:1px solid var(--line);border-top:4px solid var(--blue);border-radius:8px;background:#fff;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.score-summary div:nth-child(1){border-top-color:var(--amber)}.score-summary div:nth-child(2){border-top-color:var(--green);background:#f1f8f4}.score-summary div:nth-child(3){border-top-color:var(--blue)}.score-summary div:nth-child(4){border-top-color:var(--gold)}.score-summary div:last-child{border-right:1px solid var(--line)}.score-summary div:hover{transform:translateY(-2px);border-color:#8eaf9d;box-shadow:var(--shadow-hover)}
.score-judgment{border-radius:8px;box-shadow:0 4px 12px rgba(150,103,15,.08);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.score-judgment:hover{transform:translateY(-2px);box-shadow:var(--shadow-hover);border-left-color:var(--gold)}
.decision-strip{gap:8px;border:0;background:transparent}.decision-strip span{border:1px solid var(--line);border-radius:8px;background:#fff;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.decision-strip span+span{border-left:1px solid var(--line)}.decision-strip span:hover{transform:translateY(-2px);border-color:#8eaf9d;box-shadow:var(--shadow)}
.position-toggle{transition:background .16s ease,border-color .16s ease,box-shadow .16s ease}.position-toggle:hover,.position-toggle:focus-within{background:#eef7f1;border-color:#8eaf9d;box-shadow:var(--shadow)}.position-toggle:focus-within{outline:3px solid var(--gold);outline-offset:2px}
.score-tabs button{transition:transform .16s ease,background .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease}.score-tabs button:hover{transform:translateY(-2px);background:#e9f2ec;color:var(--green);border-color:#8eaf9d;box-shadow:0 5px 12px rgba(18,37,29,.1)}.score-tabs button:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.score-tab-intro,.score-tab-facts span,.long-coverage-note,.cross-horizon-reading{transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.score-tab-intro:hover,.score-tab-facts span:hover,.long-coverage-note:hover,.cross-horizon-reading:hover{transform:translateY(-2px);border-color:#8eaf9d;box-shadow:var(--shadow)}
.score-breakdown tbody tr{transition:background-color .14s ease}.score-breakdown tbody tr:hover td{background:#f1f8f4}.score-breakdown a:focus-visible{outline:3px solid var(--gold);outline-offset:2px;border-radius:3px}
.source-audit{border-radius:12px;box-shadow:var(--shadow);transition:box-shadow .18s ease,border-color .18s ease}.source-audit[open]{border-color:#a8bcb0;box-shadow:var(--shadow-hover)}.source-audit>summary{padding:10px 12px;border-radius:8px;color:var(--green-deep);font-weight:800;transition:background .16s ease,color .16s ease,box-shadow .16s ease}.source-audit>summary:hover{background:#eef7f1;color:var(--green)}.source-audit>summary:focus-visible{outline:3px solid var(--gold);outline-offset:2px;background:#eef7f1}.source-audit>.warning,.source-audit>.quote-phase-banner{border-radius:9px;box-shadow:0 4px 12px rgba(18,37,29,.06);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease,background .16s ease}.source-audit>.warning:hover,.source-audit>.quote-phase-banner:hover{transform:translateY(-2px);box-shadow:var(--shadow-hover)}.source-audit>.warning{border-left-width:4px}.source-audit>.warning-scope{border-left-color:#6b7d8d;background:#f3f7fa}.source-audit>.warning-news{border-left-color:#7b6a9e;background:#f6f3fb}.source-audit>.warning-stale,.source-audit>.warning-active{border-left-color:var(--amber);background:#fff8e6}.source-audit>.warning-history{border-left-color:var(--blue);background:#f1f7fa}.source-audit>.warning-financial{border-left-color:#8b6b2c;background:#fffaf0}.source-audit>.warning-boundary{border-left-color:var(--green);background:#f1f7f4}.source-audit>.warning details summary{display:inline-block;margin-top:7px;padding:4px 7px;border-radius:5px;color:var(--green-deep);font-weight:800;transition:background .16s ease,box-shadow .16s ease}.source-audit>.warning details summary:hover{background:#e8f2ea;box-shadow:0 3px 8px rgba(18,37,29,.1)}.source-audit>.warning details summary:focus-visible{outline:3px solid var(--gold);outline-offset:2px}.source-audit>.warning details p{margin:8px 0 0;color:var(--muted);line-height:1.6}
.summary-grid div,.decision-legend div,.position-summary-card,.position-priority-note,.framework-note{transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease,background .16s ease}.summary-grid div:hover,.decision-legend div:hover,.position-summary-card:hover,.position-priority-note:hover,.framework-note:hover{transform:translateY(-2px);border-color:#8eaf9d;box-shadow:var(--shadow-hover)}.summary-grid div{border-radius:8px}.decision-legend div{border-radius:8px}.position-summary-card{border-radius:8px}.position-priority-note{border-radius:8px}
.filters input,.filters select{transition:border-color .16s ease,box-shadow .16s ease,background .16s ease}.filters input:hover,.filters select:hover{border-color:#8eaf9d;box-shadow:0 3px 9px rgba(18,37,29,.08)}.filters input:focus-visible,.filters select:focus-visible{outline:3px solid var(--gold);outline-offset:2px;border-color:var(--green)}
.horizon-score-strip span,.score-horizon-note div,.position-trigger-box,.position-reason-chips span,.quick-action{transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease,background-color .16s ease}.horizon-score-strip span:hover,.score-horizon-note div:hover,.position-trigger-box:hover,.position-reason-chips span:hover,.quick-action:hover{transform:translateY(-2px);border-color:#8eaf9d;box-shadow:var(--shadow)}.horizon-score-strip span:hover,.score-horizon-note div:hover{background:#f1f8f4}.position-trigger-box:hover{background:#eef7f1}.position-reason-chips span:hover{background:#eef7f1;color:var(--green-deep)}.quick-action:hover{background:#e1f1e7}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition-duration:.01ms!important;animation-duration:.01ms!important;animation-iteration-count:1!important}}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
@media(max-width:900px){.decision-rail{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.decision-rail{grid-template-columns:1fr;gap:8px;margin-bottom:22px;padding:8px}.decision-rail-item{padding:10px}.quick-controls{top:0;padding:8px 0;background:linear-gradient(180deg,var(--paper) 78%,rgba(243,247,244,.9))}}
.stock-link{display:inline-flex;align-items:baseline;gap:2px;text-decoration:underline;text-decoration-color:rgba(37,95,133,.5);text-decoration-thickness:1px;text-underline-offset:3px}.stock-link::after{content:' ↗';font-size:.72em;font-weight:700;line-height:1}.stock-link:hover,.stock-link:focus-visible{color:var(--green);text-decoration-color:currentColor}.score-dialog-head .stock-link{color:var(--ink);text-decoration-color:var(--gold)}.score-dialog-head .stock-link:hover,.score-dialog-head .stock-link:focus-visible{color:var(--green)}
${internationalUi.styles}
${etfIncomePlanner.styles}
${newsPricingRadar.styles}
html{scroll-behavior:smooth}
#internationalContext,#etfIncomePlanner,#newsPricingRadar,#quickGuide,#sourceAudit,#positionSection,#top30Section,#fullRankingSection,#horizonFramework{scroll-margin-top:18px}
body{--rail-w:232px}
body.rail-collapsed{--rail-w:56px}
body:not(.auth-locked){padding-left:var(--rail-w)}
body:not(.auth-locked) header{padding-left:calc(var(--rail-w) + max(24px,calc((100vw - var(--rail-w) - 1240px)/2)))}
.page-jump-nav{position:fixed;z-index:70;left:0;top:0;bottom:0;width:var(--rail-w);display:flex;flex-direction:column;gap:9px;padding:14px 10px 12px;border-right:1px solid #d5e3da;background:rgba(248,252,249,.9);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:5px 0 16px rgba(13,63,43,.05);overflow:hidden}
.page-jump-toggle{display:flex;align-items:center;gap:8px;width:100%;padding:9px 10px;border:1px solid rgba(201,168,91,.65);border-radius:10px;background:linear-gradient(165deg,#14603f 0%,#0d3f2b 100%);color:#fff;font:inherit;font-weight:800;cursor:pointer;box-shadow:0 8px 18px rgba(13,63,43,.18);transition:box-shadow .16s ease,background .16s ease}
.page-jump-toggle:hover{box-shadow:0 12px 24px rgba(13,63,43,.26);background:linear-gradient(165deg,#1b7a52 0%,#14603f 100%)}
.page-jump-toggle:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.page-jump-icon{font-size:14px;line-height:1}
.page-jump-label{font-size:12.5px;letter-spacing:.04em;white-space:nowrap}
.page-jump-panel{position:static;display:flex;flex-direction:column;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 2px 0 0}
.page-jump-panel[hidden]{display:flex}
.page-jump-head{margin:0 0 8px;padding:0 2px 8px;border-bottom:1px solid #dbe8e0}
.page-jump-head b{display:block;color:var(--green-deep);font-size:13px;letter-spacing:.03em}
.page-jump-head small{display:block;margin-top:3px;color:var(--muted);font-size:11.5px;line-height:1.45}
.page-jump-list{list-style:none;margin:0;padding:0;display:grid;gap:2px;align-content:start}
.page-jump-list a{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px;align-items:start;padding:8px 9px;border:1px solid transparent;border-radius:9px;color:var(--ink);text-decoration:none;transition:background .14s ease,border-color .14s ease,box-shadow .14s ease}
.page-jump-list a:hover{background:rgba(238,247,241,.95);border-color:#cfe2d8}
.page-jump-list a:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.page-jump-list .page-jump-step{display:grid;place-items:center;width:22px;height:22px;border-radius:7px;background:#e7f0ea;color:var(--green-deep);font-size:10.5px;font-weight:800}
.page-jump-list strong{display:block;font-size:13px;font-weight:800;line-height:1.35}
.page-jump-list small{display:block;margin-top:2px;color:var(--muted);font-size:11px;line-height:1.4}
.page-jump-list a.is-active{background:linear-gradient(135deg,rgba(234,244,237,.98) 0%,rgba(248,241,223,.98) 100%);border-color:#cddfd3;box-shadow:inset 3px 0 0 var(--green)}
.page-jump-list a.is-active .page-jump-step{background:var(--green);color:#fff}
.page-jump-foot{margin-top:10px;padding-top:9px;border-top:1px solid #dbe8e0}
.page-jump-top{width:100%;padding:8px 10px;border:1px solid #cfdcd4;border-radius:8px;background:rgba(255,255,255,.85);color:var(--green-deep);font:inherit;font-size:12px;font-weight:800;cursor:pointer;transition:background .14s ease,border-color .14s ease,box-shadow .14s ease}
.page-jump-top:hover{background:#eef7f1;border-color:#8eaf9d;box-shadow:0 4px 10px rgba(18,37,29,.09)}
.page-jump-top:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
[id][tabindex="-1"]:focus{outline:none}
body.rail-collapsed .page-jump-nav{padding:12px 7px 10px}
body.rail-collapsed .page-jump-toggle{justify-content:center;padding:9px 0}
body.rail-collapsed .page-jump-label{display:none}
body.rail-collapsed .page-jump-head{margin:0;padding:0 0 6px;min-height:0;border-bottom:1px solid #dbe8e0}
body.rail-collapsed .page-jump-head b,body.rail-collapsed .page-jump-head small{display:none}
body.rail-collapsed .page-jump-list a{grid-template-columns:1fr;justify-items:center;padding:6px 0}
body.rail-collapsed .page-jump-list .page-jump-step{width:30px;height:30px;font-size:11.5px}
body.rail-collapsed .page-jump-list a>span:last-child{display:none}
body.rail-collapsed .page-jump-foot{display:none}
@media(max-width:1180px) and (min-width:901px){body{--rail-w:200px}body.rail-collapsed{--rail-w:54px}}
@media(max-width:900px){
body{--rail-w:0px}
body:not(.auth-locked){padding-left:0}
body:not(.auth-locked) header{padding-left:max(24px,calc((100vw - 1240px)/2))}
.page-jump-nav{top:auto;bottom:14px;left:12px;width:auto;max-width:calc(100vw - 24px);padding:0;border:0;background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:none;overflow:visible}
.page-jump-toggle{width:auto;padding:11px 15px;border-radius:999px;border:1px solid rgba(201,168,91,.75)}
.page-jump-panel{position:absolute;left:0;bottom:calc(100% + 10px);width:min(82vw,268px);max-height:min(62vh,430px);padding:12px;border:1px solid #cfdcd4;border-radius:14px;background:rgba(255,255,255,.97);box-shadow:0 20px 46px rgba(13,63,43,.24);overflow:auto}
.page-jump-panel[hidden]{display:none}
body.rail-collapsed .page-jump-toggle{justify-content:flex-start;padding:11px 15px}
body.rail-collapsed .page-jump-label{display:inline}
body.rail-collapsed .page-jump-head{margin:0 0 8px;padding:0 2px 8px;border-bottom:1px solid #dbe8e0}
body.rail-collapsed .page-jump-head b,body.rail-collapsed .page-jump-head small{display:block}
body.rail-collapsed .page-jump-list a{grid-template-columns:22px minmax(0,1fr);justify-items:stretch;padding:8px 9px}
body.rail-collapsed .page-jump-list a>span:last-child{display:block}
body.rail-collapsed .page-jump-foot{display:block}
}
</style>
<style>
${patternFile('price-pattern.css')}
${patternFile('early-signals.css')}
</style>
</head>
<body class="auth-locked">
<div id="loginGate" class="login-gate">
  <div class="login-frame">
    <svg class="login-border-svg" viewBox="0 0 400 430" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="loginBorderGradient" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="400" y2="0"><stop offset="0%" stop-color="#c9a85b"/><stop offset="33%" stop-color="#52b288"/><stop offset="66%" stop-color="#6aa7cf"/><stop offset="100%" stop-color="#c9a85b"/><animateTransform attributeName="gradientTransform" type="rotate" from="0 200 215" to="360 200 215" dur="7.2s" repeatCount="indefinite"/></linearGradient></defs><rect x="1.5" y="1.5" width="397" height="427" rx="8" ry="8" class="login-border-stroke"/></svg>
    <div class="login-panel">
      <h2>登入專業選股報告</h2><p>請先完成登入</p>
      <form id="loginForm" class="login-form">
        <label class="login-field"><span>帳號</span><input id="loginUsername" type="text" autocomplete="username" required></label>
        <label class="login-field"><span>密碼</span><input id="loginPassword" type="password" autocomplete="current-password" required></label>
        <label class="remember-me"><input id="rememberLogin" type="checkbox"><span>記住登入狀態</span></label>
        <button class="login-submit" type="submit">登入</button>
      </form>
      <p id="loginStatus" class="login-status">請輸入帳號與密碼。</p>
    </div>
  </div>
</div>
<div id="appShell" class="app-shell app-shell--hidden" aria-hidden="true">
<nav class="page-jump-nav" id="pageJumpNav" data-contract="PAGE_JUMP_NAV_V1" aria-label="頁面快速跳轉">
  <button class="page-jump-toggle" id="pageJumpToggle" type="button" aria-expanded="false" aria-controls="pageJumpPanel" title="展開頁面快速跳轉"><span class="page-jump-icon" aria-hidden="true">☰</span><span class="page-jump-label">快速跳轉</span></button>
  <div class="page-jump-panel" id="pageJumpPanel" hidden>
    <p class="page-jump-head"><b>跳到本頁重要區塊</b><small>依頁面順序排列；目前閱讀位置會自動標示。</small></p>
    <ol class="page-jump-list">
      <li><a href="#internationalContext" data-jump-target="internationalContext"><span class="page-jump-step">01</span><span><strong>國際市場脈動</strong><small>先看大盤，再查個股</small></span></a></li>
      <li><a href="#etfIncomePlanner" data-jump-target="etfIncomePlanner"><span class="page-jump-step">02</span><span><strong>ETF 月月配規劃</strong><small>試算每月可領多少</small></span></a></li>
      <li><a href="#newsPricingRadar" data-jump-target="newsPricingRadar"><span class="page-jump-step">03</span><span><strong>消息起漲觀察雷達</strong><small>有消息，股價有跟上嗎？</small></span></a></li>
      <li><a href="#quickGuide" data-jump-target="quickGuide"><span class="page-jump-step">04</span><span><strong>個股快速操作</strong><small>查一檔，看下一步</small></span></a></li>
      <li><a href="#sourceAudit" data-jump-target="sourceAudit"><span class="page-jump-step">05</span><span><strong>資料更新與缺漏</strong><small>哪些資料還沒更新？</small></span></a></li>
      <li><a href="#positionSection" data-jump-target="positionSection"><span class="page-jump-step">06</span><span><strong>持股決策總覽</strong><small>續抱、加碼或減碼？</small></span></a></li>
      <li><a href="#top30Section" data-jump-target="top30Section"><span class="page-jump-step">07</span><span><strong>買點掃描與前30名</strong><small>先看誰符合條件</small></span></a></li>
      <li><a href="#fullRankingSection" data-jump-target="fullRankingSection"><span class="page-jump-step">08</span><span><strong>完整股票排名</strong><small>找股票、比名次</small></span></a></li>
      <li><a href="#horizonFramework" data-jump-target="horizonFramework"><span class="page-jump-step">09</span><span><strong>分數怎麼看</strong><small>短、中、長期差在哪？</small></span></a></li>
    </ol>
    <div class="page-jump-foot"><button class="page-jump-top" id="pageJumpTop" type="button">回到本頁最上面</button></div>
  </div>
</nav>
<header><div class="header-row"><h1>ETF持有普通股多因子研究報告 <span class="system-credit">(系統設計：fricachai)</span></h1><button class="logout-button" id="logoutButton" type="button">登出</button></div><p>整合國際市場與臺股證據，快速查看進場條件、持有動作與風險。</p><div class="header-status">個股價格 ${escapeHtml(report.meta.liveFreeze)} · 本次發布 ${escapeHtml(report.meta.generatedAt)}</div><details class="freeze-details"><summary>各項資料時間</summary><div class="freeze"><span>報告產生 <b>${escapeHtml(report.meta.generatedAt)}</b></span><span>事件檢查 <b>${escapeHtml(report.meta.eventCheckedAt)}</b></span><span>Yahoo新聞 <b>${escapeHtml(newsStatusLabel)} ${fmt(report.meta.yahooNewsCoverageRate, 1)}%</b></span><span>ETF資料 <b>${escapeHtml(report.meta.etfDate)}</b></span><span>ETF來源快照 <b>${escapeHtml(report.meta.etfSourceGeneratedAt || '未提供')}</b></span><span>法人買賣超 <b>${escapeHtml(report.meta.institutionalDate)}</b></span><span>外資持股 <b>${escapeHtml(report.meta.foreignHoldingDate)}</b></span><span>信用交易 <b>${escapeHtml(report.meta.creditDate)}</b></span><span>集保分級 <b>${escapeHtml(report.meta.tdccDate)}</b></span><span>價量／估值 <b>${escapeHtml(report.meta.marketDate)}</b></span><span>${escapeHtml(report.meta.priceLabel || '最新報價')}凍結 <b>${escapeHtml(report.meta.liveFreeze)}</b></span></div></details></header>
<main>
${patternFile('price-pattern.html')}
${decisionRail}
${internationalUi.renderInternationalContext(report.internationalContext)}
${etfIncomePlanner.renderEtfIncomePlanner(report.etfIncome,snapshot.funds)}
${newsPricingRadar.renderPricingRadar(report.pricingRadar)}
<div class="quick-gate ${report.meta.activeEtfDataComplete ? '' : 'is-warning'}">主動ETF當日資料 ${report.meta.activeUpdated}/${report.meta.activeEtfs}｜${report.meta.activeEtfDataComplete ? '依個股條件判斷新部位' : '部分來源尚未完成核對：新部位只採個股完整門檻'}｜<a href="#sourceAudit">查看來源與補強狀態</a></div>
${internationalUi.quickGuideHtml}
<details class="source-audit" id="sourceAudit"><summary>臺股資料更新與缺漏</summary>
<p class="section-lead">先比對股價和 ETF 持股的日期，再看缺了哪些資料。兩者若不同日，請分開判讀。</p>
${degradedNewsNotice}
${marketScopeNotice}
${quotePhaseNotice}
<div class="warning warning-history"><b>外資持股紀錄：</b>證交所提供 ${report.meta.foreignHoldingHistoryDays} 個交易日的資料。至少要有 11 日，才能比較 10 日前後的差別。</div>
<div class="warning warning-active"><b>主動式 ETF 更新進度：</b>${report.meta.activeUpdated}/${report.meta.activeEtfs} 檔（${fmt(report.meta.activeCoverageRate, 1)}%）。${report.meta.activeEtfDataComplete ? '完整，可用來判斷能否新買。' : `部分來源尚未完成核對：${escapeHtml(report.meta.activeStaleEtfs.map(etf => `${etf.code} ${etf.name}`).join('、'))}；新部位只在個股完整門檻與承接區同時成立時執行。`}</div>
${staleEtfNotice}
<div class="warning warning-financial" id="financialCoverageBanner"><b>季報申報過渡期：</b>官方最新申報季為 ${escapeHtml(report.meta.financialCurrentPeriod || '未確認')}；${report.meta.financialCurrentCount} 檔採用本次官方資料，${report.meta.financialFallbackCount} 檔沿用已核對的同季或前一季資料，${report.meta.financialUnavailableCount} 檔改看其他可查證的條件。個股評分明細會標示實際季別與來源狀態，不把歷史資料冒充本次新取得資料。</div>
<div class="warning warning-boundary"><b>資料邊界：</b>研究母體是 ${report.meta.etfCount} 檔 ETF 所持有且可辨識的 ${report.meta.stockCount} 檔上市／上櫃普通股，已涵蓋本次 ETF 持股資料中的 ${report.meta.allEtfHeldStocks} 檔可辨識四碼普通股（上市 ${report.meta.twseHeldStockCount} 檔／上櫃 ${report.meta.tpexHeldStockCount} 檔）。ETF持股母體來自B級籌碼小宇快照（${escapeHtml(report.meta.etfSourceGeneratedAt || '未提供')}），證交所／櫃買中心官方清單只確認市場別，尚未逐檔與投信官方持股清單對帳。主動ETF是否可用於新建部位，僅以上方「主動ETF當日完整性」的明確 ${report.meta.activeUpdated}/${report.meta.activeEtfs} 門檻判定；其餘ETF的實際持股日期與落後曝險見上方日期覆蓋說明。上櫃股票的上市專屬官方欄位若無資料會保留缺漏，不以中性值補造。ETF 20日只作背景、10日看延續、5日看轉折。法人買賣超最新窗來源為 ${escapeHtml(report.meta.institutionalSource)}，官方未滿20日時才以B級歷史補齊；外資持股存量仍與買賣超流量分開。宏觀、信用交易與集保是獨立覆蓋，不重複灌入100分。評分是研究優先排序，不是保證報酬或個人化投資建議。</div>

</details>
<details class="source-audit"><summary>臺灣景氣與貨幣背景</summary><section class="section"><h2>宏觀與市場環境覆蓋</h2><p class="section-lead">狀態：<b>${escapeHtml(report.macroOverlay.status)}</b>（訊號分數 ${fmt(report.macroOverlay.signalScore, 0)}）。本層使用官方公開資料，只調整研究時的環境認知，不直接改個股100分與排名。</p><div class="summary-grid"><div><b>${signed(report.macroOverlay.metrics.exportOrdersYoy, 1, '%')}</b><span>外銷訂單年增｜${escapeHtml(report.macroOverlay.metrics.exportOrdersPeriod)}</span></div><div><b>${signed(report.macroOverlay.metrics.manufacturingYoy, 1, '%')}</b><span>製造業生產年增｜${escapeHtml(report.macroOverlay.metrics.manufacturingPeriod)}</span></div><div><b>${signed(report.macroOverlay.metrics.m1bYoy, 1, '%')}</b><span>M1B年增｜${escapeHtml(report.macroOverlay.metrics.m1bPeriod)}</span></div><div><b>${fmt(report.macroOverlay.metrics.marketBreadth, 1)}%</b><span>上市普通股上漲家數占比｜${report.macroOverlay.metrics.advances}漲／${report.macroOverlay.metrics.declines}跌</span></div></div><p class="framework-note">央行歷史匯率 ${fmt(report.macroOverlay.metrics.usdTwd, 3)}（${escapeHtml(report.macroOverlay.metrics.usdTwdDate)}；近20日變化 ${signed(report.macroOverlay.metrics.usdTwdChange20, 2, '%')}）；匯率時效 ${escapeHtml(report.macroOverlay.fxStatus || '未確認')}。最新期交所參考值見上方匯市卡。重貼現率 ${fmt(report.macroOverlay.metrics.policyRate, 3)}%（生效日 ${escapeHtml(report.macroOverlay.metrics.policyRateDate)}）。</p></section>

</details>
<details class="source-audit"><summary>前三名研究候選與完整說明</summary><section class="section"><h2>本次執行的前三名研究候選</h2><p class="section-lead">這是依「中期研究分數＋硬門檻」重算後的研究優先順序，不是持倉清單，也不代表掉出名單就該賣出。短期看時機、長期看品質初篩；已開始布局者請勾選追蹤。</p><div class="picks">${topCards}</div><div class="decision-legend"><div><b>尚未持有</b><p>只有「可開始承接」才進入分批布局；等待確認、暫不承接或不建立部位都不應因排名高而追價。</p></div><div><b>已經持有</b><p>先看正常／保護持有、符合加碼條件、降低部位或優先降低風險，再看今天動作與下一次確認；排名變化本身不是賣出條件。</p></div></div></section>

</details>
<section class="section position-board" id="positionSection" aria-labelledby="positionBoardTitle">
   <div class="position-board-head">
     <div><p class="position-board-kicker">PORTFOLIO ACTION BOARD</p><h2 id="positionBoardTitle">持股決策總覽</h2><p>先看「今天動作」，再看什麼情況要調整。拖曳股票可調整順序。</p></div>
    <nav class="position-view-switch" aria-label="持股決策檢視"><span class="is-active" aria-current="page">我已持有</span><a href="#fullRankingSection">我尚未持有</a></nav>
  </div>
  <div class="position-board-body">
    <div class="position-summary" id="positionDecisionSummary" aria-label="持股動作統計">
      <div class="position-summary-card is-trim"><b id="positionSummaryTrimCount">0</b><strong>減碼／出脫</strong><small id="positionSummaryTrimCodes">目前無標的</small></div>
      <div class="position-summary-card is-check"><b id="positionSummaryCheckCount">0</b><strong>等待確認</strong><small id="positionSummaryCheckCodes">目前無標的</small></div>
      <div class="position-summary-card is-hold"><b id="positionSummaryHoldCount">0</b><strong>正常／保護持有</strong><small id="positionSummaryHoldCodes">目前無標的</small></div>
      <div class="position-summary-card is-add"><b id="positionSummaryAddCount">0</b><strong>符合加碼條件</strong><small id="positionSummaryAddCodes">目前無標的</small></div>
    </div>
    <div class="position-priority-note"><b>最高優先</b><span>有重大風險、公司營運或走勢變差時，先看減碼或賣出的條件，暫不加碼。</span></div>
    <div class="position-list-head" aria-hidden="true"><span>股票與現況</span><span>目前狀態／今天動作</span><span>下一步與條件</span><span>主要原因</span></div>
    <div class="position-card-list" id="positionRows"></div>
    <div class="position-board-footer">
      <div class="position-actions"><button class="position-action-button" id="exportPositions" type="button" title="下載布局追蹤JSON備份">&#8595; 下載追蹤備份</button><button class="position-action-button" id="importPositions" type="button" title="從JSON備份匯入布局追蹤">&#8593; 匯入追蹤備份</button><input id="importPositionsFile" type="file" accept="application/json,.json" hidden><span class="position-backup-status" id="positionBackupStatus" role="status" aria-live="polite"></span></div>
      <p class="position-board-disclaimer"><b>何時再看？</b> 看「下一次確認」和「改變條件」。卡片上的價位是觀察範圍，不會自動下單或停損。</p>
    </div>
  </div>
</section>

<section class="section"><h2>篩選覆蓋</h2><div class="summary-grid"><div><b>${report.meta.stockCount}／${report.meta.allEtfHeldStocks}</b><span>本次納入普通股／ETF持股可辨識母體</span></div><div><b>${report.meta.foreignHoldingCovered}</b><span>具官方外資持股趨勢</span></div><div><b>${report.meta.bucketA}</b><span>A級：通過初步布局門檻</span></div><div><b>${report.meta.rejected}</b><span>D級：硬性條件排除</span></div></div></section>

  <section class="section" id="top30Section"><h2>買點掃描與前30名</h2><p class="section-lead">先看「符合買點」，再看「接近買點」還缺什麼。點縮圖可放大。</p><div id="earlyBoard" data-contract="ENTRY_OPPORTUNITIES_V2"></div><h3>前30名與主要風險</h3><p class="section-lead">依中期分數排名。點分數看原因，點欄名切換排序。排名高也要確認買點。</p><div class="table-scroll-tools"><button class="scroll-button" id="top30ScrollLeft" type="button" title="向左捲動" aria-label="前30名表格向左捲動">&#8592;</button><div class="top-scroll" id="top30TopScroll" aria-label="前30名表格水平捲軸"><div class="top-scroll-sizer" id="top30TopScrollSizer"></div></div><button class="scroll-button" id="top30ScrollRight" type="button" title="向右捲動" aria-label="前30名表格向右捲動">&#8594;</button><button class="risk-jump" type="button" aria-controls="top30TableWrap">看風險</button></div><div class="table-wrap top30-table-wrap" id="top30TableWrap"><table class="top30-table" id="top30Table"><thead><tr><th>${sortButton('#','rank')}</th><th>股票</th><th>型態 · ${escapeHtml(snapshot.date.slice(5))} 收盤</th><th>追蹤</th><th>建立新部位</th><th>已經持有</th><th>${sortButton('短期時機','short')}</th><th>${sortButton('中期研究／排名','medium')}</th><th>${sortButton('長期初篩','long')}</th><th>資料健康</th><th>營收YoY</th><th>PE</th><th>ETF 5日</th><th>主動ETF 5日</th><th>外資持股5日</th><th>外資持股10日</th><th>外資買賣超5日</th><th>投信買賣超5日</th><th>RSI</th><th>K／D</th><th>最先注意風險</th></tr></thead><tbody>${topRows}</tbody></table></div></section>

 <section class="section" id="fullRankingSection"><h2>股票排名（${report.meta.stockCount} 檔）</h2><p class="section-lead">輸入代號或名稱，也可選「只看符合買點」。左右滑看更多欄，點縮圖看日 K，點分數看原因。</p><div class="filters"><input aria-label="搜尋股票代號或名稱" id="search" type="search" placeholder="搜尋代號或名稱"><select id="earlyFilter" aria-label="篩選日 K 型態"><option value="">全部型態</option><option value="list">07 買點與候選</option><option value="ready">只看符合買點</option><option value="pattern">純型態轉強</option><option value="up">支撐上行／反彈</option><option value="above">突破／壓力上方</option><option value="pull">回落／測支撐</option><option value="weak">跌破／支撐下方</option><option value="risk">漲幅已大／回穿</option></select><select id="bucket"><option value="">全部新部位動作</option><option value="A">可開始承接</option><option value="B">等待確認</option><option value="C">暫不承接</option><option value="D">不建立部位</option></select><select id="sector"><option value="">全部產業</option>${[...new Set(report.ranking.map(row => row.sector))].sort().map(value => `<option>${escapeHtml(value)}</option>`).join('')}</select><label class="position-toggle"><input id="positionOnly" type="checkbox"> <span>只看我的布局追蹤</span></label></div><div class="table-scroll-tools"><button class="scroll-button" id="scrollLeft" type="button" title="向左捲動" aria-label="向左捲動">&#8592;</button><div class="top-scroll" id="fullTopScroll" aria-label="表格水平捲軸"><div class="top-scroll-sizer" id="fullTopScrollSizer"></div></div><button class="scroll-button" id="scrollRight" type="button" title="向右捲動" aria-label="向右捲動">&#8594;</button><button class="risk-jump" type="button" aria-controls="fullTableWrap">看風險</button></div><div class="table-wrap full-table-wrap" id="fullTableWrap"><table class="full-table" id="fullTable"><thead><tr><th>${sortButton('#','rank')}</th><th>股票</th><th>型態 · ${escapeHtml(snapshot.date.slice(5))} 收盤</th><th>追蹤</th><th>產業</th><th>建立新部位</th><th>已經持有</th><th>${sortButton('短期時機','short')}</th><th>${sortButton('中期研究／排名','medium')}</th><th>${sortButton('長期初篩','long')}</th><th>資料健康</th><th>即時/收盤</th><th>營收YoY</th><th>累計YoY</th><th>PE</th><th>ETF 5日</th><th>ETF 10日</th><th>主動5日</th><th>外資持股比</th><th>外資持股5日</th><th>外資持股10日</th><th>外資買賣超5日</th><th>投信5日</th><th>投信10日</th><th>RSI</th><th>K／D</th><th>距20EMA</th><th>主要風險</th></tr></thead><tbody id="fullRows"></tbody></table></div><p class="small">點「#」、短期、中期或長期可換順序，原名次依中期分數計算。看外資時，還要對照近期買賣與 ETF 持股變化。</p></section>

<section class="section" id="horizonFramework"><h2>短、中、長期分數怎麼看？</h2><p class="section-lead">短期看現在的時機，中期決定研究排名，長期初步看公司品質與價格。資料完整度另外檢查，不計分。</p><div class="framework-wrap"><table class="framework-table"><thead><tr><th>用途</th><th>實際權重</th><th>回答的問題</th><th>限制與使用方式</th></tr></thead><tbody>
<tr><td><b>短期時機（100分）</b></td><td><ul><li>技術與時機 30%</li><li>ETF／法人短期流向 25%</li><li>事件催化 15%</li><li>風險與流動性 15%</li><li>基本面護欄 15%</li></ul></td><td>現在是不是相對合理的觀察、等待或分批時機？</td><td>不預測單日漲跌；盤中訊號一律等收盤確認。事件項不再重複放入營收成長。</td></tr>
<tr><td><b>中期研究（100分，排名主軸）</b></td><td><ul><li>盈餘與營收趨勢 25%</li><li>企業營運品質 20%</li><li>技術趨勢 20%</li><li>估值 15%</li><li>ETF／法人籌碼 10%</li><li>事件、風險與流動性 10%</li></ul></td><td>未來數週至數月，哪一些股票最值得優先深入研究？</td><td>本益比只在估值計分；營收只在趨勢構面計分；仍須先通過資料、流動性、趨勢與法人等硬門檻。</td></tr>
<tr><td><b>長期初篩（換算成 100 分）</b></td><td><ul><li>企業營運品質 25%</li><li>財務韌性 20%</li><li>成長耐久性 15%</li><li>估值 25%</li><li>資本配置品質 15%：尚未計分</li></ul></td><td>哪些公司具備較值得長期研究的品質與價格條件？</td><td>目前已計分的項目占 85%，再按比例換算成 100 分。自由現金流、投入資本報酬率（ROIC）與資金運用資料還不完整，只能初篩，不能單靠它決定買賣。</td></tr>
<tr><td><b>資料健康度（獨立）</b></td><td>ETF歷史、月營收、季報、估值、技術、法人、外資持股及資料落後程度</td><td>這筆研究是否有足夠資料可採用？</td><td>不進入任何投資分數，也不乘上分數係數；低於65%不得進入A級新部位候選。</td></tr>
</tbody></table></div><p class="framework-note">本益比和盈餘殖利率只算一次，營收也只算一次。即使分數高，遇到重大風險仍會降級或排除。</p></section>

<section class="section method"><article><h3>多時間窗判讀原則</h3><p>ETF採20／10／5／3／1日多時間窗，主動與被動ETF分開。外資檢查官方持股存量與買賣超流量；投信則檢查1／5／10／20日買賣超、連續買賣天數與估算金額。法人買賣超直接取自證交所 T86，不再把次級整理來源當主要證據。技術面使用5、20、60日EMA、RSI、MACD、標準KD、乖離與趨勢斜率。</p></article><article><h3>新增風險覆蓋與時機檢查</h3><ul><li>融資快速增加且短線漲幅過大，列為擁擠風險。</li><li>借券賣出量與借券賣出餘額升高，列為壓力警示；借券本身不等於已賣出。</li><li>集保持股分級13–15占比只描述大額級距集中，不直接推論特定主力。</li><li>官方重大訊息若出現停止交易、財報延遲、訴訟、重大損失等高風險關鍵字，須先查原文。</li><li>宏觀與產業相對強弱屬覆蓋層，不直接改個股分數。</li></ul></article></section>

<section class="section"><h2>證據層級與限制</h2><p>A級：官方原始資料｜B級：次級行情與ETF快照｜C級：待確認新聞。來源可信度不等於策略勝率。</p><details><summary>展開完整依據與資料缺口</summary><p class="section-lead">A級證據優先採證交所、櫃買中心、集保結算所、經濟部及中央銀行的官方公開資料。B級次級資料包含籌碼小宇的ETF持股／歷史價格，以及Yahoo Finance日K高低收；前者用於ETF母體與持股變化，後者只作技術與標準KD輔助，兩者都不是官方ETF逐檔持股對帳，不能稱為官方持股驗證。ETF持股日期以各基金來源明細為準；日期落後ETF仍保留於母體避免漏股，但其曝險會降低個股資料健康度，ETF流向不可視為全體基金同日完整訊號。Yahoo Finance RSS新聞是C級待確認資訊，不直接計分。官方重大訊息已接入；法說會只在重大訊息文字明確出現「法人說明會／法說會」時辨識，不宣稱已取得完整法說會資料庫。結構化庫藏股與處置事件只進入各時間尺度的單一事件構面，官方重大訊息、信用交易與集保作獨立風險覆蓋，避免重複計分。外資持股變化仍可能受借券、海外存託憑證、股本異動與ETF申購買回等因素影響。本報告尚未取得券商一致預估、目標價、完整自由現金流、ROIC、資本配置紀律與個人風險承受度。</p><ul class="sources">${sourceRows}</ul></details></section>
</main>
${patternFile('price-pattern-dialog.html')}
<script type="application/json" id="early-snapshot">${signalJson}</script>
<dialog class="score-dialog" id="scoreDialog" aria-labelledby="scoreDialogTitle"><div class="score-dialog-shell"><header class="score-dialog-head"><div><h2 id="scoreDialogTitle">股票評分明細</h2><p id="scoreDialogSub">短／中／長期分數、資料健康度、判斷數據與來源</p></div><div id="scorePreview"></div><button class="score-close" id="scoreClose" type="button" title="關閉評分明細" aria-label="關閉評分明細">&times;</button></header><div class="score-dialog-body" id="scoreDialogBody"></div></div></dialog>
</div>
<script>
const patternButton=${patternButton.toString()};
${pricePatterns.toString()}
const guide=(${priceGuide.toString()})();
${patternUi.drawPriceGuide.toString()}
${patternUi.renderCardGuide.toString()}
${patternUi.cardQuoteGuide.toString()}
${patternUi.plotCandles.toString()}
${patternUi.patternGuide.toString()}
${patternUi.patternLabel.toString()}
${patternUi.patternPlan.toString()}
${patternUi.installPatterns.toString()}
const rows=${dataJson};const sourceGroups=${sourceGroupsJson};const reportMeta=${metaJson};const body=document.getElementById('fullRows');const search=document.getElementById('search');const bucket=document.getElementById('bucket');const sector=document.getElementById('sector');const positionOnly=document.getElementById('positionOnly');const positionRows=document.getElementById('positionRows');const exportPositionsButton=document.getElementById('exportPositions');const importPositionsButton=document.getElementById('importPositions');const importPositionsFile=document.getElementById('importPositionsFile');const positionBackupStatus=document.getElementById('positionBackupStatus');const tableWrap=document.getElementById('fullTableWrap');const topScroll=document.getElementById('fullTopScroll');const topScrollSizer=document.getElementById('fullTopScrollSizer');const fullTable=document.getElementById('fullTable');const top30TableWrap=document.getElementById('top30TableWrap');const top30TopScroll=document.getElementById('top30TopScroll');const top30TopScrollSizer=document.getElementById('top30TopScrollSizer');const top30Table=document.getElementById('top30Table');const scoreDialog=document.getElementById('scoreDialog');const scoreDialogTitle=document.getElementById('scoreDialogTitle');const scoreDialogSub=document.getElementById('scoreDialogSub');const scoreDialogBody=document.getElementById('scoreDialogBody');
const appShell=document.getElementById('appShell');const loginGate=document.getElementById('loginGate');const loginForm=document.getElementById('loginForm');const loginUsername=document.getElementById('loginUsername');const loginPassword=document.getElementById('loginPassword');const rememberLogin=document.getElementById('rememberLogin');const loginStatus=document.getElementById('loginStatus');const logoutButton=document.getElementById('logoutButton');
const AUTH_ACCOUNTS=[{username:'frica',password:'stock2026'},{username:'Amanda',password:'frica'},{username:'frank',password:'stock2026'}];const AUTH_STORAGE_KEY='pro-ranking-auth-v1';
function n(v,d=1){return Number.isFinite(v)?v.toLocaleString('zh-TW',{minimumFractionDigits:d,maximumFractionDigits:d}):'—'}function s(v,d=0,x=''){return Number.isFinite(v)?(v>0?'+':'')+n(v,d)+x:'—'}function e(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))}
function stockUrl(code,market){const row=rows.find(item=>item.code===String(code));const suffix=(market||row?.market)==='TPEX'?'.TWO':'.TW';return 'https://tw.stock.yahoo.com/quote/'+encodeURIComponent(code)+suffix+'/technical-analysis'}
 function scoreAnchor(r,tab='medium',value=r.score){return '<a class="score-link" href="#score-'+encodeURIComponent(r.code)+'" data-score-code="'+e(r.code)+'" data-score-tab="'+tab+'" title="查看 '+e(r.name)+' 的'+(tab==='short'?'短期':tab==='long'?'長期':'中期')+'評分明細">'+n(value,0)+'</a>'}
 function horizonMini(r){const h=r.horizonScores||{};return '<div class="horizon-mini" aria-label="短中長期研究分數"><span>短 '+scoreAnchor(r,'short',h.short&&h.short.score)+'</span><span class="is-primary">中 '+scoreAnchor(r,'medium',h.medium&&h.medium.score)+'</span><span>長 '+scoreAnchor(r,'long',h.long&&h.long.score)+'</span></div>'}
 const tableSortState={top30:null,full:null};
 const sortColumnIndex={top30:{rank:0,short:6,medium:7,long:8},full:{rank:0,short:7,medium:8,long:9}};
 function updateSortButtons(tableName){const state=tableSortState[tableName];document.querySelectorAll('[data-table-sort]').forEach(button=>{const table=button.closest('table');if(!table||table.id!==(tableName==='top30'?'top30Table':'fullTable'))return;const active=state&&state.key===button.dataset.tableSort;button.closest('th').setAttribute('aria-sort',active?(state.direction==='asc'?'ascending':'descending'):'none');button.querySelector('.sort-indicator').textContent=active?(state.direction==='asc'?'↑':'↓'):'↕';});}
 function scoreNumber(value){const parsed=Number(String(value).replace(/,/g,''));return Number.isFinite(parsed)?parsed:-Infinity}
 function sortTop30Rows(){const state=tableSortState.top30;if(!state)return;const tbody=top30Table.tBodies[0];const index=sortColumnIndex.top30[state.key];const rows=[...tbody.rows];rows.sort((a,b)=>{const diff=scoreNumber(a.cells[index].innerText)-scoreNumber(b.cells[index].innerText);return (state.direction==='asc'?diff:-diff)||Number(a.cells[0].innerText)-Number(b.cells[0].innerText)});rows.forEach(row=>tbody.appendChild(row));updateSortButtons('top30');requestAnimationFrame(syncTop30ScrollWidth)}
 function setTableSort(key){const tableName=top30Table.contains(document.activeElement)?'top30':'full';const current=tableSortState[tableName];tableSortState[tableName]=current&&current.key===key?{key,direction:current.direction==='asc'?'desc':'asc'}:{key,direction:'asc'};if(tableName==='top30')sortTop30Rows();else draw();updateSortButtons(tableName)}
function moneyText(v){if(!Number.isFinite(v))return '—';if(Math.abs(v)>=100000000)return s(v/100000000,1,'億元');if(Math.abs(v)>=10000)return s(v/10000,0,'萬元');return s(v,0,'元')}
function evidenceList(items){return '<ul class="evidence-list">'+items.map(item=>'<li>'+e(item)+'</li>').join('')+'</ul>'}
function sourceLinks(key,code){return '<div class="source-links">'+(sourceGroups[key]||[]).map(item=>{let url=item.url;if(key==='technical'&&url.endsWith('/data/stock/'))url+=encodeURIComponent(code)+'.json';url=url.replace('{code}',encodeURIComponent(code));return '<a href="'+e(url)+'" target="_blank" rel="noreferrer">'+e(item.label)+'</a>'}).join('')+'</div>'}
  function componentRow(label,score,max,evidence,key,code){const points=score===null?'尚未計分':n(score);return '<tr><td>'+e(label)+'</td><td>'+points+' / '+n(max,0)+'</td><td>'+evidenceList(evidence)+'</td><td>'+sourceLinks(key,code)+'</td></tr>'}
  let scoreTabContent={};
  function scoreTab(tab){const item=scoreTabContent[tab];if(!item)return;document.querySelectorAll('[data-score-tab]').forEach(button=>{const selected=button.dataset.scoreTab===tab;button.classList.toggle('is-active',selected);button.setAttribute('aria-selected',selected?'true':'false');});const panel=document.getElementById('scoreTabPanel');if(panel)panel.innerHTML=item}
  function crossHorizonReading(h){const short=Number(h.short&&h.short.score);const medium=Number(h.medium&&h.medium.score);const long=Number(h.long&&h.long.score);const strong=value=>Number.isFinite(value)&&value>=65;const weak=value=>Number.isFinite(value)&&value<45;if(strong(short)&&weak(medium)&&weak(long))return '長期結論：不列入長期優先；短期偏強只可做短線觀察，不等於長期買進。';if(weak(short)&&strong(medium)&&strong(long))return '長期結論：可列入長期研究；今天不買，等短期轉強且個股卡顯示可開始承接。';if(strong(short)&&strong(medium)&&weak(long))return '長期結論：不適合長期持有；只作短中期波段研究。';if(weak(short)&&weak(medium)&&strong(long))return '長期結論：可列長期觀察，但目前不買；等個股卡進入可開始承接。';return '長期結論：方向未完全一致；未顯示可開始承接就不買，已持有則依個股卡維持或減碼。'}
const POSITION_KEY='proRankingPositionsV1';
function loadPositions(){try{const parsed=JSON.parse(localStorage.getItem(POSITION_KEY)||'{}');return parsed&&typeof parsed==='object'?parsed:{}}catch(_){return {}}}
let positions=loadPositions();
function savePositions(){try{localStorage.setItem(POSITION_KEY,JSON.stringify(positions))}catch(_){}}
function setBackupStatus(message,isError=false){positionBackupStatus.textContent=message;positionBackupStatus.classList.toggle('is-error',isError)}
 function cleanImportedPositions(payload){const source=payload&&payload.positions&&typeof payload.positions==='object'?payload.positions:payload;if(!source||typeof source!=='object'||Array.isArray(source))throw new Error('備份格式不正確');const cleaned={};Object.entries(source).forEach(([key,value])=>{const code=String(value&&value.code||key);const entryPrice=Number(value&&value.entryPrice);const entryRank=Number(value&&value.entryRank);const positionOrder=Number(value&&value.positionOrder);if(!/^[0-9]{4}$/.test(code)||!Number.isFinite(entryPrice)||entryPrice<=0)return;cleaned[code]={code,addedAt:String(value.addedAt||reportMeta.generatedAt),entryPrice,entryRank:Number.isFinite(entryRank)&&entryRank>0?entryRank:null,entryAction:String(value.entryAction||''),positionOrder:Number.isFinite(positionOrder)&&positionOrder>=0?positionOrder:null}});return cleaned}
function exportPositions(){const count=Object.keys(positions).length;if(!count){setBackupStatus('目前沒有可下載的布局追蹤。',true);return}const payload={schemaVersion:2,exportedAt:new Date().toISOString(),reportGeneratedAt:reportMeta.generatedAt,positions};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');const stamp=new Date().toISOString().replace(/[:.]/g,'-');link.href=url;link.download='pro-ranking-positions-'+stamp+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0);setBackupStatus('已下載 '+count+' 筆布局追蹤備份。')}
async function importPositionsBackup(file){try{const parsed=JSON.parse(await file.text());const imported=cleanImportedPositions(parsed);const count=Object.keys(imported).length;if(!count)throw new Error('備份內沒有有效的布局追蹤');positions={...positions,...imported};savePositions();renderPositions();draw();syncPositionChecks();setBackupStatus('已匯入 '+count+' 筆；同代號以備份內容更新，其他原有追蹤保留。')}catch(error){setBackupStatus('匯入失敗：'+error.message,true)}}
function reportEntryText(r){
  const status=guide.entry(r,reportMeta);
  if(status.stale) return '歷史｜'+e(r.entryAction);
  return r.entryAction==='可開始承接'?'A 級｜'+e(status.text):e(r.entryAction);
}
function currentPrice(r){return Number.isFinite(r.livePrice)?r.livePrice:r.close}
 function nextPositionOrder(){return Object.values(positions).reduce((max,item)=>Math.max(max,Number.isFinite(Number(item.positionOrder))?Number(item.positionOrder):-1),-1)+1}
 function ensurePositionOrder(){let changed=false;let next=nextPositionOrder();Object.values(positions).forEach(item=>{if(!Number.isFinite(Number(item.positionOrder))){item.positionOrder=next++;changed=true}});if(changed)savePositions()}
 function setPosition(code,enabled){const r=rows.find(row=>row.code===String(code));if(!r)return;if(enabled&&!positions[r.code])positions[r.code]={code:r.code,addedAt:reportMeta.generatedAt,entryPrice:currentPrice(r),entryRank:r.rank,entryAction:r.entryAction,positionOrder:nextPositionOrder()};if(!enabled)delete positions[r.code];savePositions();renderPositions();draw();syncPositionChecks()}
function syncPositionChecks(){document.querySelectorAll('[data-position-toggle]').forEach(input=>{input.checked=Boolean(positions[input.dataset.positionToggle])})}
function positionDecisionMeta(p,r){
  const price=currentPrice(r);const cost=Number(p.entryPrice);const ema20=Number(r.technical&&r.technical.ema20);const ema60=Number(r.technical&&r.technical.ema60);const recovery=Number(r.recoveryPrice);const intraday=reportMeta.quotePhase!=='close';
  let key='hold';let label='正常持有';let when='目前狀態';let todayAction=r.todayAction||'今天不下單';let nextCheck=r.nextCheck||'每個交易日收盤後';let trigger=ema60;let zone=r.defenseZone;let triggerLabel='防守觀察區';let instruction='維持部位；只有收盤跌破觀察區且法人同步轉弱，才啟動減碼確認。';let change='收盤跌破觀察區且法人轉弱 → 轉為保護持有';
  if(r.decisionMode==='strong'){when='強勢確認';trigger=Number.isFinite(ema20)?ema20:ema60;zone=r.recoveryZone||r.defenseZone;triggerLabel='轉弱觀察區';instruction='價格強勢；法人分歧先觀察，不直接減碼。';change='收盤跌破20日EMA且法人續弱 → 轉為保護持有'}
  else if(r.holdingState==='exit'){key='exit';label='優先降低風險';when='條件已觸發';todayAction=r.todayAction||'依風險分批降低部位';nextCheck=r.nextCheck||'風險解除且趨勢重建後';trigger=price;zone=null;triggerLabel='目前執行參考';instruction='重大風險或基本面破壞已優先覆蓋其他分數。';change='風險解除、基本面與趨勢重建 → 才重新研究'}
  else if(r.holdingState==='trim'){key='trim';label='降低部位';when='反彈未站回時';todayAction=r.todayAction||'停止加碼；反彈分批減碼';nextCheck=r.nextCheck||'每個交易日收盤後';trigger=Number.isFinite(recovery)?recovery:ema60;zone=r.recoveryZone||r.defenseZone;triggerLabel='恢復觀察區';instruction='價格反彈但仍未站回恢復區時，分批降低部位。';change='收盤站回恢復區且法人賣壓收斂 → 改為正常持有'}
  else if(r.holdingState==='add'){key='add';label='符合加碼條件';when='只有回測時';todayAction=r.todayAction||'回測承接區時分2–3批';nextCheck=r.nextCheck||'回測時與每個交易日收盤後';trigger=Number.isFinite(ema20)?ema20:ema60;zone=r.addZone||r.defenseZone;triggerLabel='回測承接區';instruction='只在回測區且ETF、外資與投信未轉弱時，才考慮下一批。';change='任一主要法人轉弱或跌破趨勢 → 取消加碼'}
  else if((r.holdingState==='protect'||r.holdingState==='hold')&&Number.isFinite(ema60)&&price<ema60){key='check';label='保護持有';when=intraday?'盤中待收盤':'收盤已跌破';todayAction=intraday?'今天不新增／不減碼':'不追價、不預掛機械式賣單';nextCheck=intraday?'今天收盤後；若仍跌破，再看下一交易日收盤':'下一交易日收盤是否收復防守區';trigger=ema60;zone=r.defenseZone;triggerLabel='防守確認區';instruction=intraday?'盤中跌破尚未定案，先等今天收盤。':'本次收盤已跌破，等待下一交易日收盤確認。';change='下一交易日收盤仍未收復且法人續弱 → 先減碼1/3'}
  else if(r.holdingState==='protect'){key='hold';label='保護持有';when='尚未觸發減碼';todayAction='今天不新增部位';nextCheck=intraday?'今天收盤後':'下一交易日收盤後';trigger=ema60;zone=r.defenseZone;triggerLabel='防守觀察區';instruction='目前尚未完成減碼確認，維持部位但停止加碼。';change='收盤跌破觀察區且下一交易日未收復 → 先減碼1/3'}
  const priceGap=Number.isFinite(trigger)&&trigger>0?(price-trigger)/trigger*100:null;const costGap=Number.isFinite(trigger)&&trigger>0&&Number.isFinite(cost)&&cost>0?(trigger-cost)/cost*100:null;
  const gapText=Number.isFinite(priceGap)?(priceGap>=0?'現價高於門檻 '+n(priceGap,1)+'%':'現價低於門檻 '+n(Math.abs(priceGap),1)+'%'):'缺少可驗證價位';
  const costText=Number.isFinite(costGap)?'；門檻較成本 '+(costGap>=0?'+':'')+n(costGap,1)+'%':'';
const zoneLow=Number(zone&&zone.low);const zoneHigh=Number(zone&&zone.high);const digits=Number.isFinite(trigger)&&trigger<50?2:Number.isFinite(trigger)&&trigger<500?1:0;const zoneText=Number.isFinite(zoneLow)&&Number.isFinite(zoneHigh)?n(zoneLow,digits)+'–'+n(zoneHigh,digits):(Number.isFinite(trigger)&&trigger>0?n(trigger,digits):'—');
   return {key,label,when,todayAction,nextCheck,trigger,triggerLabel,instruction,change,zoneLow,zoneHigh,zoneDigits:digits,zoneText,gapText:gapText+costText}
 }
 function operationPriceHtml(p,r){const view=positionDecisionMeta(p,r);return '<div class="position-trigger-box"><div><small>'+e(view.triggerLabel)+'</small><b>'+e(view.zoneText)+'</b></div><span>'+e(view.gapText)+'</span></div>'}
 function positionZoneChartMetrics(low,high,price){
   const spread=Math.max(high-low,Math.abs(low)*0.01,0.01);const values=[low,high];if(Number.isFinite(price)&&price>0)values.push(price);const minValue=Math.max(0,Math.min(...values)-spread*.35);const maxValue=Math.max(...values)+spread*.35;const span=Math.max(maxValue-minValue,spread);const raw=value=>(value-minValue)/span*100;const clamp=value=>Math.max(0,Math.min(100,value));return {zoneLeft:clamp(raw(low)),zoneWidth:Math.max(1,clamp(raw(high))-clamp(raw(low))),markerLeft:Math.max(4,Math.min(96,raw(price))),minValue,maxValue}
 }
 function positionZoneChartHtml(view,price,code){
   const low=Number(view.zoneLow),high=Number(view.zoneHigh),id=e(code),digits=view.zoneDigits||0;
   if(!Number.isFinite(low)||!Number.isFinite(high)||low<=0||high<=low)return '<div class="position-zone-chart position-zone-chart-empty" data-contract="POSITION_ZONE_CHART_V1" data-position-zone-chart="'+id+'"><b>現價相對'+e(view.triggerLabel)+'</b><span>本次沒有可用區間，圖表不觸發任何正式動作。</span></div>';
   const metrics=positionZoneChartMetrics(low,high,price);const relation=Number.isFinite(price)&&price>0?(price<low?'低於區間':price>high?'高於區間':'位於區間內'):'等待有效報價';const valueText=Number.isFinite(price)&&price>0?'報告快照價 '+n(price,2)+'｜'+relation:'等待有效報價';
   return '<div class="position-zone-chart" data-contract="POSITION_ZONE_CHART_V1" data-position-zone-chart="'+id+'" data-zone-label="'+e(view.triggerLabel)+'" data-zone-low="'+low+'" data-zone-high="'+high+'" data-zone-digits="'+digits+'" data-chart-state="'+(Number.isFinite(price)&&price>0?relation:'waiting')+'"><div class="position-zone-chart-head"><b>現價相對'+e(view.triggerLabel)+'</b><span data-zone-chart-value>'+e(valueText)+'</span></div><div class="position-zone-plot" data-zone-chart-plot role="img" aria-label="'+e(view.triggerLabel)+' '+n(low,digits)+'–'+n(high,digits)+'；'+e(valueText)+'"><span class="position-zone-track"></span><span class="position-zone-band" data-zone-chart-band style="left:'+metrics.zoneLeft.toFixed(2)+'%;width:'+metrics.zoneWidth.toFixed(2)+'%"></span><span class="position-zone-marker" data-zone-chart-marker style="left:'+metrics.markerLeft.toFixed(2)+'%"><i></i><b data-zone-chart-marker-label>'+(Number.isFinite(price)&&price>0?e(n(price,2)):'—')+'</b></span></div><div class="position-zone-axis"><span>'+e(n(low,digits))+'</span><span class="position-zone-axis-zone">'+e(view.zoneText)+'</span><span>'+e(n(high,digits))+'</span></div><small class="position-zone-note">色帶＝觀察區；標記＝目前價格。這是盤中相對位置，不改正式狀態、今天動作或收盤確認。</small></div>';
 }
 function updatePositionZoneChart(node,price,sourceLabel='即時價'){
   const low=Number(node.dataset.zoneLow),high=Number(node.dataset.zoneHigh),digits=Number(node.dataset.zoneDigits)||0;if(!Number.isFinite(low)||!Number.isFinite(high)||high<low)return;
   const metrics=positionZoneChartMetrics(low,high,price),valid=Number.isFinite(price)&&price>0,relation=valid?(price<low?'低於區間':price>high?'高於區間':'位於區間內'):'等待有效報價';const band=node.querySelector('[data-zone-chart-band]'),marker=node.querySelector('[data-zone-chart-marker]'),markerLabel=node.querySelector('[data-zone-chart-marker-label]'),value=node.querySelector('[data-zone-chart-value]'),plot=node.querySelector('[data-zone-chart-plot]');if(band){band.style.left=metrics.zoneLeft.toFixed(2)+'%';band.style.width=metrics.zoneWidth.toFixed(2)+'%'}if(marker)marker.style.left=metrics.markerLeft.toFixed(2)+'%';if(markerLabel)markerLabel.textContent=valid?n(price,2):'—';if(value)value.textContent=valid?sourceLabel+' '+n(price,2)+'｜'+relation:'等待有效報價';if(plot)plot.setAttribute('aria-label',node.dataset.zoneLabel+' '+n(low,digits)+'–'+n(high,digits)+'；'+(valid?sourceLabel+' '+n(price,2)+'｜'+relation:'等待有效報價'));node.dataset.chartState=valid?relation:'waiting';
 }
function decisionReasonChips(r){const raw=Array.isArray(r.positionReasons)&&r.positionReasons.length?r.positionReasons:[...(r.holdingSignals||[]),...(r.rejectionReasons||[])];if(!raw.length)raw.push(r.holdingAction||'目前未觸發明確減碼訊號');return [...new Set(raw.map(value=>String(value).trim()).filter(Boolean))].slice(0,3)}
function renderPositionSummary(items){
  const groups={trim:[],check:[],hold:[],add:[]};
  items.forEach(item=>{if(!item.r)return;const key=item.view.key==='trim'||item.view.key==='exit'?'trim':item.view.key;groups[key].push(item.r.code)});
  [['Trim','trim'],['Check','check'],['Hold','hold'],['Add','add']].forEach(pair=>{const label=pair[0],key=pair[1],codes=groups[key];document.getElementById('positionSummary'+label+'Count').textContent=String(codes.length);document.getElementById('positionSummary'+label+'Codes').textContent=codes.length?codes.join('、'):'目前無標的'})
}
 function movePosition(code,direction){const ordered=Object.values(positions).sort((a,b)=>Number(a.positionOrder)-Number(b.positionOrder));const index=ordered.findIndex(item=>item.code===String(code));const target=index+direction;if(index<0||target<0||target>=ordered.length)return;const current=ordered[index].positionOrder;ordered[index].positionOrder=ordered[target].positionOrder;ordered[target].positionOrder=current;savePositions();renderPositions()}
 function movePositionTo(code,targetIndex){const ordered=Object.values(positions).sort((a,b)=>Number(a.positionOrder)-Number(b.positionOrder));const sourceIndex=ordered.findIndex(item=>item.code===String(code));if(sourceIndex<0||targetIndex<0||targetIndex>=ordered.length||sourceIndex===targetIndex)return;const [item]=ordered.splice(sourceIndex,1);ordered.splice(targetIndex,0,item);ordered.forEach((entry,index)=>{entry.positionOrder=index});savePositions();renderPositions()}
 let draggedPositionCode='';
 let pointerDragMoved=false;
 function clearDragState(){document.querySelectorAll('.position-card.is-dragging,.position-card.is-drag-over').forEach(card=>card.classList.remove('is-dragging','is-drag-over'))}
 function positionDropIndexAt(target,clientY){const cards=[...positionRows.querySelectorAll('.position-card')];if(!target)return null;const sourceIndex=cards.findIndex(card=>card.dataset.positionCode===draggedPositionCode);const targetIndex=cards.indexOf(target);if(sourceIndex<0||targetIndex<0)return null;const after=clientY>target.getBoundingClientRect().top+target.getBoundingClientRect().height/2;let index=after?targetIndex+1:targetIndex;if(sourceIndex<index)index--;return Math.max(0,Math.min(cards.length-1,index))}
 function positionDropIndex(event){return positionDropIndexAt(event.target.closest('.position-card'),event.clientY)}
  positionRows.addEventListener('pointerdown',event=>{const handle=event.target.closest('[data-position-drag-handle]');if(!handle||event.button!==0||event.target.closest('button,input,label,a'))return;draggedPositionCode=handle.dataset.positionDragHandle;pointerDragMoved=false;handle.setPointerCapture?.(event.pointerId);handle.closest('.position-card').classList.add('is-dragging')});
 positionRows.addEventListener('pointermove',event=>{if(!draggedPositionCode)return;const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('.position-card');if(!target)return;if(Math.abs(event.movementX)+Math.abs(event.movementY)>3){pointerDragMoved=true;event.preventDefault()}positionRows.querySelectorAll('.position-card.is-drag-over').forEach(item=>item.classList.remove('is-drag-over'));if(target.dataset.positionCode!==draggedPositionCode)target.classList.add('is-drag-over')});
 positionRows.addEventListener('pointerup',event=>{if(!draggedPositionCode)return;const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('.position-card');const code=draggedPositionCode;const targetIndex=positionDropIndexAt(target,event.clientY);const moved=pointerDragMoved;clearDragState();draggedPositionCode='';pointerDragMoved=false;if(moved){event.preventDefault();if(targetIndex!==null)movePositionTo(code,targetIndex)}});
 positionRows.addEventListener('pointercancel',()=>{if(draggedPositionCode){clearDragState();draggedPositionCode='';pointerDragMoved=false}});
  document.addEventListener('dragstart',event=>{const handle=event.target.closest('[data-position-drag-handle]');if(!handle||event.target.closest('button,input,label,a')){if(handle)event.preventDefault();return}const card=handle.closest('.position-card');if(!card)return;draggedPositionCode=card.dataset.positionCode;card.classList.add('is-dragging');event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',draggedPositionCode)});
 positionRows.addEventListener('dragover',event=>{if(!draggedPositionCode)return;const card=event.target.closest('.position-card');if(!card)return;event.preventDefault();event.dataTransfer.dropEffect='move';positionRows.querySelectorAll('.position-card.is-drag-over').forEach(item=>item.classList.remove('is-drag-over'));if(card.dataset.positionCode!==draggedPositionCode)card.classList.add('is-drag-over')});
 positionRows.addEventListener('drop',event=>{if(!draggedPositionCode)return;event.preventDefault();const targetIndex=positionDropIndex(event);const code=draggedPositionCode;clearDragState();draggedPositionCode='';if(targetIndex!==null)movePositionTo(code,targetIndex)});
 document.addEventListener('dragend',event=>{if(event.target.closest('[data-position-drag-handle]')){clearDragState();draggedPositionCode=''}});
 function renderPositions(){
   ensurePositionOrder();
   const tracked=Object.values(positions).map(p=>({p,r:rows.find(row=>row.code===String(p.code))})).sort((a,b)=>Number(a.p.positionOrder)-Number(b.p.positionOrder));
  if(!tracked.length){renderPositionSummary([]);positionRows.innerHTML='<div class="position-empty"><b>還沒有追蹤的股票。</b><br>到 <a href="#fullRankingSection">08 完整排名</a> 搜尋股票，勾選「追蹤」就能在這裡看持股動作。</div>';return}
  const items=tracked.map(item=>({...item,view:item.r?positionDecisionMeta(item.p,item.r):null}));
  renderPositionSummary(items);
  positionRows.innerHTML=items.map(({p,r,view})=>{
    if(!r)return '<div class="position-empty"><b>'+e(p.code)+'</b> 目前不在本次ETF持股上市股票母體，需另行查核。</div>';
     const price=currentPrice(r);const cost=Number(p.entryPrice);const pnl=Number.isFinite(cost)&&cost>0?(price-cost)/cost*100:null;const rankMove=Number.isFinite(Number(p.entryRank))?Number(p.entryRank)-r.rank:null;const rankText=e(p.entryRank)+' → '+e(r.rank)+(rankMove===null?'':rankMove>0?'（上升 '+n(rankMove,0)+'）':rankMove<0?'（下降 '+n(Math.abs(rankMove),0)+'）':'（不變）');const reasons=decisionReasonChips(r);const basis=reasons[0]||'目前未觸發明確減碼訊號';
     const positionIndex=items.findIndex(item=>item.p.code===r.code);const moveButtons='<div class="position-reorder" role="group" aria-label="調整 '+e(r.name)+' 在持股決策總覽的位置"><button type="button" class="position-reorder-button" data-position-move="up" data-position-code="'+e(r.code)+'" '+(positionIndex===0?'disabled ':'')+'aria-label="將 '+e(r.name)+' 上移">↑ <span>上移</span></button><button type="button" class="position-reorder-button" data-position-move="down" data-position-code="'+e(r.code)+'" '+(positionIndex===items.length-1?'disabled ':'')+'aria-label="將 '+e(r.name)+' 下移">↓ <span>下移</span></button></div>';
      return '<article class="position-card tone-'+e(view.key)+'" data-position-code="'+e(r.code)+'"><section><div class="position-stock-title" data-position-drag-handle="'+e(r.code)+'" title="按住滑鼠左鍵拖曳調整位置"><a class="stock-link" href="'+stockUrl(r.code)+'" target="_blank" rel="noreferrer" draggable="false"><b>'+e(r.code)+'</b> '+e(r.name)+'</a>'+patternButton(e(r.code))+'<span title="查看評分明細">'+scoreAnchor(r)+'</span>'+moveButtons+'</div>'+early.chip(r.code,true)+'<div class="position-metrics"><span><small>現價</small><b>'+n(price,2)+'</b></span><span><small>損益</small><b class="'+(Number.isFinite(pnl)&&pnl>=0?'state-add':'state-trim')+'">'+s(pnl,1,'%')+'</b></span></div>'+horizonMini(r)+'<label class="position-cost">成本<input type="number" min="0" step="0.01" value="'+e(Number.isFinite(cost)?cost:'')+'" data-position-cost="'+e(r.code)+'" aria-label="'+e(r.name)+' 成本價"></label><p class="position-card-note">中期排名 '+rankText+'</p><label class="tracking-toggle"><input type="checkbox" checked data-position-toggle="'+e(r.code)+'">持續追蹤</label></section><section class="position-action-pane"><small>目前狀態｜'+e(view.when)+'</small><span class="position-action-badge action-'+e(view.key)+'">'+e(view.label)+'</span><small>今天動作</small><strong>'+e(view.todayAction)+'</strong></section><section class="position-decision-pane"><div class="position-trigger-pane"><strong>下一次確認｜'+e(view.nextCheck)+'</strong><p>'+e(view.instruction)+'</p>'+operationPriceHtml(p,r)+positionZoneChartHtml(view,price,r.code)+'<p>改變條件：'+e(view.change)+'</p></div><div class="position-reasons-pane"><strong>主要原因</strong><div class="position-reason-chips">'+reasons.map(reason=>'<span>'+e(reason.length>18?reason.slice(0,18)+'…':reason)+'</span>').join('')+'</div><p class="position-holding-plan"><b>持有計畫</b>'+e(r.holdingPlan)+'</p><details><summary>查看完整依據</summary><p><b>目前判斷：</b>'+e(basis)+'</p></details></div></section></article>'
   }).join('')
   positionRows.querySelectorAll('.position-card[data-position-code]').forEach(card=>{
     const code=card.dataset.positionCode;const p=positions[code];const r=rows.find(row=>String(row.code)===String(code));if(!p||!r)return;
     const liveView=positionDecisionMeta(p,r);const timingLabel=card.querySelector('.position-action-pane>small:first-child');if(timingLabel)timingLabel.textContent='判斷時點｜'+liveView.when;
     const actionPane=card.querySelector('.position-action-pane');if(actionPane){const observation=document.createElement('small');observation.className='position-live-observation';observation.dataset.liveObservation=code;observation.dataset.contract='POSITION_LIVE_OBSERVATION_V1';observation.dataset.triggerPrice=Number.isFinite(liveView.trigger)?String(liveView.trigger):'';observation.dataset.triggerLabel=liveView.triggerLabel||'價格門檻';observation.dataset.observationKey=liveView.key;observation.dataset.liveState='waiting';observation.textContent=liveView.key==='exit'?'盤中即時觀察：正式報告已判定優先降低風險；即時報價不重算既有動作。':'盤中即時觀察：等待當日有效成交價；這是提醒，不改正式狀態與今天動作。';actionPane.appendChild(observation)}
     renderCardGuide(card,r,liveView,reportMeta,e);
     const priceNode=card.querySelector('.position-metrics>span:first-child b');if(priceNode){priceNode.dataset.liveQuotePrice=code;const stamp=document.createElement('small');stamp.className='position-quote-stamp';stamp.dataset.liveQuoteStamp=code;stamp.textContent='報告快照｜'+(r.liveDate||r.closeDate||reportMeta.marketDate||'日期未提供')+(r.liveTime?' '+r.liveTime:'');priceNode.insertAdjacentElement('afterend',stamp)}
     const pnlNode=card.querySelector('.position-metrics>span:nth-child(2) b');if(pnlNode){pnlNode.dataset.livePnl=code;pnlNode.dataset.entryPrice=String(p.entryPrice||'')}
     const gapNode=card.querySelector('.position-trigger-box>span');if(gapNode){gapNode.dataset.liveTriggerGap=code;gapNode.dataset.triggerPrice=Number.isFinite(liveView.trigger)?String(liveView.trigger):'';gapNode.dataset.entryPrice=String(p.entryPrice||'')}const chartNode=card.querySelector('[data-position-zone-chart]');if(chartNode)updatePositionZoneChart(chartNode,currentPrice(r),'報告快照價')
   })
 }
 function openScore(code,updateHash=true,initialTab='medium'){
  const r=rows.find(row=>row.code===String(code));if(!r)return;
  const h=r.horizonScores||{};const c=h.medium&&h.medium.components||r.components||{};const health=r.dataHealth||{};const f=r.fundamentals||{};const v=r.valuation||{};const etf=r.etf||{};const foreign=r.foreign||{};const trust=r.investmentTrust||{};const dealer=r.dealer||{};const t=r.technical||{};const risk=r.riskInputs||{};const credit=r.credit||{};const tdcc=r.tdcc||{};
  const financialModeText=f.financialSourceMode==='current_official'?'本次官方端點資料':f.financialSourceMode==='prior_verified_official_snapshot'?'先前已驗證官方快照':'無可用季報';
  const healthDetails=[...(health.staleCore||[]),...(health.missingCore||[]),...(health.comparisonLimits||[]),...(health.freshnessLimits||[])];
  const freshnessPenaltyText=health.freshnessPenalty?'；資料健康度已反映時效扣 '+n(health.freshnessPenalty,0)+' 點':'';
  const healthNotice='<div class="score-judgment"><b>資料健康說明：</b>'+e(healthDetails.length?healthDetails.join('；'):'核心資料已通過本模型完整性檢查')+'<br><b>季報來源：</b>'+e(financialModeText)+(f.financialPeriod?'（'+e(f.financialPeriod)+'）':'')+freshnessPenaltyText+'；長期初篩個股資料覆蓋 '+n(h.long&&h.long.dataCoverage,0)+'%。</div>';
  const catalystEvents=(r.events&&r.events.buyback?'有進行中庫藏股':'未偵測進行中庫藏股')+'；'+(r.events&&r.events.disposal?'有處置或交易限制事件':'未偵測處置事件');
  const detailRows=[
    componentRow('盈餘與營收趨勢',c.earningsTrend,25,[
      '單月營收年增 '+s(f.revenueYoy,1,'%')+'；累計營收年增 '+s(f.revenueYtdYoy,1,'%'),
      '同產業相對位置與正負成長一致性合併判斷；不在事件構面重複計分'
    ],'fundamentals',r.code),
    componentRow('企業營運品質',c.businessQuality,20,[
      '季報 '+e(f.financialPeriod||'—')+'（'+e(financialModeText)+'）；毛利率／營業利益率／淨利率 '+n(f.grossMargin,1)+'%／'+n(f.operatingMargin,1)+'%／'+n(f.netMargin,1)+'%；EPS '+n(f.eps,2),
      '稅前獲利的營業外貢獻 '+n(f.nonOperatingContributionPct,1)+'%（超過50%列警示）',
      '金融業與一般產業採不同獲利品質判斷；本項不含估值'
    ],'fundamentals',r.code),
    componentRow('技術趨勢',c.technical,20,[
      '分析價 '+n(r.analysisPrice??r.livePrice??r.close,2)+'；5／20／60日EMA '+n(t.ema5,2)+'／'+n(t.ema20,2)+'／'+n(t.ema60,2),
      'RSI14 '+n(t.rsi14,1)+'；MACD柱狀值變化 '+s(t.macdHistogramDelta,2),
      '標準KD（9,3,3）K／D／J '+n(t.kdK,1)+'／'+n(t.kdD,1)+'／'+n(t.kdJ,1)+'；近3日黃金交叉 '+(t.kdGoldenCrossRecent?'是':'否')+'、死亡交叉 '+(t.kdDeathCrossRecent?'是':'否'),
      '距20日EMA '+s(t.currentDistanceEma20??t.distanceEma20,1,'%')+'；20日線5日斜率 '+s(t.ma20Slope5,1,'%')
    ],'technical',r.code),
    componentRow('估值',c.valuation,15,[
      '本益比 '+n(v.pe,1)+' 倍；股價淨值比 '+n(v.pb,1)+' 倍；殖利率 '+n(v.yield,1)+'%',
      '本益比只在本項計分，不再用盈餘殖利率重複加分；低估值不直接等於便宜'
    ],'valuation',r.code),
    componentRow('ETF／外資／投信／自營商籌碼',c.ownership,10,[
      'ETF 5／10／20日 '+s(etf.d5,0,'張')+'／'+s(etf.d10,0,'張')+'／'+s(etf.d20,0,'張')+'；主動ETF 5日 '+s(etf.activeD5,0,'張'),
      '外資實際持股5／10日 '+s(foreign.holdingD5,0,'張')+'／'+s(foreign.holdingD10,0,'張')+'；外資持股比 '+n(foreign.holdingRatio,2)+'%',
      '外資買賣超5日 '+s(foreign.netBuy5,0,'張')+'；投信5／10日 '+s(trust.netBuy5,0,'張')+'／'+s(trust.netBuy10,0,'張'),
      '投信近5日買超 '+n(trust.buyDays5,0)+' 日、賣超 '+n(trust.sellDays5,0)+' 日；投信5日估算金額 '+moneyText(trust.estimatedValue5),
      '自營商5日買賣超 '+s(dealer.netBuy5,0,'張')+'；三大法人合計僅展示、不重複計分'
    ],'ownership',r.code),
    componentRow('事件、風險與流動性',c.eventRisk,10,[
      catalystEvents,
      '單日成交金額 '+moneyText(risk.dailyValue)+'；20日每日波動 '+n(risk.dailyVolatility20,2)+'%',
      '最大單一ETF持股占比 '+n(risk.etfTop1Concentration,1)+'%；落後更新ETF曝險 '+n(risk.etfLaggingExposure,1)+'%',
      '資料健康度不在本項計分；處置與事件硬門檻仍可直接覆蓋總分'
    ],'risk',r.code)
   ].join('');
   const shortComponents=h.short&&h.short.components||{};
   const longComponents=h.long&&h.long.components||{};
   const shortDetailRows=[
     componentRow('技術與時機',shortComponents.technicalTiming,30,['分析價 '+n(r.analysisPrice??r.livePrice??r.close,2)+'；5／20／60日EMA '+n(t.ema5,2)+'／'+n(t.ema20,2)+'／'+n(t.ema60,2),'RSI14 '+n(t.rsi14,1)+'；MACD、標準KD（9,3,3）與乖離共同判斷，不由單一交叉決定'],'technical',r.code),
     componentRow('ETF／法人短期流向',shortComponents.ownershipFlow,25,['ETF 5／10日 '+s(etf.d5,0,'張')+'／'+s(etf.d10,0,'張')+'；主動ETF 5日 '+s(etf.activeD5,0,'張'),'外資持股5／10日 '+s(foreign.holdingD5,0,'張')+'／'+s(foreign.holdingD10,0,'張')+'；外資買賣超5日 '+s(foreign.netBuy5,0,'張'),'投信買賣超5日 '+s(trust.netBuy5,0,'張')+'；只在趨勢資料可靠時解讀外資持股'],'ownership',r.code),
     componentRow('事件催化',shortComponents.eventCatalyst,15,[catalystEvents,'新聞屬待確認資訊，不直接計分；營收趨勢不在此重複計分'],'events_layer',r.code),
     componentRow('風險與流動性',shortComponents.riskLiquidity,15,['單日成交金額 '+moneyText(risk.dailyValue)+'；20日每日波動 '+n(risk.dailyVolatility20,2)+'%','最大單一ETF持股占比 '+n(risk.etfTop1Concentration,1)+'%；融資、借券與集保為獨立風險覆蓋'],'risk',r.code),
     componentRow('基本面護欄',shortComponents.fundamentalGuardrail,15,['單月營收年增 '+s(f.revenueYoy,1,'%')+'；季報 '+e(f.financialPeriod||'—')+'（'+e(financialModeText)+'）','基本面護欄用來避免時機訊號脫離公司現況，不建立另一套排名'],'fundamentals',r.code)
   ].join('');
   const longDetailRows=[
     componentRow('企業營運品質',longComponents.businessQuality,25,['季報 '+e(f.financialPeriod||'—')+'（'+e(financialModeText)+'）；毛利率／營業利益率／淨利率 '+n(f.grossMargin,1)+'%／'+n(f.operatingMargin,1)+'%／'+n(f.netMargin,1)+'%；EPS '+n(f.eps,2),'金融業與一般產業採不同獲利品質判斷；不含估值'],'fundamentals',r.code),
     componentRow('財務韌性',longComponents.financialResilience,20,['負債比 '+n(f.debtRatio,1)+'%；流動比 '+n(f.currentRatio,1)+'；EPS '+n(f.eps,2),'缺少可驗證財務資料時不以中性值補分'],'fundamentals',r.code),
     componentRow('成長耐久性',longComponents.growthDurability,15,['單月營收年增 '+s(f.revenueYoy,1,'%')+'；累計營收年增 '+s(f.revenueYtdYoy,1,'%'),'以趨勢與持續性作長期初篩，不代表獲利預測'],'fundamentals',r.code),
     componentRow('估值',longComponents.valuation,25,['本益比 '+n(v.pe,1)+' 倍；股價淨值比 '+n(v.pb,1)+' 倍；殖利率 '+n(v.yield,1)+'%','本益比只在估值構面計分，低估值不直接等於便宜'],'valuation',r.code),
     componentRow('資本配置品質',longComponents.capitalAllocation,15,['尚未計分：目前缺完整自由現金流、ROIC及資本配置紀律資料','此15分不顯示為0分；長期方法覆蓋固定85%，不可稱為完整長期價值評估'],'fundamentals',r.code)
   ].join('');
  let eventsHtml=r.eventsLayer&&r.eventsLayer.length?'<div style="margin-top:16px;border:1px solid var(--line);overflow:auto"><table class="score-breakdown score-events"><thead><tr><th>事件類型</th><th>標題</th><th>日期性質</th><th>日期</th></tr></thead><tbody>'+r.eventsLayer.slice(0,6).map(ev=>'<tr><td style="white-space:nowrap">'+e(ev.eventType)+(ev.confirmed?'':' <span style="color:var(--amber);font-size:11px">待確認</span>')+'</td><td><a href="'+e(ev.sourceUrl)+'" target="_blank" rel="noreferrer" style="color:var(--blue)">'+e(ev.title).slice(0,80)+'</a>'+(ev.aiSummary?'<br><span style="font-size:12px;color:var(--muted)">AI: '+e(ev.aiSummary)+'</span>':'')+'</td><td style="white-space:nowrap;font-size:12px">'+e(ev.dateKind==='event_start'?'事件起日':ev.dateKind==='event_date'?'事件日期':'發布日')+'</td><td style="white-space:nowrap;font-size:12px">'+e((ev.publishTime||'').slice(0,10))+'</td></tr>').join('')+'</tbody></table></div>':'';
  const overlayHtml='<div class="score-judgment"><b>不重複計分的官方覆蓋：</b><br>融資餘額 '+n(credit.financingBalance,0)+' 張（5日 '+s(credit.financingD5,0,'張')+'）；借券賣出餘額 '+n(credit.borrowedShortBalance,0)+' 張（5日 '+s(credit.borrowedShortD5,0,'張')+'）。<br>集保持股分級13–15占比 '+n(tdcc.largeHolderRatio,2)+'%；分級1–5占比 '+n(tdcc.retailRatio,2)+'%。<br>產業20日相對樣本 '+s(r.sectorContext&&r.sectorContext.relativeToSample,1,'%')+'（'+e(r.sectorContext&&r.sectorContext.status||'—')+'）。</div>';
  eventsHtml=overlayHtml+eventsHtml;
  const risks=(r.rejectionReasons||[]).length?(r.rejectionReasons||[]).join('；'):'目前未觸發硬性或時機風險，但仍應分批並設定風險上限。';
  const horizonNotes='<div class="score-horizon-note"><div><b>短期時機</b>回答現在是否適合觀察、等待或分批；不預測單日漲跌。</div><div><b>中期研究／排名主軸</b>回答未來數週至數月最值得先研究誰；本表下方只拆解這個分數。</div><div><b>長期初篩</b>方法覆蓋 '+n(h.long&&h.long.methodCoverage,0)+'%，本股資料覆蓋 '+n(h.long&&h.long.dataCoverage,0)+'%；缺完整自由現金流、ROIC與資本配置紀律，不單獨形成買賣動作。</div></div>';
   const detailTable=(label,rows)=>'<div class="score-detail-meta"><b>'+e(label)+'</b><span>構面實得／最高；證據、資料來源與改變條件列於下表</span></div><div class="score-detail-wrap"><table class="score-breakdown"><thead><tr><th>評估構面</th><th>實得／最高</th><th>本股證據</th><th>資料與消息來源</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
   const tabIntro=(title,range,purpose,next,score,extra)=>'<div class="score-tab-intro"><div><b>'+e(title)+'</b><span>時間範圍：'+e(range)+'</span><span>用途：'+e(purpose)+'</span></div><strong>'+n(score,0)+'<small>/ 100</small></strong></div><div class="score-tab-facts"><span><b>下一次檢查</b>'+e(next)+'</span><span><b>改變條件</b>'+e(extra)+'</span></div>';
   scoreTabContent={short:tabIntro('短期時機','1–20個交易日（約1日到1個月）','只回答進場時機，不預測單日漲跌','每個交易日收盤後',h.short&&h.short.score,'收盤後技術、ETF／法人流向或事件狀態改變')+detailTable('短期五項構面',shortDetailRows),medium:tabIntro('中期研究／排名主軸','約1–6個月（約1–2個財報季度）','決定研究排序，不直接取代今天動作','月營收、季報或重大事件出現後',h.medium&&h.medium.score,'營收、季報、技術、估值、籌碼或事件風險證據更新')+detailTable('中期六項構面',detailRows),long:tabIntro('長期初篩','1年以上；價值投資宜觀察3–5年以上','只作企業品質與估值研究初篩，不是完整價值分數','每季財報及年度資本配置檢查',h.long&&h.long.score,'季報、年度資料或估值條件更新')+ '<div class="long-coverage-note"><b>方法覆蓋 '+n(h.long&&h.long.methodCoverage,0)+'%／資本配置品質尚未計分／15</b><span>本股資料覆蓋率 '+n(h.long&&h.long.dataCoverage,0)+'%；缺完整自由現金流、ROIC及資本配置紀律資料。</span></div>'+detailTable('長期五項構面',longDetailRows)};
   scoreDialogTitle.textContent=r.code+' '+r.name+'｜三時間尺度評分';scoreDialogSub.textContent=r.industry+' · 中期排名第 '+r.rank;
   scoreDialogBody.innerHTML='<div class="score-dates"><span>ETF '+e(reportMeta.etfDate)+'</span><span>法人買賣超 '+e(reportMeta.institutionalDate)+'</span><span>外資持股 '+e(reportMeta.foreignHoldingDate)+'</span><span>價量／估值 '+e(reportMeta.marketDate)+'</span></div><div class="score-summary"><div><span>短期時機</span><b>'+n(h.short&&h.short.score,0)+'</b></div><div class="is-primary"><span>中期研究／排名主軸</span><b>'+n(h.medium&&h.medium.score,0)+'</b></div><div><span>長期初篩</span><b>'+n(h.long&&h.long.score,0)+'</b></div><div><span>資料健康</span><b>'+n(health.score,0)+'% '+e(health.status||'')+(health.comparisonStatus==='部分可比'?'／部分可比':'')+'</b></div></div>'+healthNotice+'<div class="decision-strip"><span><small>尚未持有</small><b>'+reportEntryText(r)+'</b></span><span class="state-'+e(r.holdingState)+'"><small>已經持有</small><b>'+e(r.holdingAction)+'</b></span></div><div class="score-judgment"><b>今天動作：</b>'+e(r.todayAction||'依持股決策總覽確認')+'<br><b>下一次確認：</b>'+e(r.nextCheck||'每個交易日收盤後')+'</div><label class="position-toggle"><input type="checkbox" data-position-toggle="'+e(r.code)+'"> <span>我已開始布局，持續追蹤</span></label><div class="score-tabs" role="tablist" aria-label="時間尺度評分明細"><button type="button" role="tab" data-score-tab="short" aria-selected="false">短期時機</button><button type="button" role="tab" data-score-tab="medium" aria-selected="true" class="is-active">中期研究／排名主軸</button><button type="button" role="tab" data-score-tab="long" aria-selected="false">長期初篩</button></div><div id="scoreTabPanel" role="tabpanel"></div><div class="cross-horizon-reading"><b>跨時間尺度解讀（研究解讀，不覆蓋今天動作）</b><p>'+e(crossHorizonReading(h))+'</p></div>'+eventsHtml+'<div class="score-judgment"><b>已持有部位：</b>'+e(r.holdingPlan)+'<br><b>最先注意的風險：</b>'+e(risks)+'</div><p class="score-formula">三個頁籤只切換既有分數的解釋內容，不改變排名、建立新部位、已持有動作、今天動作或硬性門檻。資料健康度只判斷研究是否可採用，不進入任何分數或乘數。</p>';
   scoreTab(initialTab);
  scoreDialogTitle.innerHTML='<a class="stock-link" href="'+stockUrl(r.code,r.market)+'" target="_blank" rel="noreferrer" aria-label="開啟 '+e(r.code)+' '+e(r.name)+' Yahoo奇摩股市技術分析">'+e(r.code)+' '+e(r.name)+'</a>'+patternButton(e(r.code))+'<span class="es-score-label">三時間尺度評分</span>';
  document.getElementById('scorePreview').innerHTML=early.rankingPreview(r.code);
  syncPositionChecks();if(!scoreDialog.open)scoreDialog.showModal();if(updateHash&&history.replaceState)history.replaceState(null,'','#score-'+encodeURIComponent(r.code));
}
function setupTableScroller(wrap,scroll,sizer,table,leftButton,rightButton){
  const riskJump=rightButton.parentElement.querySelector('.risk-jump');
  const atEnd=()=>wrap.scrollLeft>=wrap.scrollWidth-wrap.clientWidth-1;
  function updateJump(){
    riskJump.disabled=wrap.scrollWidth<=wrap.clientWidth;
    const text=atEnd()&&!riskJump.disabled?'回左側':'看風險';
    if(riskJump.textContent!==text)riskJump.textContent=text;
  }
  // Ignore the top bar's own delayed scroll events during a swipe or smooth step.
  let mirroredLeft=0;
  function mirrorTable(){
    if(Math.abs(scroll.scrollLeft-wrap.scrollLeft)>0.5)scroll.scrollLeft=wrap.scrollLeft;
    mirroredLeft=scroll.scrollLeft;
    updateJump();
  }
  function syncWidth(){
    sizer.style.width=(table.scrollWidth+scroll.clientWidth-wrap.clientWidth)+'px';
    mirrorTable();
  }
  scroll.addEventListener('scroll',()=>{
    if(scroll.scrollLeft===mirroredLeft)return;
    mirroredLeft=scroll.scrollLeft;
    wrap.scrollLeft=mirroredLeft;
  });
  wrap.addEventListener('scroll',mirrorTable);
  function step(direction){
    const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
    wrap.scrollBy({left:direction*Math.max(100,wrap.clientWidth*.6),behavior});
  }
  leftButton.addEventListener('click',()=>step(-1));
  rightButton.addEventListener('click',()=>step(1));
  riskJump.addEventListener('click',()=>{wrap.scrollLeft=atEnd()?0:wrap.scrollWidth});
  window.addEventListener('resize',syncWidth);
  requestAnimationFrame(syncWidth);
  return syncWidth;
}
let syncTop30ScrollWidth=()=>{};let syncFullScrollWidth=()=>{};let scrollersInitialized=false;
 function draw(){const q=search.value.trim().toLowerCase();let filtered=rows.filter(r=>early.match(r.code)&&(!q||(r.code+' '+r.name).toLowerCase().includes(q))&&(!bucket.value||r.bucket===bucket.value)&&(!sector.value||r.sector===sector.value)&&(!positionOnly.checked||positions[r.code]));const state=tableSortState.full;if(state){filtered=[...filtered].sort((a,b)=>{const av=state.key==='rank'?a.rank:a.horizonScores&&a.horizonScores[state.key]?a.horizonScores[state.key].score:null;const bv=state.key==='rank'?b.rank:b.horizonScores&&b.horizonScores[state.key]?b.horizonScores[state.key].score:null;const diff=(Number.isFinite(av)?av:-Infinity)-(Number.isFinite(bv)?bv:-Infinity);return (state.direction==='asc'?diff:-diff)||a.rank-b.rank})}const rendered=filtered.map(r=>{const h=r.horizonScores||{};const health=r.dataHealth||{};return '<tr><td>'+r.rank+'</td><td><div class="es-stock-cell"><div><a class="stock-link" href="'+stockUrl(r.code)+'" target="_blank" rel="noreferrer" title="開啟 '+e(r.name)+' Yahoo技術分析"><b>'+e(r.code)+'</b> '+e(r.name)+'</a>'+patternButton(e(r.code))+'</div>'+early.rankingPreview(r.code)+'</div></td><td>'+early.chip(r.code)+'</td><td><input class="table-position-check" type="checkbox" data-position-toggle="'+e(r.code)+'" aria-label="追蹤 '+e(r.code)+' '+e(r.name)+'"></td><td>'+e(r.industry)+'</td><td class="tag-'+r.bucket+'">'+reportEntryText(r)+'</td><td class="state-'+e(r.holdingState)+'">'+e(r.holdingAction)+'</td><td>'+scoreAnchor(r,'short',h.short&&h.short.score)+'</td><td>'+scoreAnchor(r)+'</td><td>'+scoreAnchor(r,'long',h.long&&h.long.score)+'</td><td>'+n(health.score,0)+'% '+e(health.status||'')+(health.comparisonStatus==='部分可比'?'／部分可比':'')+'</td><td>'+n(r.livePrice??r.close,2)+'</td><td>'+s(r.fundamentals.revenueYoy,1,'%')+'</td><td>'+s(r.fundamentals.revenueYtdYoy,1,'%')+'</td><td>'+n(r.valuation.pe)+'</td><td>'+s(r.etf.d5)+'</td><td>'+s(r.etf.d10)+'</td><td>'+s(r.etf.activeD5)+'</td><td>'+n(r.foreign.holdingRatio,2)+'%</td><td>'+s(r.foreign.holdingD5)+'</td><td>'+s(r.foreign.holdingD10)+'</td><td>'+s(r.foreign.netBuy5)+'</td><td>'+s(r.investmentTrust.netBuy5)+'</td><td>'+s(r.investmentTrust.netBuy10)+'</td><td>'+n(r.technical.rsi14)+'</td><td>'+n(r.technical.kdK,1)+'／'+n(r.technical.kdD,1)+'</td><td>'+s(r.technical.distanceEma20,1,'%')+'</td><td>'+e((r.rejectionReasons||[]).join('；')||'—')+'</td></tr>'}).join('');body.innerHTML=rendered||'<tr><td class="empty-state" colspan="28"><b>目前沒有股票符合這組篩選條件。</b><br>只有「可開始承接」代表新部位通過全部門檻；既有部位請查看「我的布局追蹤」，不要因排名變化直接賣出。</td></tr>';syncPositionChecks();updateSortButtons('full');requestAnimationFrame(syncFullScrollWidth)}
 document.addEventListener('click',event=>{const move=event.target.closest('[data-position-move]');if(move){event.preventDefault();movePosition(move.dataset.positionCode,move.dataset.positionMove==='up'?-1:1);return}});
 function getAuthStorage(remember){return remember?window.localStorage:window.sessionStorage}function hasStoredAuth(){return window.localStorage.getItem(AUTH_STORAGE_KEY)==='1'||window.sessionStorage.getItem(AUTH_STORAGE_KEY)==='1'}function persistAuth(remember){window.localStorage.removeItem(AUTH_STORAGE_KEY);window.sessionStorage.removeItem(AUTH_STORAGE_KEY);getAuthStorage(remember).setItem(AUTH_STORAGE_KEY,'1')}function clearAuth(){window.localStorage.removeItem(AUTH_STORAGE_KEY);window.sessionStorage.removeItem(AUTH_STORAGE_KEY)}function setGateLocked(locked){document.body.classList.toggle('auth-locked',locked);appShell.classList.toggle('app-shell--hidden',locked);appShell.setAttribute('aria-hidden',locked?'true':'false');loginGate.classList.toggle('login-gate--hidden',!locked)}function setLoginStatus(message,type=''){loginStatus.textContent=message;loginStatus.className='login-status'+(type?' '+type:'')}
let appStarted=false;
function installPageJumpNav(){
  const nav=document.getElementById('pageJumpNav');if(!nav)return;
  const toggle=document.getElementById('pageJumpToggle');const panel=document.getElementById('pageJumpPanel');const topButton=document.getElementById('pageJumpTop');
  if(!toggle||!panel)return;
  const links=Array.from(panel.querySelectorAll('a[data-jump-target]'));
  links.forEach(link=>{const strong=link.querySelector('strong');const small=link.querySelector('small');if(strong)link.title=strong.textContent+(small?'｜'+small.textContent:'')});
  const sections=links.map(link=>document.getElementById(link.dataset.jumpTarget)).filter(Boolean);
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const railMode=window.matchMedia('(min-width:901px)');
  let expanded=false;let loopActive=false;
  function setActive(id){links.forEach(link=>{const active=link.dataset.jumpTarget===id;link.classList.toggle('is-active',active);if(active){link.setAttribute('aria-current','location')}else{link.removeAttribute('aria-current')}})}
  function currentSectionId(){if(!sections.length)return '';const marker=window.innerHeight*0.32;let active=sections[0];sections.forEach(section=>{if(section.getBoundingClientRect().top<=marker)active=section});const atBottom=window.pageYOffset+window.innerHeight>=document.documentElement.scrollHeight-4;return (atBottom?sections[sections.length-1]:active).id}
  function refreshActive(){if(loopActive)return;loopActive=true;window.requestAnimationFrame(()=>{loopActive=false;setActive(currentSectionId())})}
  function applyExpanded(){
    const desktop=railMode.matches;
    nav.classList.toggle('is-open',expanded);
    if(desktop){document.body.classList.toggle('rail-collapsed',!expanded)}else{document.body.classList.remove('rail-collapsed')}
    panel.hidden=desktop?false:!expanded;
    toggle.setAttribute('aria-expanded',expanded?'true':'false');
    toggle.title=expanded?'收合左側快速跳轉':'展開左側快速跳轉';
    toggle.setAttribute('aria-label',toggle.title);
    if(expanded)setActive(currentSectionId());
  }
  function setExpanded(next){expanded=next;applyExpanded()}
  function jumpTo(id){const target=document.getElementById(id);if(!target)return;const wrappingDetails=target.tagName==='DETAILS'?target:target.closest('details');if(wrappingDetails)wrappingDetails.open=true;const top=target.getBoundingClientRect().top+window.pageYOffset-16;window.scrollTo({top:Math.max(top,0),behavior:reducedMotion.matches?'auto':'smooth'});history.replaceState(null,'','#'+id);setActive(id);if(typeof target.focus==='function'){target.setAttribute('tabindex','-1');target.focus({preventScroll:true})}if(!railMode.matches)setExpanded(false)}
  expanded=railMode.matches;
  applyExpanded();
  toggle.addEventListener('click',()=>setExpanded(!expanded));
  links.forEach(link=>link.addEventListener('click',event=>{event.preventDefault();jumpTo(link.dataset.jumpTarget)}));
  if(topButton)topButton.addEventListener('click',()=>{window.scrollTo({top:0,behavior:reducedMotion.matches?'auto':'smooth'});if(history.replaceState)history.replaceState(null,'',location.pathname+location.search);setActive(sections.length?sections[0].id:'');toggle.focus()});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&expanded){setExpanded(false);toggle.focus()}});
  document.addEventListener('click',event=>{if(!railMode.matches&&expanded&&!nav.contains(event.target))setExpanded(false)});
  const handleModeChange=()=>{expanded=railMode.matches;applyExpanded()};
  if(railMode.addEventListener){railMode.addEventListener('change',handleModeChange)}
  window.addEventListener('scroll',refreshActive,{passive:true});
  window.addEventListener('resize',refreshActive,{passive:true});
  setActive(currentSectionId());
}
${earlyUi.intradaySignal.toString()}
${earlyUi.entryOpportunities.toString()}
${earlyUi.zoneGap.toString()}
${earlyUi.volumeText.toString()}
${earlyUi.volumeCue.toString()}
${earlyUi.volumeMeaning.toString()}
${earlyUi.closeZone.toString()}
${stochasticPoints.toString()}
${earlyUi.chartBars.toString()}
${earlyUi.earlyView.toString()}
let early;
function startApp(){
  // Narrow rows use the same labels as the desktop column headers.
  document.querySelectorAll('.nbr-table, .context-details table').forEach(table=>{
    const headings=Array.from(table.tHead.rows[0].cells,cell=>cell.textContent);
    table.querySelectorAll('tbody td:not([colspan])').forEach(cell=>{
      cell.dataset.label=headings[cell.cellIndex];
    });
  });
  early=earlyView(JSON.parse(document.getElementById('early-snapshot').textContent),rows,reportMeta,guide,e);
  early.drawBoard();
  document.getElementById('earlyFilter').onchange=draw;
  document.querySelectorAll('[data-es-preview]').forEach(slot=>{slot.innerHTML=early.rankingPreview(slot.dataset.esPreview,slot.matches('.es-fund-preview, .nbr-chart'))});
  document.querySelectorAll('[data-es-top]').forEach(cell=>{cell.innerHTML=early.chip(cell.dataset.esTop)});
  installPageJumpNav();if(!scrollersInitialized){syncTop30ScrollWidth=setupTableScroller(top30TableWrap,top30TopScroll,top30TopScrollSizer,top30Table,document.getElementById('top30ScrollLeft'),document.getElementById('top30ScrollRight'));syncFullScrollWidth=setupTableScroller(tableWrap,topScroll,topScrollSizer,fullTable,document.getElementById('scrollLeft'),document.getElementById('scrollRight'));scrollersInitialized=true}renderPositions();draw();syncPositionChecks();const initialScore=location.hash.startsWith('#score-')?decodeURIComponent(location.hash.slice(7)):'';if(initialScore)openScore(initialScore,false)}function bootstrap(){if(appStarted)return;appStarted=true;document.querySelectorAll('[data-pg-entry]').forEach(el=>{
    const row=rows.find(item=>item.code===el.dataset.pgEntry);
    if(row){el.innerHTML=reportEntryText(row);el.title='報告新買條件：'+row.entryAction+'。'+guide.entry(row,reportMeta).why}
  });installPatterns(rows,${patternFunds},reportMeta.etfDate);startApp();installQuickGuide(rows,reportMeta,positionDecisionMeta,e,n,openScore,early.rankingPreview)}function handleLoginSubmit(event){event.preventDefault();const username=loginUsername.value.trim();const password=loginPassword.value;const authorized=AUTH_ACCOUNTS.some(account=>username===account.username&&password===account.password);if(!authorized){setLoginStatus('帳號或密碼錯誤。','error');loginPassword.value='';loginPassword.focus();return}persistAuth(rememberLogin.checked);setLoginStatus('登入成功。');setGateLocked(false);bootstrap()}function handleLogout(){clearAuth();setGateLocked(true);setLoginStatus('請輸入帳號與密碼。');loginPassword.value='';loginUsername.focus()}
 [search,bucket,sector,positionOnly].forEach(el=>el.addEventListener('input',draw));exportPositionsButton.addEventListener('click',exportPositions);importPositionsButton.addEventListener('click',()=>{importPositionsFile.value='';importPositionsFile.click()});importPositionsFile.addEventListener('change',()=>{const file=importPositionsFile.files&&importPositionsFile.files[0];if(file)importPositionsBackup(file)});document.addEventListener('change',event=>{const toggle=event.target.closest('[data-position-toggle]');if(toggle){setPosition(toggle.dataset.positionToggle,toggle.checked);return}const cost=event.target.closest('[data-position-cost]');if(cost&&positions[cost.dataset.positionCost]){const value=Number(cost.value);if(Number.isFinite(value)&&value>0){positions[cost.dataset.positionCost].entryPrice=value;savePositions();renderPositions()}}});document.addEventListener('click',event=>{const sort=event.target.closest('[data-table-sort]');if(sort){event.preventDefault();setTableSort(sort.dataset.tableSort);return}const tab=event.target.closest('[data-score-tab]');if(tab&&document.getElementById('scoreTabPanel')){event.preventDefault();if(tab.dataset.scoreCode){openScore(tab.dataset.scoreCode,true,tab.dataset.scoreTab||'medium')}else scoreTab(tab.dataset.scoreTab||'medium');return}const link=event.target.closest('[data-score-code]');if(!link)return;event.preventDefault();openScore(link.dataset.scoreCode,true,link.dataset.scoreTab||'medium')});document.getElementById('scoreClose').addEventListener('click',()=>scoreDialog.close());scoreDialog.addEventListener('click',event=>{if(event.target===scoreDialog)scoreDialog.close()});scoreDialog.addEventListener('close',()=>{if(location.hash.startsWith('#score-'))history.replaceState(null,'',location.pathname+location.search)});loginForm.addEventListener('submit',handleLoginSubmit);logoutButton.addEventListener('click',handleLogout);if(hasStoredAuth()){setGateLocked(false);bootstrap()}else{setGateLocked(true);setLoginStatus('請輸入帳號與密碼。');loginUsername.focus()}
${internationalUi.installQuickGuide.toString()}
</script></body></html>`;
  return html
    .replaceAll('ETF持有上市股多因子研究報告', 'ETF持有普通股多因子研究報告')
    .replaceAll('研究母體為 ETF 持有且可辨識的上市普通股', '研究母體為所有 ETF 持有且可辨識的上市／上櫃普通股')
    .replaceAll('ETF持有上市普通股／全體上市普通股', '本次納入普通股／ETF持股可辨識母體')
    .replaceAll('目前不在本次ETF持股上市股票母體', '目前不在本次 ETF 持股普通股母體')
    .replace(/(<a class="stock-link"[^>]*>.*?<\/a><button [^>]*data-pattern="[^"]+"[^>]*>日 K<\/button>)<\/td><td>(?:上櫃|上市)<\/td><td><input class="table-position-check"/g, '$1</td><td><input class="table-position-check"')
    .replace(`${report.meta.stockCount}／${report.meta.listedUniverseCount}`, `${report.meta.stockCount}／${report.meta.allEtfHeldStocks}`)
    .replace(/研究母體是 \d+ 檔上市普通股，約占當日 \d+ 檔上市普通股的 [\d.]+%，不是全體上市股票。/, `研究母體是 ${report.meta.stockCount} 檔上市／上櫃普通股，已涵蓋本次 ETF 持股資料中的 ${report.meta.allEtfHeldStocks} 檔可辨識四碼普通股。`)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let previousInternational;
  const priorPath = path.join(OUT_DIR, 'latest.json');
  if (fs.existsSync(priorPath)) previousInternational = JSON.parse(fs.readFileSync(priorPath, 'utf8')).internationalContext;
  const internationalPromise = startRequiredTask(() => fetchInternationalContext({ asOf: TODAY, previous: previousInternational }), 'international context');
  console.log('1/7 讀取ETF資料與上市／上櫃官方市場資料...');
  const dataTextPromise = startRequiredTask(
    () => fetchRequiredText(SOURCES.etf, 'ETF data.js'),
    'ETF data.js'
  );
  const [institution, events, twseValuationRows, twseRevenueRows, twseEpsRows,
    twseMarginRows, twseDailyRows, twseSecuritiesRows, balancePayloads, incomePayloads, tdccRows] = await runRequiredTasks([
      () => fetchRequiredJson(SOURCES.institution, 'ETF institutional snapshot'),
      () => fetchRequiredJson(SOURCES.events, 'ETF event source'),
      () => fetchRequiredJson(SOURCES.twseValuation, 'TWSE valuation'),
      () => fetchRequiredJson(SOURCES.twseRevenue, 'TWSE revenue'),
      () => fetchRequiredJson(SOURCES.twseEps, 'TWSE EPS'),
      () => fetchRequiredJson(SOURCES.twseMargin, 'TWSE operating margin'),
      () => fetchRequiredJson(SOURCES.twseDaily, 'TWSE daily close quotes'),
      () => fetchRequiredJson(SOURCES.twseSecurities, 'TWSE security master'),
      () => fetchRequiredJsonBatch(BALANCE_ENDPOINTS.TWSE, 'TWSE balance'),
      () => fetchRequiredJsonBatch(INCOME_ENDPOINTS.TWSE, 'TWSE income'),
      () => fetchRequiredJson(SOURCES.tdccHoldingLevels, 'TDCC holding levels')
    ], REQUIRED_SOURCE_CONCURRENCY);
  const [tpexValuationRows, tpexRevenueRows, tpexEpsRows, tpexMarginRows,
    tpexDailyRows, tpexForeignHoldingRows, tpexInstitutionalRows, tpexCreditRows,
    tpexSecuritiesRows, tpexBalancePayloads, tpexIncomePayloads] = await runRequiredTasks([
      () => fetchRequiredJson(SOURCES.tpexValuation, 'TPEX valuation'),
      () => fetchRequiredJson(SOURCES.tpexRevenue, 'TPEX revenue'),
      () => fetchRequiredJson(SOURCES.tpexEps, 'TPEX EPS'),
      () => fetchRequiredJson(SOURCES.tpexMargin, 'TPEX operating margin'),
      () => fetchRequiredJson(SOURCES.tpexDaily, 'TPEX daily close quotes'),
      () => fetchRequiredJson(SOURCES.tpexForeignHolding, 'TPEX foreign holding'),
      () => fetchRequiredJson(SOURCES.tpexInstitutional, 'TPEX institutional trading'),
      () => fetchRequiredJson(SOURCES.tpexMarginTrading, 'TPEX margin balance'),
      () => fetchRequiredJson(SOURCES.tpexSecurities, 'TPEX security master'),
      () => fetchRequiredJsonBatch(BALANCE_ENDPOINTS.TPEX, 'TPEX balance'),
      () => fetchRequiredJsonBatch(INCOME_ENDPOINTS.TPEX, 'TPEX income')
    ], REQUIRED_SOURCE_CONCURRENCY);

  let eventsLayerData = { events: [], aiEnabled: false, fetchedAt: null, sourceScope: null, sourceStatus: null };
  try {
    if (fs.existsSync(LATEST_EVENTS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LATEST_EVENTS_PATH, 'utf8'));
      eventsLayerData = { events: parsed.events || [], aiEnabled: parsed.aiEnabled || false, fetchedAt: parsed.fetchedAt || null, sourceScope: parsed.sourceScope || null, sourceStatus: parsed.sourceStatus || null };
      console.log(`  事件層載入 ${eventsLayerData.events.length} 筆，AI${eventsLayerData.aiEnabled ? '已' : '未'}啟用`);
    }
  } catch (err) {
    console.log('  事件層無資料或載入失敗（不影響主要報告）');
  }
  const reportableEvents = eventsLayerData.events.filter(ev => !PUBLIC_EXCLUDED_EVENT_TYPES.has(ev.eventType));
  const reportEventSourceScope = eventsLayerData.sourceScope ? {
    ...eventsLayerData.sourceScope,
    xiaoyuEventTypes: (eventsLayerData.sourceScope.xiaoyuEventTypes || [])
      .filter(type => !PUBLIC_EXCLUDED_EVENT_TYPES.has(type))
  } : null;
  const eventsByCode = new Map();
  for (const ev of reportableEvents) {
    if (ev.code) {
      if (!eventsByCode.has(ev.code)) eventsByCode.set(ev.code, []);
      eventsByCode.get(ev.code).push(ev);
    }
  }

  const context = { window: {} };
  vm.createContext(context);
  vm.runInContext(unwrapRequiredTask(await dataTextPromise), context);
  const data = context.window.DATA;
  if (!data?.meta || !data?.stocks || !data?.etfs) throw new Error('ETF data.js 結構不符預期');
  const allStockEntries = Object.entries(data.stocks);
  const twseListedCodes = new Set([
    ...twseDailyRows.map(row => String(row.Code || '')),
    ...twseRevenueRows.map(row => String(row['公司代號'] || '')),
    ...twseValuationRows.map(row => String(row.Code || '')),
    ...twseSecuritiesRows.map(row => String(row['公司代號'] || '').trim())
  ]);
  const tpexListedCodes = new Set([
    ...tpexDailyRows.map(row => String(row.SecuritiesCompanyCode || '').trim()),
    ...tpexSecuritiesRows.map(row => String(row['證券代號'] || '').trim())
  ]);
  const candidateStockEntries = allStockEntries.filter(([code]) => /^\d{4}$/.test(code));
  const marketByCode = new Map(candidateStockEntries.map(([code]) => [
    code,
    twseListedCodes.has(code) ? 'TWSE' : tpexListedCodes.has(code) ? 'TPEX' : 'UNKNOWN'
  ]));
  // The ETF snapshot also contains numeric codes from foreign holdings (for
  // example, the global ETF 009826). Keep them in the source universe for
  // auditability, but do not rank them as Taiwan-listed/OTC stocks without an
  // official TWSE or TPEX market match.
  const stockEntries = candidateStockEntries.filter(([code]) => ['TWSE', 'TPEX'].includes(marketByCode.get(code)));
  const staleEtfs = data.etfs.filter(etf => !etf.updated).map(etf => ({
    code: etf.code,
    name: etf.name,
    type: etf.type,
    date: etf.date || null
  }));
  const upstreamLaggingEtfCount = number(data.meta.lagging_etfs);
  if (Number.isFinite(upstreamLaggingEtfCount) && upstreamLaggingEtfCount !== staleEtfs.length) {
    throw new Error(`ETF source freshness metadata mismatch: lagging_etfs=${upstreamLaggingEtfCount}, actual=${staleEtfs.length}`);
  }
  const activeEtfs = data.etfs.filter(etf => etf.type === 'active');
  const activeSet = new Set(activeEtfs.map(etf => etf.code));
  const activeSignalSet = new Set(activeEtfs.filter(etf => etf.updated).map(etf => etf.code));
  const activeStaleEtfs = staleEtfs.filter(etf => etf.type === 'active').map(({ code, name, date }) => ({ code, name, date }));
  const activeCoverage = {
    total: activeSet.size,
    updated: activeSignalSet.size,
    rate: activeSet.size ? activeSignalSet.size / activeSet.size * 100 : 0,
    complete: activeSet.size > 0 && activeSignalSet.size === activeSet.size,
    staleEtfs: activeStaleEtfs
  };
  const laggingSet = new Set(staleEtfs.map(etf => etf.code));
  console.log(`ETF ${data.etfs.length} 檔，ETF持股共 ${allStockEntries.length} 檔，納入上市／上櫃普通股 ${stockEntries.length} 檔，主動ETF ${activeSet.size} 檔。`);

  console.log(`2/7 讀取${stockEntries.length}檔上市／上櫃普通股ETF快照與可用官方持股歷史...`);
  const asOfIso = latestUsableSourceDate(
    yyyymmddToIso(data.meta.latest),
    yyyymmddToIso(data.meta.price_date)
  );
  const foreignHoldingPromise = startRequiredTask(
    () => fetchTwseForeignHoldingHistory(asOfIso),
    'TWSE MI_QFIIS foreign-holding history'
  );
  const institutionalHistoryPromise = startRequiredTask(
    () => fetchTwseInstitutionalHistory(asOfIso, institution),
    'TWSE T86 institutional history'
  );
  const creditHistoryPromise = startRequiredTask(
    () => fetchTwseCreditHistory(asOfIso),
    'TWSE credit history'
  );
  const macroOverlayPromise = startRequiredTask(
    () => fetchMacroOverlay(twseDailyRows, twseSecuritiesRows),
    'macro overlay sources'
  );
  const fundDaily = new Map();
  const etfIncomePromise = startRequiredTask(
    () => etfIncomePlanner.computeEtfIncomeData(etfIncomePlanner.buildCandidateUniverse(data.etfs), {onDaily:(code,bars)=>fundDaily.set(code,bars)}),
    'ETF income planner (B-level Yahoo dividend/performance)'
  );
  const details = await mapLimit(stockEntries, 16, async ([code], index) => {
    if ((index + 1) % 75 === 0) console.log(`  已完成 ${index + 1}/${stockEntries.length}`);
    return fetchJson(`${XIAOYU}/data/stock/${code}.json`);
  });
  const historyResults = await Promise.all([
    foreignHoldingPromise, institutionalHistoryPromise, creditHistoryPromise, macroOverlayPromise, internationalPromise
  ]);
  const etfIncomeResult = await etfIncomePromise;
  let [foreignHoldingHistory, institutionalHistory, creditHistory, macroOverlay, internationalContext] = historyResults.map(unwrapRequiredTask);
  validateContext(internationalContext);
  let etfIncome = null;
  if (etfIncomeResult && etfIncomeResult.error) {
    console.log('[optional-task] ETF income planner unavailable: ' + formatFetchError(etfIncomeResult.error));
    etfIncome = { status: 'unavailable', fetchedAt: new Date().toISOString(), sourceLabel: 'Yahoo 奇摩股市配息頁＋Yahoo Finance 月收盤（B 級）', universeCount: 0, okCount: 0, failureCount: 0, failures: [{ code: '', error: formatFetchError(etfIncomeResult.error) }], etfs: [], environment: etfIncomePlanner.buildEnvironmentContext(internationalContext), bestMonthlyIncome: { picks: [], selected: [] }, bestMonthlyBalanced: { picks: [], selected: [] }, bestStaggered: { picks: [], selected: [] } };
  } else if (etfIncomeResult && etfIncomeResult.value) {
    etfIncome = {
      ...etfIncomeResult.value,
      environment: etfIncomePlanner.buildEnvironmentContext(internationalContext),
      bestMonthlyIncome: etfIncomePlanner.planBestThree(etfIncomeResult.value.etfs, 'monthlyIncome'),
      bestMonthlyBalanced: etfIncomePlanner.planBestThree(etfIncomeResult.value.etfs, 'monthlyBalanced'),
      bestStaggered: etfIncomePlanner.planBestThree(etfIncomeResult.value.etfs, 'staggered')
    };
  }
  console.log('  讀取Yahoo Finance完整日K高低收，供標準KD計算...');
  const closeDate = yyyymmddToIso(data.meta.price_date);
  const ohlcSeries = await mapLimit(stockEntries, 12, async ([code], index) => {
    if ((index + 1) % 100 === 0) console.log(`  KD日K已完成 ${index + 1}/${stockEntries.length}`);
    const series = await fetchYahooOhlc(code, marketByCode.get(code));
    return barsThroughClose(series, closeDate);
  });
  institutionalHistory = mergeTpexInstitutionalSnapshot(institutionalHistory, tpexInstitutionalRows);
  console.log(`  外資持股已取得 ${foreignHoldingHistory.dates.length} 個交易日，最新 ${foreignHoldingHistory.dates[0]}`);

  const twseValuation = createLookup(twseValuationRows, ['Code']);
  const twseRevenue = createLookup(twseRevenueRows, ['公司代號']);
  const twseEps = createLookup(twseEpsRows, ['公司代號', 'SecuritiesCompanyCode']);
  const twseMargin = createLookup(twseMarginRows, ['公司代號']);
  const twseDaily = createLookup(twseDailyRows, ['Code']);
  const twseBalance = createLookup(balancePayloads.flat(), ['公司代號']);
  const twseIncome = createLookup(incomePayloads.flat(), ['公司代號']);
  const tpexValuation = createLookup(tpexValuationRows, ['SecuritiesCompanyCode']);
  const tpexRevenue = createLookup(tpexRevenueRows, ['公司代號', 'SecuritiesCompanyCode']);
  const tpexEps = createLookup(tpexEpsRows, ['SecuritiesCompanyCode', '公司代號']);
  const tpexMargin = createLookup(tpexMarginRows, ['SecuritiesCompanyCode', '公司代號']);
  const tpexDaily = createLookup(tpexDailyRows, ['SecuritiesCompanyCode']);
  const tpexForeignHolding = createLookup(tpexForeignHoldingRows, ['SecuritiesCompanyCode']);
  const tpexCredit = createLookup(tpexCreditRows, ['SecuritiesCompanyCode']);
  const tpexBalance = createLookup(tpexBalancePayloads.flat(), ['公司代號', 'SecuritiesCompanyCode']);
  const tpexIncome = createLookup(tpexIncomePayloads.flat(), ['公司代號', 'SecuritiesCompanyCode']);
  const financialCurrentPeriod = [...incomePayloads.flat(), ...balancePayloads.flat(), ...twseEpsRows,
    ...tpexIncomePayloads.flat(), ...tpexBalancePayloads.flat(), ...tpexEpsRows]
    .map(financialPeriodFromRow)
    .filter(Boolean)
    .sort((a, b) => financialPeriodOrdinal(a) - financialPeriodOrdinal(b))
    .at(-1) || null;
  const priorFinancialSnapshots = loadPriorFinancialSnapshots(financialCurrentPeriod);
  console.log(`  季報最新申報季 ${financialCurrentPeriod || '未知'}；可用同季或前一季官方驗證快照 ${priorFinancialSnapshots.size} 檔。`);
  const tdccData = tdccFeatures(tdccRows);

  const instDates = institutionalHistory.dates.slice(0, 20);
  const instMaps = instDates.map(date => new Map((institution.days?.[date] || []).map(row => [String(row[0]), row])));
  const institutionalLegacy = code => {
    const daily = instMaps.map(map => map.get(code)?.slice(4, 8).map(number) || [0, 0, 0, 0]);
    const get = (index, count) => sum(daily.slice(0, count).map(row => row[index] || 0));
    const positiveDays = (index, count) => daily.slice(0, count).filter(row => (row[index] || 0) > 0).length;
    const negativeDays = (index, count) => daily.slice(0, count).filter(row => (row[index] || 0) < 0).length;
    return {
      foreign1: get(0, 1), trust1: get(1, 1), dealer1: get(2, 1), total1: get(3, 1),
      foreign5: get(0, 5), foreign10: get(0, 10), foreign20: get(0, 20),
      trust5: get(1, 5), trust10: get(1, 10), trust20: get(1, 20),
      dealer5: get(2, 5), dealer10: get(2, 10), dealer20: get(2, 20),
      total5: get(3, 5), total10: get(3, 10), total20: get(3, 20),
      trustPositiveDays5: positiveDays(1, 5), trustPositiveDays10: positiveDays(1, 10),
      trustNegativeDays5: negativeDays(1, 5), trustNegativeDays10: negativeDays(1, 10)
    };
  };

  console.log('3/7 建立基本面、估值、籌碼、技術與事件特徵...');
  const institutional = code => {
    const base = institutionalFeatures(institutionalHistory, code);
    const trustRows = institutionalHistory.snapshots.map(snapshot => snapshot.rows.get(code)?.trust || 0);
    return {
      ...base,
      trustPositiveDays5: trustRows.slice(0, 5).filter(value => value > 0).length,
      trustPositiveDays10: trustRows.slice(0, 10).filter(value => value > 0).length,
      trustNegativeDays5: trustRows.slice(0, 5).filter(value => value < 0).length,
      trustNegativeDays10: trustRows.slice(0, 10).filter(value => value < 0).length
    };
  };

  const records = stockEntries.map(([code, stock], index) => {
    const detail = details[index]?.__error ? null : details[index];
    const ohlc = ohlcSeries[index]?.__error ? [] : ohlcSeries[index];
    const market = marketByCode.get(code) || 'UNKNOWN';
    const valuationRow = market === 'TPEX' ? tpexValuation.get(code) : twseValuation.get(code);
    const revenueRow = market === 'TPEX' ? tpexRevenue.get(code) : twseRevenue.get(code);
    const epsRow = market === 'TPEX' ? tpexEps.get(code) : twseEps.get(code);
    const dailyRow = market === 'TPEX' ? tpexDaily.get(code) : twseDaily.get(code);
    const balanceRow = market === 'TPEX' ? tpexBalance.get(code) : twseBalance.get(code);
    const incomeRow = market === 'TPEX' ? tpexIncome.get(code) : twseIncome.get(code);
    const marginRow = market === 'TPEX' ? tpexMargin.get(code) : twseMargin.get(code);
    const priorFinancial = priorFinancialSnapshots.get(code) || null;
    const currentRowFinancialPeriod = [incomeRow, balanceRow, epsRow, marginRow]
      .map(financialPeriodFromRow)
      .filter(Boolean)
      .sort((a, b) => financialPeriodOrdinal(a) - financialPeriodOrdinal(b))
      .at(-1) || null;
    const usePriorFinancial = !currentRowFinancialPeriod && Boolean(priorFinancial);
    const financialPeriod = currentRowFinancialPeriod || (usePriorFinancial ? priorFinancial.period : null);
    const financialSourceMode = currentRowFinancialPeriod ? 'current_official' : usePriorFinancial ? 'prior_verified_official_snapshot' : 'unavailable';
    const industry = revenueRow?.['產業別'] || epsRow?.['產業別'] || '未分類';
    const currentEps = number(epsRow?.['基本每股盈餘(元)'] ?? epsRow?.['基本每股盈餘']);
    const eps = currentEps ?? (usePriorFinancial ? priorFinancial.eps : null);
    const currentOpMargin = market === 'TWSE'
      ? number(marginRow?.['營業利益率(%)(營業利益)/(營業收入)'])
      : number(marginRow?.['營業利益率']);
    const opMargin = currentOpMargin ?? (usePriorFinancial ? priorFinancial.operatingMargin : null);
    const quarterRevenue = number(incomeRow?.['營業收入'] ?? incomeRow?.['收益']);
    const quarterGrossProfit = number(incomeRow?.['營業毛利（毛損）']);
    const quarterOperatingIncome = number(incomeRow?.['營業利益（損失）'] ?? incomeRow?.['營業利益']);
    const quarterPretaxIncome = number(incomeRow?.['稅前淨利（淨損）'] ?? incomeRow?.['稅前淨利']);
    const quarterParentNetIncome = number(incomeRow?.['淨利（淨損）歸屬於母公司業主'] ?? incomeRow?.['本期淨利（淨損）']);
    const currentGrossMargin = number(marginRow?.['毛利率(%)(營業毛利)/(營業收入)'] ?? marginRow?.['毛利率']) ?? (quarterRevenue ? quarterGrossProfit / quarterRevenue * 100 : null);
    const currentNetMargin = number(marginRow?.['稅後純益率(%)(稅後損益)/(營業收入)'] ?? marginRow?.['稅後純益率']) ?? (quarterRevenue ? quarterParentNetIncome / quarterRevenue * 100 : null);
    const currentNonOperatingContributionPct = Number.isFinite(quarterPretaxIncome) && quarterPretaxIncome > 0 && Number.isFinite(quarterOperatingIncome)
      ? (quarterPretaxIncome - quarterOperatingIncome) / Math.abs(quarterPretaxIncome) * 100 : null;
    const grossMargin = currentGrossMargin ?? (usePriorFinancial ? priorFinancial.grossMargin : null);
    const netMargin = currentNetMargin ?? (usePriorFinancial ? priorFinancial.netMargin : null);
    const nonOperatingContributionPct = currentNonOperatingContributionPct ?? (usePriorFinancial ? priorFinancial.nonOperatingContributionPct : null);
    const price = number(stock.price) || number(dailyRow?.ClosingPrice ?? dailyRow?.Close);
    const pe = number(valuationRow?.PEratio ?? valuationRow?.PriceEarningRatio);
    const pb = number(valuationRow?.PBratio ?? valuationRow?.PriceBookRatio);
    const dividendYield = number(valuationRow?.DividendYield ?? valuationRow?.YieldRatio);
    const assets = number(balanceRow?.['資產總額'] ?? balanceRow?.['資產總計']);
    const liabilities = number(balanceRow?.['負債總額'] ?? balanceRow?.['負債總計']);
    const currentAssets = number(balanceRow?.['流動資產']);
    const currentLiabilities = number(balanceRow?.['流動負債']);
    const currentDebtRatio = Number.isFinite(assets) && assets > 0 && Number.isFinite(liabilities) ? liabilities / assets * 100 : null;
    const currentLiquidityRatio = Number.isFinite(currentAssets) && Number.isFinite(currentLiabilities) && currentLiabilities > 0 ? currentAssets / currentLiabilities * 100 : null;
    const debtRatio = currentDebtRatio ?? (usePriorFinancial ? priorFinancial.debtRatio : null);
    const currentRatio = currentLiquidityRatio ?? (usePriorFinancial ? priorFinancial.currentRatio : null);
    const inst = institutional(code);
    const foreignHolding = market === 'TPEX'
      ? tpexForeignHoldingFeatures(tpexForeignHolding.get(code), asOfIso)
      : foreignHoldingFeatures(foreignHoldingHistory, code);
    const etf = stockEtfFeatures(stock, detail, activeSet, activeSignalSet, activeCoverage, laggingSet);
    const closes = (detail?.px || []).map(number).filter(Number.isFinite).reverse();
    const technical = technicalFromCloses(closes, ohlc);
    const credit = market === 'TPEX'
      ? tpexCreditFeatures(tpexCredit.get(code), asOfIso)
      : creditFeatures(creditHistory, code, technical?.return5, (number(dailyRow?.TradeVolume) || 0) / 1000);
    const tdcc = tdccData.byCode.get(code) || null;
    const event = eventFeatures(events, code, yyyymmddToIso(data.meta.latest));
    let confidence = 20;
    if (detail && detail.snap_dates?.length >= 21) confidence += 20;
    if (revenueRow) confidence += 13;
    if (Number.isFinite(eps)) confidence += usePriorFinancial ? 6 : 8;
    if (Number.isFinite(opMargin) || (isFinancial(industry) && Number.isFinite(eps))) confidence += usePriorFinancial ? 3 : 4;
    if (Number.isFinite(debtRatio) || Number.isFinite(currentRatio)) confidence += usePriorFinancial ? 4 : 5;
    if (valuationRow) confidence += 12;
    if (technical) confidence += 11;
    if (Number.isFinite(technical?.kdK) && Number.isFinite(technical?.kdD)) confidence += 2;
    if (institutionalHistory.snapshots.some(snapshot => snapshot.rows.has(code))) confidence += 5;
    if (foreignHolding.trendReliable) confidence += 5;
    else if (Number.isFinite(foreignHolding.heldShares)) confidence += 2;
    const financialFreshnessPenalty = usePriorFinancial
      ? (financialPeriod === financialCurrentPeriod ? 5 : 10)
      : 0;
    confidence -= financialFreshnessPenalty;
    confidence -= Math.min(12, etf.laggingExposure * 0.35);
    confidence = clamp(confidence, 0, 100);
    const dailyValue = number(dailyRow?.TradeValue ?? dailyRow?.TransactionAmount);
    const revenueYoy = number(revenueRow?.['營業收入-去年同月增減(%)']);
    const revenueYtdYoy = number(revenueRow?.['累計營業收入-前期比較增減(%)']);
    const stockEvents = (eventsByCode.get(code) || []).slice(0, 8);
    const officialMaterialRisk = stockEvents.some(ev => ev.source === 'twse_material' && /停止交易|終止上市|下市|重整|破產|重大損失|財務報告.*延|裁罰|訴訟|資金貸與|背書保證|掏空|財報重編/.test(`${ev.title || ''} ${ev.description || ''}`));
    return {
      code, name: stock.name, market, industry, sector: broadSector(industry), etf, foreignHolding, technical, events: event,
      eventsLayer: stockEvents, credit, tdcc, officialMaterialRisk, financialPeriod, financialSourceMode,
      financialCurrentPeriod, financialFreshnessPenalty, financialSnapshotSourceFile: usePriorFinancial ? priorFinancial.sourceFile : null,
      financialSnapshotGeneratedAt: usePriorFinancial ? priorFinancial.sourceGeneratedAt : null,
      closeDate, confidence: round(confidence, 1), live: null,
      metrics: {
        price, revenueYoy, revenueYtdYoy, operatingMargin: opMargin, grossMargin, netMargin, nonOperatingContributionPct, eps, debtRatio, currentRatio,
        pe, pb, yield: dividendYield,
        etfFlow5: etf.flowPct[5], etfFlow10: etf.flowPct[10], etfFlow20: etf.flowPct[20],
        etfD5Value: (etf.totalChanges[5] || 0) * (price || 0) * 1000,
        activeEtfD5Value: (etf.activeChanges[5] || 0) * (price || 0) * 1000,
        activeFlow5: etf.activePct[5], institution1: inst.total1, institution5: inst.total5,
        institution10: inst.total10, institution20: inst.total20,
        foreignNet1: inst.foreign1, foreignNet5: inst.foreign5, foreignNet10: inst.foreign10, foreignNet20: inst.foreign20,
        foreignNetValue5: inst.foreign5 * (price || 0) * 1000,
        foreignHoldingD1: foreignHolding.trendReliable ? foreignHolding.d1Lots : null,
        foreignHoldingD5: foreignHolding.trendReliable ? foreignHolding.d5Lots : null,
        foreignHoldingD10: foreignHolding.trendReliable ? foreignHolding.d10Lots : null,
        foreignHoldingD20: foreignHolding.trendReliable ? foreignHolding.d20Lots : null,
        foreignHoldingD5Value: foreignHolding.trendReliable ? foreignHolding.d5Lots * (price || 0) * 1000 : null,
        foreignHoldingD10Value: foreignHolding.trendReliable ? foreignHolding.d10Lots * (price || 0) * 1000 : null,
        trust1: inst.trust1, trust5: inst.trust5, trust10: inst.trust10, trust20: inst.trust20,
        trustValue5: inst.trust5 * (price || 0) * 1000,
        trustValue10: inst.trust10 * (price || 0) * 1000,
        trustPositiveDays5: inst.trustPositiveDays5, trustPositiveDays10: inst.trustPositiveDays10,
        trustNegativeDays5: inst.trustNegativeDays5, trustNegativeDays10: inst.trustNegativeDays10,
        trustConsistency10: clamp(0.5 + (inst.trustPositiveDays10 - inst.trustNegativeDays10) / 20, 0, 1),
        dealer1: inst.dealer1, dealer5: inst.dealer5, dealer10: inst.dealer10, dealer20: inst.dealer20,
        dealerValue5: inst.dealer5 * (price || 0) * 1000,
        dailyValue
      }
    };
  });

  scoreRecords(records);
  console.log('4/7 取得全候選即時報價並處理今日除權息...');
  const quotes = await fetchMisQuotes(records.filter(record => record.market !== 'UNKNOWN'));
  for (const record of records) {
    const quote = quotes.get(record.code);
    const livePrice = currentQuotePrice(quote);
    if (quote && Number.isFinite(livePrice)) {
      const date = yyyymmddToIso(quote.d);
      const reference = number(quote.y);
      const limitUpPrice = number(quote.u);
      const changePct = Number.isFinite(reference) && reference > 0 ? pctChange(livePrice, reference) : null;
      const isLimitUp = Number.isFinite(limitUpPrice)
        ? livePrice >= limitUpPrice - 0.01
        : Number.isFinite(changePct) && changePct >= 9.5;
      record.live = {
        date,
        time: quote.t || null,
        price: livePrice,
        reference,
        changePct,
        limitUpPrice,
        isLimitUp,
        analysisPrice: livePrice + (record.events.todayCashDividend || 0),
        exDividendAdjustment: record.events.todayCashDividend || 0
      };
    }
  }
  scoreRecords(records);

  console.log('5/7 執行硬性淘汰與投資組合層級覆核...');
  const sectorOverlay = assignSectorContext(records);
  records.sort((a, b) => {
    const bucketOrder = { A: 0, B: 1, C: 2, D: 3 };
    return bucketOrder[a.bucket] - bucketOrder[b.bucket] || b.adjustedScore - a.adjustedScore || b.confidence - a.confidence;
  });
  const topThreeRecords = selectTopThree(records);
  const ranking = records.map((record, index) => recordForOutput(record, index + 1));
  const topThree = topThreeRecords.map(record => ranking.find(row => row.code === record.code));
  const liveTimes = records.map(record => record.live?.time).filter(Boolean).sort();
  const liveDates = records.map(record => record.live?.date).filter(Boolean).sort();
  const latestLiveTime = liveTimes.at(-1) || null;
  const quotePhase = !latestLiveTime ? 'no_live_quote' : (latestLiveTime >= '13:30:00' ? 'close' : 'intraday');
  const yahooNewsStatus = eventsLayerData.sourceStatus?.yahooNews?.status || 'unavailable';
  const yahooNewsCoverageRate = number(eventsLayerData.sourceStatus?.yahooNews?.coverageRate) || 0;
  const marketDates = [twseDailyRows[0]?.Date, tpexDailyRows[0]?.Date].map(rocDateToIso).filter(Boolean).sort();
  const marketUniverseCodes = new Set([
    ...twseDailyRows.map(row => String(row.Code || '').trim()),
    ...twseSecuritiesRows.map(row => String(row['公司代號'] || '').trim()),
    ...tpexDailyRows.map(row => String(row.SecuritiesCompanyCode || '').trim()),
    ...tpexSecuritiesRows.map(row => String(row['證券代號'] || '').trim())
  ].filter(code => /^\d{4}$/.test(code)));
  const ohlcByCode = new Map(stockEntries.map(([code], index) => [code, ohlcSeries[index]?.__error ? [] : ohlcSeries[index]]));
  const pricingRadar = newsPricingRadar.summarizePricingRadar({
    records,
    ohlcByCode,
    priceDate: yyyymmddToIso(data.meta.price_date),
    marketDate: marketDates.at(-1) || yyyymmddToIso(data.meta.price_date)
  });
  const report = {
    meta: {
      generatedAt: formatDateTimeTaipei(),
      eventCheckedAt: eventsLayerData.fetchedAt ? formatDateTimeTaipei(new Date(eventsLayerData.fetchedAt)) : '本次未取得',
      yahooNewsStatus,
      yahooNewsCoverageRate,
      etfDate: yyyymmddToIso(data.meta.latest),
      etfSourceGeneratedAt: data.meta.generated || null,
      priceDate: yyyymmddToIso(data.meta.price_date),
      marketDate: marketDates.at(-1) || yyyymmddToIso(data.meta.price_date),
      foreignHoldingDate: foreignHoldingHistory.dates[0],
      foreignHoldingHistoryDays: foreignHoldingHistory.snapshots.length,
      institutionalDate: instDates[0] || null,
      institutionalSource: `${institutionalHistory.sourceMode} + TPEX official current snapshot`,
      institutionalOfficialDays: institutionalHistory.primaryDays,
      creditDate: creditHistory.dates[0] || null,
      tdccDate: tdccData.date,
      quarterlyFinancialPeriod: [...new Set(records.map(record => record.financialPeriod).filter(Boolean))].sort().at(-1) || null,
      financialCurrentPeriod,
      financialCurrentCount: records.filter(record => record.financialSourceMode === 'current_official').length,
      financialFallbackCount: records.filter(record => record.financialSourceMode === 'prior_verified_official_snapshot').length,
      financialUnavailableCount: records.filter(record => record.financialSourceMode === 'unavailable').length,
      liveDate: liveDates.at(-1) || null,
      liveFreeze: liveTimes.length ? `${liveDates.at(-1) || TODAY} ${latestLiveTime}` : '無可驗證即時報價',
      quotePhase,
      priceLabel: quotePhase === 'intraday' ? '即時價' : '收盤價',
      scoringModelVersion: 'HORIZON_SCORE_V2',
      etfCount: data.etfs.length,
      stockCount: stockEntries.length,
      listedUniverseCount: marketUniverseCodes.size,
      coverageRate: round(stockEntries.length / Math.max(1, allStockEntries.length) * 100, 1),
      allEtfHeldStocks: stockEntries.length,
      rawEtfHeldStocks: allStockEntries.length,
      taiwanEtfHeldStocks: stockEntries.length,
      twseHeldStockCount: stockEntries.filter(([code]) => marketByCode.get(code) === 'TWSE').length,
      tpexHeldStockCount: stockEntries.filter(([code]) => marketByCode.get(code) === 'TPEX').length,
      unknownMarketStockCount: candidateStockEntries.filter(([code]) => marketByCode.get(code) === 'UNKNOWN').length,
      foreignHoldingCovered: records.filter(record => record.foreignHolding?.trendReliable).length,
      kdCovered: records.filter(record => Number.isFinite(record.technical?.kdK) && Number.isFinite(record.technical?.kdD)).length,
      activeEtfs: activeSet.size,
      activeUpdated: activeSignalSet.size,
      activeCoverageRate: round(activeCoverage.rate, 1),
      activeEtfDataComplete: activeCoverage.complete,
      activeStaleEtfs,
      etfUpdated: data.etfs.length - staleEtfs.length,
      staleEtfCount: staleEtfs.length,
      staleEtfs,
      laggingEtfs: staleEtfs.length,
      incomplete: data.meta.incomplete,
      deepScored: records.filter(record => record.dataHealth?.eligible).length,
      bucketA: records.filter(record => record.bucket === 'A').length,
      rejected: records.filter(record => record.bucket === 'D').length,
      scope: '涵蓋籌碼小宇ETF持股資料集中的全部可辨識四碼普通股，含上市與上櫃；TWSE／TPEX官方市場清單只確認市場別，ETF持股尚未逐檔與投信官方持股清單交叉核對；日期落後ETF的持有仍保留於母體避免漏股，但會形成個股ETF資料落後曝險，不能宣稱全體ETF持股皆為同日；上櫃股票的上市專屬官方欄位若無資料會保留缺漏，不以中性值補造'
    },
    macroOverlay,
    internationalContext,
    etfIncome,
    pricingRadar,
    sectorOverlay,
    sourcePosture: {
      primary: '證交所、櫃買中心、集保結算所、經濟部與中央銀行官方公開資料',
      secondary: '籌碼小宇ETF持股與歷史價格、Yahoo Finance日K高低收屬次級資料；ETF持股尚未逐檔以投信官方清單對帳，個別ETF日期可能落後，須以資料健康度的ETF落後曝險解讀，法人買賣超只作官方資料的備援／交叉檢查',
      pending: 'Yahoo Finance RSS新聞只列待確認，不直接計分；日K高低收另列為B級技術輔助來源',
      scoreBoundary: '短、中、長期分數分開；資料健康度、宏觀、信用交易與集保資料屬獨立覆蓋，不重複灌入投資分數'
    },
    methodology: {
      modelVersion: 'HORIZON_SCORE_V2',
      primaryRankingHorizon: 'medium',
      horizonModels: HORIZON_MODELS,
      dataHealthPolicy: {
        hardGate: DATA_HEALTH_HARD_GATE,
        affectsScore: false,
        rule: '資料健康度只決定資料是否足以採用；不進入短、中、長期分數，也不再乘上信心度係數。'
      },
      antiDoubleCounting: [
        '本益比只在估值構面計分，不再以盈餘殖利率重複計分',
        '營收趨勢只在各時間尺度的單一基本面構面出現，不再放入事件催化構面',
        '資料健康度不進入風險分數、不乘分數，只保留獨立硬門檻'
      ],
      hierarchy: '看所有ETF持有的上市與上櫃普通股；ETF以20日看背景、10日看延續、5日看反轉；外資持股存量、外資買賣超、投信與自營商買賣超分開計算；KD只作進出場時機輔助，避免與RSI、MACD重複加權',
      hardFilters: ['資料健康度>=65%', '單日成交金額>=5,000萬元', '營收未同步明顯衰退', '中期趨勢未明顯向下', 'ETF 5/10日未同步減碼', '外資持股5/10日與外資買賣超未同步轉弱', '投信未持續且具金額意義地賣超', 'KD高低收資料完整且高檔死亡交叉僅作時機警示', '最終布局需具ETF加碼經濟金額或跨基金共識', '未處於處置風險'],
      caveat: '中期分數只用於研究排序；短期分數是時機，長期分數是資料尚不完整的初篩。未取得完整一致預估、自由現金流、ROIC、資本配置紀律、目標價與個人風險承受度，不是個人化投資建議。'
    },
    eventsMeta: reportableEvents.length > 0 ? {
      fetchedAt: eventsLayerData.fetchedAt,
      totalCount: reportableEvents.length,
      aiEnabled: eventsLayerData.aiEnabled,
      sourceScope: reportEventSourceScope,
      sourceStatus: eventsLayerData.sourceStatus,
      byType: reportableEvents.reduce((acc, ev) => {
        acc[ev.eventType] = (acc[ev.eventType] || 0) + 1;
        return acc;
      }, {})
    } : null,
    topThree,
    ranking,
    sources: {
      'Official TWSE security master for market classification': SOURCES.twseSecurities,
      'Official TPEX security master for market classification': SOURCES.tpexSecurities,
      '[A 官方原始] 證交所 T86 三大法人逐日買賣超': 'https://www.twse.com.tw/rwd/zh/fund/T86?response=html',
      '[A 官方] 證交所 OpenAPI 重大訊息': SOURCES.twseMaterialInfo,
      '[A 官方] 證交所 OpenAPI 上市季損益表': INCOME_ENDPOINTS.TWSE[0],
      '[A 官方原始] 證交所融資融券': `${SOURCES.twseMarginTrading}?response=html`,
      '[A 官方原始] 證交所借券賣出': `${SOURCES.twseBorrowedShort}?response=html`,
      '[A 官方原始] 集保股權分散表': SOURCES.tdccHoldingLevels,
      '[A 官方原始] 經濟部外銷訂單': SOURCES.moeaExportOrders,
      '[A 官方原始] 經濟部工業生產': SOURCES.moeaIndustrialProduction,
      '[A 官方原始] 中央銀行匯率／利率／貨幣供給': SOURCES.cbcExchangeRate,
      '[B 次級] 籌碼小宇 ETF 持股（未逐檔官方對帳）': SOURCES.etf,
      '[B 次級] Yahoo Finance 日K高低收（技術／KD輔助）': `${SOURCES.yahooChart}{code}.TW?range=6mo&interval=1d`,
      '[C 待確認] Yahoo Finance RSS 新聞（不直接計分）': SOURCES.yahooFinanceRss,
      '[B 次級] 籌碼小宇 法人逐日買賣超整理（官方不足時備援）': SOURCES.institution,
      '[B 次級] 籌碼小宇 公司事件資料（庫藏股／處置）': SOURCES.events,
      '證交所 三大法人買賣超欄位與日報': SOURCES.twseInstitutional,
      '證交所 外資及陸資投資持股統計': `${SOURCES.twseForeignHolding}?response=html&selectType=01`,
      '證交所 上市估值': SOURCES.twseValuation,
      '證交所 OpenAPI 上市月營收': SOURCES.twseRevenue,
      '證交所 OpenAPI 上市EPS': SOURCES.twseEps,
      '證交所 OpenAPI 上市資產負債表': BALANCE_ENDPOINTS.TWSE[0],
      '證交所 上市日行情': SOURCES.twseDaily,
      '證交所 即時行情': 'https://mis.twse.com.tw/stock/index.jsp',
      '櫃買中心 上櫃估值': SOURCES.tpexValuation,
      '櫃買中心 上櫃月營收': SOURCES.tpexRevenue,
      '櫃買中心 上櫃EPS': SOURCES.tpexEps,
      '櫃買中心 上櫃財務資料': BALANCE_ENDPOINTS.TPEX[0],
      '櫃買中心 上櫃日行情': SOURCES.tpexDaily,
      '櫃買中心 上櫃三大法人': SOURCES.tpexInstitutional,
      '櫃買中心 上櫃外資持股': SOURCES.tpexForeignHolding,
      '櫃買中心 上櫃融資融券': SOURCES.tpexMarginTrading,
      '證交所／櫃買中心 即時行情': 'https://mis.twse.com.tw/stock/index.jsp'
    },
    sourceGroups: {
      fundamentals: [
        { label: '證交所 OpenAPI 上市公司季損益表', url: INCOME_ENDPOINTS.TWSE[0] },
        { label: '證交所 OpenAPI 上市公司月營收', url: SOURCES.twseRevenue },
        { label: '證交所 OpenAPI 上市公司EPS', url: SOURCES.twseEps },
        { label: '證交所 OpenAPI 上市公司財務比率與資產負債資料', url: BALANCE_ENDPOINTS.TWSE[0] },
        { label: '櫃買中心上櫃公司季損益表', url: INCOME_ENDPOINTS.TPEX[0] },
        { label: '櫃買中心上櫃公司月營收', url: SOURCES.tpexRevenue },
        { label: '櫃買中心上櫃公司EPS', url: SOURCES.tpexEps },
        { label: '櫃買中心上櫃公司財務比率與資產負債資料', url: BALANCE_ENDPOINTS.TPEX[0] }
      ],
      valuation: [
        { label: '證交所本益比、股價淨值比與殖利率', url: SOURCES.twseValuation },
        { label: '櫃買中心上櫃本益比、股價淨值比與殖利率', url: SOURCES.tpexValuation }
      ],
      ownership: [
        { label: '證交所 T86 三大法人逐日買賣超', url: 'https://www.twse.com.tw/rwd/zh/fund/T86?response=html' },
        { label: '集保股權分散表', url: SOURCES.tdccHoldingLevels },
        { label: 'B級：籌碼小宇ETF持股（未逐檔官方對帳）', url: SOURCES.etf },
        { label: 'B級：籌碼小宇法人逐日買賣超整理（官方不足時備援）', url: SOURCES.institution },
        { label: '證交所三大法人買賣超日報', url: SOURCES.twseInstitutional },
        { label: '證交所外資持股資料', url: `${SOURCES.twseForeignHolding}?response=html&selectType=01` },
        { label: '櫃買中心上櫃三大法人買賣明細', url: SOURCES.tpexInstitutional },
        { label: '櫃買中心上櫃外資持股比例', url: SOURCES.tpexForeignHolding }
      ],
      technical: [
        { label: 'B級：籌碼小宇個股價格序列（技術歷史）', url: `${XIAOYU}/data/stock/` },
        { label: 'B級：Yahoo Finance日K高低收（技術／標準KD輔助）', url: `${SOURCES.yahooChart}{code}.TW?range=6mo&interval=1d` },
        { label: '證交所每日行情', url: SOURCES.twseDaily },
        { label: '櫃買中心上櫃每日行情', url: SOURCES.tpexDaily },
        { label: '證交所即時行情', url: 'https://mis.twse.com.tw/stock/index.jsp' }
      ],
      catalyst: [
        { label: '證交所上市公司月營收', url: SOURCES.twseRevenue },
        { label: '籌碼小宇公司事件資料', url: SOURCES.events }
      ],
      risk: [
        { label: '證交所融資融券與借券賣出', url: `${SOURCES.twseMarginTrading}?response=html` },
        { label: '櫃買中心上櫃融資融券', url: SOURCES.tpexMarginTrading },
        { label: '集保股權分散表', url: SOURCES.tdccHoldingLevels },
        { label: '證交所每日行情與成交金額', url: SOURCES.twseDaily },
        { label: 'B級：籌碼小宇ETF持股與資料更新狀態', url: SOURCES.etf },
        { label: 'B級：籌碼小宇公司事件資料（庫藏股／處置）', url: SOURCES.events }
      ],
      events_layer: [
        { label: '證交所 OpenAPI 重大訊息（官方確認）', url: SOURCES.twseMaterialInfo },
        { label: 'C級：Yahoo Finance 個股新聞（待確認、不直接計分）', url: SOURCES.yahooFinanceRss },
        { label: 'B級：籌碼小宇公司事件資料（庫藏股／處置）', url: SOURCES.events }
      ]
    }
  };

  console.log('6/7 寫入JSON、CSV與HTML報告...');
  const dateSlug = yyyymmddToIso(data.meta.latest).replace(/-/g, '');
  const jsonPath = path.join(OUT_DIR, `full-professional-screen-${dateSlug}.json`);
  const csvPath = path.join(OUT_DIR, `full-professional-ranking-${dateSlug}.csv`);
  const htmlPath = path.join(OUT_DIR, `full-professional-screen-${dateSlug}.html`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(csvPath, buildCsv(ranking), 'utf8');
  const snapshot = earlySignals.scan(report,ohlcByCode);
  snapshot.funds = await fundPreviews(report,fundDaily,twseDailyRows,tpexDailyRows);
  snapshot.alignedKd = alignedKd(snapshot.charts,ohlcByCode);
  const html = buildHtml(report,snapshot);
  fs.writeFileSync(htmlPath, html, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'latest.json'), JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'latest.html'), html, 'utf8');
  console.log('7/7 完成');
  console.log(JSON.stringify({
    htmlPath, jsonPath, csvPath,
    topThree: topThree.map(row => ({ code: row.code, name: row.name, action: row.action, score: row.score, rejectionReasons: row.rejectionReasons })),
    meta: report.meta
  }, null, 2));
}

// Use the ETF planner's daily history, including ETFs with no dividend history.
// The last Yahoo candle can have a missing close. For this chart only, use the
// complete official candle for the report date, never a preceding close or a live tick.
async function fundPreviews(report, histories, twseRows, tpexRows) {
  const funds = report.etfIncome?.etfs || [];
  const missing = funds.filter(f=>!histories.has(f.code));
  await mapLimit(missing, 5, f=>etfIncomePlanner.fetchDailyIndicators(f.code,f.market,
    (code,bars)=>histories.set(code,bars)));
  const official = createLookup([...twseRows,...tpexRows],['Code','SecuritiesCompanyCode']);
  const date = report.meta.marketDate;
  for (const {code} of funds) {
    const row = official.get(code);
    if (!row || rocDateToIso(row.Date)!==date || !histories.has(code)) continue;
    const bar = {
      timestamp:Date.parse(date+'T09:00:00+08:00')/1000,
      open:number(row.OpeningPrice??row.Open), high:number(row.HighestPrice??row.High),
      low:number(row.LowestPrice??row.Low), close:number(row.ClosingPrice??row.Close),
      volume:number(row.TradeVolume??row.TradingShares)
    };
    if (![bar.open,bar.high,bar.low,bar.close,bar.volume].every(v=>v>0) ||
        bar.high<Math.max(bar.open,bar.close) || bar.low>Math.min(bar.open,bar.close)) continue;
    const history = histories.get(code).filter(b=>b.timestamp<bar.timestamp-9*3600);
    histories.set(code,[...history,bar]);
  }
  return earlySignals.fundCharts(report,histories);
}

async function renderExistingReport() {
  const latestJsonPath = path.join(OUT_DIR, 'latest.json');
  if (!fs.existsSync(latestJsonPath)) throw new Error('找不到既有 latest.json，無法只重繪介面');
  const report = JSON.parse(fs.readFileSync(latestJsonPath, 'utf8'));
  if (!report?.meta?.etfDate || !Array.isArray(report.ranking)) throw new Error('既有 latest.json 格式不完整');
  if (report.meta.scoringModelVersion !== 'HORIZON_SCORE_V2' || report.methodology?.primaryRankingHorizon !== 'medium') {
    throw new Error('既有 latest.json 不是三時間尺度評分模型，必須執行完整受控更新，不得沿用舊分數重繪');
  }
  const dateSlug = report.meta.etfDate.replace(/-/g, '');
  const source = path.join(OUT_DIR, 'full-professional-screen-'+dateSlug+'.html');
  let snapshot = fs.existsSync(source) && earlySignals.restore(fs.readFileSync(source,'utf8'),report);
  if (process.argv.includes('--refresh-patterns')) {
    const series = await mapLimit(report.ranking, 8, r=>fetchYahooOhlc(r.code,r.market));
    const byCode = new Map(report.ranking.map((r,i)=>[r.code,Array.isArray(series[i])?series[i]:[]]));
    snapshot = {...earlySignals.scan(report,byCode), funds:snapshot?.funds};
    for (const [code,bars] of byCode) byCode.set(code,barsThroughClose(bars,snapshot.date));
    snapshot.alignedKd = alignedKd(snapshot.charts,byCode);
    if (Object.keys(snapshot.signals).length < report.ranking.length*.95)
      throw new Error('日 K 有效覆蓋率未達 95%，保留既有頁面');
  }
  if (!snapshot) throw new Error('缺少同版型態快照，請加 --refresh-patterns 重新核對收盤');
  if (process.argv.includes('--refresh-fund-previews')) {
    const [twse,tpex] = await Promise.all([
      fetchRequiredJson(SOURCES.twseDaily,'TWSE daily close quotes'),
      fetchRequiredJson(SOURCES.tpexDaily,'TPEX daily close quotes')
    ]);
    const funds = await fundPreviews(report,new Map(),twse,tpex);
    if (!Object.keys(funds).length || Object.keys(snapshot.funds||{}).some(code=>!funds[code]))
      throw new Error('ETF 縮圖缺少既有標的，保留原頁面');
    snapshot.funds = funds;
    console.log('ETF 日 K 縮圖',Object.keys(funds).length,'/',report.etfIncome.etfs.length);
  }
  const html = buildHtml(report,snapshot);
  fs.writeFileSync(path.join(OUT_DIR, `full-professional-screen-${dateSlug}.html`), html, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'latest.html'), html, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'index.html'), html, 'utf8');
  console.log(`已沿用 ${report.meta.etfDate} 的完整資料，只重新產生介面與首頁。`);
}

function serializeErrorForLog(error) {
  const cause = error?.cause;
  return {
    stage: 'report-generation',
    name: error?.name || 'Error',
    message: error?.message || String(error),
    code: error?.code || null,
    source: error?.source || null,
    url: error?.url || null,
    attempts: Number.isFinite(error?.attempts) ? error.attempts : null,
    cause: cause ? {
      name: cause.name || 'Error',
      code: cause.code || null,
      message: cause.message || String(cause)
    } : null
  };
}

const run = process.argv.includes('--render-existing') ? renderExistingReport : main;
function logTerminalError(kind, reason) {
  // Guarantee that a silent fatal exit (unhandled rejection or uncaught
  // exception) is visible in the runner log. The controlled PowerShell runner
  // captures stdout reliably; also mirror to stderr for direct CLI runs.
  const detail = reason && reason.stack
    ? reason.stack
    : reason && reason.message
      ? String(reason.message)
      : String(reason);
  const line = 'GENERATOR_FATAL ' + kind + ': ' + detail;
  try { process.stderr.write(line + '\n'); } catch (ignored) { /* keep going */ }
  console.log(line);
  process.exitCode = 1;
  setTimeout(() => process.exit(1), 150).unref();
}
if (require.main === module) {
  process.on('unhandledRejection', reason => logTerminalError('UNHANDLED_REJECTION', reason));
  process.on('uncaughtException', error => logTerminalError('UNCAUGHT_EXCEPTION', error));
  Promise.resolve(run()).catch(error => {
    console.log('GENERATOR_ERROR ' + JSON.stringify(serializeErrorForLog(error)));
    console.log(error.stack || error);
    process.exitCode = 1;
  });
}

module.exports = {
  barsThroughClose,
  stochasticPoints,
  fundPreviews,
  alignedKd,
  buildHtml,
  fetchMacroOverlay,
  positionDecision,
  fetchText,
  fetchJson,
  formatFetchError,
  isRetryableFetchError
};
