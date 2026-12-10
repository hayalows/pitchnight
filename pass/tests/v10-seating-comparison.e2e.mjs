import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {optimizeSeats} from '../seating-engine.mjs';

// Pinned released candidate; use the same topic graph and inputs for both solvers.
const baselineRevision='326f2e65320f7128ea2767a4490224c3a5417b63';
const baselineSource=execFileSync('git',['show',`${baselineRevision}:pass/seating-engine.mjs`],{encoding:'utf8'});
const graphUrl=new URL('../compatibility.mjs',import.meta.url).href;
const source=baselineSource.replace("'./compatibility.mjs'",JSON.stringify(graphUrl));
assert.notEqual(source,baselineSource,'Baseline import was not rewritten');
const {optimizeSeats:baseline}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

const topics=['music','design','sports','technology','business','finance','travel','movies','books','food','fashion','photography'];
const cases=[];
for(const n of [20,50,80,120,200])for(const seed of [7,42,81])for(const mode of ['mixed','private']){
 const width=Math.min(10,Math.max(4,Math.ceil(n/20))),rows=Math.ceil(n/width);
 const people=Array.from({length:n},(_,i)=>({id:'G'+i,reference:'R'+i,consent:mode==='mixed'&&(i+seed)%5!==0,interests:[topics[(Math.floor(i/4)+seed)%12]]}));
 const blocks=Array.from({length:Math.floor(n/10)},(_,i)=>['G'+(i*5),'G'+(i*5+1)]);
 const args=[people,blocks,rows,width,null,seed];
 // Warm both implementations, then alternate call order to reduce JIT/order bias.
 baseline(...args);optimizeSeats(...args);
 const oldTimes=[],newTimes=[];let old,next;
 for(let repeat=0;repeat<3;repeat++)for(const [fn,times,label] of (repeat%2?[[optimizeSeats,newTimes,'new'],[baseline,oldTimes,'old']]:[[baseline,oldTimes,'old'],[optimizeSeats,newTimes,'new']])){
  const start=performance.now(),result=fn(...args);times.push(performance.now()-start);
  if(label==='old')old=result;else next=result;
 }
 const median=xs=>xs.sort((a,b)=>a-b)[1],oldMs=median(oldTimes),newMs=median(newTimes);
 for(const plan of [old,next]){
  assert.equal(plan.ok,true,plan.error);
  assert.equal(plan.slots.filter(Boolean).length,n);
  assert.equal(new Set(plan.slots.filter(Boolean)).size,n);
  for(const [a,b] of blocks)assert.notEqual(Math.floor(plan.slots.indexOf(a)/width),Math.floor(plan.slots.indexOf(b)/width));
 }
 assert.ok(next.metrics.anchors>=old.metrics.anchors,`Coverage regression: ${n}, ${seed}, ${mode}`);
 if(mode==='private'){
  assert.equal(next.metrics.anchors,0);
  const changed=people.map(p=>({...p,interests:['unshared private data']}));
  assert.deepEqual(optimizeSeats(changed,blocks,rows,width,null,seed).slots,next.slots);
 }
 cases.push({n,seed,mode,oldAnchors:old.metrics.anchors,newAnchors:next.metrics.anchors,oldMs:+oldMs.toFixed(2),newMs:+newMs.toFixed(2)});
}
const summary={cases:cases.length,improved:cases.filter(x=>x.newAnchors>x.oldAnchors).length,regressed:cases.filter(x=>x.newAnchors<x.oldAnchors).length,mixedAnchorsBefore:cases.filter(x=>x.mode==='mixed').reduce((s,x)=>s+x.oldAnchors,0),mixedAnchorsAfter:cases.filter(x=>x.mode==='mixed').reduce((s,x)=>s+x.newAnchors,0),oldMedianMsSum:+cases.reduce((s,x)=>s+x.oldMs,0).toFixed(2),newMedianMsSum:+cases.reduce((s,x)=>s+x.newMs,0).toFixed(2)};
console.log(JSON.stringify({utc:new Date().toISOString(),node:process.version,baselineRevision,synthetic:true,summary,cases},null,2));
