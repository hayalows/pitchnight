import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {posix} from 'node:path';
import {interestPlan} from '../intelligence-v095.mjs';
import {optimizeSeats,seatNeighborPairs} from '../seating-engine.mjs';

const baselineRevision='c9dfa54ec876ebe7c858fd4f355eaaad623d5834';
const modules=new Map();
function pinned(path){
 if(modules.has(path))return modules.get(path);
 let source=execFileSync('git',['show',baselineRevision+':'+path],{encoding:'utf8'});
 source=source.replace(/(from )['"](\.{1,2}\/[^'"]+)['"]/g,(_,prefix,relative)=>prefix+JSON.stringify(pinned(posix.normalize(posix.join(posix.dirname(path),relative)))));
 const uri='data:text/javascript;base64,'+Buffer.from(source).toString('base64');modules.set(path,uri);return uri
}
const {interestPlan:baseline}=await import(pinned('pass/intelligence-v095.mjs'));
const topics=['music','design','sports','technology','finance','business','food','books','travel','movies','fashion','photography'];
const cases=[];
for(const n of [20,40,50,80,120,200]){
 const guests=Array.from({length:n},(_,i)=>({id:'G'+i,optIn:(i+42)%4!==0,interests:[topics[(i+Math.floor(i/4)+42)%topics.length]],goal:'meet',participation:'conversation'}));
 const people=guests.map(g=>({...g,consent:g.optIn,reference:g.id}));
 const blocks=Array.from({length:Math.floor(n/8)},(_,i)=>['G'+i*4,'G'+(i*4+1)]);
 const perRow=Math.min(10,Math.max(4,Math.ceil(n/20))),rows=Math.ceil(n/perRow),seats=optimizeSeats(people,blocks,rows,perRow,null,42);
 assert.equal(seats.ok,true,seats.error);
 const seatPairs=seatNeighborPairs({slots:seats.slots,perRow,published:true},guests);
 const args=[guests,blocks,5,4,42,[],[],seatPairs];
 baseline(...args);interestPlan(...args);
 const oldTimes=[],newTimes=[];let old,next;
 for(let repeat=0;repeat<3;repeat++)for(const [fn,times,label] of (repeat%2?[[interestPlan,newTimes,'new'],[baseline,oldTimes,'old']]:[[baseline,oldTimes,'old'],[interestPlan,newTimes,'new']])){
  const start=performance.now(),result=fn(...args);times.push(performance.now()-start);
  if(label==='old')old=result;else next=result;
 }
 assert.equal(old.ok,true,old.error);assert.equal(next.ok,true,next.error);
 assert.deepEqual(next.schedule,old.schedule,`Schedule changed for ${n} guests`);
 assert.deepEqual(next.metrics,old.metrics,`Metrics changed for ${n} guests`);
 const median=x=>x.sort((a,b)=>a-b)[1];
 cases.push({n,seatPairs:seatPairs.length,seatingBaseline:next.metrics.seatingBaseline,seatingAfter:next.metrics.seatedNeighborRepeats,oldMs:+median(oldTimes).toFixed(2),newMs:+median(newTimes).toFixed(2)});
}
const summary={cases:cases.length,oldMedianMsSum:+cases.reduce((s,x)=>s+x.oldMs,0).toFixed(2),newMedianMsSum:+cases.reduce((s,x)=>s+x.newMs,0).toFixed(2)};
console.log(JSON.stringify({utc:new Date().toISOString(),node:process.version,baselineRevision,synthetic:true,summary,cases},null,2));
