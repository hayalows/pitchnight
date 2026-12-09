import {plan} from '../connection/engine.mjs';
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const pairs=(g,fn)=>{for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)fn(g[i],g[j])};
export function interestPlan(guests,avoid,size,rounds,seed=42,history=[]){
 const base=plan({guests,avoid,size,rounds,seed});if(!base.ok)return base;
 const tags=new Map(guests.map(g=>[g.id,new Set(g.optIn?g.interests:[])])),blocked=new Set(avoid.map(p=>key(...p))),ids=guests.map(g=>g.id);
 const people=new Map(guests.map(g=>[g.id,g]));const overlap=new Map();for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const a=tags.get(ids[i]),b=tags.get(ids[j]);let n=0;for(const t of a)if(b.has(t))n++;overlap.set(key(ids[i],ids[j]),n)}
 function evaluate(schedule){const seen=new Set(),contacts=new Map(ids.map(x=>[x,new Set()]));let slots=0,anchors=0,eligible=0,diversity=0,affinity=0;for(const round of history)for(const group of round)pairs(group.filter(id=>contacts.has(id)),(a,b)=>{slots++;seen.add(key(a,b));contacts.get(a).add(b);contacts.get(b).add(a)});
  for(const round of schedule)for(const group of round){const anchored=new Set(),all=new Set();for(const id of group){const t=tags.get(id);if(t.size)eligible++;for(const x of t)all.add(x)}pairs(group,(a,b)=>{slots++;seen.add(key(a,b));contacts.get(a).add(b);contacts.get(b).add(a);if(overlap.get(key(a,b))){anchored.add(a);anchored.add(b)}const A=people.get(a),B=people.get(b);if(A.optIn&&B.optIn){const union=new Set([...tags.get(a),...tags.get(b)]).size;affinity+=union?overlap.get(key(a,b))/union:0;affinity+=A.goal&&A.goal===B.goal?.15:0;affinity+=A.participation&&A.participation===B.participation?.1:0;}});anchors+=anchored.size;diversity+=all.size}
  const ns=[...contacts.values()].map(s=>s.size);return {uniquePairs:seen.size,repeatPairs:slots-seen.size,minContacts:Math.min(...ns),maxContacts:Math.max(...ns),meanContacts:2*seen.size/ids.length,upperBound:Math.min(slots,ids.length*(ids.length-1)/2),totalPairSlots:slots,violations:0,interestAnchors:anchors,eligibleGuestRounds:eligible,interestVariety:diversity,affinity:Math.round(affinity*1000)/1000}}
 const schedule=structuredClone(base.schedule),initial=evaluate(schedule);let best=initial;
 const better=(a,b)=>a.uniquePairs>b.uniquePairs||a.uniquePairs===b.uniquePairs&&(a.minContacts>b.minContacts||a.minContacts===b.minContacts&&(a.interestAnchors>b.interestAnchors||a.interestAnchors===b.interestAnchors&&(a.maxContacts-a.minContacts<b.maxContacts-b.minContacts||a.maxContacts-a.minContacts===b.maxContacts-b.minContacts&&(a.affinity>b.affinity||a.affinity===b.affinity&&a.interestVariety>b.interestVariety))));
 let state=seed>>>0;const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)};
 const limit=Math.min(480,Math.max(60,Math.floor(30000/(ids.length*rounds))));
 if(initial.eligibleGuestRounds||history.length)for(let i=0;i<limit;i++){const r=schedule[rand(schedule.length)];if(r.length<2)break;const ai=rand(r.length),bi=rand(r.length);if(ai===bi)continue;const A=r[ai],B=r[bi],a=rand(A.length),b=rand(B.length),x=A[a],y=B[b];if(A.some((v,j)=>j!==a&&blocked.has(key(v,y)))||B.some((v,j)=>j!==b&&blocked.has(key(v,x))))continue;A[a]=y;B[b]=x;const m=evaluate(schedule);if(better(m,best))best=m;else{A[a]=x;B[b]=y}}
 return {...base,schedule,metrics:best,unpersonalized:initial,algorithm:base.algorithm+' + interest-aware swaps',optimalUniquePairs:best.uniquePairs===best.upperBound};
}
export function suggest(actor,guests,blocks,signals){
 if(!actor.consent||actor.revoked||!actor.checkedIn)return [];
 const avoid=new Set(blocks.map(x=>key(...x))),mine=new Set(actor.interests);
 return guests.filter(b=>b.id!==actor.id&&!b.revoked&&b.checkedIn&&b.consent&&!avoid.has(key(actor.id,b.id))).map(b=>{const shared=b.interests.filter(x=>mine.has(x)),union=new Set([...mine,...b.interests]).size;return {id:b.id,alias:b.nickname||b.code,shared,overlap:union?shared.length/union:0,sameGoal:!!actor.goal&&actor.goal===b.goal,sameParticipation:!!actor.participation&&actor.participation===b.participation,requested:signals.some(p=>p[0]===actor.id&&p[1]===b.id)}}).sort((a,b)=>b.overlap-a.overlap||Number(b.sameGoal)-Number(a.sameGoal)||Number(b.sameParticipation)-Number(a.sameParticipation)||a.id.localeCompare(b.id)).slice(0,8).map(({overlap,sameGoal,sameParticipation,...x})=>x);
}
