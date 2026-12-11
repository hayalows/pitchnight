// Replay the linked-stress fixtures directly on each module revision.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'../../pass');
const {optimizeSeats,seatNeighborPairs}=await import(pathToFileURL(dir+'/seating-engine.mjs'));
const {interestPlan}=await import(pathToFileURL(dir+'/intelligence-v095.mjs'));
const topics=['music','design','sports','technology','finance','business','food','books','travel','movies','fashion','photography'];
let before=0,after=0;
for(const n of [20,40,50,80,120,200]){
 const guests=Array.from({length:n},(_,i)=>{const consent=n!==20&&n!==80&&(i+42)%4!==0;return {id:'G'+i,reference:'R'+i,consent,optIn:consent,interests:[topics[(i+Math.floor(i/4)+42)%topics.length]],goal:'meet',participation:'conversation'}});
 const blocks=Array.from({length:Math.floor(n/8)},(_,i)=>['G'+(i*4),'G'+(i*4+1)]);
 const perRow=Math.min(10,Math.max(4,Math.ceil(n/20)));
 const seat=optimizeSeats(guests,blocks,Math.ceil(n/perRow),perRow,null,42);
 const a=seatNeighborPairs({...seat,published:true,perRow},guests);
 const p=interestPlan(guests,blocks,5,4,42,[],[],a,true);
 before+=p.metrics.seatingBaseline;after+=p.metrics.seatedNeighborRepeats;
}
console.log({before,after})
