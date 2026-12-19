'use strict';

function priceGuide(){
  // PRICE_GUIDE_V2. All messages describe the existing report or the selected price series.
  const day=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const valid=x=>Number.isFinite(x)&&x>0;
  const fresh=(date,today=day())=>{
    const age=(Date.parse(today)-Date.parse(date))/86400000;
    return age>=0 && age<=4;
  };
  const signed=v=>Number.isFinite(v)?`${v>0?'+':''}${v.toFixed(2)}%`:'資料不足';
  const change=(price,ref)=>valid(price)&&valid(ref)?(price/ref-1)*100:null;
  function move(price,ref){
    const value=change(price,ref);
    if(value===null) return {tone:'wait',text:'缺少比較價'};
    return {tone:value>0?'rise':value<0?'fall':'flat',text:value>0?'↗ 上漲 '+signed(value):value<0?'↘ 下跌 '+signed(value):'→ 平盤 0.00%'};
  }
  function entry(row,meta,today=day()){
    if(!row) return {tone:'wait',text:'僅看技術面',why:'未納入本次個股評分'};
    const price=row.analysisPrice??row.livePrice??row.close, z=row.addZone;
    const date=row.liveDate||row.closeDate;
    const stale=![date,row.closeDate,meta.etfDate,meta.marketDate,meta.institutionalDate,meta.foreignHoldingDate].every(d=>fresh(d,today));
    if(stale) return {tone:'wait',text:'等報告更新',why:`原判斷：${row.entryAction||'未提供'}`,stale};
    const reason=row.rejectionReasons?.[0]||row.entryAction||'條件未確認';
    if(!valid(price)) return {tone:'wait',text:'等有效報價',why:'缺少報告參考價'};
    if(row.bucket==='D'||row.entryAction==='不建立部位') return {tone:'avoid',text:'不建立部位',why:reason};
    if(row.bucket==='C'||row.entryAction==='暫不承接') return {tone:'avoid',text:'暫不買入',why:reason};
    if(row.bucket!=='A'||row.entryAction!=='可開始承接') return {tone:'wait',text:'先觀望',why:reason};
    if(!meta.activeEtfDataComplete || !row.dataHealth?.eligible || !(row.dataHealth?.score>=65))
      return {tone:'wait',text:'等資料確認',why:'資料完整性未通過'};
    if(!valid(z?.low)||!valid(z?.high)||z.high<z.low)
      return {tone:'wait',text:'等承接區確認',why:'缺少有效區間'};
    if(price>z.high) return {tone:'wait',text:'不追高',why:'報告價高於快速操作承接區'};
    if(price<z.low) return {tone:'avoid',text:'暫不買入',why:'報告價低於快速操作承接區'};
    return {tone:'ready',text:'可評估分批',why:'報告價在承接區，須再核對現價與籌碼'};
  }
  function position(price,low,high){
    if(![price,low,high].every(valid)||high<=low) return null;
    const pct=(price-low)/(high-low)*100;
    const label=pct<0?'低於下緣':pct>100?'高於上緣':pct<=20?'靠近支撐':pct>=80?'靠近壓力':'區間中段';
    return {pct,label,fromLow:change(low,price),toHigh:change(high,price)};
  }
  function summary(bars,signal){
    const last=bars.at(-1);
    const ret=n=>change(last?.c,bars.at(-1-n)?.c);
    const five=ret(5),twenty=ret(20);
    const trend=twenty===null?'趨勢資料不足':five>0&&twenty>0?'↗ 短線偏強':five<0&&twenty<0?'↘ 短線偏弱':five>0&&twenty<0?'↗ 弱勢反彈':five<0&&twenty>0?'↘ 漲後回檔':'→ 方向分歧';
    const zone=signal?position(last.c,signal.down(signal.end),signal.up(signal.end)):null;
    const hint=!zone?'等待有效區間':zone.pct<0?'支撐失守，留意風險':zone.pct>100?'站上壓力，觀察回測':
      signal.failed?'曾經回穿，等待確認':zone.pct>=80?'接近壓力，避免追高':zone.pct<=20?'接近支撐，觀察能否守住':'區間中段，等待方向';
    return {ret,trend,zone,hint};
  }
  return {entry,fresh,change,signed,move,summary,position};
}

module.exports=priceGuide;
