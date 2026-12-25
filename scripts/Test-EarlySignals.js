'use strict';
const assert=require('node:assert/strict');
const {classify,scan,restore}=require('../early-signals');
const {intradaySignal,chartBars}=require('../early-ui');
const {barsThroughClose}=require('../full-professional-stock-screen');
const dailyBars=['2026-12-21','2026-12-22','2026-12-23'].map(day=>({
  timestamp:Date.parse(day+'T09:00:00+08:00')/1000
}));
assert.deepEqual(barsThroughClose(dailyBars,'2026-12-22'),dailyBars.slice(0,2));
assert.deepEqual(barsThroughClose(dailyBars,'2026-12-23'),dailyBars);
assert.throws(()=>barsThroughClose(dailyBars,''),/Invalid technical close date/);
const hit={id:1,down:()=>100,up:()=>105,start:4,end:29,direction:0,name:'上升三角形'};
function trial(price=102,extra={},change={}) {
  const bars=Array.from({length:30},(_,i)=>({o:101,l:100,h:102,c:101,v:1000,date:String(i)}));
  bars[29]={...bars[29],h:price+1,c:price,...extra};
  return classify(bars,{...hit,...change});
}
assert.equal(trial().state,'turn');
assert.equal(trial().setup,true);
assert.equal(trial(104).state,'near');
assert.equal(trial(104,{}, {id:0}).setup,false);
assert.equal(trial(104,{}, {id:11}).setup,false);
assert.equal(trial(104,{o:104.5}).setup,false);
assert.equal(trial(104,{}, {end:28,failed:true}).state,'failed');
assert.equal(trial(104,{}, {down:()=>95}).setup,false);
assert.equal(trial(104,{}, {up:()=>103,direction:1}).setup,false);
assert.equal(trial(104,{v:1200}, {up:()=>103,direction:1}).setup,true);
assert.equal(trial(109,{v:1300}, {direction:1}).state,'late');
assert.equal(trial(99,{l:98},{direction:-1}).state,'lost');
assert.equal(trial(100.5).state,'test');
assert.equal(trial(104,{}, {end:28,direction:1,up:()=>103}).setup,false);
assert.equal(trial(104,{}, {up:()=>98}),null);
const date='2026-12-18', now=Date.parse('2026-12-21T10:00:00+08:00');
const quote={date:'2026-12-21',kind:'成交價',time:'09:59:40',price:106};
const live=mods=>intradaySignal(trial(),{...quote,...mods},date,now);
assert.equal(live({}).ttl,70000);
assert.match(live({}).label,/壓力上方/);
assert.match(live({price:99}).label,/支撐下方/);
for(const mod of [{kind:'最佳委買價'},{date},{time:'10:00:01'},{time:'09:58:30'},{price:0}])
  assert.equal(live(mod),null);
const report={meta:{marketDate:date,generatedAt:'v1'},ranking:[{code:'1101',close:20,closeDate:date}]};
const input=JSON.stringify(report);
const snapshot=scan(report,new Map(),now);
assert.equal(JSON.stringify(report),input);
assert.deepEqual(snapshot.signals,{});
assert.deepEqual(snapshot.picks,[]);
const html='<script type="application/json" id="early-snapshot">'+JSON.stringify(snapshot)+'</script>';
assert.deepEqual(restore(html,report),snapshot);
report.meta.generatedAt='v2';
assert.equal(restore(html,report),null);
// On a generated site, also check the exact report association and displayed universe.
const fs=require('node:fs'),path=require('node:path');
const page=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
if(page.includes('id="early-snapshot"')){
  assert.ok(page.includes('data-contract="ENTRY_OPPORTUNITIES_V2"'));
  const current=require('../professional-screen-report/latest.json');
  const data=restore(page,current);
  assert.ok(data);
  assert.equal(data.picks.length,new Set(data.picks).size);
  for(const [code,s] of Object.entries(data.signals)){
    const row=current.ranking.find(r=>r.code===code);
    assert.ok(row && row.closeDate===data.date && Math.abs(s.price-row.close)<=.005);
    assert.ok(s.asOf<=data.date && s.resistance>s.support && s.support>0);
    assert.equal(s.trail.length,10);
    assert.equal(s.trail.at(-1),s.price);
  }
  assert.deepEqual(Object.keys(data.charts).sort(),Object.keys(data.signals).sort());
  for(const code of Object.keys(data.charts)){
    const bars=chartBars(data,code);
    const hit=require('../price-patterns')().analyze(bars);
    const s=data.signals[code];
    assert.equal(hit.id,s.id);
    assert.equal(bars.at(-1).date,data.date);
    assert.ok(Math.abs(hit.up(hit.end)-s.resistance)<.0001);
    assert.ok(Math.abs(hit.down(hit.end)-s.support)<.0001);
  }
  for(const code of data.picks){
    const s=data.signals[code];
    assert.ok(s.setup && s.id>0 && s.asOf===data.date && ['turn','near','break'].includes(s.state));
  }
}
console.log('EARLY_SIGNALS_V1 PASS');

// ENTRY_OPPORTUNITIES_V2. The original seven technical matches did not pass the buy gate.
const {entryOpportunities,volumeCue,volumeText,zoneGap}=require('../early-ui');
const guide=require('../price-guide')();
const meta={marketDate:date,etfDate:date,foreignHoldingDate:date,institutionalDate:date,activeEtfDataComplete:true};
const entryRow={code:'1001',rank:9,closeDate:date,close:102,analysisPrice:102,addZone:{low:101,high:103},
  bucket:'A',entryAction:'可開始承接',dataHealth:{eligible:true,score:100}};
const signal={...trial(),asOf:date};
const pool=Array.from({length:15},(_,i)=>({...entryRow,code:String(2000+i),rank:i+1,bucket:'B',entryAction:'等待確認'}));
const sample=[...pool,entryRow];
const sampleData={date,signals:Object.fromEntries(sample.map(r=>[r.code,signal]))};
const board=entryOpportunities(sampleData,sample,meta,guide,date);
assert.equal(board.ready.length,1);
assert.equal(board.ready[0].row.code,'1001');
assert.equal(board.waiting.length,9);
// An in-zone candidate takes precedence over a qualified but more distant stock.
const distant={...entryRow,addZone:{low:99,high:101}};
const closer=entryOpportunities(sampleData,[distant,pool[0]],meta,guide,date);
assert.deepEqual(closer.waiting.map(item=>item.row.code),['2000','1001']);
assert.equal(board.waiting[0].row.code,'2000');
assert.ok(board.waiting.every(item=>!item.ok));
assert.equal(entryOpportunities(sampleData,pool,meta,guide,date).waiting.length,10);
assert.equal(entryOpportunities(sampleData,sample,meta,guide,'2026-12-24').waiting.length,0);
assert.equal(entryOpportunities(sampleData,sample,{...meta,activeEtfDataComplete:false},guide,date).ready.length,0);
for(const extra of [{bucket:'C'},{bucket:'D'},{officialMaterialRisk:true},{isLimitUp:true},{dataHealth:{score:64,eligible:true}},{holdingAction:'降低部位'},{addZone:null}]){
  const x=entryOpportunities(sampleData,[{...entryRow,...extra}],meta,guide,date);
  assert.equal(x.ready.length+x.waiting.length,0);
}
for(const extra of [{id:0},{setup:false},{state:'late'},{state:'failed'},{price:103.1},{support:102}]){
  const x=entryOpportunities({date,signals:{1001:{...signal,...extra}}},[entryRow],meta,guide,date);
  assert.equal(x.ready.length,0);
}
assert.equal(zoneGap(102,entryRow.addZone),'已在承接區');
assert.equal(zoneGap(100,entryRow.addZone),'待回升 1 元（1%）');
assert.equal(zoneGap(377,{low:372,high:376.5}),'待回落 0.5 元（0.13%）');
assert.equal(volumeCue({...signal,state:'break',ratio:2.21}),'放量突破');
assert.equal(volumeCue({...signal,price:99,ratio:2.21}),'放量下跌');
assert.equal(volumeCue({...signal,ratio:.7}),'量縮上漲');
assert.equal(volumeCue({...signal,ratio:1.1989}),'量平上漲');
assert.equal(volumeText(1.1989),'1.1989');
assert.equal(volumeCue({...signal,ratio:3}),'大量上漲');
console.log('ENTRY_OPPORTUNITIES_V2 PASS');

// KD(9,3,3) starts with 50/50, and a missing candle must not shift the date join.
const {stochasticPoints,alignedKd}=require('../full-professional-stock-screen');
const {fundCharts}=require('../early-signals');
const priceRows=Array.from({length:35},(_,i)=>({
  timestamp:Date.UTC(2026,9,i+1,2)/1000,open:50,high:100,low:1,close:i===9?100:50.5,volume:i===9?0:100
}));
assert.equal(stochasticPoints(priceRows.slice(0,8)).length,0);
const kd=stochasticPoints(priceRows);
assert.deepEqual([kd[0].k,kd[0].d],[50,50]);
assert.ok(Math.abs(kd[1].k-200/3)<1e-9 && Math.abs(kd[1].d-500/9)<1e-9);
assert.equal(stochasticPoints(Array(9).fill({high:1,low:1,close:1}))[0].k,50);
const marketDate='2026-11-03';
const barsMap=new Map([['F',priceRows]]);
const funds=fundCharts({meta:{marketDate},etfIncome:{etfs:[{code:'F'}]}},barsMap,now);
assert.equal(funds.F.at(-1)[0],marketDate);
assert.equal(funds.F.length,33);
assert.equal(chartBars({funds},'F').at(-1).date,marketDate);
const aligned=alignedKd(funds,barsMap).F;
assert.equal(aligned[1].k,kd[2].k);
assert.equal(aligned.at(-1).d,kd.at(-2).d);
console.log('SAME_DATE_KD_PASS');

// A short ETF series needs two KD observations. Use only the official, dated bar.
const {fundPreviews}=require('../full-professional-stock-screen');
const fundReport={meta:{marketDate},etfIncome:{etfs:[{code:'F'}]}};
const officialBar={Code:'F',Date:'1151103',OpeningPrice:52,HighestPrice:54,LowestPrice:50,ClosingPrice:53,TradeVolume:300};
async function checkFundPreview(){
  const evaluate=(n,bar)=>fundPreviews(fundReport,new Map([['F',priceRows.slice(33-n,33)]]),[bar],[]);
  const chart=await evaluate(9,officialBar);
  assert.equal(chart.F.length,10);
  assert.deepEqual(chart.F.at(-1),[marketDate,52,54,50,53,300]);
  assert.deepEqual(await evaluate(8,officialBar),{});
  assert.deepEqual(await evaluate(9,{...officialBar,Date:'1151102'}),{});
  assert.deepEqual(await evaluate(9,{...officialBar,ClosingPrice:70}),{});
  console.log('FUND_PREVIEW_DATE_PASS');
}
checkFundPreview().catch(err=>{console.error(err);process.exitCode=1});

const {volumeMeaning,closeZone}=require('../early-ui');
const zone={low:2120,high:2145};
assert.deepEqual([2119,2120,2130,2145,2146].map(p=>closeZone(p,zone).key),['low','in','in','in','high']);
assert.match(closeZone(2120,zone).label,/下緣/);
assert.match(closeZone(2145,zone).label,/上緣/);
assert.equal(closeZone(null,zone),null);
const thin={price:2120,trail:[2065,2120],state:'rise',ratio:.4172};
assert.match(volumeMeaning(thin).amount,/少約 58%/);
assert.match(volumeMeaning(thin).read,/待確認/);
assert.match(volumeMeaning({...thin,price:2000,ratio:1.2}).read,/下跌伴隨放量/);
assert.match(volumeMeaning({...thin,price:2065}).read,/收平/);
assert.match(volumeMeaning({...thin,ratio:NaN}).read,/無法/);
assert.match(volumeMeaning({...thin,ratio:2.21}).amount,/多約 121%/);
console.log('VOLUME_ZONE_PASS');
