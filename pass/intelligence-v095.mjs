import {interestPlan as legacyPlan} from './intelligence-fast.mjs';
import {compatibilityGraph as graph} from './compatibility.mjs';
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const pairs=(g,fn)=>{for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)fn(g[i],g[j])};
export function interestPlan(guests,avoid,size,rounds,seed=42,history=[],draft=[],seatPairs=[],bounded=false){
 const base=legacyPlan(guests,avoid,size,rounds,seed,history,bounded);if(!base.ok)return base;
 const n=guests.length,ids=guests.map(g=>g.id),idx=new Map(ids.map((id,i)=>[id,i])),blocked=new Set(avoid.map(p=>key(...p))),{lists,score:semanticScore}=graph(guests,p=>p.optIn===true),raw=guests.map(p=>new Set(p.optIn?p.interests:[]));
 const freq=new Map();for(const l of raw)for(const t of l)freq.set(t,(freq.get(t)||0)+1);const w=t=>1+Math.log((n+1)/((freq.get(t)||0)+1));const semantic=new Float64Array(n*n),exact=new Float64Array(n*n),anchor=new Uint8Array(n*n),forbid=new Uint8Array(n*n);const compatible=new Uint8Array(n);
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const k=i*n+j,l=j*n+i,A=guests[i],B=guests[j],a=raw[i],b=raw[j];forbid[k]=forbid[l]=Number(blocked.has(key(A.id,B.id)));const shared=[...a].filter(t=>b.has(t));anchor[k]=anchor[l]=Number(shared.length>0);let total=0,common=0;for(const t of new Set([...a,...b])){total+=w(t);if(a.has(t)&&b.has(t))common+=w(t)}const goals=A.optIn&&B.optIn?(.15*Number(!!A.goal&&A.goal===B.goal)+.1*Number(!!A.participation&&A.participation===B.participation)):0;exact[k]=exact[l]=(total?common/total:0)+goals;const c=semanticScore(i,j);semantic[k]=semantic[l]=c;if(c>0&&!forbid[k])compatible[i]=compatible[j]=1;}
 const convert=rs=>rs.map(r=>r.map(g=>g.filter(id=>idx.has(id)).map(id=>idx.get(id))));const past=convert(history),prior=convert(draft);const oldPairs=prior.map(r=>{const s=new Set();for(const g of r)pairs(g,(a,b)=>s.add(Math.min(a,b)*n+Math.max(a,b)));return s});
 const seen=new Uint8Array(n*n),contacts=new Uint16Array(n),coverage=new Uint8Array(n),anchored=new Uint8Array(n),seatMatrix=new Uint8Array(n*n);for(const [a,b] of seatPairs){const i=idx.get(a),j=idx.get(b);if(i!==undefined&&j!==undefined)seatMatrix[i*n+j]=seatMatrix[j*n+i]=1}
 const tagIds=new Map();for(const set of raw)for(const t of set)if(!tagIds.has(t))tagIds.set(t,tagIds.size);const rawIds=raw.map(x=>[...x].map(t=>tagIds.get(t))),tagMark=new Uint32Array(tagIds.size),localEx=new Uint8Array(12),localSem=new Uint8Array(12);
 function evaluate(rs){seen.fill(0);contacts.fill(0);coverage.fill(0);anchored.fill(0);tagMark.fill(0);let mark=0,slots=0,unique=0,semanticAnchors=0,interestAnchors=0,affinity=0,semanticAffinity=0,eligible=0,retained=0,interestVariety=0,seatRepeated=0;
 function encounter(a,b){slots++;const k=Math.min(a,b)*n+Math.max(a,b);if(!seen[k]){seen[k]=1;unique++;contacts[a]++;contacts[b]++}}
 for(const r of past)for(const g of r)pairs(g,encounter);
 for(let ri=0;ri<rs.length;ri++)for(const g of rs[ri]){mark++;localEx.fill(0);localSem.fill(0);for(const a of g){if(rawIds[a].length)eligible++;for(const t of rawIds[a])if(tagMark[t]!==mark){tagMark[t]=mark;interestVariety++}}for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){const a=g[i],b=g[j],k=a*n+b;encounter(a,b);if(anchor[k])localEx[i]=localEx[j]=1;if(semantic[k]>0)localSem[i]=localSem[j]=1;affinity+=exact[k];semanticAffinity+=semantic[k];if(seatMatrix[k])seatRepeated++;if(oldPairs[ri]?.has(Math.min(a,b)*n+Math.max(a,b)))retained++}for(let i=0;i<g.length;i++){if(localEx[i]){interestAnchors++;anchored[g[i]]=1}if(localSem[i]){semanticAnchors++;coverage[g[i]]++}}}
 let minRounds=Infinity,covered=0;for(let i=0;i<n;i++){if(coverage[i])covered++;if(compatible[i])minRounds=Math.min(minRounds,coverage[i])}
 return {uniquePairs:unique,repeatPairs:slots-unique,minContacts:Math.min(...contacts),maxContacts:Math.max(...contacts),meanContacts:2*unique/n,upperBound:Math.min(slots,n*(n-1)/2),totalPairSlots:slots,violations:0,interestAnchors,eligibleGuestRounds:eligible,interestVariety,guestsWithAnchor:anchored.reduce((s,v)=>s+v,0),affinity:Math.round(affinity*1000)/1000,semanticAnchors,semanticCoveredGuests:covered,semanticMinRounds:Number.isFinite(minRounds)?minRounds:0,semanticAffinity:Math.round(semanticAffinity*1000)/1000,retainedDraftPairs:retained,seatedNeighborRepeats:seatRepeated}}

 const start=convert(base.schedule),floor=evaluate(start),spread=m=>m.maxContacts-m.minContacts;
 const safe=m=>m.uniquePairs>=floor.uniquePairs&&m.minContacts>=floor.minContacts&&spread(m)<=spread(floor)&&m.interestAnchors>=floor.interestAnchors&&m.guestsWithAnchor>=floor.guestsWithAnchor&&m.affinity>=floor.affinity&&m.semanticAnchors>=floor.semanticAnchors&&m.semanticCoveredGuests>=floor.semanticCoveredGuests;
 const objective=m=>[m.uniquePairs,m.minContacts,-spread(m),m.semanticCoveredGuests,m.semanticMinRounds,m.semanticAnchors,...(prior.length?[m.retainedDraftPairs]:[]),m.semanticAffinity,m.interestAnchors,m.affinity];const better=(a,b)=>{const x=objective(a),y=objective(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]>y[i];return false};
 let schedule=start,best=floor,accepted=0,state=(seed^0x9e3779b9)>>>0;const rand=m=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*m)};
 // Warm start from unpublished groups. Never alter the published prefix or violate constraints.
 if(prior.length===rounds){const candidate=[];let valid=true;for(let r=0;r<rounds;r++){const gs=base.groupSizes.map(()=>[]),used=new Set();for(let i=0;i<prior[r].length&&i<gs.length;i++)for(const a of prior[r][i])if(!used.has(a)&&gs[i].length<base.groupSizes[i]&&gs[i].every(b=>!forbid[a*n+b])){gs[i].push(a);used.add(a)}for(let a=0;a<n;a++)if(!used.has(a)){let k=-1,score=-Infinity;for(let i=0;i<gs.length;i++)if(gs[i].length<base.groupSizes[i]&&gs[i].every(b=>!forbid[a*n+b])){const s=gs[i].reduce((v,b)=>v+semantic[a*n+b],0);if(s>score){score=s;k=i}}if(k<0){valid=false;break}gs[k].push(a)}candidate.push(gs);if(!valid)break}if(valid){const m=evaluate(candidate);if(safe(m)&&better(m,best)){schedule=candidate;best=m;accepted++}}}
 // Maintain exact unordered pair multiplicities over the immutable history and draft.
 // A swap within a round touches only the two groups; their other members are disjoint.
 const multiplicity=new Uint16Array(n*n),edge=(a,b)=>Math.min(a,b)*n+Math.max(a,b);
 for(const rounds of [past,schedule])for(const round of rounds)for(const group of round)pairs(group,(a,b)=>multiplicity[edge(a,b)]++);
 function uniqueDelta(A,B,a,b,x,y,commit=false){
  let delta=0;
  const update=(oldGuest,newGuest,other)=>{
   const remove=edge(oldGuest,other),add=edge(newGuest,other);
   delta+=Number(multiplicity[add]===0)-Number(multiplicity[remove]===1);
   if(commit){multiplicity[remove]--;multiplicity[add]++}
  };
  for(let i=0;i<A.length;i++)if(i!==a)update(x,y,A[i]);
  for(let i=0;i<B.length;i++)if(i!==b)update(y,x,B[i]);
  return delta
 }
 const constrained=bounded&&n*size*rounds>5000;const limit=Math.min(constrained?80:1800,Math.max(260,Math.floor(110000/(n*rounds))));
 for(let t=0;t<limit;t++){const ri=rand(rounds),r=schedule[ri];if(r.length<2)break;const gi=rand(r.length),gj=rand(r.length);if(gi===gj)continue;const A=r[gi],B=r[gj],a=rand(A.length),b=rand(B.length),x=A[a],y=B[b];if(A.some((v,i)=>i!==a&&forbid[y*n+v])||B.some((v,i)=>i!==b&&forbid[x*n+v]))continue;if(uniqueDelta(A,B,a,b,x,y)<0)continue;A[a]=y;B[b]=x;const m=evaluate(schedule);if(safe(m)&&better(m,best)){uniqueDelta(A,B,a,b,x,y,true);best=m;accepted++}else{A[a]=x;B[b]=y}}
 // Only a secondary diversity signal. Never trade away v0.8 fairness/compatibility for it.
 const seatingBaseline=best.seatedNeighborRepeats;let seatingAccepted=0;
 if(seatingBaseline>0){const quality={...best};for(let step=0;step<Math.min(constrained?60:1000,Math.max(200,Math.floor(30000/n)))&&best.seatedNeighborRepeats>0;step++){
 const ri=rand(rounds),r=schedule[ri];if(r.length<2)break;const gi=rand(r.length),gj=rand(r.length);if(gi===gj)continue;const A=r[gi],B=r[gj],a=rand(A.length),b=rand(B.length),x=A[a],y=B[b];if(A.some((v,i)=>i!==a&&forbid[y*n+v])||B.some((v,i)=>i!==b&&forbid[x*n+v]))continue;
 // Only edges touching the swapped guests can change the seated-neighbor count.
 let seatDelta=0;for(let i=0;i<A.length;i++)if(i!==a)seatDelta+=seatMatrix[y*n+A[i]]-seatMatrix[x*n+A[i]];
 for(let i=0;i<B.length;i++)if(i!==b)seatDelta+=seatMatrix[x*n+B[i]]-seatMatrix[y*n+B[i]];
 if(seatDelta>=0)continue;
 A[a]=y;B[b]=x;const m=evaluate(schedule);if(m.seatedNeighborRepeats<best.seatedNeighborRepeats&&m.uniquePairs>=quality.uniquePairs&&m.minContacts>=quality.minContacts&&spread(m)<=spread(quality)&&m.interestAnchors>=quality.interestAnchors&&m.guestsWithAnchor>=quality.guestsWithAnchor&&m.affinity>=quality.affinity&&m.semanticAnchors>=quality.semanticAnchors&&m.semanticCoveredGuests>=quality.semanticCoveredGuests&&m.semanticMinRounds>=quality.semanticMinRounds&&m.semanticAffinity>=quality.semanticAffinity&&m.retainedDraftPairs>=quality.retainedDraftPairs){best=m;seatingAccepted++}else{A[a]=x;B[b]=y}}
 }
 // Targeted fairness repair: only consider a swap involving a compatible
 // guest without a topic anchor in that round; accept only Pareto-safe gains.
 const fairnessFloor={...best};let fairnessAccepted=0;
 if(seatPairs.length&&best.semanticAnchors<compatible.reduce((a,b)=>a+b,0)*rounds){
  const preserve=m=>m.uniquePairs>=fairnessFloor.uniquePairs&&m.minContacts>=fairnessFloor.minContacts&&spread(m)<=spread(fairnessFloor)&&m.interestAnchors>=fairnessFloor.interestAnchors&&m.guestsWithAnchor>=fairnessFloor.guestsWithAnchor&&m.affinity>=fairnessFloor.affinity&&m.semanticCoveredGuests>=fairnessFloor.semanticCoveredGuests&&m.semanticMinRounds>=fairnessFloor.semanticMinRounds&&m.semanticAnchors>=fairnessFloor.semanticAnchors&&m.semanticAffinity>=fairnessFloor.semanticAffinity&&m.retainedDraftPairs>=fairnessFloor.retainedDraftPairs&&m.seatedNeighborRepeats<=fairnessFloor.seatedNeighborRepeats;
  for(let t=0;t<Math.min(constrained?40:700,Math.max(140,Math.floor(18000/n)));t++){
   const r=schedule[rand(rounds)];if(r.length<2)break;
   const gi=rand(r.length),gj=rand(r.length);if(gi===gj)continue;const A=r[gi],B=r[gj];
   const missing=A.map((x,i)=>compatible[x]&&!A.some((v,j)=>i!==j&&semantic[x*n+v]>0)?i:-1).filter(i=>i>=0);if(!missing.length)continue;
   const a=missing[rand(missing.length)],x=A[a],choices=B.map((y,j)=>B.some((v,k)=>k!==j&&semantic[x*n+v]>0)?j:-1).filter(j=>j>=0);if(!choices.length)continue;
   const b=choices[rand(choices.length)],y=B[b];if(A.some((v,i)=>i!==a&&forbid[y*n+v])||B.some((v,i)=>i!==b&&forbid[x*n+v]))continue;
   A[a]=y;B[b]=x;const m=evaluate(schedule);
   if(preserve(m)&&m.semanticCoveredGuests>=best.semanticCoveredGuests&&m.semanticMinRounds>=best.semanticMinRounds&&m.semanticAnchors>=best.semanticAnchors&&m.seatedNeighborRepeats<=best.seatedNeighborRepeats&&(m.semanticCoveredGuests>best.semanticCoveredGuests||m.semanticMinRounds>best.semanticMinRounds||m.semanticAnchors>best.semanticAnchors)){best=m;fairnessAccepted++}else{A[a]=x;B[b]=y}
  }
 }
 best={...best,seatingBaseline,seatingAccepted,fairnessAccepted};

 return {...base,schedule:schedule.map(r=>r.map(g=>g.map(i=>ids[i]))),metrics:best,semanticBaseline:floor,semanticAccepted:accepted,algorithm:base.algorithm+' + shared compatibility graph and history-aware search',optimalUniquePairs:best.uniquePairs===best.upperBound};
}
export function suggest(actor,guests,blocks,signals,encounters=new Set()){
 if(!actor.consent||actor.revoked||!actor.checkedIn)return [];
 const blocked=new Set(blocks.map(p=>key(...p))),outgoing=new Set(signals.filter(p=>p[0]===actor.id).map(p=>p[1])),incoming=new Set(signals.filter(p=>p[1]===actor.id).map(p=>p[0]));
 const eligible=guests.filter(b=>b.id!==actor.id&&!b.revoked&&b.checkedIn&&b.consent&&!blocked.has(key(actor.id,b.id))&&!(outgoing.has(b.id)&&incoming.has(b.id)));
 const people=[actor,...eligible],{compare}=graph(people,()=>true),pool=eligible.map((b,i)=>{const c=compare(0,i+1),shared=c.matched.filter(e=>e.r===1).map(e=>e.a),related=c.matched.filter(e=>e.r<1),goal=!!actor.goal&&actor.goal===b.goal,activity=!!actor.participation&&actor.participation===b.participation;const reason=shared.length?'Shared interests: '+shared.slice(0,3).join(', '):related.length?'Related interests: '+related.slice(0,2).map(e=>e.a+' / '+e.b).join('; '):goal?'Similar reason for attending':activity?'Similar activity preference':'Meet someone with a different perspective';return {id:b.id,alias:b.nickname||b.code,shared,reason,requested:outgoing.has(b.id),score:c.score+.12*Number(goal)+.08*Number(activity),novelty:encounters.has(key(actor.id,b.id))?0:.02,topics:c.matched.map(e=>e.a)}});
 const result=[],covered=new Set();while(pool.length&&result.length<8){pool.sort((a,b)=>{const value=x=>x.score+x.novelty+.04*x.topics.filter(t=>!covered.has(t)).length/Math.max(1,x.topics.length);return value(b)-value(a)||a.id.localeCompare(b.id)});const {score,novelty,topics,...entry}=pool.shift();result.push(entry);for(const t of topics)covered.add(t)}return result;
}
