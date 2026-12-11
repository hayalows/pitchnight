import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
function invoke(data,ok=true){
 const p=spawnSync(process.execPath,['cli.mjs'],{input:JSON.stringify(data),encoding:'utf8'});
 assert.equal(p.status,ok?0:1,p.stderr);
 let out=JSON.parse(p.stdout);assert.equal(out.ok,ok);return out;
}
const guests=Array.from({length:20},(_,i)=>({id:'g'+i,consent:i%4!==0,interests:[i%2?'design':'music']}));
const x={guests,blocks:[['g1','g0']],size:4,rounds:3,width:5};
for(const mode of ['base','repair','joint','sparse','scale']){
 let a=invoke({...x,mode});
 const b=invoke({...x,mode,guests:guests.map(g=>g.consent?g:{...g,interests:['changed'],goal:'hidden'})});
 assert.deepEqual(a,b);
 for(const r of [a.rows,...a.schedule]){
  assert.deepEqual(r.flat().filter(Boolean).sort(),guests.map(g=>g.id).sort());
  for(const g of r)assert(!(g.includes('g0')&&g.includes('g1')));
 }
}
for(const change of [{guests:[guests[0],guests[0]]},{blocks:[['bad','g1']]},{rounds:13},{width:0},{size:1},{guests:[{id:'a|b'},guests[2]]},{guests:[{...guests[0],revoked:true},guests[1]]},{guests:guests.slice(0,2),blocks:[['g0','g1']]},{locked:[['g1','g0']]},{history:[[['g0','g0']]]}])invoke({...x,...change},false);
const a=invoke(x),b=invoke({...x,locked:a.rows,history:a.schedule.slice(0,1),draft:a.schedule.slice(1),rounds:2});
assert.deepEqual(a.rows,b.rows);
const z=invoke({...x,guests:guests.map(g=>({...g,consent:false}))});
assert.equal(z.metrics.anchors,0);assert.equal(z.metrics.seatAnchors,0);
const large=invoke({...x,guests:Array.from({length:500},(_,i)=>({id:'g'+i,consent:false})),mode:'scale',blocks:[]});
assert.equal(large.metrics.repeats,0);
console.log('CLI scenarios passed');
