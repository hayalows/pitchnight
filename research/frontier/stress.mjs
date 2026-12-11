// Separate-process timing and intentional boundary probes. Uses no remote services.
import {spawnSync} from 'node:child_process';
import {fixture,audit,compare} from './bench.mjs';
import {solve} from './frontier.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hash=p=>createHash('sha256').update(JSON.stringify([p.rows,p.schedule])).digest('hex');
const modes=['base','guarded','scale'];
if(process.argv[2]){
 const n=+process.argv[2],mode=process.argv[3],x=fixture(n,'mixed',509);
 // maxRSS sampled before independent audit. Includes runtime, input and startup.
 const start=performance.now(),p=solve({...x,mode}),ms=performance.now()-start;
 const rss=process.resourceUsage().maxRSS;
 audit(x,p);
 console.log(JSON.stringify({n,mode,ms,rss,hash:hash(p)}));
}else{
 for(const n of [20,100,200,1000,10000]){
  const list=n<=200?modes:['sparse','scale'];
  for(let t=0;t<(n<=200?5:2);t++)for(const mode of (t%2?list.slice().reverse():list)){
   let p=spawnSync(process.execPath,[import.meta.filename,n,mode],{encoding:'utf8'});
   assert.equal(p.status,0,p.stderr);process.stdout.write(p.stdout);
  }
 }
 for(const [n,width,size,rounds] of [[21,7,2,12],[25,5,5,6],[64,8,8,8],[200,10,5,12],[192,12,12,12],[40,5,5,3]]){
  const x={...fixture(n,'mixed',1733),width,size,rounds};
  if(n===25)x.blocks=[];
  if(n===40){
   // Eight planted feasible tables, with every cross-table edge blocked.
   x.blocks=[];
   for(let i=0;i<n;i++)for(let j=0;j<i;j++)if(i%8!==j%8)x.blocks.push(['p'+i,'p'+j]);
  }
  const out={};let base;
  for(const mode of modes){
   const t=performance.now();let p;
   try{p=solve({...x,mode})}catch(e){out[mode]={error:e.message};continue}
   const ms=performance.now()-t;
   const a=audit(x,p);
   if(mode==='base')base=a;
   if(mode==='guarded'&&base)compare(base,a);
   out[mode]={...a.out,ms};
  }
  console.log(JSON.stringify({n,width,size,rounds,out}));
 }
}
