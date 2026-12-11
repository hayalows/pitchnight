import {fixture,audit,compare} from './bench.mjs';
import {solve} from './frontier.mjs';
import {compatibilityGraph} from '../../pass/compatibility.mjs';
import assert from 'node:assert/strict';
function profile(x,p){
 const graph=compatibilityGraph(x.guests,g=>g.consent);
 const idx=new Map(x.guests.map((g,i)=>[g.id,i]));
 const cap=Array(x.size-1).fill(0),probs=[.25,.5,.75,.8,.95],expected=probs.map(()=>0);
 let varying=0;
 for(const r of p.schedule)for(const g of r)for(const a of g){
  const peers=g.filter(b=>a!==b&&graph.compare(idx.get(a),idx.get(b)).score>0);
  const pr=id=>idx.get(id)%2?.95:.25;
  varying+=pr(a)*(1-peers.reduce((s,b)=>s*(1-pr(b)),1));
  for(let i=0;i<cap.length;i++)cap[i]+=Math.min(i+1,peers.length);
  probs.forEach((q,i)=>expected[i]+=q*(1-(1-q)**peers.length));
 }
 return {cap,expected,varying};
}
for(const seed of [197,509,881,20261,20267,20279]){
 const fresh=seed>10000;
 for(const n of fresh?[24,55,96,199]:[20,53,100,200])for(const k of ['mixed','similar','diverse','scarce','conflict','private','churn']){
  const x=fixture(n,k,seed);
  if(fresh&&k!=='churn'){
   x.width=({24:6,55:5,96:8,199:5})[n];x.size=({24:4,55:6,96:6,199:5})[n];
  }
  const out={},a={};
  for(const mode of (k==='churn'?['base','joint','guarded','stable']:['base','joint','guarded'])){
   const t=performance.now();const p=solve({...x,mode});const ms=performance.now()-t;
   a[mode]=audit(x,p);out[mode]={restored:p.restored,...a[mode].out,...profile(x,p),ms};
  }
  compare(a.base,a.guarded);
  assert(out.base.cap.every((v,i)=>out.guarded.cap[i]>=v));
  assert(out.base.expected.every((v,i)=>out.guarded.expected[i]>=v-1e-7));
  console.log(JSON.stringify({seed,n,k,fresh,out}));
 }
}
