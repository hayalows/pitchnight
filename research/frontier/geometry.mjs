// Saturated rotation challenge and planted disconnected graph.
import {solve} from './frontier.mjs';
import {audit,fixture} from './bench.mjs';
import assert from 'node:assert/strict';
for(const q of [4,5,7,8,9,11,0])for(const seed of [1733,3149,6173])for(const kind of q?['none','mixed','path']:['forced']){
 const n=q*q||40,x={...fixture(n,'mixed',seed),size:q||5,width:q||5,rounds:q?(kind==='none'?q+1:q):3};
 if(kind!=='mixed')x.blocks=[];
 if(kind==='path')for(let i=1;i<q;i++)x.blocks.push(['p'+(i-1),'p'+i]);
 if(!q)for(let i=0;i<n;i++)for(let j=0;j<i;j++)if(i%8!==j%8)x.blocks.push(['p'+i,'p'+j]);
 const out={};
 for(const mode of ['base','guarded','geometry']){
  let p;const start=performance.now();
  try{p=solve({...x,mode})}catch(e){out[mode]={error:e.message};continue}
  const ms=performance.now()-start;
  const a=audit(x,p);
  out[mode]={...a.out,ms,construction:p.construction};
 }
 console.log(JSON.stringify({q,n,kind,seed,out}));
 if(kind!=='mixed'){
  assert(out.geometry.construction);
  assert.equal(out.geometry.repeats,q?0:160);
 }
}
