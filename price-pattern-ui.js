'use strict';

function plotCandles(host, readout, series, hit, show, fmt) {
  const w=host.clientWidth, mobile=w<540, h=mobile?295:345;
  if(!w) return;
  const right=w-(mobile?58:72), dx=(right-13)/series.length, x=i=>8+(i+.5)*dx;
  const base=h-66, prices=series.flatMap(b=>[b.l,b.h]);
  if(show && hit) for(const i of [hit.start,hit.end]) prices.push(hit.up(i),hit.down(i));
  const lo=Math.min(...prices), hi=Math.max(...prices), scale=(base-60)/(hi-lo || 1);
  const y=v=>base-30-(v-lo)*scale, maxV=Math.max(...series.map(b=>b.v));
  const red='#c63c35', green='#008465', blue='#2461b4', ink='#425d54';
  const line=(a,b,c,d,color,dash='',width=1)=>`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
  const label=(a,b,s,color=ink,anchor='middle')=>`<text x="${a}" y="${b}" fill="${color}" text-anchor="${anchor}">${s}</text>`;
  const close=series.at(-1).c, closeY=y(close);
  let svg='';
  for(let j=0;j<=4;j++){
    const v=lo+(hi-lo)*j/4;
    if(j && hi===lo) break;
    svg+=line(0,y(v),right,y(v),'#e0e9e5');
    if(Math.abs(y(v)-closeY)>19) svg+=label(w-2,y(v)+4,fmt(v),ink,'end');
  }
  svg+=line(0,base,right,base,'#c8d6d1')+label(w-2,base+22,'成交量',ink,'end');
  const ticks=Math.min(series.length-1,mobile?3:6);
  for(let j=0;j<=ticks;j++){
    const i=Math.round((series.length-1)*j/(ticks||1));
    svg+=label(Math.max(21,x(i)),h-4,series[i].date.slice(5).replace('-','/'));
  }
  const body=Math.max(1,dx*.66);
  series.forEach(({o,h,l,c,v},i)=>{
    const tone=c===o?ink:c>o?red:green;
    svg+=line(x(i),y(h),x(i),y(l),tone)+`<rect x="${x(i)-body/2}" y="${y(Math.max(o,c))}" width="${body}" height="${Math.max(1,Math.abs(c-o)*scale)}" fill="${tone}"/>
      <rect x="${x(i)-body/2}" y="${base+42-37*v/maxV}" width="${body}" height="${37*v/maxV}" fill="${tone}" opacity=".48"/>`;
  });
  if(show && hit){
    const {up,down,start,end,direction,labels=[],pole}=hit;
    if(pole!=null) svg+=line(x(pole),y(series[pole].c),x(start),y(series[start].c),'#a07418','',2.4);
    for(const [fn,color] of [[up,red],[down,blue]]){
      svg+=line(x(start),y(fn(start)),x(end),y(fn(end)),color,'6 3',2);
      if(end<series.length-1) svg+=line(x(end),y(fn(end)),right,y(fn(end)),color,'2 3',1.6);
    }
    for(const p of labels) svg+=label(Math.max(18,x(p.i)),y(p.y)+(p.top?-8:16),p.label);
    if(direction){
      const point=x(end), target=y(direction>0?series[end].l:series[end].h)+direction*4;
      const tone=direction>0?red:green;
      svg+=`<g data-break="${direction}"><path d="M${point} ${target}l-6 ${direction*9}h4v${direction*13}h4v${-direction*13}h4Z" fill="${tone}" stroke="white" stroke-width="1"/>`+
      label(point-6,direction>0?base-6:15,direction>0?'突破':'跌破',tone,'end')+'</g>';
    }
  }
  svg+=line(0,closeY,right,closeY,'#456d64','2 4')+
    `<g class="pg-close"><circle cx="${x(series.length-1)}" cy="${closeY}" r="3.5" stroke="white" fill="#163d35"/><rect x="${right}" y="${closeY-10}" width="${w-right}" height="20" rx="3" fill="#163d35"/>`+
    label(w-3,closeY+4,fmt(close),'white','end')+'</g>';
  host.innerHTML=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-label="日 K 線與成交量" role="img">${svg}<g class="pp-cross" pointer-events="none"></g></svg>`;
  const cross=host.querySelector('.pp-cross');
  let i=series.length-1;
  function inspect(index,active=true){
    i=Math.max(0,Math.min(series.length-1,index));
    const b=series[i];
    readout.textContent=`${b.date}　開 ${fmt(b.o)}　高 ${fmt(b.h)}　低 ${fmt(b.l)}　收 ${fmt(b.c)}　量 ${b.v.toLocaleString('zh-TW')} 股`;
    cross.innerHTML=active?line(x(i),7,x(i),base+43,ink,'3 3')+line(0,y(b.c),right,y(b.c),ink,'3 3')+`<circle cx="${x(i)}" cy="${y(b.c)}" r="4" fill="${ink}" stroke="white"/>`:'';
  }
  inspect(i,false);
  host.onpointermove=host.onpointerdown=ev=>inspect(Math.floor((ev.clientX-host.getBoundingClientRect().left-8)/dx));
  host.onpointerleave=ev=>{if(ev.pointerType==='mouse')inspect(series.length-1,false)};
  host.onkeydown=ev=>{if(['ArrowLeft','ArrowRight'].includes(ev.key)){ev.preventDefault();inspect(i+(ev.key==='ArrowLeft'?-1:1))}};
}

function patternGuide(names){
  const items=[
    ['三角形','壓力持平，低點墊高。','8,12 92,12','8,51 92,26',1],
    ['三角形','高點下降，支撐持平。','8,8 92,34','8,51 92,51',-1],
    ['三角形','高低點收斂，等收盤選方向。','8,8 92,26','8,54 92,36',0],
    ['箱型','收盤站上整理區間上緣。','8,17 92,17','8,47 92,47',1],
    ['箱型','收盤跌出整理區間下緣。','8,17 92,17','8,47 92,47',-1],
    ['旗形','急漲後沿平行通道整理，觀察上緣。','32,8 92,22','32,25 92,39',1],
    ['旗形','急跌後沿平行通道整理，觀察下緣。','32,37 92,23','32,54 92,40',-1],
    ['楔形','兩線上揚收斂，留意跌破支撐。','8,28 92,8','8,56 92,19',-1],
    ['楔形','兩線下彎收斂，留意突破壓力。','8,7 92,39','8,36 92,51',1],
    ['雙重反轉','下跌後兩個相近低點，中間高點為頸線。','8,20 92,20','8,49 92,49',1,'4,5 26,49 53,20 78,48 92,20'],
    ['雙重反轉','上漲後兩個相近高點，中間低點為頸線。','8,13 92,13','8,42 92,42',-1,'4,56 26,13 53,42 78,14 92,42'],
    ['頭肩形','中間低點最深，向上穿越兩峰連線。','8,19 92,19','8,39 92,39',1,'4,5 20,39 37,19 51,56 66,19 82,39 92,19'],
    ['頭肩形','中間高點最高，向下穿越兩谷連線。','8,23 92,23','8,43 92,43',-1,'4,57 20,23 37,43 51,6 66,43 82,23 92,43'],
    ['三角旗','急漲後短線收斂，觀察向上延續。','32,6 92,20','32,40 92,29',1],
    ['三角旗','急跌後短線收斂，觀察向下延續。','32,22 92,35','32,56 92,44',-1],
    ['趨勢線','突破下降壓力，或跌破上升支撐。','8,7 92,31','8,55 92,55',1]
  ];
  return items.map(([group,tip,u,d,sign,custom],i)=>{
    const points=s=>s.split(/[ ,]/).map(Number);
    const [start,top,,last]=points(u), [,bottom,,lower]=points(d);
    const path=custom|| (start>10?`5,${sign>0?56:6} 32,${sign>0?top:bottom} `:'') + Array.from({length:8},(_,j)=>{
      const upper=(j%2===1)===(sign>0), t=j/7;
      return `${start+(92-start)*t},${upper?top+(last-top)*t:bottom+(lower-bottom)*t}`;
    }).join(' ');
    const arrow=direction=>{
      const a=direction>0?last:lower, b=direction>0?Math.max(3,last-19):Math.min(59,lower+19);
      return `<path d="M92 ${a}L113 ${b}l-7 0M113 ${b}l-2 ${direction*6}" stroke="${direction>0?'#bd3934':'#008465'}"/>`;
    };
    const sketch=i===15 ? '<g transform="translate(0 0)"><polyline points="5,54 24,17 42,44 59,17 77,35 92,17 103,29 115,53" stroke="#374d46"/><path d="M4 55L106 24" stroke="#2461b4"/><path d="M103 29L115 53l-7 -4M115 53l1 -8" stroke="#008465"/></g>' : '';
    return `<div data-example="${i+1}"><b>${i+1}　${names[i+1]}</b><svg viewBox="0 0 ${sketch?248:120} 62" fill="none" stroke-width="2" aria-hidden="true">
      <polyline points="${path}" stroke="#374d46" stroke-width="1.6"/><polyline points="${u}" stroke="#c63c35" stroke-dasharray="5 2"/><polyline points="${d}" stroke="#2461b4"/>${sign?arrow(sign):arrow(1)+arrow(-1)}<g transform="translate(128 0)">${sketch}</g></svg><small>${group}｜${tip}</small></div>`;
  }).join('');
}

function patternLabel(s) {
  if (!s) return '型態資料不足';
  if (!s.id) return '00｜尚未形成明確型態';
  if (s.id===4 && s.name==='箱型整理') return '04／05｜箱型待確認';
  return String(s.id).padStart(2,'0')+'｜'+s.name;
}

function patternPlan(s,fmt) {
  const high=fmt(s.up(s.end)), low=fmt(s.down(s.end));
  const upper=[10,12].includes(s.id)?'頸線':'壓力';
  const lower=[11,13].includes(s.id)?'頸線':'支撐';
  let buy=s.id ? `守住 ${low}，觀察收盤能否放量突破${upper} ${high}。`
    : `先等明確型態。收盤站上 ${high} 僅代表突破近 20 日區間。`;
  let sell=`收盤跌破${lower} ${low} 且反彈未收復，評估減碼。`;
  if (s.direction>0) {
    buy=s.failed ? `突破後曾回落，重新站穩 ${high} 再評估。` : `觀察回測 ${high} 能否守穩，避免追高。`;
    sell=`收盤回落至 ${high} 以下留意假突破，跌破 ${low} 評估減碼。`;
  } else if (s.direction<0) {
    buy=`先確認能否收復並守穩 ${low}，再觀察上方 ${high}。`;
    sell=s.failed ? `跌破後曾收復，若再失守 ${low}，重新評估部位。` : `已跌破${lower} ${low}，反彈未收復時評估減碼。`;
  } else if ([2,7,8,11,13,15].includes(s.id)) {
    buy=`先等弱勢解除，觀察收盤能否站穩 ${high}。`;
  }
  return {buy,sell};
}

function installPatterns(stocks, funds, reportDate){
  const engine=pricePatterns(), byCode=new Map(), cache=new Map();
  const $=id=>document.getElementById('pp-'+id);
  const dialog=$('dialog'), host=$('chart'), form=$('form'), query=$('query');
  const fmt=v=>v.toLocaleString('zh-TW',{minimumFractionDigits:2,maximumFractionDigits:2});
  for(const r of stocks){
    byCode.set(r.code,r.name);
    for(const f of r.etf?.topHolders||[]) byCode.set(f.code,f.name);
  }
  for(const [code,name] of funds) byCode.set(code,name);
  for(const [code,name] of byCode) $('list').append(new Option(name,code));
  $('examples').innerHTML=patternGuide(engine.names);
  let selection, bars, signal, limit=80, request, jump, fromScan;
  function plot(){
    if(!bars?.length || !dialog.open) return;
    const offset=Math.max(0,bars.length-limit);
    // Expand when needed so that both endpoints and the flagpole remain visible.
    const skip=Math.min(offset,signal?.pole??signal?.start??offset);
    const local=signal && {...signal,start:signal.start-skip,end:signal.end-skip,
      pole:signal.pole==null ? null : signal.pole-skip,up:i=>signal.up(i+skip),down:i=>signal.down(i+skip),
      labels:signal.labels?.map(p=>({...p,i:p.i-skip}))};
    $('range').textContent=`${bars.length-skip} 根日 K${skip<offset?'（含完整型態）':''}`;
    drawPriceGuide(bars,signal,stocks.find(row=>row.code===selection),reportMeta,limit,jump);
    plotCandles(host,$('inspect'),bars.slice(skip),local,$('lines').checked,fmt);
  }
  function display(){
    const last=bars.at(-1), prev=bars.at(-2), change=prev?(last.c/prev.c-1)*100:null;
    const stale=!guide.fresh(last.date);
    $('date').textContent=`${fromScan?(funds.some(([code])=>code===selection)?'ETF 日 K 快照（Yahoo 歷史、同日優先採交易所收盤）':'Yahoo 掃描快照'):'FinMind'} · 日 K 截至 ${last.date}　原報告 ETF 資料日 ${reportDate}`;
    $('price').textContent=fmt(last.c);

    $('delta').className=change>0?'pp-rise':change<0?'pp-fall':'';
    jump=bars.slice(-60).some((b,i,a)=>i && Math.abs(b.o/a[i-1].c-1)>.2);
    $('notice').textContent=[stale?'行情距今超過 4 日，僅供歷史對照。':'',jump?'近期有大幅跳空，請先查核分割或除權息。':''].join('');
    signal=engine.analyze(bars);
    const s=signal;
    $('levels').hidden=!s;
    $('shape').textContent=patternLabel(s);
    $('plan').hidden=!s;
    $('sample').replaceChildren();
    $('state').textContent='';
    $('detail').textContent='可查看現有日 K，暫無足夠依據繪製型態線。';
    if(s){
      const {end,direction,id}=s, r=s.up(end), l=s.down(end), date=bars[end].date;
      const label=direction>0?'突破':direction<0?'跌破':'';
      $('upper').textContent=`${[10,12].includes(id)?'頸線壓力':'壓力'} ${fmt(r)}`;
      $('lower').textContent=`${[11,13].includes(id)?'頸線支撐':'支撐'} ${fmt(l)}`;
      $('state').className=s.failed?'':direction>0?'pp-rise':direction<0?'pp-fall':'';
      $('state').textContent=direction?`${date.slice(5)} ${label}${s.failed?'後回穿':''}`:id?'觀察中':'未見明確型態';
      const action=direction>0?'回測時觀察原壓力能否轉為支撐。':'反彈時觀察能否收復原支撐。';
      const note=direction?`${date} 收 ${fmt(bars[end].c)}，${label}${direction>0?'壓力':'支撐'} ${fmt(direction>0?r:l)}。`+
        (s.failed?'後續收盤曾回穿該價位，留意假突破或假跌破。':action):
        `收盤高於 ${fmt(r)} 留意向上突破，低於 ${fmt(l)} 留意跌破風險。${id?'斜線價位會隨交易日移動。':'以先前 20 根日 K 的最高與最低價為界。'}`;
      $('detail').textContent=note+(end<bars.length-1?' 虛點線延伸的是事件日價位。':'');
    }
    const pendingBox=s?.id===4 && !s.direction;
    for(const item of $('examples').children) {
      const id=Number(item.dataset.example);
      const selected=pendingBox ? id===4 || id===5 : id===s?.id;
      item.classList.toggle('pp-selected',selected);
      if(selected) {
        const sketch=item.querySelector('svg').cloneNode(true);
        const caption=document.createElement('span');
        caption.textContent='示意 '+id+' · '+engine.names[id];
        $('sample').append(sketch,caption);
      }
    }
    if(s){
      const plan=patternPlan(s,fmt);
      const row=stocks.find(r=>r.code===selection);
      const mismatch=row && (row.closeDate!==last.date || row.close!==last.c);
      const zone=!mismatch && !jump && !stale && row?.addZone;
      const zoneText=zone?.low>0 && zone.high>=zone.low ? `報告承接區 ${fmt(zone.low)}–${fmt(zone.high)}。` : '';
      const wait=zone && row.technical?.ema60Slope<0 ? '等 60 日線走平。' : '';
      $('buy').textContent=zoneText+wait+plan.buy;
      $('sell').textContent=plan.sell;
      $('basis').textContent=(mismatch ? '日期或收盤價與報告不同，暫緩套用承接區。' : stale || jump ? '暫緩操作，先核對行情。' : '')+
        (!s.id?'近 20 日區間｜未對應 01–16。':pendingBox?'箱型尚未選方向。':'')+
        (fromScan?'與報告縮圖同源。':'日 K 採 FinMind，07 採報告日 Yahoo 快照。')+
        '新買仍須通過 07 條件，突破量須達前 20 日均量 1.2 倍。';
    }
    $('status').hidden=true;
    $('content').hidden=false;
    plot();
  }
  async function open(code, force=false, scan=false){
    if(document.body.classList.contains('auth-locked') || !/^(?:\d{4}|00\d{2,4}[A-Z]?)$/.test(code)) return;
    selection=code;
    request?.abort();
    const controller=request=new AbortController();
    bars=null;
    signal=null;
    $('title').textContent=code+' '+(byCode.get(code)||'')+'　日 K 型態';
    $('content').hidden=true;
    $('retry').hidden=true;
    $('status').hidden=false;
    $('message').textContent='讀取日 K 與成交量…';
    $('guide').open=false;
    if(!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    const timer=setTimeout(()=>controller.abort(),14000);
    try{
      const cached=cache.get(code);
      const reportBars=scan && early.barsFor(code);
      fromScan=!!reportBars?.length;
      $('reload').textContent=fromScan?'更新至 FinMind':'更新';
      if(fromScan) bars=reportBars;
      else if(!force && cached && Date.now()-cached.time<600000) bars=cached.bars;
      else{
        const start=new Date(Date.now()-265*86400000).toISOString().slice(0,10);
        const response=await fetch('https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&data_id='+code+'&start_date='+start,
          {signal:controller.signal,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
        if(!response.ok) throw Error('http');
        const data=await response.json();
        if(controller!==request) return;
        if(data.status!==200 || !Array.isArray(data.data)) throw Error('provider');
        bars=engine.normalize(data.data,code);
        if(!bars.length) throw Error('empty');
        cache.set(code,{time:Date.now(),bars});
      }
      display();
    }catch(error){
      if(controller!==request) return;
      $('message').textContent=error.message==='empty'?'查無有效日 K，請核對股票或 ETF 代號。':'日 K 暫時無法取得，請稍後重試。';
      $('retry').hidden=false;
    }finally{clearTimeout(timer)}
  }
  form.onsubmit=ev=>{
    ev.preventDefault();
    const value=query.value.trim().toUpperCase();
    const matches=[...byCode].filter(([,name])=>name?.toUpperCase().includes(value));
    const code=/^(?:\d{4}|00\d{2,4}[A-Z]?)$/.test(value)?value:matches.find(([,n])=>n===value)?.[0] || (matches.length===1?matches[0][0]:'');
    if(code){query.setCustomValidity('');open(code)}
    else{query.setCustomValidity('請選取清單項目或輸入完整的台股、ETF 代號。');query.reportValidity()}
  };
  query.oninput=()=>query.setCustomValidity('');
  document.addEventListener('click',ev=>{
    const button=ev.target.closest('[data-pattern],[data-es-code]');
    if(button) open(button.dataset.pattern||button.dataset.esCode,false,button.matches('[data-es-code]') || !!button.closest('.es-stock-cell,.quick-card,.position-card,.pick,#scoreDialog,.etfi-row'));
  });
  $('close').onclick=()=>dialog.close();
  dialog.onclose=()=>{request?.abort();request=null;bars=null};
  $('retry').onclick=$('reload').onclick=()=>open(selection,true);
  $('lines').onchange=plot;
  $('period').onclick=ev=>{
    if(!ev.target.dataset.days) return;
    limit=Number(ev.target.dataset.days);
    for(const el of $('period').children) el.setAttribute('aria-pressed',String(Number(el.dataset.days)===limit));
    plot();
  };
  new ResizeObserver(plot).observe(host);
}



function drawPriceGuide(bars,signal,row,meta,limit,jump){
  const $=key=>document.getElementById('pp-'+key);
  const {ret,zone,trend,hint}=guide.summary(bars,signal);
  const last=bars.at(-1), old=!guide.fresh(last.date);
  const entry=guide.entry(row,meta);
  const dayMove=guide.move(last.c,bars.at(-2)?.c);
  $('delta').textContent=dayMove.text;
  const info={
    40:'看近期轉折與突破',
    80:'預設主圖，兼看波段與近期走勢',
    120:'回看較長趨勢與前波高低點'
  };
  $('purpose').textContent=info[limit]+'。切換不改變型態判定。';
  for(const button of $('period').children){
    const days=Number(button.dataset.days), pct=ret(days);
    button.querySelector('span').textContent=guide.signed(pct);
    button.title=info[days]+(pct==null?'，資料不足':`，相較 ${bars.at(-1-days).date} 收盤`);
  }
  const caution=old||jump;
  $('trend').textContent=caution?(old?'歷史行情':'跳空待核對'):trend;
  $('trend').dataset.tone=caution?'wait':ret(5)>0?'rise':ret(5)<0?'fall':'flat';
  $('returns').textContent=`近 5 日 ${guide.signed(ret(5))}\n近 20 日 ${guide.signed(ret(20))}`;
  $('hint').textContent=caution?'暫緩判讀':hint;
  $('location').hidden=!zone;
  if(zone){
    const x=zone.pct;
    $('indicator').style.left=Math.min(100,Math.max(0,x))+'%';
    $('where').textContent=x<0?'收在支撐下方':x>100?'收在壓力上方':`收盤位置 ${x.toFixed(1)}%`;
    $('lowDiff').textContent=`至支撐 ${guide.signed(zone.fromLow)}`;
    $('highDiff').textContent=`至壓力 ${guide.signed(zone.toHigh)}`;
  }
  const different=row && (last.date!==(row.liveDate||row.closeDate) || last.c!==row.close);
  const paused=entry.tone==='ready'&&(caution||different||!zone||zone.pct<0||zone.pct>=80||signal?.failed||last.c<row.addZone.low||last.c>row.addZone.high);
  $('decision').dataset.tone=paused?'wait':entry.tone;
  $('decision').textContent=row?(paused?'新買｜先核對條件':`新買｜${entry.text}`):'僅供技術觀察';
  const plan=row&&positionDecisionMeta({},row);
  const holding=plan?.key==='trim'?'未收復時分批減碼':plan?.key==='add'?'等回測再評估加碼':plan?.label;
  $('why').textContent=row?`持股卡｜${holding}\n${entry.stale?'歷史':'報告'} ${row.liveDate||row.closeDate} · ${entry.stale||paused?row.entryAction:entry.why}`:'未納入個股評分，無新買判斷';
  $('decision').title=entry.why;
}

function renderCardGuide(card,row,view,meta,escape){
  const entry=guide.entry(row,meta), date=row.liveDate||row.closeDate||'日期未提供';
  const pane=card.querySelector('.position-action-pane');
  const tag=entry.tone==='avoid'?'⊘':entry.tone==='ready'?'✓':'◷';
  const strip=document.createElement('div');
  strip.className='pg-strip';
  strip.dataset.contract='PRICE_GUIDE_V2';
  strip.innerHTML=`<div data-tone="${entry.tone}"><span>${escape(row.code)} ${escape(row.name)} · 新買</span><b>${tag} ${escape(entry.text)}</b><small>${escape(entry.why)}</small></div>
    <div data-tone="${entry.stale?'wait':view.key==='trim'||view.key==='exit'?'avoid':view.label==='保護持有'?'wait':'hold'}"><span>${entry.stale?'歷史持有判斷':'已持有'}</span><b>${escape(view.label)}</b><small>${entry.stale?'等待報告更新':escape(view.todayAction)}</small></div>
    <div data-pg-move><span>單日漲跌</span><b>等待成交價</b><small>與損益分開計算</small></div>`;
  card.append(strip);
  // Keep the original report wording available without duplicating the action.
  const badge=pane.querySelector('.position-action-badge');
  const original=badge.nextElementSibling;
  if(entry.stale){
    card.classList.add('pg-old');
    pane.querySelector('small').textContent='歷史報告 · '+date;
    original.textContent='當時動作';
    const history=card.querySelector('.position-decision-pane');
    const details=document.createElement('details');
    details.className='pg-history';
    const summary=document.createElement('summary');
    summary.textContent='查看歷史報告的區間與條件（'+date+'）';
    details.append(summary);
    history.replaceWith(details);
    details.append(history);
  }else{
    pane.querySelector('small').textContent='報告 '+date+' · '+view.when;
    badge.hidden=true;
    original.textContent='報告新買條件';
    pane.querySelector('strong').textContent=entry.tone==='ready'?
      `快速操作區 ${row.addZone.low.toFixed(2)}–${row.addZone.high.toFixed(2)}`:entry.text==='不追高'?'等回測快速操作區':row.entryAction;
  }
}

function cardQuoteGuide(card,quote){
  const target=card.querySelector('[data-pg-move]');
  if(!target) return;
  const real=quote.kind==='成交價', valid=real && guide.fresh(quote.date);
  const move=guide.move(quote.price,quote.reference);
  target.dataset.tone=valid?move.tone:'wait';
  target.querySelector('span').textContent=quote.date+' · '+(real?'較參考價':quote.kind);
  target.querySelector('b').textContent=!real?'等待成交':!valid?'報價待更新':move.text;
  const box=card.querySelector('[data-position-zone-chart]');
  const low=Number(box?.dataset.zoneLow),high=Number(box?.dataset.zoneHigh);
  const zone=valid?guide.position(quote.price,low,high):null;
  const relation=zone?`${zone.pct<0?'低於':zone.pct>100?'高於':'位於'}${box.dataset.zoneLabel}`:'';
  target.querySelector('small').textContent=!valid?'暫不判斷漲跌':card.classList.contains('pg-old')?'舊區間僅供回顧':
    relation||(quote.reference?'參考價 '+quote.reference.toFixed(2):'缺少比較價');
  if(box) box.dataset.relative=!zone?'unknown':zone.pct<0?'below':zone.pct>100?'above':'inside';
}
module.exports = {patternLabel,patternPlan,plotCandles,patternGuide,installPatterns,drawPriceGuide,renderCardGuide,cardQuoteGuide};
