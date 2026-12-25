'use strict';
const patterns = require('./price-patterns')();

// EARLY_SIGNALS_V1. Same 16-pattern detector as the chart. Freeze both lines at the event.
function classify(bars, hit) {
  if (!hit || bars.length < 26) return null;
  const end=bars.length-1, last=bars[end], price=last.c;
  const support=hit.down(hit.end), resistance=hit.up(hit.end);
  if (!(support>0 && resistance>support && Number.isFinite(resistance))) return null;
  const previous=bars[end-1].c, ratio=last.v/(bars.slice(-21,-1).reduce((a,b)=>a+b.v,0)/20);
  const today=hit.end===end;
  const touch=bars.slice(-5).some((b,k)=>{
    const i=end-4+k;
    if (i<hit.start || i>hit.end) return false;
    const level=hit.down(i);
    return b.l<=level*1.015 && b.l>=level*.97 && b.c>=level;
  });
  const up=price>previous && price>last.o;
  const stretched=price/previous>1.04 || price/bars[end-5].c>1.07 ||
    price/Math.min(...bars.slice(-5).map(b=>b.l))>1.08 || price/resistance>1.025;
  const near=price>=resistance*.97 && price>=support+(resistance-support)*.65;
  let state;
  if (price<support) state=today && hit.direction<0?'lost':'below';
  else if (hit.failed) state=hit.direction<0?'reclaim':'failed';
  else if (stretched && price>previous) state='late';
  else if (price>resistance) state=today && hit.direction>0?'break':'above';
  else if (price<previous) state=price<=support*1.02?'test':'fall';
  else if (price===support) state='test';
  else if (up && near) state='near';
  else if (up && touch) state='turn';
  else state=price>previous?'rise':'flat';

  // A range without a named formation is context only. Exclude bearish setups before a break.
  const setup=!!hit.id && today && up && touch && !stretched && !hit.failed &&
    (state==='break' ? ratio>=1.2 : ['near','turn'].includes(state) && ![2,5,7,8,11,13,15].includes(hit.id));
  const round=v=>+v.toFixed(4);
  return {state,setup,id:hit.id,name:hit.name,asOf:bars[hit.end].date,
    support:round(support),resistance:round(resistance),price:round(price),ratio:round(ratio),
    trail:bars.slice(-10).map(b=>round(b.c))};
}

function closedBars(series,code,date,now) {
    const data=series.filter(b=>Number.isFinite(b.timestamp) && Math.abs(b.timestamp)<1e11).map(b=>({
      stock_id:code,date:new Date(b.timestamp*1000+28800000).toISOString().slice(0,10),
      open:b.open,max:b.high,min:b.low,close:b.close,Trading_Volume:b.volume
    })).filter(b=>b.date<=date);
    return patterns.normalize(data,code,now);
}

// ETF previews never enter the stock selection or its coverage count.
function fundCharts(report,byCode,now=Date.now()) {
  const date=report.meta.marketDate, funds={};
  for(const {code} of report.etfIncome?.etfs||[]) {
    const bars=closedBars(byCode.get(code)||[],code,date,now);
    // Two KD points require ten valid candles. A named pattern is optional.
    if(bars.at(-1)?.date!==date || bars.length<10) continue;
    funds[code]=bars.map(b=>[b.date,b.o,b.h,b.l,b.c,b.v]);
  }
  return funds;
}

function scan(report,byCode,now=Date.now()) {
  const date=report.meta.marketDate, signals={}, picks=[];
  const charts={};
  for (const row of report.ranking) {
    if (row.closeDate!==date || !(row.close>0)) continue;
    const series=byCode.get(row.code)||[];
    const bars=closedBars(series,row.code,date,now);
    if (bars.at(-1)?.date!==date || Math.abs(bars.at(-1).c-row.close)>.005) continue;
    const s=classify(bars,patterns.analyze(bars));
    if (!s) continue;
    signals[row.code]=s;
    // Retain the exact candles for both tables and the dialog without repeating field names.
    charts[row.code]=bars.map(b=>[b.date,b.o,b.h,b.l,b.c,b.v]);
    // Technical matches only. Always display the separate entry veto, even for C and D.
    if (s.setup && row.dataHealth?.eligible && row.dataHealth.score>=65 && !row.isLimitUp) picks.push(row);
  }
  const order={near:0,turn:1,break:2};
  picks.sort((a,b)=>order[signals[a.code].state]-order[signals[b.code].state] ||
    signals[b.code].ratio-signals[a.code].ratio || a.rank-b.rank);
  return {date,generatedAt:report.meta.generatedAt,signals,charts,picks:picks.map(r=>r.code)};
}

function restore(html,report) {
  const text=html.match(/<script type="application\/json" id="early-snapshot">([^<]+)<\/script>/)?.[1];
  if (!text) return null;
  const data=JSON.parse(text);
  return data.date===report.meta.marketDate && data.generatedAt===report.meta.generatedAt ? data : null;
}
module.exports={classify,scan,restore,fundCharts};
