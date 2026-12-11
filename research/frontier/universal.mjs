import {fixture,audit,compare} from './bench.mjs';
import {solve} from './frontier.mjs';
import {compatibilityGraph} from '../../pass/compatibility.mjs';
import assert from 'node:assert/strict';
function compatiblePairs(x,p){
 const index=new Map(x.guests.map((g,i)=>[g.id,i])),graph=compatibilityGraph(x.guests,g=>g.consent);
 const keys=new Set;
 for(const [r,gs] of p.schedule.entries())for(const g of gs)for(const a of g)for(const b of g)if(a<b&&graph.compare(index.get(a),index.get(b)).score>0)keys.add(r+'|'+a+'|'+b);
 return keys;
}
for(const seed of [41011,41023,41039])for(const n of [20,53,100,200])for(const k of ['mixed','similar','diverse','scarce','conflict','private','churn']){
 const x=fixture(n,k,seed),out={};
 let baseline,original;
 for(const mode of ['base','guarded','universal']){
  const start=performance.now(),p=solve({...x,mode}),ms=performance.now()-start;
  const a=audit(x,p),e=compatiblePairs(x,p);
  if(mode==='base'){baseline=a;original=e}else compare(baseline,a);
  const lost=[...original].filter(t=>!e.has(t));
  if(mode==='universal')assert.equal(lost.length,0);
  out[mode]={...a.out,ms,lost:lost.length,example:lost[0]};
 }
 console.log(JSON.stringify({seed,n,k,out}));
}
