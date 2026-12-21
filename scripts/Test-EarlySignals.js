'use strict';
const assert=require('node:assert/strict');
const {classify,scan,restore}=require('../early-signals');
const {intradaySignal}=require('../early-ui');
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
  for(const code of data.picks){
    const s=data.signals[code];
    assert.ok(s.setup && s.id>0 && s.asOf===data.date && ['turn','near','break'].includes(s.state));
  }
}
console.log('EARLY_SIGNALS_V1 PASS');
