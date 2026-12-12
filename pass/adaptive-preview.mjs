// OffScript Adapt: read-only staff preview, no actual seat or programme writes.
// Uses virtual fixed seats solely to run the grouping component of the research planner.
import {propose} from './adaptive-planner.mjs';
export function adaptivePreview(s,revision){
 const hold=reason=>({status:'hold',revision,reason});
 if(!Number.isSafeInteger(revision)||revision<0)return hold('Refresh the event before reviewing a proposal.');
 if(s.completedAt||s.rehearsalEnd)return hold('This event is closed or paused for rehearsal.');
 const guests=s.tickets.filter(t=>!t.revoked&&t.checkedIn).map(t=>({id:t.id,consent:t.consent===true,interests:t.consent===true&&Array.isArray(t.interests)?t.interests:[]}));
 if(guests.length<2||guests.length>200)return hold('Review after at least two guests check in (200 guest pilot limit).');
 const round=s.round||0,plan=s.plan;
 if(plan?.mode!=='checked-in'||!Array.isArray(plan.schedule)||plan.schedule.length<=round||plan.schedule.length>12)return hold('Prepare a checked-in group draft first. Existing recovery remains available.');
 const history=s.publishedHistory||plan.schedule.slice(0,round);
 if(history.length!==round)return hold('Published round history needs review.');
 const roster=new Set(guests.map(g=>g.id)),size=s.groupDefaults?.size;
 if(!Number.isInteger(size)||size<2||size>12)return hold('Review the group size before previewing.');
 const blocks=(s.blocks||[]).filter(p=>Array.isArray(p)&&p.length===2&&p.every(a=>roster.has(a)));
 const activities=plan.schedule.slice(round).map((draft,i)=>{
   if(!Array.isArray(draft)||draft.some(g=>!Array.isArray(g)||g.length>12))throw Error('draft shape');
   const groups=draft.map(g=>g.slice()),capacities=groups.map(g=>Math.max(size,g.length));
   while(capacities.reduce((a,b)=>a+b,0)<guests.length){groups.push([]);capacities.push(size)}
   return {id:'r'+(round+i+1),start:i,min:1,duration:1,groups,capacities};
 });
 const snapshot={revision,guests:guests.map((g,i)=>({...g,fixed:i})),rows:guests.map(g=>[g.id]),blocks,history,now:0,end:activities.length,activities};
 let p;try{p=propose(snapshot)}catch{return hold('The existing draft or constraints need review. Use the original group tools.')}
 if(p.status!=='review')return hold('No bounded proposal found. Use the existing group review or repair tools.');
 const edge=(a,b)=>a<b?a+'|'+b:b+'|'+a,seen=new Set(),banned=new Set(blocks.map(([a,b])=>edge(a,b)));
 const record=(groups)=>{let repeats=0;for(const g of groups)for(let i=0;i<g.length;i++)for(let j=0;j<i;j++){const a=g[i],b=g[j];if(!roster.has(a)||!roster.has(b))continue;const k=edge(a,b);if(seen.has(k))repeats++;seen.add(k)}return repeats};
 for(const groups of history)record(groups);
 const rounds=[];let changes=0,arrivals=0,repeats=0,solo=0;
 for(const [i,r] of p.rounds.entries()){
   const ids=r.groups.flat(),caps=activities[i].capacities;
   if(ids.length!==roster.size||new Set(ids).size!==roster.size||ids.some(a=>!roster.has(a))||r.groups.some((g,j)=>g.length>caps[j]||g.some((a,k)=>g.slice(0,k).some(b=>banned.has(edge(a,b))))))return hold('Proposal did not pass the final roster and exclusion checks.');
   const repeatPairs=record(r.groups),singletons=r.groups.filter(g=>g.length===1).length;
   repeats+=repeatPairs;solo+=singletons;changes+=r.changes.moves;arrivals+=r.changes.arrivals;
   rounds.push({round:round+i+1,groups:r.groups,changes:r.changes.moves,arrivals:r.changes.arrivals,repeatPairs,singletons});
 }
 return {status:'review',revision,planRevision:plan.revision??0,strategy:p.strategy,guestCount:guests.length,groupChanges:changes,arrivalAssignments:arrivals,repeatPairs:repeats,singletons:solo,rounds};
}
