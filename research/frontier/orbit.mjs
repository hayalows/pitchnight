// Counterfactual control: identical pair sets, different partition into rounds.
import assert from 'node:assert/strict';
import {fixture,audit} from './bench.mjs';
import {solve} from './frontier.mjs';
const E=p=>p.schedule.flatMap(r=>r.flatMap(g=>g.flatMap((a,i)=>g.slice(0,i).map(b=>[a,b].sort().join('|'))))).sort();
for(const seed of [1733,3149,6173,71387,83791,91621])for(const q of [4,5,7,8,9,11])for(const kind of ['none','mixed','path']){
 const n=q*q,x={...fixture(n,'mixed',seed),size:q,width:q,rounds:kind==='none'?q+1:q};
 if(kind!=='mixed')x.blocks=[];
 if(kind==='path')for(let i=1;i<q;i++)x.blocks.push(['p'+(i-1),'p'+i]);
 const out={};let ref,hit;
 for(const mode of ['base','geometry','orbit']){
  const start=performance.now(),p=solve({...x,mode}),ms=performance.now()-start;
  const a=audit(x,p);
  const counts=Array(n).fill(0);
  for(const label of a.roundHits)counts[Number(label.split(':p')[1])]++;
  if(mode==='geometry'){ref=E(p);hit=counts}
  if(mode==='orbit'){
   assert.deepEqual(ref,E(p));assert.equal(a.out.repeats,0);
   assert(hit.every((v,i)=>counts[i]>=v));
   assert.equal(a.out.overlap,out.geometry.overlap);
  }
  out[mode]={...a.out,ms};
 }
 console.log(JSON.stringify({seed,q,kind,fresh:seed>10000,out}));
}
