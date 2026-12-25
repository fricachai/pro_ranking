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

// ENTRY_OPPORTUNITIES_V2. This view never modifies scores, actions or the daily pattern snapshot.
function entryOpportunities(snapshot,rows,meta,guide,today) {
  const ready=[], waiting=[];
  let qualified=0, above=0, stale=false;
  for(const row of rows) {
    const a=row.bucket==='A' && row.entryAction==='可開始承接';
    if(!a && !(row.bucket==='B' && row.entryAction==='等待確認')) continue;
    const entry=guide.entry(row,meta,today);
    if(entry.stale){stale=true;continue}
    if(!meta.activeEtfDataComplete || !row.dataHealth?.eligible || !(row.dataHealth.score>=65) ||
       row.officialMaterialRisk || row.isLimitUp || ['降低部位','優先降低風險'].includes(row.holdingAction)) continue;
    const s=snapshot.signals[row.code],z=row.addZone;
    if(!s || row.closeDate!==snapshot.date || !z || !(z.low>0 && z.high>=z.low) ||
       ![z.high,z.low,s.price].every(Number.isFinite)) continue;
    if(a){qualified++;if(s.price>z.high)above++}
    if(s.price<=s.support || z.high<=s.support || !['rise','flat','test','turn','near','break'].includes(s.state))continue;
    if([2,5,7,8,11,13,15].includes(s.id) && s.state!=='break')continue;
    const diff=Math.max(z.low,Math.min(s.price,z.high))-s.price;
    const distance=Math.abs(diff)/s.price;
    const ok=a && entry.tone==='ready' && !diff && s.setup && s.id>0 && s.asOf===snapshot.date &&
      ['turn','near','break'].includes(s.state);
    if(!ok && distance>.04)continue;
    const reason=row.rejectionReasons?.[0]||'';
    let hint;
    if(ok)hint='✓ 可評估分批';
    else if(a)hint=diff?'等進入承接區':entry.tone!=='ready'?'等報告價確認':'等型態轉強';
    else if(/外資持股尚未|不可比/.test(reason))hint='等外資資料確認';
    else if(/外資/.test(reason))hint='等外資回穩';
    else if(/主動ETF/.test(reason))hint='等主動 ETF 停止減碼';
    else if(/ETF/.test(reason))hint='等 ETF 回穩';
    else if(/投信/.test(reason))hint='等投信回穩';
    else if(/營收/.test(reason))hint='等營收改善';
    else if(row.technical?.ema60Slope<0)hint='等 60 日線走平';
    else if(row.score<67)hint='等評分達 67';
    else hint='等新買資格';
    (ok?ready:waiting).push({row,s,a,hint,distance,ok});
  }
  const order=(x,y)=>x.distance-y.distance || Number(y.a)-Number(x.a) ||
    Number(y.s.setup)-Number(x.s.setup) || Number(!!y.s.id)-Number(!!x.s.id) || x.row.rank-y.row.rank;
  ready.sort(order); waiting.sort(order);
  return {ready:ready.slice(0,10),waiting:waiting.slice(0,Math.max(0,10-ready.length)),qualified,above,
    stale,readyTotal:ready.length};
}

function volumeText(ratio) {
  // Keep the thresholds distinguishable even when a ratio rounds up to the boundary.
  const rounded=+ratio.toFixed(2);
  return [.8,1.2,3].some(t=>ratio<t && rounded>=t)?String(ratio):rounded.toFixed(2);
}

function volumeCue(s) {
  const v=s.ratio, prev=s.trail.at(-2);
  if(!Number.isFinite(v)||v<=0||!Number.isFinite(prev))return '量能不足以判讀';
  const band=v>=3?'大量':v>=1.2?'放量':v<.8?'量縮':'量平';
  const direction=s.state==='break'?'突破':s.state==='lost'?'跌破':
    s.price>prev?'上漲':s.price<prev?'下跌':'平盤';
  return band+direction;
}

function volumeMeaning(s) {
  const v=s.ratio, prev=s.trail?.at(-2);
  if(!Number.isFinite(v)||v<=0||!Number.isFinite(prev)||!Number.isFinite(s.price))
    return {amount:'成交量資料不足',read:'暫無法判讀量價'};
  const pct=Math.abs(v-1)*100;
  const delta=v<=.005?'少約 99% 以上':(v<1?'少約 ':'多約 ')+Math.round(pct)+'%';
  const amount=pct<.5?'成交量接近前 20 日均量':'成交量比前 20 日均量'+delta;
  const up=s.price>prev, down=s.price<prev, heavy=v>=1.2, light=v<.8;
  let read;
  if(s.state==='lost'||s.state==='below')read=heavy?'帶量跌破支撐，留意下跌風險':'收盤低於支撐，留意能否站回';
  else if(s.state==='failed')read='突破後回落，漲勢尚未站穩';
  else if(s.state==='break')read=heavy?'突破有成交量配合，留意能否守穩':'已突破，但成交量尚未達確認門檻';
  else if(up)read=light?'股價上漲，但成交偏少，漲勢待確認':heavy?'上漲有量配合，仍要確認買點':'股價上漲，成交量未明顯增加';
  else if(down)read=heavy?'下跌伴隨放量，留意支撐是否跌破':light?'股價下跌，量縮不代表止跌':'股價下跌，留意支撐能否守住';
  else read=heavy?'成交放大但收平，方向未明':'股價收平，方向未明';
  return {amount,read};
}

function closeZone(p,z) {
  if(!z || ![p,z.low,z.high].every(Number.isFinite) || p<=0 || z.low<=0 || z.high<z.low) return null;
  if(p>z.high)return {key:'high',label:'↑ 高於承接區'};
  if(p<z.low)return {key:'low',label:'↓ 低於承接區'};
  const edge=z.low===z.high?'':p===z.low?'・下緣':p===z.high?'・上緣':'';
  return {key:'in',label:edge?'● 承接區'+edge.slice(1):'● 在承接區內'};
}

function zoneGap(p,z) {
  const diff=Math.max(z.low,Math.min(p,z.high))-p;
  if(!diff)return '已在承接區';
  const pct=Math.abs(diff)*100/p;
  return `${diff>0?'待回升':'待回落'} ${+Math.abs(diff).toFixed(2)} 元（${pct<.01?'<0.01':+pct.toFixed(2)}%）`;
}

function chartBars(snapshot,code) {
  const series=snapshot.charts?.[code]??snapshot.funds?.[code];
  // Older reports stored named fields for the scan candidates only.
  if(!Array.isArray(series?.[0])) return series;
  return series.map(([date,o,h,l,c,v])=>({date,o,h,l,c,v}));
}

function earlyView(snapshot,rows,meta,guide,esc) {
  const {signals,picks,date}=snapshot;
  const selection=entryOpportunities(snapshot,rows,meta,guide);
  const selected=new Map([...selection.ready,...selection.waiting].map(v=>[v.row.code,v]));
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
    if(choice==='list')return selected.has(code);
    if(choice==='ready')return selected.get(code)?.ok===true;
    if(choice==='pattern')return picks.includes(code);
    return !!signals[code] && groups[choice].includes(signals[code].state);
  }
  const detector=pricePatterns();
  const previews=new Map();
  const zones=new Map(rows.map(row=>[row.code,row.addZone]));
  function thumbnail(code) {
    if(previews.has(code)) return previews.get(code);
    const bars=chartBars(snapshot,code);
    const hit=bars && detector.analyze(bars);
    if(!bars || bars.length<10) return '<small>縮圖待更新</small>';
    // Short ETF histories can show real KD before a pattern is available.
    const start=hit?.pole??hit?.start??Math.max(8,bars.length-20);
    const series=bars.slice(start);
    const levels=hit?[hit.up,hit.down].flatMap(line=>[line(hit.start),line(hit.end)]):[];
    const low=Math.min(...levels,...series.map(b=>b.l));
    const high=Math.max(...levels,...series.map(b=>b.h));
    const step=120/(series.length-1);
    const x=i=>(4+(i-start)*step).toFixed(2);
    const y=p=>(62-58*(p-low)/(high-low||1)).toFixed(2);
    // Group wicks and bodies by colour to keep the full ranking DOM small.
    const candles=['#008465','#c63c35'].map((color,rising)=>{
      let wicks='', bodies='';
      series.forEach((b,i)=>{
        if(Number(b.c>=b.o)!==rising) return;
        const cx=x(start+i);
        wicks+=`M${cx} ${y(b.h)}V${y(b.l)}`;
        bodies+=`M${cx} ${y(b.o)}V${y(b.c)}`;
      });
      return `<g stroke="${color}"><path d="${wicks}"/><path stroke-width="${Math.min(8,Math.max(1,step*.66))}" d="${bodies}"/></g>`;
    }).join('');
    function boundary(line,color){
      const endY=y(line(hit.end));
      const tail=hit.end<bars.length-1 ? `<path d="M${x(hit.end)} ${endY}H124" stroke="${color}" stroke-dasharray="1 2"/>` : '';
      return `<line x1="${x(hit.start)}" y1="${y(line(hit.start))}" x2="${x(hit.end)}" y2="${endY}" stroke="${color}" stroke-width="2" stroke-dasharray="5 2"/>${tail}`;
    }
    const price=`<svg class="es-spark" viewBox="0 0 128 66" aria-hidden="true">${candles}${hit?boundary(hit.up,'#bb362f')+boundary(hit.down,'#245fb3'):''}</svg>`;
    const period=9;
    const points=snapshot.alignedKd?.[code]??stochasticPoints(bars.map(b=>({high:b.h,low:b.l,close:b.c})),period);
    const last=points.at(-1);
    const kdY=v=>(46-v*.4).toFixed(2);
    function curve(key){
      const path=points.slice(Math.max(0,start-period+1)).map((p,i)=>
        `${i?'L':'M'}${x(Math.max(start,period-1)+i)} ${kdY(p[key])}`).join('');
      return `<path class="es-${key}" d="${path}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/>`;
    }
    const kd=points.length<2 || points.some(p=>!p)?'<span>KD 資料不足</span>':`<span class="es-osc">
      <svg class="es-kd" viewBox="0 0 128 52" aria-hidden="true">
        ${[80,20].map(v=>`<line x1="0" x2="128" y1="${kdY(v)}" y2="${kdY(v)}" stroke="#81958e" stroke-dasharray="4 3" stroke-width="1.3"/>`).join('')}
        ${curve('d')}${curve('k')}
      </svg><span class="es-upper">80</span><span class="es-lower">20</span></span>
      <span class="es-values"><span class="es-k">K ${last.k.toFixed(1)}</span><span class="es-d">D ${last.d.toFixed(1)}</span></span>`;
    const range=`${series[0].date} 至 ${series.at(-1).date}，${series.length} 個交易日`;
    const short=d=>d.slice(5).replace('-','/');
    const summary=last?`，KD（9,3,3）K ${last.k.toFixed(1)}、D ${last.d.toFixed(1)}，虛線 80、20`:'，KD 資料不足';
    const label=esc(range+summary);
    const svg=`<span class="es-pair" role="img" aria-label="${label}" title="${label}" data-days="${series.length}">
      ${price}${kd}<span class="es-dates">${short(series[0].date)}–${short(series.at(-1).date)}</span></span>`;
    previews.set(code,svg);
    return svg;
  }
  function rankingPreview(code,showName=false) {
    const fund=snapshot.funds?.[code];
    const s=fund?detector.analyze(chartBars(snapshot,code)):signals[code];
    if(!fund && (!s || !snapshot.charts?.[code])) return '<small class="es-no-chart">缺日 K</small>';
    const name=!s?'型態資料不足':s.id?patternLabel(s):'00｜近 20 日區間';
    const label=esc(code+' '+patternLabel(s)+' · '+(fund?date+' ETF 收盤（Yahoo 歷史、同日優先採交易所收盤）':detail(s)));
    return `<button type="button" class="es-preview" data-es-code="${esc(code)}" title="${label}" aria-label="${label}，開啟日 K">${showName?`<span class="es-pattern">${esc(name)}</span>`:''}${thumbnail(code)}</button>`;
  }
  function detail(s) {
    return `${date} 收盤 ${fmt(s.price)}｜${s.name}｜${s.asOf} 支撐 ${fmt(s.support)}、壓力 ${fmt(s.resistance)}｜${volumeMeaning(s).read}｜${volumeMeaning(s).amount}（量比 ${volumeText(s.ratio)} 倍）`;
  }
  function chip(code,card=false) {
    const s=signals[code];
    if(!s)return '<small>型態資料不足</small>';
    const label=labels[s.state];
    const title=esc(detail(s));
    const vol=volumeMeaning(s);
    const pos=closeZone(s.price,zones.get(code));
    return `<button type="button" data-es-code="${esc(code)}" class="es-chip" data-stage="${esc(s.state)}" title="${title}" aria-label="${esc(code)} ${label} ${title}，開啟日 K">
      ${card?thumbnail(code):''}<strong>${label}</strong><small>撐 ${fmt(s.support)} · 壓 ${fmt(s.resistance)}</small><small class="es-volume">${vol.read}</small><small class="es-volume">${vol.amount}</small>${pos?`<span class="es-location" data-zone="${pos.key}">收盤 ${pos.label}</span>`:''}${card?`<small>${date.slice(5)} 收盤 · ${esc(s.id?patternLabel(s):'00｜近 20 日區間')}</small><b data-es-live hidden></b>`:''}</button>`;
  }
  function drawBoard() {
    const board=document.getElementById('earlyBoard'), total=Object.keys(signals).length;
    const historical=selection.stale && !selection.ready.length && !selection.waiting.length && !selection.qualified;
    const reportDay=meta.generatedAt?.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
    const asOf=reportDay ? reportDay.slice(1).map(n=>n.padStart(2,'0')).join('-') : date;
    const view=historical ? entryOpportunities(snapshot,rows,meta,guide,asOf) : selection;
    const {ready,readyTotal,waiting,qualified,above,stale}=view;
    const cards=(list,offset)=>list.map(({row,s,hint,ok},i)=>{
      const code=row.code,z=row.addZone;
      const pos=closeZone(s.price,z), vol=volumeMeaning(s);
      const action=historical?'歷史紀錄':ok?'✓ 符合買點，分批評估':
        pos.key==='high'?'不追高，等回落':pos.key==='low'?'先觀望，等站回':'先觀望';
      const why=ok?'新買、價格及型態均符合':row.rejectionReasons?.[0]||hint;
      return `<button type="button" class="es-item" data-es-code="${esc(code)}" data-ready="${ok && !historical}" title="${esc(detail(s))}｜${esc(why)}，開啟日 K">
        <span class="es-index">${String(offset+i+1).padStart(2,'0')}</span>
        <span class="es-stock"><strong>${esc(code)} ${esc(row.name)}</strong><small>${labels[s.state]}</small><small>${esc(patternLabel(s))}</small></span>
        ${thumbnail(code)}
        <span class="es-last"><strong>收 ${fmt(s.price)}</strong><small>承接區</small><small>${fmt(z.low)}–${fmt(z.high)}</small></span>
        <span class="es-zone"><span class="es-location" data-zone="${pos.key}">${pos.label}</span>${pos.key==='in'?'':`<small>${esc(zoneGap(s.price,z))}</small>`}</span>
        ${row.liveDate && row.livePrice>0 && row.liveDate>date ? `<span class="es-report-price">報告價 ${esc(row.liveDate.slice(5))} ${esc(row.liveTime||'')}　<b>${fmt(row.livePrice)} 元</b> · ${row.livePrice<z.low?'低於承接區':row.livePrice>z.high?'高於承接區':'在承接區內'}</span>`:''}
        <span class="es-action"><strong>${action}</strong>${historical||ok?'':`<small>${esc(hint)}</small>`}</span>
        <span class="es-reading"><b>量價</b> ${vol.read}。<span>${vol.amount}。</span></span>
        ${historical?'':`<span class="es-plan"><span><b>買進觀察</b> ${!s.id?'守住 '+fmt(s.support)+' 等轉強，上緣 '+fmt(s.resistance):s.state==='break'||s.state==='above'?'回測 '+fmt(s.resistance)+' 守穩':'守住支撐，放量突破 '+fmt(s.resistance)}</span>
          <span><b>賣出觀察</b> 收盤跌破 ${fmt(s.support)} 未收復，評估減碼</span></span>`}
        <b data-es-live hidden></b></button>`;
    }).join('');
    const explain=!total?'日 K 資料不足':!meta.activeEtfDataComplete?'ETF 資料待更新':
      !qualified && stale?'報告已過期，請先更新':!qualified?'沒有通過新買與風險條件的股票':
      qualified===above?`${qualified} 檔通過新買資格，收盤都高於承接區`:'新買、承接區與支撐轉強尚未同時符合';
    board.innerHTML=`<div class="es-head"><h3>支撐轉強 · 買點掃描</h3>
      <span>${guide.fresh(date)?'':'歷史資料 · '}${esc(date)} 收盤　已掃描 ${total} / ${rows.length}</span>
      <button type="button" class="es-update" aria-expanded="false" aria-controls="es-update-info">如何更新全部個股</button>
      <a class="es-latest" href="https://fricachai.github.io/pro_ranking/">查看最新版</a>
      <details><summary>怎麼選？量怎麼看？</summary>
      <p><b>成交量能幫你看出漲跌是否有量配合。</b>例如量比 0.42 倍，表示當天成交量只有前 20 個交易日平均的 42%，少了約 58%。若股價上漲但量縮，漲勢仍待確認。下跌放量時，留意支撐能否守住。單看成交量無法決定買賣。</p>
      <p>本站用低於 0.8 倍表示量縮，0.8 至未滿 1.2 倍為量平，1.2 倍起為放量，3 倍起為大量。以上是顯示門檻，未經勝率回測。</p>
      <p><b>符合買點</b> 須通過原系統 A 級與資料健康門檻，報告參考價、收盤價均在承接區內，且 16 型出現支撐反彈、逼近壓力或當日帶量突破。近 5 日曾測試支撐並守住、當天收紅上漲，突破量至少 1.2 倍，排除漲幅過大。</p>
      <p><b>接近買點</b> 限 A 或 B 級、守住支撐且距承接區不超過 4%。排除已跌破、回穿、漲幅過大、重大風險及減碼訊號。也可用 20 日區間觀察，尚未確認型態。距承接區百分比越小越前面，區內為零。同距離依序看 A 級、型態轉強、具名型態與原排名。提示只列其中一項待確認條件。</p>
      <p>差額是收盤到承接區最近邊界的距離，百分比以收盤為分母。盤中另以最新成交價計算，不變更收盤資格。縮圖與點開的日 K 使用同一份 Yahoo 行情。下圖的 K（藍）與 D（橘）採 9、3、3 參數，與上圖逐日對齊，兩條虛線分別標示 80 和 20。紅線為壓力、藍線為支撐，點線延伸事件日價位。</p></details></div>
      <div class="es-help" id="es-update-info" hidden>週一至週五 09:15、每天 18:00 自動更新。手動更新請在已設定的 Windows 電腦桌面雙擊「更新全部個股」，即可直接啟動同一排程。抓取、驗證及發布需要數分鐘，請稍後點「查看最新版」核對報告時間。</div>
      ${historical?`<div class="es-expired" role="status">報告已過期，請先更新。下列為 ${esc(date)} 收盤的歷史名單，暫停今日買點判斷。</div>`:''}
      <div class="es-help">${historical?'僅供回顧當時的價格位置與量價，請先更新報告。':'<b>藍色「在承接區」</b>表示收盤價已到觀察範圍，仍有下跌風險。<b>橘色「先觀望」</b>表示條件未齊，<b>綠色「符合買點」</b>才可評估分批。'}</div>
      <div class="es-group es-qualified"><strong>${historical?'當時':'✓ '}符合買點　${ready.length} 檔</strong><span>${historical?'僅供歷史對照':ready.length?(readyTotal>10?'共 '+readyTotal+' 檔，列前 10 檔':'可評估分批 · 下單前再核對現價'):explain}</span></div>
      ${ready.length?`<div class="es-grid" id="es-ready">${cards(ready,0)}</div>`:''}
      ${waiting.length || historical?`<div class="es-group es-watch"><strong>${historical?'當時':'◷ '}接近買點　${waiting.length} 檔</strong><span>${historical?'請更新後再確認價格與型態':'尚未符合 · 價格入區後仍須確認新買資格與型態'}</span></div>
      <div class="es-grid" id="es-waiting">${cards(waiting,ready.length)}</div>`:''}
      <div class="es-foot">點選看日 K　·　量比對照前 20 日均量，越大不代表越適合買　·　盤中僅標示 90 秒內成交價</div>`;
    board.querySelector('.es-update').onclick=function(){
      const info=board.querySelector('#es-update-info');
      info.hidden=!info.hidden;
      this.setAttribute('aria-expanded',String(!info.hidden));
    };
    board.querySelector('.es-latest').onclick=function(){
      this.href='https://fricachai.github.io/pro_ranking/?refresh='+Date.now();
    };
  }

  function live(card,quote){
    const el=card.querySelector('[data-es-live]');
    if(!el)return;
    clearTimeout(el.timeout);
    const v=quote && !(card.closest('#earlyBoard') && !selected.has(card.dataset.esCode)) && intradaySignal(signals[card.dataset.positionCode||card.dataset.esCode],quote,date);
    el.hidden=!v;
    if(v){
      const item=selected.get(card.dataset.esCode);
      const gap=item?zoneGap(quote.price,item.row.addZone):'';
      el.textContent='盤中 '+fmt(quote.price)+' '+v.label+(gap?' · '+gap:'')+' · 待收盤';
      el.title=quote.date+' '+quote.time+' 證交所成交價';
      el.timeout=setTimeout(()=>{el.hidden=true},v.ttl);
    }
  }
  return {chip,match,drawBoard,live,rankingPreview,barsFor:code=>chartBars(snapshot,code)};
}
module.exports={volumeMeaning,closeZone,chartBars,earlyView,intradaySignal,entryOpportunities,volumeCue,volumeText,zoneGap};
