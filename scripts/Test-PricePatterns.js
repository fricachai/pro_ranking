'use strict';
const assert = require('node:assert/strict');
const engine = require('../price-patterns')();
const candle = (c,i=0) => ({o:c,h:c+.45,l:c-.45,c,v:1000,date:String(i)});
function wave(keys) {
  const out=[];
  for (let j=1;j<keys.length;j++) {
    const [a,x]=keys[j-1], [b,y]=keys[j];
    for (let i=a;i<b;i++) out.push(candle(x+(y-x)*(i-a)/(b-a),i));
  }
  return out;
}
const cases=[
  // Upper and lower movement, prior impulse, expected break direction.
  [1,0,3,0,1],[2,-3,0,0,-1],[3,-2,2,0,1],[4,0,0,0,1],[5,0,0,0,-1],
  [6,-2,-2,14,1],[7,2,2,-14,-1],[8,2,5,0,-1],[9,-5,-2,0,1],
  [14,-2,2,14,1],[15,-2,2,-14,-1]
];
function sample(u,d,pole,dir){
  const keys=[[0,100-pole],[8,100]];
  for (let j=0;j<6;j++){
    const i=2+j*4;
    keys.push([8+i,j%2 ? 97+d*i/24 : 103+u*i/24]);
  }
  keys.push([32,100+(u+d)/2]);
  return [...wave(keys),candle(100+dir*10,32)];
}
const series = cases.map(([id,...args])=>[id,sample(...args)]);
const invert=arr=>arr.map(({c},i)=>candle(200-c,i));
const w=[...wave([[0,115],[12,96],[18,104],[24,96],[29,102]]),candle(107)];
const hs=[...wave([[0,115],[12,96],[18,104],[24,90],[30,104],[36,96],[40,102]]),candle(107)];
const trend=[...wave([[0,101],[5,111],[11,94],[17,108],[21,93],[26,105.75],[31,86],[36,102]]),candle(107)];
series.push([10,w],[11,invert(w)],[12,hs],[13,invert(hs)],[16,trend]);
for (const [id,bars] of series) {
  const hit=engine.analyze(bars);
  assert.equal(hit?.id,id,'pattern '+id+' got '+hit?.name);
  const dir=bars.at(-1).c>100?1:-1;
  assert.equal(hit.direction,dir);
  assert.equal(hit.end,bars.length-1);
  assert.ok(hit.up(hit.end)>hit.down(hit.end));
  assert.ok(dir>0 ? bars.at(-1).c>hit.up(hit.end) : bars.at(-1).c<hit.down(hit.end));
}
const box=sample(0,0,0,1);
const wait=engine.analyze([...box.slice(0,-1),{...candle(100),h:115}]);
assert.equal(wait.direction,0,'wick alone cannot confirm a breakout');
assert.equal(engine.analyze([...box,candle(102)]).failed,true);
assert.equal(engine.analyze(box.slice(0,20)),null);
assert.equal(engine.analyze(Array(30).fill({o:1,h:1,l:1,c:1})),null);
const input={date:'2026-05-18',stock_id:'0050',open:10,max:12,min:9,close:11,Trading_Volume:100};
const now=Date.parse('2026-05-18T05:00:00Z');
assert.equal(engine.normalize([input],'0050',now).length,0);
assert.equal(engine.normalize([input,input,{...input,stock_id:'2330'},{...input,date:'2026-05-15',max:9}],'0050',now+7200000).length,1);
// Mirror the same structure to verify the other side of the trend break.
assert.equal(engine.analyze(invert(trend)).id,16);
assert.equal(engine.analyze(invert(trend)).direction,-1);
assert.equal(engine.analyze(sample(-2,2,0,-1)).direction,-1);
const first = engine.analyze(box);
const follow = engine.analyze([...box,candle(109)]);
assert.equal(follow.end,first.end);
assert.equal(follow.up(first.end),first.up(first.end));

console.log('PRICE_PATTERNS_PASS: 16 classifications, crossings, wick, failure, short/flat history and data boundaries');
