import {certificate} from './design.mjs';
import {solve} from './frontier.mjs';
import {audit,fixture} from './bench.mjs';
import assert from 'node:assert/strict';
function paths(sizes){
 const pairs=[];let i=0;
 for(const size of sizes){
  for(let j=1;j<size;j++)pairs.push(['p'+(i+j-1),'p'+(i+j)]);
  i+=size;
 }
 return pairs;
}
for(const [q,sizes,expected] of [[7,[2,2,2,2,3,3,6,6,6,6,6],true],[4,[3,3,3,3,2],false],[8,[9],false],[9,[9,8,7],true]]){
 const x={...fixture(q*q,'mixed',8),size:q,width:q,rounds:q,blocks:paths(sizes)};
 const result=certificate(x.guests.map(g=>g.id),q,x.blocks);
 assert.equal(result.possible,expected);
 if(expected){
  const p=solve({...x,mode:'orbit'});assert.equal(p.construction,'field-'+q);
  assert.equal(audit(x,p).out.repeats,0);
 }
 console.log(JSON.stringify({q,sizes,possible:result.possible,states:result.states}));
}
// Independent 4x4 enumeration. Compare packing to every unlabelled balanced partition.
const ids=Array.from({length:16},(_,i)=>'p'+i);
function exhaustive(blocks){
 const labels=new Int8Array(16).fill(-1),used=[0,0,0,0];
 function visit(i,top){
  if(i===16)return true;
  for(let k=0;k<=Math.min(3,top);k++){
   if(used[k]===4||blocks.some(([a,b])=>b===ids[i]&&labels[ids.indexOf(a)]!==k))continue;
   labels[i]=k;used[k]++;
   if(visit(i+1,Math.max(top,k+1)))return true;
   used[k]--;labels[i]=-1;
  }
  return false;
 }
 return visit(0,0);
}
let count=0;
function check(n,s=[]){
 if(n===0){
  const b=paths(s);
  assert.equal(certificate(ids,4,b).possible,exhaustive(b));count++;return;
 }
 for(let j=Math.min(s.at(-1)??16,n);j>=1;j--)check(n-j,[...s,j]);
}
check(16);console.log({partitions:count});
