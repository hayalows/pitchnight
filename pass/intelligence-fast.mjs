import {plan} from '../connection/engine.mjs';
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const pairs=(g,fn)=>{for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)fn(g[i],g[j])};
// Numeric legacy stage: preserve the original search order and exact scoring.
export function interestPlan(guests,avoid,size,rounds,seed=42,history=[],bounded=false){
 const base=plan({guests,avoid,size,rounds,seed,bounded});if(!base.ok)return base;
 const ids=guests.map(g=>g.id),n=ids.length,index=new Map(ids.map((id,i)=>[id,i]));
 const tags=guests.map(g=>new Set(g.optIn?g.interests:[])),freq=new Map();
 for(const set of tags)for(const tag of set)freq.set(tag,(freq.get(tag)||0)+1);
 const weights=new Map([...freq].map(([tag,f])=>[tag,1+Math.log((n+1)/(f+1))])),tagIds=new Map([...freq.keys()].map((tag,i)=>[tag,i])),raw=tags.map(set=>[...set].map(tag=>tagIds.get(tag)));
 const mat=new Float64Array(n*n),anch=new Uint8Array(n*n),blocked=new Uint8Array(n*n);
 for(const [a,b] of avoid){const i=index.get(a),j=index.get(b);if(i!==undefined&&j!==undefined)blocked[i*n+j]=blocked[j*n+i]=1}
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  const a=tags[i],b=tags[j],A=guests[i],B=guests[j];let common=0,union=0,overlap=false;
  // Same summation order as Set([...a,...b]); retain rounding and tie behavior.
  for(const tag of a){const w=weights.get(tag);union+=w;if(b.has(tag)){common+=w;overlap=true}}
  for(const tag of b)if(!a.has(tag))union+=weights.get(tag);
  const affinity=A.optIn&&B.optIn?(union?common/union:0)+(A.goal&&A.goal===B.goal?.15:0)+(A.participation&&A.participation===B.participation?.1:0):0;
  mat[i*n+j]=mat[j*n+i]=affinity;anch[i*n+j]=anch[j*n+i]=Number(overlap)
 }
 const seen=new Uint8Array(n*n),contacts=new Uint16Array(n),anchoredGuests=new Uint8Array(n),local=new Uint8Array(12),mark=new Uint32Array(tagIds.size);
 const convert=schedule=>schedule.map(round=>round.map(group=>group.filter(id=>index.has(id)).map(id=>index.get(id))));
 const past=convert(history),schedule=convert(base.schedule);
 function evaluate(rs){
  seen.fill(0);contacts.fill(0);anchoredGuests.fill(0);mark.fill(0);let stamp=0,slots=0,unique=0,anchors=0,eligible=0,diversity=0,affinity=0;
  function encounter(i,j){slots++;const k=Math.min(i,j)*n+Math.max(i,j);if(!seen[k]){seen[k]=1;unique++;contacts[i]++;contacts[j]++}}
  for(const round of past)for(const group of round)pairs(group,encounter);
  for(const round of rs)for(const g of round){stamp++;local.fill(0);
   for(const id of g){const t=raw[id];if(t.length)eligible++;for(const x of t)if(mark[x]!==stamp){mark[x]=stamp;diversity++}}
   for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){const a=g[i],b=g[j],k=a*n+b;encounter(a,b);if(anch[k])local[i]=local[j]=1;affinity+=mat[k]}
   for(let i=0;i<g.length;i++)if(local[i]){anchors++;anchoredGuests[g[i]]=1}
  }
  return {uniquePairs:unique,repeatPairs:slots-unique,minContacts:Math.min(...contacts),maxContacts:Math.max(...contacts),meanContacts:2*unique/n,upperBound:Math.min(slots,n*(n-1)/2),totalPairSlots:slots,violations:0,interestAnchors:anchors,eligibleGuestRounds:eligible,interestVariety:diversity,guestsWithAnchor:anchoredGuests.reduce((s,v)=>s+v,0),affinity:Math.round(affinity*1000)/1000}
 }
 const initial=evaluate(schedule);let best=initial;
 const better=(a,b)=>a.uniquePairs>b.uniquePairs||a.uniquePairs===b.uniquePairs&&(a.minContacts>b.minContacts||a.minContacts===b.minContacts&&(a.interestAnchors>b.interestAnchors||a.interestAnchors===b.interestAnchors&&(a.maxContacts-a.minContacts<b.maxContacts-b.minContacts||a.maxContacts-a.minContacts===b.maxContacts-b.minContacts&&(a.affinity>b.affinity||a.affinity===b.affinity&&a.interestVariety>b.interestVariety))));
 let state=seed>>>0;const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)};
 const constrained=bounded&&n*size*rounds>5000;const limit=Math.min(constrained?60:480,Math.max(60,Math.floor(30000/(n*rounds))));
 if(initial.eligibleGuestRounds||history.length)for(let i=0;i<limit;i++){const r=schedule[rand(schedule.length)];if(r.length<2)break;const ai=rand(r.length),bi=rand(r.length);if(ai===bi)continue;const A=r[ai],B=r[bi],a=rand(A.length),b=rand(B.length),x=A[a],y=B[b];if(A.some((v,j)=>j!==a&&blocked[v*n+y])||B.some((v,j)=>j!==b&&blocked[v*n+x]))continue;A[a]=y;B[b]=x;const m=evaluate(schedule);if(better(m,best))best=m;else{A[a]=x;B[b]=y}}
 const baseline={...best};let accepted=0;const maxExtra=Math.min(constrained?30:240,Math.max(48,Math.floor(14000/(n*rounds))));
 for(let step=0;step<maxExtra;step++){const r=schedule[rand(schedule.length)];if(r.length<2)break;const candidates=[];for(let gi=0;gi<r.length;gi++)for(let j=0;j<r[gi].length;j++){const id=r[gi][j];if(raw[id].length&&!r[gi].some((v,k)=>j!==k&&anch[id*n+v]))candidates.push([gi,j])}const pick=candidates.length?candidates[rand(candidates.length)]:[rand(r.length),0];const [ai,a]=pick,A=r[ai],x=A[a];const bi=rand(r.length);if(ai===bi)continue;const B=r[bi],b=rand(B.length),y=B[b];if(A.some((v,j)=>j!==a&&blocked[v*n+y])||B.some((v,j)=>j!==b&&blocked[v*n+x]))continue;A[a]=y;B[b]=x;const m=evaluate(schedule);const safe=m.uniquePairs>=best.uniquePairs&&m.minContacts>=best.minContacts&&m.interestAnchors>=best.interestAnchors&&m.guestsWithAnchor>=best.guestsWithAnchor&&m.maxContacts-m.minContacts<=best.maxContacts-best.minContacts&&m.affinity>=best.affinity;const gain=m.uniquePairs>best.uniquePairs||m.minContacts>best.minContacts||m.interestAnchors>best.interestAnchors||m.guestsWithAnchor>best.guestsWithAnchor||m.affinity>best.affinity||m.maxContacts-m.minContacts<best.maxContacts-best.minContacts;if(safe&&gain){best=m;accepted++}else{A[a]=x;B[b]=y}}
 return {...base,schedule:schedule.map(r=>r.map(g=>g.map(i=>ids[i]))),metrics:best,baseline,accepted,unpersonalized:initial,algorithm:base.algorithm+' + weighted affinity + fairness-preserving targeted search',optimalUniquePairs:best.uniquePairs===best.upperBound};
}
export function suggest(actor,guests,blocks,signals){
 if(!actor.consent||actor.revoked||!actor.checkedIn)return [];
 const avoid=new Set(blocks.map(x=>key(...x))),mine=new Set(actor.interests||[]),eligible=guests.filter(b=>!b.revoked&&b.checkedIn&&b.consent),freq=new Map();
 for(const b of eligible)for(const tag of new Set(b.interests||[]))freq.set(tag,(freq.get(tag)||0)+1);
 const weight=tag=>1+Math.log((eligible.length+1)/((freq.get(tag)||0)+1));
 const pool=eligible.filter(b=>b.id!==actor.id&&!avoid.has(key(actor.id,b.id))).map(b=>{const other=new Set(b.interests||[]),shared=[...other].filter(x=>mine.has(x)).sort((a,b)=>weight(b)-weight(a)||a.localeCompare(b)),union=[...new Set([...mine,...other])],den=union.reduce((s,x)=>s+weight(x),0),similarity=den?shared.reduce((s,x)=>s+weight(x),0)/den:0;const goal=!!actor.goal&&actor.goal===b.goal,participation=!!actor.participation&&actor.participation===b.participation;const reason=shared.length?'Shared interests: '+shared.slice(0,3).join(', '):goal?'Similar reason for attending':participation?'Similar activity preference':'Meet someone with a different perspective';return {id:b.id,alias:b.nickname||b.code,shared,reason,score:similarity+.12*Number(goal)+.08*Number(participation),requested:signals.some(p=>p[0]===actor.id&&p[1]===b.id)}});
 const result=[],covered=new Set();while(pool.length&&result.length<8){pool.sort((a,b)=>{const value=x=>x.score+.06*x.shared.filter(t=>!covered.has(t)).length/Math.max(1,x.shared.length);return value(b)-value(a)||a.id.localeCompare(b.id)});const {score,...next}=pool.shift();result.push(next);for(const t of next.shared)covered.add(t)}return result;
}
