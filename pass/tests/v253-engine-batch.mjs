// Paired engine simulation: same event inputs and independently measured outputs.
import fs from 'node:fs';import assert from 'node:assert/strict';import {planOago9} from '../oago-adapter.mjs';import {interestPlan} from '../intelligence-v095.mjs';
let seed=2532027;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296},pick=a=>a[Math.floor(rnd()*a.length)],pair=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const topics=['design','finance','business','technology','music','sports','food','travel','books','photography','movies','fashion'],skills=['graphic design','web development','digital marketing','accounting','public speaking','photography','video editing','data analysis','entrepreneurship','music production'];
function measure(p,people,blocks,size,rounds){
 if(!p.ok)return null;const ids=new Set(people.map(g=>g.id)),by=new Map(people.map(g=>[g.id,g])),banned=new Set(blocks.map(x=>pair(...x))),seen=new Set(),contacts=new Map(people.map(g=>[g.id,new Set()])),helped=new Set();let repeats=0,anchors=0,eligible=0,skill=0,singletons=0,skillEligible=0;
 assert.equal(p.schedule.length,rounds);
 for(const r of p.schedule){const flat=r.flat();assert.equal(flat.length,ids.size);assert.equal(new Set(flat).size,ids.size);assert(flat.every(id=>ids.has(id)));
  for(const g of r){assert(g.length<=size&&g.length>0);if(g.length===1)singletons++;for(const [i,a] of g.entries()){const A=by.get(a);if(A.optIn&&A.interests.length){eligible++;if(g.some(b=>b!==a&&by.get(b).optIn&&A.interests.some(t=>by.get(b).interests.includes(t))))anchors++}
   if(A.optIn&&A.helpConsent&&A.helpNeed){skillEligible++;if(g.some(b=>b!==a&&by.get(b).optIn&&by.get(b).helpConsent&&by.get(b).helpOffer===A.helpNeed)){skill++;helped.add(a)}}
   for(const b of g.slice(i+1)){const k=pair(a,b);assert(!banned.has(k),'blocked pair');if(seen.has(k))repeats++;seen.add(k);contacts.get(a).add(b);contacts.get(b).add(a)}}}}
 return {unique:seen.size,repeats,anchors,eligible,skill,skillEligible,helped:helped.size,min:Math.min(...[...contacts.values()].map(s=>s.size)),singletons};
}
const out=process.argv[2]||'engine-batch.json',count=Number(process.argv[3]||500),cases=[],failures=[];
for(let i=0;i<count;i++){
 const n=i%20===0?200:2+Math.floor(rnd()*119),size=Math.min(n,2+Math.floor(rnd()*7)),rounds=1+Math.floor(rnd()*5),mode=i%7;
 const people=Array.from({length:n},(_,j)=>{const optIn=mode!==0&&rnd()>(mode===1?.8:.2);return{id:'g'+j,optIn,interests:optIn?[...new Set(Array.from({length:mode===2?1:1+Math.floor(rnd()*4)},()=>mode===2?'design':pick(topics)))]:[],goal:'meet',participation:'conversation',helpConsent:optIn&&rnd()>.3,helpNeed:pick(skills),helpOffer:pick(skills)}});
 const blocks=[];for(let j=0;j<(mode===3?Math.floor(n/2):Math.floor(n/12));j++){let a=pick(people).id,b=pick(people).id;if(a!==b&&!blocks.some(p=>pair(...p)===pair(a,b)))blocks.push([a,b])}
 try{
 const t=performance.now(),a=planOago9(people,blocks,size,rounds,42),ams=performance.now()-t,t2=performance.now(),b=interestPlan(people,blocks,size,rounds,42,[],[],[],true),bms=performance.now()-t2;
 const A=measure(a,people,blocks,size,rounds),B=measure(b,people,blocks,size,rounds);
 if(i%10===0){const alt=people.map(g=>!g.optIn?{...g,interests:['finance'],helpConsent:true,helpNeed:'graphic design',helpOffer:'web development'}:g);assert.deepEqual(planOago9(alt,blocks,size,rounds,42),a,'nonconsenting data changed output')}
 cases.push({i,n,size,rounds,mode,A,B,ams,bms});
 }catch(e){failures.push({i,n,size,rounds,error:e.message})}
 if(i%25===24||i===count-1){fs.writeFileSync(out,JSON.stringify({count,cases,failures},null,2));console.log('Completed',i+1,'of',count,'failures',failures.length)}
}
// Explicit impossibility: full exclusions, not a reason to override the boundaries.
const pp=Array.from({length:6},(_,i)=>({id:'x'+i,optIn:false,interests:[]})),all=pp.flatMap((g,i)=>pp.slice(i+1).map(b=>[g.id,b.id]));assert.equal(planOago9(pp,all,3,3).ok,false);
const both=cases.filter(x=>x.A&&x.B),sum=(k,o)=>both.reduce((s,x)=>s+x[o][k],0),median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)],summary={count,cases:cases.length,failures:failures.length,guests:cases.reduce((s,x)=>s+x.n,0),oagoFeasible:cases.filter(x=>x.A).length,legacyFeasible:cases.filter(x=>x.B).length,paired:both.length,oago:{unique:sum('unique','A'),repeats:sum('repeats','A'),anchors:sum('anchors','A'),eligible:sum('eligible','A'),skill:sum('skill','A'),skillEligible:sum('skillEligible','A'),helped:sum('helped','A'),singletons:sum('singletons','A'),medianMs:median(both.map(x=>x.ams))},legacy:{unique:sum('unique','B'),repeats:sum('repeats','B'),anchors:sum('anchors','B'),eligible:sum('eligible','B'),skill:sum('skill','B'),skillEligible:sum('skillEligible','B'),helped:sum('helped','B'),singletons:sum('singletons','B'),medianMs:median(both.map(x=>x.bms))}};
fs.writeFileSync(out,JSON.stringify({summary,cases,failures},null,2));console.log('SUMMARY',JSON.stringify(summary));if(failures.length)process.exitCode=1;
