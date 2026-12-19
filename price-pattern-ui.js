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
  let svg='';
  for(let j=0;j<=4;j++){
    const v=lo+(hi-lo)*j/4;
    if(j && hi===lo) break;
    svg+=line(0,y(v),right,y(v),'#e0e9e5')+label(w-2,y(v)+4,fmt(v),ink,'end');
  }
  svg+=line(0,base,right,base,'#c8d6d1')+label(w-2,base+22,'成交量',ink,'end');
  const ticks=mobile?3:6;
  for(let j=0;j<=ticks;j++){
    const i=Math.round((series.length-1)*j/ticks);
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
  let selection, bars, signal, limit=80, request;
  function plot(){
    if(!bars?.length || !dialog.open) return;
    const offset=Math.max(0,bars.length-limit);
    // Expand when needed so that both endpoints and the flagpole remain visible.
    const skip=Math.min(offset,signal?.pole??signal?.start??offset);
    const local=signal && {...signal,start:signal.start-skip,end:signal.end-skip,
      pole:signal.pole==null ? null : signal.pole-skip,up:i=>signal.up(i+skip),down:i=>signal.down(i+skip),
      labels:signal.labels?.map(p=>({...p,i:p.i-skip}))};
    $('range').textContent=`${bars.length-skip} 根日 K${skip<offset?'（含完整型態）':''}`;
    plotCandles(host,$('inspect'),bars.slice(skip),local,$('lines').checked,fmt);
  }
  function display(){
    const last=bars.at(-1), prev=bars.at(-2), change=prev?(last.c/prev.c-1)*100:null;
    const stale=Date.now()-Date.parse(last.date+'T14:00:00+08:00')>4*86400000;
    $('date').textContent=`日 K 截至 ${last.date}　原報告 ETF 資料日 ${reportDate}`;
    $('price').textContent=fmt(last.c);
    $('delta').textContent=change===null?'':`${change>0?'+':''}${change.toFixed(2)}%`;
    $('delta').className=change>0?'pp-rise':change<0?'pp-fall':'';
    const jump=bars.slice(-60).some((b,i,a)=>i && Math.abs(b.o/a[i-1].c-1)>.2);
    $('notice').textContent=[stale?'行情距今超過 4 日，僅供歷史對照。':'',jump?'近期有大幅跳空，請先查核分割或除權息。':''].join('');
    signal=engine.analyze(bars);
    const s=signal;
    $('levels').hidden=!s;
    $('shape').textContent=(s?.id===16?(s.direction>0?'下降趨勢線':'上升趨勢線'):s?.name) || (bars.length<21?'日 K 少於 21 根':'區間不明顯');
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
    for(const item of $('examples').children) item.classList.toggle('pp-selected',Number(item.dataset.example)===s?.id);
    $('status').hidden=true;
    $('content').hidden=false;
    plot();
  }
  async function open(code, force=false){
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
      if(!force && cached && Date.now()-cached.time<600000) bars=cached.bars;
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
    const button=ev.target.closest('[data-pattern]');
    if(button) open(button.dataset.pattern);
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

module.exports = {plotCandles,patternGuide,installPatterns};
