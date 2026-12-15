// Server-only adapter. Runtime is built from the pinned private repository.
import {draft,standard} from './oago-runtime.generated.mjs';
export const OAGO_REVISION='022f11756acc5f4ffbcbdcac4447e9706248a3e3';
export const HELP_TOPICS=Object.freeze(['graphic design','web development','digital marketing','accounting','public speaking','photography','video editing','data analysis','entrepreneurship','music production']);
const helpSet=new Set(HELP_TOPICS);
const known=new Set('music finance technology design business photography travel movies books sports fashion food'.split(' '));
const pair=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const safeInterests=t=>t.optIn===true? [...new Set((Array.isArray(t.interests)?t.interests:[]).filter(x=>typeof x==='string'&&(known.has(x)||['approved','alias','qualified'].includes(standard.resolve(x).reason))).map(x=>x==='design'?'design interests':x))]:[];
export function planOago9(guests,avoid,size,rounds,seed=42,history=[],previous=[],neighbours=[]){
 const fail=()=>({ok:false,error:'No safe group draft found. Review the roster or group size before publishing.'});
 try{
 const ids=new Set(guests.map(t=>t.id)); if(ids.size!==guests.length||guests.length<2||guests.length>200)return fail();
 const blocked=new Set(avoid.map(p=>pair(...p))),seat=new Set(neighbours.map(p=>pair(...p)));
 const people=guests.map(t=>({id:t.id,active:true,permissions:{group:true},personalize:t.optIn===true,interests:safeInterests(t),needs:t.optIn===true&&t.helpConsent===true&&helpSet.has(t.helpNeed)?[t.helpNeed]:[],offers:t.optIn===true&&t.helpConsent===true&&helpSet.has(t.helpOffer)?[t.helpOffer]:[],blocks:avoid.filter(p=>p.includes(t.id)).map(p=>p[0]===t.id?p[1]:p[0])}));
 const result=draft(people,'group',{size,rounds,seed,history,neighbours});
 if(!result.ok||!Array.isArray(result.schedule)||result.schedule.length!==rounds)return fail();
 const map=new Map(people.map(t=>[t.id,t])),seen=new Set(),contacts=new Map(people.map(t=>[t.id,new Set()])),anchored=new Set(),helped=new Set();
 let slots=0,repeats=0,interestAnchors=0,eligibleGuestRounds=0,skillOpportunities=0,seatRepeats=0,retained=0;
 const add=(a,b)=>{if(a===b||!ids.has(a)||!ids.has(b))return;slots++;const k=pair(a,b);if(seen.has(k))repeats++;else{seen.add(k);contacts.get(a).add(b);contacts.get(b).add(a)}};
 for(const r of history)for(const g of r)for(let i=0;i<g.length;i++)for(let j=0;j<i;j++)add(g[i],g[j]);
 for(const [ri,r] of result.schedule.entries()){
  if(!Array.isArray(r))return fail();const flat=r.flat();if(flat.length!==ids.size||new Set(flat).size!==ids.size||flat.some(id=>!ids.has(id)))return fail();
  const old=new Set();for(const g of previous[ri]||[])for(let i=0;i<g.length;i++)for(let j=0;j<i;j++)old.add(pair(g[i],g[j]));
  for(const g of r){if(!g.length||g.length>size)return fail();for(let i=0;i<g.length;i++){const a=g[i],p=map.get(a);if(p.interests.length)eligibleGuestRounds++;
   if(g.some(b=>b!==a&&p.interests.some(t=>map.get(b).interests.includes(t)))){interestAnchors++;anchored.add(a)}
   if(g.some(b=>b!==a&&p.needs.some(t=>map.get(b).offers.includes(t)))){skillOpportunities++;helped.add(a)}
   for(let j=0;j<i;j++){const b=g[j],k=pair(a,b);if(blocked.has(k))return fail();add(a,b);if(seat.has(k))seatRepeats++;if(old.has(k))retained++}
  }}
 }
 const counts=[...contacts.values()].map(s=>s.size),uniquePairs=seen.size;
 return {ok:true,algorithm:'OAGO 9',engine:'oago9',engineRevision:OAGO_REVISION,schedule:result.schedule,groupSizes:result.schedule[0].map(g=>g.length),metrics:{uniquePairs,repeatPairs:repeats,minContacts:Math.min(...counts),maxContacts:Math.max(...counts),meanContacts:2*uniquePairs/ids.size,totalPairSlots:slots,upperBound:Math.min(slots,ids.size*(ids.size-1)/2),violations:0,interestAnchors,eligibleGuestRounds,guestsWithAnchor:anchored.size,skillOpportunities,guestsHelped:helped.size,seatedNeighborRepeats:seatRepeats,retainedDraftPairs:retained}};
 }catch{return fail()}
}
