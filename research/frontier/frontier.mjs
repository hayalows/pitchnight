import {design} from './design.mjs';
// Isolated, offline planner. No writes, networking, publication or mutual-contact decisions.
import {compatibilityGraph} from '../../pass/compatibility.mjs';
import {optimizeSeats} from '../../pass/seating-engine.mjs';
import {interestPlan} from '../../pass/intelligence-v095.mjs';
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const check=(b,m)=>{if(!b)throw Error(m)};
const pairs=(g,f)=>{for(let i=0;i<g.length;i++)for(let j=0;j<i;j++)f(g[i],g[j])};
const int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const chunks=(n,k)=>Array.from({length:Math.ceil(n/k)},(_,i)=>Math.floor(n/Math.ceil(n/k))+(i<n%Math.ceil(n/k)?1:0));
const edges=(groups)=>{const e=new Set;for(const g of groups)pairs(g,(a,b)=>e.add(key(a,b)));return e};
const adjacent=rows=>rows.flatMap(g=>g.slice(1).flatMap((b,i)=>b&&g[i]?[[g[i],b]]:[]));
function context(x){
 const {guests,blocks=[],width,size,rounds,history=[],draft=[],locked}=x;
 const n=guests.length,valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(id);
 check(int(n,2,10000)&&int(width,2,12)&&int(size,2,12)&&int(rounds,1,12)&&Array.isArray(history)&&Array.isArray(draft)&&history.length+rounds<=12&&draft.length<=12,'dimensions');
 const people=guests.map(g=>{
  check(valid(g.id)&&!g.revoked&&!g.withdrawn&&g.active!==false,'inactive or invalid guest');
  const consent=g.consent===true,interests=consent?(g.interests??[]):[];
  check(Array.isArray(interests)&&interests.length<=12&&interests.every(t=>typeof t==='string'&&t.length<=40),'topics');
  check(!consent||[g.goal,g.participation].every(t=>t==null||typeof t==='string'&&t.length<=100),'preferences');
  check(g.reference==null||typeof g.reference==='string','reference');
  return {id:g.id,consent,optIn:consent,interests,reference:g.reference,goal:consent?g.goal:null,participation:consent?g.participation:null};
 });
 const ids=people.map(g=>g.id),index=new Map(ids.map((a,i)=>[a,i]));
 check(index.size===n,'duplicate');
 const ban=new Set;
 for(const p of blocks){check(Array.isArray(p)&&p.length===2&&p[0]!==p[1]&&p.every(a=>index.has(a)),'blocks');ban.add(key(...p))}
 const allowed=g=>{let ok=true;pairs(g,(a,b)=>{if(a&&b&&ban.has(key(a,b)))ok=false});return ok};
 for(const r of [...history,...draft]){
  check(Array.isArray(r)&&r.every(g=>Array.isArray(g)&&g.length<=12&&g.every(valid)),'past shape');
  check(new Set(r.flat()).size===r.flat().length,'past duplicate');
 }
 if(locked!=null){
  check(Array.isArray(locked)&&locked.length===Math.ceil(n/width)&&locked.every(g=>Array.isArray(g)&&g.length===width&&allowed(g)&&g.every(a=>a===null||index.has(a))),'locked row');
  let a=locked.flat().filter(Boolean);check(new Set(a).size===a.length,'duplicate lock');
 }
 const graph=compatibilityGraph(people,g=>g.consent),tags=people.map(g=>new Set(g.interests)),freq=new Map;
 for(const s of tags)for(const t of s)freq.set(t,(freq.get(t)||0)+1);
 const weight=t=>1+Math.log((n+1)/(freq.get(t)+1));
 const cache=new Map;
 function pair(a,b){
  const k=key(a,b);if(cache.has(k))return cache.get(k);
  const i=index.get(a),j=index.get(b),p=people[i],q=people[j];
  let common=0,total=0;
  for(const t of new Set([...tags[i],...tags[j]])){const v=weight(t);total+=v;if(tags[i].has(t)&&tags[j].has(t))common+=v}
  const sem=n<=200?graph.score(i,j):graph.compare(i,j).score;
  const raw=(total?common/total:0)+.15*Number(!!p.goal&&p.goal===q.goal)+.10*Number(!!p.participation&&p.participation===q.participation);
  const seat=sem?Math.max(1,Math.round(1e4*sem*(p.reference&&p.reference===q.reference?.15:1))):0;
  const v={sem,raw,seat,exact:common>0};
  if(cache.size<100000)cache.set(k,v);
  return v;
 }
 const prior=draft.map(edges),counts=new Map;
 function update(g,d){pairs(g,(a,b)=>{if(!index.has(a)||!index.has(b))return;const k=key(a,b),c=(counts.get(k)||0)+d;if(c)counts.set(k,c);else counts.delete(k)})}
 for(const r of history)for(const g of r)update(g,1);
 return {people,ids,n,index,allowed,pair,prior,counts,update,graph};
}
function verify(x,c,rows,schedule){
 const {width,size,rounds,locked}=x;
 function inspect(gs,sizes,seats){
  check(gs.length===sizes.length&&gs.every((g,i)=>g.length===sizes[i]&&c.allowed(g)),'unsafe or size');
  const a=gs.flat().filter(id=>!seats||id!==null);
  check(a.length===c.n&&new Set(a).size===c.n&&a.every(id=>c.index.has(id)),'membership');
 }
 inspect(rows,Array(Math.ceil(c.n/width)).fill(width),true);
 if(locked)locked.forEach((g,i)=>g.forEach((id,j)=>check(!id||id===rows[i][j],'moved lock')));
 check(schedule.length===rounds,'round count');
 for(const r of schedule)inspect(r,chunks(c.n,size),false);
}
// Retain every feasible old table membership before filling vacant positions.
function restoreDraft(x,c){
 if(x.draft?.length!==x.rounds)return null;
 const sizes=chunks(c.n,x.size),draft=[];
 for(const old of x.draft){
  const used=new Set;
  const r=sizes.map((limit,i)=>{
   const g=[];
   for(const a of old[i]||[])if(c.index.has(a)&&g.length<limit&&c.allowed([...g,a])){used.add(a);g.push(a)}
   return g;
  });
  const vacant=new Set(r.map((_,i)=>i).filter(i=>r[i].length<sizes[i]));
  for(const a of c.ids)if(!used.has(a)){
   let choice=-1,high=-1;
   for(const i of vacant)if(c.allowed([...r[i],a])){
    const score=r[i].reduce((s,b)=>s+c.pair(a,b).sem,0);
    if(score>high){high=score;choice=i}
   }
   if(choice<0)return null;
   r[choice].push(a);if(r[choice].length===sizes[choice])vacant.delete(choice);
  }
  draft.push(r);
 }
 return draft;
}
function initial(x,c,fast){
 const {width,size,rounds,blocks=[],history=[],draft=[],locked}=x;
 const {people,ids,n}=c;
 if(!fast){
  check(n<=200&&Math.ceil(n/width)*width<=200&&Math.ceil(n/width)<=50,'production unsupported');
  let s=optimizeSeats(people,blocks,Math.ceil(n/width),width,locked?{published:true,slots:locked.flat()}:null,42);
  check(s.ok,s.error);
  const rows=Array.from({length:s.slots.length/width},(_,i)=>s.slots.slice(i*width,(i+1)*width));
  if(x.mode==='geometry'||x.mode==='orbit'){
   const d=design(x,c,rows);
   if(d)return {rows,...d};
  }
  if(x.mode==='stable'){
   const restored=restoreDraft(x,c);
   if(restored)return {rows,schedule:restored,restored:true};
  }
  let p=interestPlan(people,blocks,size,rounds,42,history,draft,adjacent(rows),true);
  check(p.ok,p.error);return {rows,schedule:p.schedule};
 }
 // Parallel classes on a rectangular array. A partial last column gives adjacent sizes.
 const m=Math.ceil(n/size),order=ids.slice().sort((a,b)=>(c.graph.lists[c.index.get(a)][0]||'').localeCompare(c.graph.lists[c.index.get(b)][0]||'')||a.localeCompare(b));
 function fix(gs,fixed=false){
  for(const A of gs)for(let i=0;i<A.length;i++){
   const a=A[i];if(!a||!A.some(b=>b&&a!==b&&!c.allowed([a,b])))continue;
   if(fixed&&fixed.has(a))continue;
   let found=false;
   outer:for(const B of gs){if(A===B)continue;for(let j=0;j<B.length;j++){
    const b=B[j];if(fixed&&fixed.has(b))continue;
    if(A.every(t=>!t||!b||t===a||c.allowed([t,b]))&&B.every(t=>!t||t===b||c.allowed([t,a]))){
     A[i]=b;B[j]=a;found=true;break outer;
    }
   }}
   check(found,'sparse repair exhausted');
  }
  check(gs.every(c.allowed),'unresolved conflict');return gs;
 }
 const held=new Set(locked?.flat().filter(Boolean)),rest=order.filter(a=>!held.has(a));let i=0;
 const rows=fix(Array.from({length:Math.ceil(n/width)},(_,r)=>Array.from({length:width},(_,j)=>locked?.[r][j]??rest[i++]??null)),held);
 const schedule=Array.from({length:rounds},(_,t)=>{
  const gs=Array.from({length:m},()=>[]);
  for(let j=0;j<n;j++){let col=Math.floor(j/m);gs[(j+t*col)%m].push(order[j])}
  // Rotate group labels to keep capacities canonical on partial columns.
  gs.sort((a,b)=>b.length-a.length);
  return fix(gs);
 });
 return {rows,schedule};
}
function group(g,c,seats,prior){
 let sem=0,raw=0,over=0,keep=0,robust=0;
 const anchors=new Set,exact=new Set;
 pairs(g,(a,b)=>{
  const k=key(a,b),v=c.pair(a,b);
  sem+=v.sem;raw+=v.raw;over+=Number(seats.has(k));keep+=Number(!!prior?.has(k));
  if(v.sem){anchors.add(a);anchors.add(b)}
  if(v.exact){exact.add(a);exact.add(b)}
 });
 // One arbitrary dropout per table: count remaining guests with at least two partners
 // before loss. Conservative lower bound after subtracting the missing guest.
 const degrees=[];
 for(const a of anchors){
  const d=g.filter(b=>b!==a&&c.pair(a,b).sem>0).length;
  degrees.push(d);if(d>=2)robust++;
 }
 return {sem,raw,over,keep,anchors,exact,degrees,robust:Math.max(0,robust-1)};
}
const includes=(s,t)=>{for(const a of t)if(!s.has(a))return false;return true};
function improve(x,c,rows,schedule){
 const seats=new Set(adjacent(rows).map(e=>key(...e)));
 let accepted=0;
 const byTag=new Map;
 for(const a of c.ids)for(const t of c.graph.lists[c.index.get(a)]){if(!byTag.has(t))byTag.set(t,[]);byTag.get(t).push(a)}
 let seed=42;const rand=m=>Math.floor(((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)*m);
 for(let ri=0;ri<schedule.length;ri++){
  const r=schedule[ri],where=new Map,prior=c.prior[ri];
  r.forEach((g,i)=>g.forEach(a=>where.set(a,i)));
  const stats=r.map(g=>group(g,c,seats,prior));
  for(let t=0;t<c.n*(c.n<=200?16:2);t++){
   const a=c.ids[t%c.n],i=where.get(a),A=r[i],u=stats[i];
   let j=rand(r.length);
   const topics=c.graph.lists[c.index.get(a)];
   if(t%3!==0&&topics.length&&!u.anchors.has(a)){
    const choices=byTag.get(topics[rand(topics.length)]);
    j=where.get(choices[rand(choices.length)]);
   }
   if(i===j)continue;
   const B=r[j],v=stats[j],b=B[rand(B.length)];
   // Only edges incident to the departing members can disappear.
   if(x.mode==='universal'&&(A.some(z=>z!==a&&c.pair(a,z).sem>0)||B.some(z=>z!==b&&c.pair(b,z).sem>0)))continue;
   const C=A.map(z=>z===a?b:z),D=B.map(z=>z===b?a:z);
   if(!c.allowed(C)||!c.allowed(D))continue;
   // Exact per-guest change in distinct degree, including published history.
   let da=0,db=0,ok=true;
   for(const [g,p,q] of [[A,a,b],[B,b,a]])for(const z of g)if(z!==p){
    const loss=Number(c.counts.get(key(p,z))===1),gain=Number(!c.counts.has(key(q,z)));
    if(gain<loss)ok=false;
    if(p===a){da-=loss;db+=gain}else{db-=loss;da+=gain}
   }
   if(!ok||da<0||db<0)continue;
   const w=group(C,c,seats,prior),y=group(D,c,seats,prior);
   const delta=k=>w[k]+y[k]-u[k]-v[k];
   if(delta('over')>0||delta('keep')<0||delta('raw')< -1e-10||delta('sem')< -1e-10||delta('robust')<0)continue;
   const guard=k=>includes(new Set([...w[k],...y[k]]),[...u[k],...v[k]]);
   if(!guard('anchors')||!guard('exact'))continue;
   // Integrated upper tails imply non-decrease for every increasing concave
   // utility of compatible degree, including all homogeneous iid attendance rates.
   if(x.mode==='guarded'||x.mode==='geometry'||x.mode==='orbit'||x.mode==='stable'){
    const capped=(g,k)=>g.degrees.reduce((s,d)=>s+Math.min(k,d),0);
    let pass=true;
    for(let k=2;k<x.size;k++)if(capped(w,k)+capped(y,k)<capped(u,k)+capped(v,k)){pass=false;break}
    if(!pass)continue;
   }
   const count=k=>w[k].size+y[k].size-u[k].size-v[k].size;
   if(!(delta('over')<0||delta('keep')>0||delta('sem')>1e-10||delta('raw')>1e-10||count('anchors')||count('exact')||delta('robust')>0||da+db>0))continue;
   c.update(A,-1);c.update(B,-1);c.update(C,1);c.update(D,1);
   r[i]=C;r[j]=D;stats[i]=w;stats[j]=y;where.set(a,j);where.set(b,i);accepted++;
  }
 }
 return accepted;
}
function rowValue(g,c,enc){
 let value=0,over=0,pairs=0;const hit=new Set;
 for(let i=1;i<g.length;i++){
  const a=g[i-1],b=g[i];if(!a||!b)continue;
  const weight=c.pair(a,b).seat;value+=weight;pairs++;over+=enc.get(key(a,b))||0;
  if(weight){hit.add(a);hit.add(b)}
 }
 return {value,hit,over,pairs};
}
function reorder(x,c,rows,enc){
 if(x.locked)return;
 for(let h=0;h<rows.length;h++){
  const v=rows[h].slice(),base=rowValue(v,c,enc);
  let best=base;
  function visit(i){
   if(i===v.length){
    const z=rowValue(v,c,enc);
    if(z.value<base.value||z.pairs<base.pairs||z.over>base.over||!includes(z.hit,base.hit))return;
    if(z.over<best.over||z.over===best.over&&(z.hit.size>best.hit.size||z.hit.size===best.hit.size&&z.value>best.value)){
     rows[h]=v.slice();best=z;
    }
    return;
   }
   for(let j=i;j<v.length;j++){
    [v[i],v[j]]=[v[j],v[i]];visit(i+1);[v[i],v[j]]=[v[j],v[i]];
   }
  }
  if(v.length<=7&&c.n<=200)visit(0);
  else for(let i=0;i<v.length;i++)for(let j=0;j<i;j++){
   [v[i],v[j]]=[v[j],v[i]];visit(v.length);[v[i],v[j]]=[v[j],v[i]];
  }
 }
}
export function solve(x){
 const mode=x.mode??'guarded';check(['base','repair','joint','sparse','scale','guarded','stable','universal','geometry','orbit'].includes(mode),'mode');
 const c=context(x),{rows,schedule,construction,restored=false}=initial(x,c,['sparse','scale'].includes(mode));
 verify(x,c,rows,schedule);
 for(const r of schedule)for(const g of r)c.update(g,1);
 const accepted=['base','sparse'].includes(mode)?0:improve(x,c,rows,schedule);
 const encounters=new Map;
 for(const r of schedule)for(const g of r)pairs(g,(a,b)=>{const k=key(a,b);encounters.set(k,(encounters.get(k)||0)+1)});
 if(['joint','scale','guarded','stable','universal','geometry','orbit'].includes(mode))reorder(x,c,rows,encounters);
 verify(x,c,rows,schedule);
 const seats=new Set(adjacent(rows).map(e=>key(...e)));
 const metrics={anchors:0,seatAnchors:0,overlap:0,repeats:0,affinity:0,raw:0,robust:0,retained:0,seatValue:0};
 for(const g of rows){const z=rowValue(g,c,encounters);metrics.seatAnchors+=z.hit.size;metrics.seatValue+=z.value}
 for(const [i,r] of schedule.entries())for(const g of r){
  const z=group(g,c,seats,c.prior[i]);
  metrics.anchors+=z.anchors.size;metrics.overlap+=z.over;metrics.affinity+=z.sem;metrics.raw+=z.raw;metrics.robust+=z.robust;metrics.retained+=z.keep;
 }
 for(const n of c.counts.values())metrics.repeats+=n-1;
 return {ok:true,rows,schedule,metrics,accepted,restored,construction};
}
