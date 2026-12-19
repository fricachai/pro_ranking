'use strict';

// PRICE_PATTERNS_V1. The generator embeds this function for both report URLs.
function pricePatterns() {
  const names = ['', '上升三角形', '下降三角形', '對稱三角形', '箱型整理・向上突破', '箱型整理・向下跌破',
    '多頭旗形', '空頭旗形', '上升楔形', '下降楔形', '雙底 W 型', '雙頂 M 型', '頭肩底', '頭肩頂',
    '多頭三角旗', '空頭三角旗', '趨勢線突破／跌破'];
  const level = (y, x = 0, slope = 0) => i => y + (i - x) * slope;
  const through = (a, b) => level(a.y, a.i, (b.y - a.y) / (b.i - a.i));
  const high = bars => Math.max(...bars.map(b => b.h));
  const low = bars => Math.min(...bars.map(b => b.l));
  function normalize(data, code, now = Date.now()) {
    const local = new Date(now + 8 * 3600000).toISOString();
    const map = new Map();
    for (const row of data) {
      const { date, open:o, max:h, min:l, close:c, Trading_Volume:v } = row;
      if (row.stock_id !== code || !/^\d{4}-\d\d-\d\d$/.test(date) || date > local.slice(0,10)
        || (date === local.slice(0,10) && local.slice(11,16) < '14:00')
        || ![o,h,l,c,v].every(Number.isFinite) || l <= 0 || h < Math.max(o,c) || l > Math.min(o,c) || v <= 0) continue;
      map.set(date, {date,o,h,l,c,v});
    }
    return [...map.values()].sort((a,b) => a.date.localeCompare(b.date));
  }
  // A swing must have two completed neighbours on both sides. Never include the test bar.
  function swings(bars, start, end) {
    const points = [];
    for (let i = start+2; i < end-2; i++) {
      const a = bars.slice(i-2,i), b = bars.slice(i+1,i+3);
      const top = bars[i].h >= high(a) && bars[i].h > high(b);
      const bottom = bars[i].l <= low(a) && bars[i].l < low(b);
      if (top === bottom) continue;
      const p = {i, top, y:top ? bars[i].h : bars[i].l};
      const last = points.at(-1);
      if (last?.top !== top) points.push(p);
      else if (top ? p.y >= last.y : p.y <= last.y) points[points.length-1] = p;
    }
    return points;
  }
  function reversal(bars, pivots, end, unit) {
    for (const count of [5,3]) {
      if (pivots.length < count) continue;
      const p = pivots.slice(-count), a = p[0], z = p.at(-1);
      const sign = a.top ? -1 : 1;
      const span = z.i-a.i, prior = bars.slice(Math.max(0,a.i-12),a.i);
      if (span < (count === 5 ? 12 : 7) || end-z.i > 10 || prior.length < 5 ||
          (prior[0].c-a.y)*sign < 2.4*unit || Math.abs(a.y-z.y) > unit) continue;
      const neck = count === 5 ? through(p[1],p[3]) : level(p[1].y);
      if (count === 5 && (Math.min(sign*(a.y-p[2].y), sign*(z.y-p[2].y)) < unit ||
        Math.abs(p[1].y-p[3].y) > 1.5*unit || Math.abs((p[2].i-a.i)/span-.5) > .24)) continue;
      if (Math.min(sign*(neck(a.i)-a.y),sign*(neck(z.i)-z.y)) < 1.8*unit) continue;
      const base = level((a.y+z.y)/2);
      if (bars.slice(z.i,end).some((b,i) => sign*(b.c-neck(z.i+i)) > 0 || sign*(base()-b.c)>unit)) continue;
      return {id:(count===5 ? 12 : 10)+(a.top?1:0), start:a.i, up:a.top?base:neck, down:a.top?neck:base,
        labels:p.map((pt,i)=>({...pt,label:(count===5 ? ['左肩','','頭','','右肩'] : a.top ? ['左頂','','右頂'] : ['左底','','右底'])[i]})).filter(pt=>pt.label)};
    }
  }
  function fit(points) {
    const x = points.reduce((s,p)=>s+p.i,0)/points.length;
    const y = points.reduce((s,p)=>s+p.y,0)/points.length;
    return level(y,x,points.reduce((s,p)=>s+(p.i-x)*(p.y-y),0)/points.reduce((s,p)=>s+(p.i-x)**2,0));
  }
  function channel(bars, pivots, start, end, unit) {
    const length = end-start, highs = pivots.filter(p=>p.top), lows = pivots.filter(p=>!p.top);
    const usable = ps => ps.length >= 2 && ps.at(-1).i-ps[0].i >= length*.28;
    if (!usable(highs) || !usable(lows)) return;
    const up = fit(highs), down = fit(lows);
    const initial = up(start)-down(start), width = up(end)-down(end);
    const u = (up(end)-up(start))/unit, d = (down(end)-down(start))/unit;
    const inside = bars.slice(start,end);
    if (initial < 1.6*unit || width < .48*unit || width > 1.32*initial ||
        pivots.some(p=>Math.abs(p.y-(p.top?up:down)(p.i)) > unit*.8) ||
        inside.some((b,i)=>b.c>up(start+i)+unit*.35 || b.c<down(start+i)-unit*.35)) return;
    const tight = width < initial*.77;
    const flatU = Math.abs(u)<.8, flatD = Math.abs(d)<.8;
    const pole = start >= 8 && length <= 24 ? (bars[start].c-bars[start-8].c)/unit : 0;
    const impulse = Math.abs(pole) >= Math.max(3.5,initial/unit*1.15);
    const triangular = tight && u <= -.8 && d >= .8;
    let id;
    if (impulse && triangular) id = pole>0 ? 14 : 15;
    else if (impulse && Math.abs(d-u)<.85 && Math.max(u*Math.sign(pole),d*Math.sign(pole)) <= .35 &&
      Math.max(Math.abs(u),Math.abs(d)) < Math.abs(pole)*.65) id = pole>0 ? 6 : 7;
    else if (triangular) id = 3;
    else if (tight && flatU && d>=.8) id = 1;
    else if (tight && flatD && u<=-.8) id = 2;
    else if (tight && d>u && u>=.8) id = 8;
    else if (tight && d>u && d<=-.8) id = 9;
    else if (flatU && flatD) id = 4;
    if (id) return {id,start,up,down,pole:[6,7,14,15].includes(id) ? start-8 : null};
  }
  function detect(bars, end) {
    if (end < 20) return null;
    const last = bars.slice(end-20,end);
    const unit = last.reduce((sum,b,i)=> {
      const prev = bars[end-21+i]?.c ?? b.o;
      return sum + Math.max(b.h,prev)-Math.min(b.l,prev);
    },0)/20;
    if (!unit || high(last) === low(last)) return null;
    const points = swings(bars,Math.max(0,end-55),end);
    const candidates = [];
    for (const n of [36,24,16,50]) {
      if (n> end) continue;
      const lines = channel(bars,points.filter(p=>p.i>=end-n+2),end-n,end,unit);
      if (lines) candidates.push(lines);
    }
    const rev = reversal(bars,points,end,unit);
    if (rev?.id>=12) candidates.unshift(rev);
    else if (rev) {
      const boxIndex = candidates.findIndex(c=>c.id===4);
      candidates.splice(boxIndex<0?candidates.length:boxIndex,0,rev);
    }
    const range = {id:0,start:end-20,up:level(high(last)),down:level(low(last))};
    // A standalone descending resistance or ascending support needs three touches.
    for (const top of [true,false]) {
      const pts = points.filter(p=>p.top===top).slice(-3);
      if (pts.length<3) continue;
      const line = fit(pts), start=pts[0].i, sign=top?1:-1;
      if ((line(start)-line(end))*sign < unit || pts.some(p=>Math.abs(line(p.i)-p.y)>unit*.6) ||
          bars.slice(start,end).some((b,i)=>sign*(b.c-line(start+i))>unit*.25)) continue;
      const trend = {...range,id:16,start,[top?'up':'down']:line,side:sign};
      if (trend.up(end)>trend.down(end)+unit*.6) candidates.push(trend);
    }
    for (const candidate of [...candidates,range]) {
      const {id,up,down,side} = candidate;
      const c = bars[end].c, previous=bars[end-1].c;
      const direction = c>up(end) && previous<=up(end-1) ? 1 : c<down(end) && previous>=down(end-1) ? -1 : 0;
      if ((side && direction!==side) || (!direction && (c>up(end)||c<down(end)))) continue;
      if (([10,12].includes(id) && direction<0) || ([11,13].includes(id) && direction>0)) continue;
      return {...candidate,id:id===4 && direction<0?5:id,end,direction,
        name:id===0?'近 20 日區間':id===4 && !direction?'箱型整理':names[id===4 && direction<0 ? 5 : id]};
    }
    return null;
  }
  function analyze(bars) {
    const current = detect(bars,bars.length-1);
    let recent;
    for (let end=bars.length-1;end>=Math.max(20,bars.length-5);end--) {
      const hit = end===bars.length-1 ? current : detect(bars,end);
      if (!hit?.direction || !hit.id) continue;
      const boundary = (hit.direction>0?hit.up:hit.down)(end);
      return {...hit,failed:bars.slice(end+1).some(b=>(b.c-boundary)*hit.direction<=0)};
    }
    return current;
  }
  return {names, normalize, swings, channel, reversal, detect, analyze};
}
if (typeof module !== 'undefined') module.exports = pricePatterns;
