'use strict';

// EARLY_SIGNALS_V1. Only current, timestamped TWSE trades may override the intraday badge.
function intradaySignal(s,quote,date,now=Date.now()) {
  const local=new Date(now+28800000).toISOString();
  const delay=now-Date.parse(quote.date+'T'+quote.time+'+08:00');
  const age=(Date.parse(quote.date)-Date.parse(date))/86400000;
  if(!s || !(age>0 && age<=4) || quote.kind!=='成交價' || !(quote.price>0) ||
      quote.date!==local.slice(0,10) || !(delay>=0 && delay<90000) ||
      quote.time<'09:00:00' || local.slice(11,19)>'13:30:00') return null;
  const p=quote.price;
  const label=p<s.support?'↓ 支撐下方':p>s.resistance?'↑ 壓力上方':
    p===s.support?'◆ 測支撐':p<s.price?'↘ 回落守撐':p>s.price?'↗ 支撐上行':'→ 守支撐';
  return {label,ttl:Math.min(90000-delay,Date.parse(quote.date+'T13:30:01+08:00')-now)};
}

function earlyView(snapshot,rows,meta,guide,esc) {
  const {signals,picks,date}=snapshot;
  const labels={lost:'↓ 跌破支撐',below:'↓ 支撐下方',failed:'⚠ 突破回落',reclaim:'◆ 跌破後收回',late:'⇈ 漲幅已大',
    break:'↑ 初破壓力',above:'↑ 壓力上方',test:'◆ 測支撐',fall:'↘ 回落守撐',
    near:'↗ 逼近壓力',turn:'↗ 支撐反彈',rise:'↗ 支撐上行',flat:'→ 支撐上方'};
  const fmt=v=>Number(v.toFixed(2)).toLocaleString('zh-TW',{maximumFractionDigits:2});
  const filter=document.getElementById('earlyFilter');
  const groups={list:picks,weak:['lost','below'],pull:['test','fall'],up:['rise','turn','near'],
    above:['above','break'],risk:['failed','reclaim','late']};
  function match(code) {
    const choice=filter.value;
    if(!choice)return true;
    if(choice==='list')return picks.includes(code);
    return !!signals[code] && groups[choice].includes(signals[code].state);
  }
  function spark(s) {
    const min=Math.min(...s.trail,s.support), max=Math.max(...s.trail,s.resistance);
    const y=v=>(31-27*(v-min)/(max-min||1)).toFixed(1);
    return `<svg class="es-spark" aria-hidden="true" viewBox="0 0 87 35">
      <path stroke="#bc453a" stroke-dasharray="4 2" d="M1 ${y(s.resistance)}H86"/>
      <path stroke="#2463b7" stroke-dasharray="4 2" d="M1 ${y(s.support)}H86"/>
      <polyline fill="none" stroke="#164c42" stroke-width="2" points="${s.trail.map((p,i)=>i*9+2+','+y(p)).join(' ')}"/>
      <circle cx="83" cy="${y(s.price)}" r="3" fill="#164c42"/></svg>`;
  }
  function detail(s) {
    return `${date} 收盤 ${fmt(s.price)}｜${s.name}｜${s.asOf} 支撐 ${fmt(s.support)}、壓力 ${fmt(s.resistance)}｜量比 ${s.ratio.toFixed(2)}`;
  }
  function chip(code,card=false) {
    const s=signals[code];
    if(!s)return '<small>型態資料不足</small>';
    const label=labels[s.state];
    const title=esc(detail(s));
    return `<button type="button" data-es-code="${esc(code)}" class="es-chip" data-stage="${esc(s.state)}" title="${title}" aria-label="${esc(code)} ${label} ${title}，開啟日 K">
      <strong>${label}</strong>${card?spark(s):''}<small>撐 ${fmt(s.support)} · 壓 ${fmt(s.resistance)}</small>${card?`<small>${date.slice(5)} 收盤 · ${esc(s.name)}</small><b data-es-live hidden></b>`:''}</button>`;
  }
  function drawBoard() {
    const board=document.getElementById('earlyBoard'), total=Object.keys(signals).length;
    const items=picks.slice(0,10).map((code,i)=>{
      const row=rows.find(r=>r.code===code),s=signals[code],entry=guide.entry(row,meta);
      const name=s.id===16?'趨勢線':s.name.split('・')[0];
      const gap=(s.resistance/s.price-1)*100;
      return `<button type="button" class="es-item" data-es-code="${esc(code)}" title="${esc(detail(s))}，開啟日 K">
        <span class="es-index">${String(i+1).padStart(2,'0')}</span>
        <span><strong>${esc(code)} ${esc(row.name)}</strong><small>${esc(name)}</small></span>
        ${spark(s)}
        <span><strong class="es-stage">${labels[s.state]}</strong><small>${gap<0?'高於壓力 '+((s.price/s.resistance-1)*100).toFixed(1):'距壓力 '+gap.toFixed(1)}%</small></span>
        <span class="es-last"><strong>${fmt(s.price)}</strong><small>量 ${s.ratio.toFixed(2)} 倍</small></span>
        <span class="es-action" data-tone="${entry.tone}">${esc(entry.text)}</span><b data-es-live hidden></b></button>`;
    }).join('');
    board.innerHTML=`<div class="es-head"><h3>支撐轉強觀察 <b>${Math.min(picks.length,10)} 檔</b></h3>
      <span>${guide.fresh(date)?'':'歷史資料 · '}${esc(date)} 收盤　已掃描 ${total} / ${rows.length}</span>
      <details><summary>篩選條件</summary><p>Yahoo 日 K 與報告收盤核對，沿用 8 類 16 型。近 5 日低點曾落在型態支撐 −3%～+1.5%，當根收回支撐，最新收紅且高於前收。排除未突破的偏空型態、回穿、漲停及資料健康未通過者。單日漲幅上限 4%、5 日 7%、距近 5 日低點 8%、超過壓力 2.5% 以內。</p>
      <p>依序列出距壓力 3% 內且位於區間上方 35% 的反彈、其餘支撐反彈、當日首次上穿且量達前 20 日均量 1.2 倍的突破。同組按量比、中期排名排序，最多 10 檔。圖為近 10 日收盤，紅虛線為壓力、藍虛線為支撐。點選查看最新日 K，來源與時間可能不同，留意除權息。</p></details></div>
      <div class="es-grid">${items||`<p>${total?'這次沒有符合條件的股票':'日 K 資料不足，暫停篩選'}</p>`}</div>
      <div class="es-foot">末欄為新買判斷 · 盤中僅標示 90 秒內成交價，未標示時看收盤　${picks.length>10?'共 '+picks.length+' 檔符合，08 可篩選全部。':''}點選看日 K</div>`;
  }
  function live(card,quote){
    const el=card.querySelector('[data-es-live]');
    if(!el)return;
    clearTimeout(el.timeout);
    const v=quote && intradaySignal(signals[card.dataset.positionCode||card.dataset.esCode],quote,date);
    el.hidden=!v;
    if(v){
      el.textContent='盤中 '+fmt(quote.price)+' '+v.label+' · 待收盤';
      el.title=quote.date+' '+quote.time+' 證交所成交價';
      el.timeout=setTimeout(()=>{el.hidden=true},v.ttl);
    }
  }
  return {chip,match,drawBoard,live};
}
module.exports={earlyView,intradaySignal};
