import {compatibilityGraph} from './compatibility.mjs';
// Numeric, bounded seating solver. Hard restrictions are evaluated independently of affinity.
export function optimizeSeats(people,blocks,rows,perRow,previous,seed=42){
 const n=people.length,cap=rows*perRow,ids=people.map(p=>p.id),idx=new Map(ids.map((id,i)=>[id,i])),locked=!!previous?.published;
 const weights=new Int32Array(n*n),forbidden=new Uint8Array(n*n),degree=new Uint16Array(n),graph=compatibilityGraph(people,p=>p.consent===true);
 for(const [a,b] of blocks){const i=idx.get(a),j=idx.get(b);if(i!==undefined&&j!==undefined&&i!==j){forbidden[i*n+j]=forbidden[j*n+i]=1;degree[i]++;degree[j]++}}
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){if(forbidden[i*n+j])continue;const v=graph.score(i,j);if(v>0){const same=people[i].reference&&people[i].reference===people[j].reference;weights[i*n+j]=weights[j*n+i]=Math.max(1,Math.round(v*10000*(same?.15:1)))}}
 const left=new Int16Array(cap),right=new Int16Array(cap),rowStart=new Int16Array(cap);for(let i=0;i<cap;i++){left[i]=i%perRow?i-1:-1;right[i]=i%perRow===perRow-1?-1:i+1;rowStart[i]=i-i%perRow}
 const empty=new Int16Array(cap).fill(-1),fixed=new Uint8Array(cap),already=new Uint8Array(n);
 if(locked)for(let i=0;i<cap;i++){const id=idx.get(previous.slots[i]);if(id!==undefined){empty[i]=id;fixed[i]=1;already[id]=1}}
 const pending=[];for(let i=0;i<n;i++)if(!already[i])pending.push(i);const movable=[];for(let i=0;i<cap;i++)if(!fixed[i])movable.push(i);
 const w=(a,b)=>a<0||b<0?0:weights[a*n+b];
 function valid(v,i,a){if(a<0)return true;for(let j=rowStart[i];j<rowStart[i]+perRow;j++){const b=v[j];if(i!==j&&b>=0&&forbidden[a*n+b])return false}return true}
 // Lexicographic tuple: compatible guests, weighted adjacency, occupied edges. Exact integer arithmetic.
 const C=cap*10000+1, E=cap+1, anchorWeight=C*E;
 function contribution(v,i){const a=v[i];if(a<0)return 0;const l=left[i]<0?-1:v[left[i]],r=right[i]<0?-1:v[right[i]],wl=w(a,l),wr=w(a,r);return ((wl>0||wr>0)?anchorWeight:0)+wr*E+Number(r>=0)}
 function evaluate(v){let anchors=0,value=0,pairs=0;for(let i=0;i<cap;i++){const a=v[i];if(a<0)continue;const l=left[i]<0?-1:v[left[i]],r=right[i]<0?-1:v[right[i]],wl=w(a,l),wr=w(a,r);if(wl||wr)anchors++;if(r>=0){pairs++;value+=wr}}return{anchors,pairs,value:Math.round(value)/10000,objective:anchors*anchorWeight+value*E+pairs}}
 let state=seed>>>0;const rand=m=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*m)};
 function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
 const affected=new Int16Array(6);function collect(i,j){let count=0;for(const k of [i,j,left[i],right[i],left[j],right[j]]){if(k<0)continue;let hit=false;for(let x=0;x<count;x++)if(affected[x]===k){hit=true;break}if(!hit)affected[count++]=k}return count}
 let best=null,bestM=null,baseline=null,attempts=0,accepted=0;
 const trials=locked?3:n<=30?20:Math.min(8,Math.max(4,Math.floor(240/n)));
 for(let trial=0;trial<trials;trial++){
  const v=empty.slice(),order=shuffle(pending).sort((a,b)=>degree[b]-degree[a]);let failed=false;
  for(const a of order){let pick=-1,high=-Infinity;for(const i of movable){if(v[i]>=0||!valid(v,i,a))continue;const l=left[i]<0?-1:v[left[i]],r=right[i]<0?-1:v[right[i]],wl=w(a,l),wr=w(a,r);let score=rand(1000)+Number(l>=0||r>=0)*1000;if(trial>0)score+=(wl+wr)*10+Number(wl>0||wr>0)*200000;if(score>high){high=score;pick=i}}if(pick<0){failed=true;break}v[pick]=a}
  if(failed)continue;let m=evaluate(v);if(!baseline)baseline=m;
  const budget=n<=30?1500:Math.min(6500,Math.max(500,n*24));
  for(let t=0;t<budget&&movable.length>1;t++){
   const i=movable[rand(movable.length)],j=movable[rand(movable.length)];if(i===j||v[i]===v[j])continue;attempts++;
   const count=collect(i,j);let before=0;for(let x=0;x<count;x++)before+=contribution(v,affected[x]);
   const a=v[i],b=v[j];v[i]=b;v[j]=a;
   if(valid(v,i,b)&&valid(v,j,a)){let after=0;for(let x=0;x<count;x++)after+=contribution(v,affected[x]);if(after>before||(n<=30&&after===before&&rand(100)<8)){if(after>before)accepted++;continue}}
   v[i]=a;v[j]=b
  }
  m=evaluate(v);if(!bestM||m.objective>bestM.objective){best=v;bestM=m}
 }
 if(!best)return{ok:false,error:'No safe arrangement found within the search budget. Add spare seats or review restrictions.'};
 // Repair uncovered consenting guests with a bounded, deterministic best swap.
 // Keep the full lexicographic objective monotone, including occupied edges.
 const eligible=people.map((p,i)=>p.consent&&(p.interests||[]).length?i:-1);
 for(let step=0;step<Math.min(12,n);step++){
  let pickI=-1,pickJ=-1,gain=0;
  for(const i of movable){const a=best[i];if(a<0||eligible[a]<0)continue;
   const l=left[i]<0?-1:best[left[i]],r=right[i]<0?-1:best[right[i]];
   if(w(a,l)>0||w(a,r)>0)continue;
   for(const j of movable){if(i===j||best[i]===best[j])continue;
    attempts++;const count=collect(i,j);let before=0;for(let x=0;x<count;x++)before+=contribution(best,affected[x]);
    const b=best[j];best[i]=b;best[j]=a;
    if(valid(best,i,b)&&valid(best,j,a)){let after=0;for(let x=0;x<count;x++)after+=contribution(best,affected[x]);if(after-before>gain){gain=after-before;pickI=i;pickJ=j}}
    best[i]=a;best[j]=b;
   }
  }
  if(pickI<0)break;
  [best[pickI],best[pickJ]]=[best[pickJ],best[pickI]];accepted++;
 }
 bestM=evaluate(best);
 // Final independent feasibility check, including fixed published seats.
 if(best.filter(i=>i>=0).length!==n||new Set([...best].filter(i=>i>=0)).size!==n||[...best].some((a,i)=>!valid(best,i,a)||fixed[i]&&a!==empty[i]))return{ok:false,error:'Seat verification failed; no assignment was changed.'};
 const publicM=m=>({anchors:m.anchors,pairs:m.pairs,value:m.value});
 return{ok:true,slots:[...best].map(i=>i<0?null:ids[i]),metrics:{...publicM(bestM),baseline:publicM(baseline),eligible:people.filter(t=>t.consent&&(t.interests||[]).length).length,algorithm:'shared compatibility graph + incremental adjacency search',attempts,accepted}};
}
// Assigned adjacent seats are a diversity signal, not proof that two people actually met.
export function seatNeighborPairs(seating,eligible){const out=[];if(!seating?.published)return out;const ids=new Set(eligible.map(t=>t.id));for(let i=0;i<seating.slots.length;i++){const a=seating.slots[i],b=seating.slots[i+1];if(i%seating.perRow<seating.perRow-1&&a&&b&&ids.has(a)&&ids.has(b))out.push([a,b])}return out}
