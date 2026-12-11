import {solve} from './frontier.mjs';
import {compatibilityGraph} from '../../pass/compatibility.mjs';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const edge=(a,b)=>[a,b].sort().join('|');
const pairs=g=>g.flatMap((a,i)=>g.slice(0,i).map(b=>[a,b]));
const groupEdges=r=>new Set(r.flatMap(pairs).map(([a,b])=>edge(a,b)));
const kinds=['mixed','similar','diverse','scarce','conflict','private','churn'];
export function fixture(n,kind,seed){
 let s=seed;const rand=m=>Math.floor(((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)*m);
 const tags=['music','singing','finance','coding','design','illustration','food','sports','movies','chess','travel','writing'];
 const guests=Array.from({length:n},(_,i)=>({
  id:'p'+i,reference:'r'+Math.floor(i/2),goal:'g'+(i%3),participation:'a'+rand(2),
  consent:kind!=='private'&&rand(10)>0,
  interests:kind==='similar'?['music']:kind==='diverse'?['only'+i]:kind==='scarce'?[i%9===0?'music':'only'+i]:kind==='conflict'?['tag'+(i%4)]:[tags[rand(tags.length)],tags[rand(tags.length)]]
 }));
 const blocks=[];for(let j=0;j<Math.floor(n/6);j++){let a=rand(n),b=rand(n);if(a!==b)blocks.push(['p'+a,'p'+b])}
 const x={guests,blocks,size:n===53?6:5,width:5,rounds:4};
 if(kind==='churn'){
  let before=solve({...x,mode:n>200?'sparse':'base'});
  const gone=new Set(guests.filter((_,i)=>i%10===0).map(g=>g.id));
  x.locked=before.rows.map(g=>g.map(a=>gone.has(a)?null:a));
  x.guests=guests.map((g,i)=>gone.has(g.id)?{...g,id:'new'+i}:i%5===1?{...g,interests:['reading']}:g);
  x.blocks=blocks.filter(p=>p.every(a=>!gone.has(a)));
  x.history=before.schedule.slice(0,1);x.rounds=3;x.draft=before.schedule.slice(1);
 }
 return x;
}
// Independent reconstruction from emitted seat IDs, schedules and active roster.
export function audit(x,p){
 const {rows,schedule,metrics:m}=p,ids=x.guests.map(g=>g.id),index=new Map(ids.map((a,i)=>[a,i]));
 const blocked=new Set(x.blocks.map(([a,b])=>edge(a,b))),partners=new Map(ids.map(a=>[a,new Set]));
 const graph=compatibilityGraph(x.guests,g=>g.consent),hit=new Set,adj=new Set;
 const peer=(a,b)=>graph.compare(index.get(a),index.get(b)).score;
 const eligible=x.guests.filter(g=>g.consent&&g.interests.length).length;
 const rowSet=new Set;let seatValue=0;
 const check=(r,seat=false)=>{
  const all=r.flat().filter(a=>a!==null);assert.equal(all.length,ids.length);assert.equal(new Set(all).size,ids.length);
  assert(all.every(a=>index.has(a)));assert.equal(r.length,Math.ceil(ids.length/(seat?x.width:x.size)));
  for(const g of r){
   if(seat)assert.equal(g.length,x.width);else assert(g.length<=x.size&&g.length>=Math.floor(ids.length/r.length)&&!g.includes(null));
   for(const [a,b] of pairs(g.filter(Boolean)))assert(!blocked.has(edge(a,b)));
  }
 };
 check(rows,true);assert.equal(schedule.length,x.rounds);
 rows.forEach((g,i)=>g.forEach((a,j)=>{
  if(x.locked?.[i][j])assert.equal(a,x.locked[i][j]);
  const b=g[j+1];if(!a||!b)return;adj.add(edge(a,b));
  const w=peer(a,b);if(w){rowSet.add(a);rowSet.add(b);seatValue+=Math.max(1,Math.round(10000*w*(x.guests[index.get(a)].reference===x.guests[index.get(b)].reference?.15:1)))}
 }));
 let slots=0,overlap=0,quality=0,retained=0,old=0,dropout=0,roundHits=new Set;
 function encounter(a,b){if(index.has(a)&&index.has(b)){partners.get(a).add(b);partners.get(b).add(a);slots++}}
 for(const r of x.history||[])for(const g of r)for(const p of pairs(g))encounter(...p);
 for(const [i,r] of schedule.entries()){
  check(r);const prior=groupEdges(x.draft?.[i]||[]);old+=prior.size;
  for(const g of r){
   const degree=new Map(g.map(a=>[a,0]));
   for(const [a,b] of pairs(g)){
    encounter(a,b);const k=edge(a,b),w=peer(a,b);quality+=w;overlap+=+adj.has(k);retained+=+prior.has(k);
    if(w)for(const v of [a,b]){hit.add(v);roundHits.add(i+':'+v);degree.set(v,degree.get(v)+1)}
   }
   // Expected covered guests under independent 80% attendance.
   for(const d of degree.values())dropout+=.8*(1-.2**d);
  }
 }
 const degrees=Array.from(partners.values(),s=>s.size),unique=degrees.reduce((a,b)=>a+b,0)/2;
 assert.equal(roundHits.size,m.anchors);assert.equal(rowSet.size,m.seatAnchors);assert.equal(seatValue,m.seatValue);
 assert.equal(slots-unique,m.repeats);assert.equal(m.overlap,overlap);assert(Math.abs(m.affinity-quality)<1e-6);assert.equal(m.retained,retained);
 return {out:{...m,eligible,covered:hit.size,unique,min:Math.min(...degrees),max:Math.max(...degrees),disruption:old-retained,expected80:dropout,violations:0},rowSet,roundHits,degrees};
}
export function compare(a,b){
 for(const k of ['rowSet','roundHits'])for(const v of a[k])assert(b[k].has(v));
 assert(a.degrees.every((d,i)=>b.degrees[i]>=d));
 for(const k of ['affinity','raw','seatValue','robust','retained'])assert(b.out[k]>=a.out[k]-1e-7,k);
 assert(b.out.overlap<=a.out.overlap);
}
function run(n,k,seed){
 const x=fixture(n,k,seed),a={},out=[];
 for(const mode of n<=200?['base','repair','joint','sparse','scale']:['sparse','scale']){
  const start=performance.now();let p;
  try{p=solve({...x,mode})}catch(e){out.push({mode,error:e.message});continue}
  const ms=performance.now()-start;
  a[mode]=audit(x,p);
  out.push({mode,ms:+ms.toFixed(3),accepted:p.accepted,...a[mode].out});
 }
 for(const [u,v] of [['base','repair'],['base','joint'],['sparse','scale']])if(a[u]&&a[v])compare(a[u],a[v]);
 return {n,k,seed,peakKiB:process.resourceUsage().maxRSS,out};
}
if(process.argv[2]==='one')console.log(JSON.stringify(run(+process.argv[3],process.argv[4],+process.argv[5])));
if(process.argv[2]==='suite'){
 for(const seed of [37,197,509,881])for(const n of [20,53,100,200,500,1000,10000])for(const kind of n===10000?['mixed','churn','diverse']:kinds){
  const r=spawnSync(process.execPath,[import.meta.filename,'one',n,kind,seed],{encoding:'utf8',timeout:90000});
  if(r.status!==0)throw Error(n+' '+seed+' '+kind+' '+r.stderr+' '+r.error);
  process.stdout.write(r.stdout);
 }
}
