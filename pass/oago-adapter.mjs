// Server-only adapter. Runtime is built from the pinned private repository.
import {draft,standard,graph,seat10,refineGroups,suggestOago10} from './oago-runtime.generated.mjs';
export const OAGO_REVISION='9081675ee5a99034f4e0dd4bbab45b79e5614ae2';
export {suggestOago10};
export const HELP_TOPICS=Object.freeze(['graphic design','web development','digital marketing','accounting','public speaking','photography','video editing','data analysis','entrepreneurship','music production']);
const helpSet=new Set(HELP_TOPICS);
const known=new Set('music finance technology design business photography travel movies books sports fashion food'.split(' '));
const pair=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const safeInterests=t=>t.optIn===true? [...new Set((Array.isArray(t.interests)?t.interests:[]).filter(x=>typeof x==='string'&&(known.has(x)||['approved','alias','qualified'].includes(standard.resolve(x).reason))).map(x=>x==='design'?'design interests':x))]:[];
function planOago(guests,avoid,size,rounds,seed=42,history=[],previous=[],neighbours=[],version=9){
 const fail=()=>({ok:false,error:'No safe group draft found. Review the roster or group size before publishing.'});
 try{
 const ids=new Set(guests.map(t=>t.id)); if(ids.size!==guests.length||guests.length<2||guests.length>200)return fail();
 const blocked=new Set(avoid.map(p=>pair(...p))),seat=new Set(neighbours.map(p=>pair(...p)));
 const people=guests.map(t=>({id:t.id,active:true,permissions:{group:true},personalize:t.optIn===true,interests:safeInterests(t),needs:t.optIn===true&&t.helpConsent===true&&helpSet.has(t.helpNeed)?[t.helpNeed]:[],offers:t.optIn===true&&t.helpConsent===true&&helpSet.has(t.helpOffer)?[t.helpOffer]:[],blocks:avoid.filter(p=>p.includes(t.id)).map(p=>p[0]===t.id?p[1]:p[0])}));
 const baseline=draft(people,'group',{size,rounds,seed,history,neighbours});
 let result=baseline;
 if(version===10&&previous.length){try{result=refineGroups(people,baseline,{history,previous,neighbours,seed})}catch{result=baseline}}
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
 return {ok:true,algorithm:result!==baseline?'OAGO 10':'OAGO 9',engine:'oago9',engineRevision:OAGO_REVISION,schedule:result.schedule,groupSizes:result.schedule[0].map(g=>g.length),metrics:{uniquePairs,repeatPairs:repeats,minContacts:Math.min(...counts),maxContacts:Math.max(...counts),meanContacts:2*uniquePairs/ids.size,totalPairSlots:slots,upperBound:Math.min(slots,ids.size*(ids.size-1)/2),violations:0,interestAnchors,eligibleGuestRounds,guestsWithAnchor:anchored.size,skillOpportunities,guestsHelped:helped.size,seatedNeighborRepeats:seatRepeats,retainedDraftPairs:retained}};
 }catch{return fail()}
}

export function planOago9(guests,avoid,size,rounds,seed,history,previous,neighbours){return planOago(guests,avoid,size,rounds,seed,history,previous,neighbours,9)}
export function planOago10(guests,avoid,size,rounds,seed,history,previous,neighbours){return planOago(guests,avoid,size,rounds,seed,history,previous,neighbours,10)}

// Existing event consent covers seat and introduction interests, not group-only help answers.
function scopedPeople(guests,blocks,purpose){
 const deny=new Map(guests.map(t=>[t.id,[]]));
 for(const [a,b] of blocks){deny.get(a)?.push(b);deny.get(b)?.push(a)}
 return guests.map(t=>({id:t.id,active:!t.revoked,personalize:t.consent===true,permissions:{[purpose]:purpose==='seat'||t.consent===true},interests:safeInterests({...t,optIn:t.consent===true}),goals:t.consent===true&&t.goal?[t.goal]:[],blocks:deny.get(t.id)}));
}
export function seatOago9(guests,blocks,rows,width,previous,seed,legacy){
 const cap=rows*width,ids=new Set(guests.map(t=>t.id)),banned=new Set(blocks.map(x=>pair(...x))),locked=previous?.published===true;
 const valid=slots=>Array.isArray(slots)&&slots.length===cap&&slots.filter(Boolean).length===ids.size&&new Set(slots.filter(Boolean)).size===ids.size&&slots.every((id,i)=>!id||ids.has(id)&&slots.slice(i-i%width,i-i%width+width).every(other=>!other||id===other||!banned.has(pair(id,other))))&&(!locked||previous.slots.every((id,i)=>!ids.has(id)||slots[i]===id));
 const base=legacy(guests,blocks,rows,width,previous,seed);
 try{
 const people=scopedPeople(guests,blocks,'seat'),g=graph(people,{purpose:'seat',wordHints:false}),index=new Map(g.nodes.map((n,i)=>[n.id,i]));
 const weight=(a,b)=>g.adj[index.get(a)]?.get(index.get(b))?.w??0;
 const measure=slots=>{let anchors=0,value=0,pairs=0;for(let i=0;i<slots.length;i++){const a=slots[i];if(!a)continue;const l=i%width?slots[i-1]:null,r=i%width<width-1?slots[i+1]:null;anchors+=Number(weight(a,l)>0||weight(a,r)>0);if(r){pairs++;value+=weight(a,r)}}return{anchors,value,pairs}};
 const cmp=(a,b)=>a.anchors-b.anchors||a.value-b.value||a.pairs-b.pairs;
 let best=base.ok&&valid(base.slots)?base.slots.slice():null,metric=best?measure(best):null,selected='guarded-existing';
 if(!locked&&guests.length>=2){
  const result=draft(people,'seat',{size:width,capacity:cap,rounds:1,seed,attempts:4});
  const slots=result.ok?result.schedule?.[0]?.flat():null;
  if(valid(slots)){const m=measure(slots);if(!metric||cmp(m,metric)>=0){best=slots.slice();metric=m;selected='oago-seat'}}
 }
 if(!best)return {ok:false,error:'No safe seating arrangement found. Review restrictions or add spare seats.'};
 // OAGO graph guides bounded exchanges; never move a previously published assignment.
 const movable=best.map((_,i)=>i).filter(i=>!locked||!ids.has(previous.slots[i]));
 let state=seed>>>0,accepted=0;
 const rnd=n=>Math.floor(((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)*n);
 for(let t=0;t<Math.min(600,guests.length*6)&&movable.length>1;t++){
  const i=movable[rnd(movable.length)],j=movable[rnd(movable.length)];if(i===j||best[i]===best[j])continue;
  [best[i],best[j]]=[best[j],best[i]];
  if(valid(best)){const m=measure(best);if(cmp(m,metric)>0){metric=m;accepted++;continue}}
  [best[i],best[j]]=[best[j],best[i]];
 }
 if(!valid(best))return {ok:false,error:'Seat verification failed'};
 return {ok:true,slots:best,metrics:{...metric,eligible:people.filter(x=>x.interests.length).length,algorithm:'OAGO 9 / inherited seating + guarded row constraints',engine:'oago9',selected,accepted,baseline:base.ok?measure(base.slots):metric}};
 }catch{return base.ok&&valid(base.slots)?{...base,metrics:{...base.metrics,engine:'legacy',selected:'verified-fallback'}}:{ok:false,error:'No safe seating arrangement found'}}
}
export function seatOago10(guests,blocks,rows,width,previous,seed,legacy){
 const people=scopedPeople(guests,blocks,'seat').map((p,i)=>({...p,checkedIn:!!guests[i].checkedIn}));
 return seat10(people,{rows,width,previous,seed,fallback:()=>seatOago9(guests,blocks,rows,width,previous,seed,legacy)});
}
export function suggestOago9(actor,guests,blocks,signals,encounters,legacy){
 if(!actor.consent||actor.revoked||!actor.checkedIn)return [];
 const baseline=legacy(actor,guests,blocks,signals,encounters);
 try{
  const banned=new Set(blocks.map(p=>pair(...p))),outgoing=new Set(signals.filter(p=>p[0]===actor.id).map(p=>p[1])),incoming=new Set(signals.filter(p=>p[1]===actor.id).map(p=>p[0]));
  const eligible=guests.filter(t=>t.id!==actor.id&&t.consent===true&&!t.revoked&&t.checkedIn&&!banned.has(pair(actor.id,t.id))&&!(outgoing.has(t.id)&&incoming.has(t.id)));
  const people=scopedPeople([actor,...eligible],blocks,'connection');
  // A one-to-many recommendation screen is not a one-to-one matching assignment.
  // Restrict the private graph to the requesting actor's eligible edges.
  people[0].allow=eligible.map(t=>t.id);
  for(const t of people.slice(1)){t.allow=[actor.id];if(encounters.has(pair(actor.id,t.id)))t.met=[actor.id]}
  const g=graph(people,{purpose:'connection',wordHints:false}),map=new Map(baseline.map((x,i)=>[x.id,{x,i}]));
  const ranked=eligible.map((t,i)=>{const edge=g.adj[0].get(i+1),old=map.get(t.id),shared=g.nodes[0].topics.filter(x=>g.nodes[i+1].topics.includes(x));
    return {id:t.id,alias:t.nickname||'Guest',shared,reason:shared.length?'Shared interests: '+shared.slice(0,3).join(', '):edge?.goal?'Similar reason for attending':old?.x.reason||'Meet someone with a different perspective',requested:outgoing.has(t.id),score:edge?.w??0,tie:old?.i??999};
  }).sort((a,b)=>b.score-a.score||a.tie-b.tie||a.id.localeCompare(b.id));
  return ranked.slice(0,8).map(({score,tie,...x})=>x);
 }catch{return baseline}
}
export function pulseOago9(guests){
 try{
 const people=scopedPeople(guests,[],'pulse');
 const menu=[...new Set([...known].map(x=>x==='design'?'design interests':x))];
 return draft(people,'pulse',{menu}).map(([name,count])=>({name:name==='design interests'?'design':name,count}));
 }catch{return []}
}

export function playOago9(guests,blocks,seconds,history=[],neighbours=[]){
 const list=guests.filter(t=>!t.revoked&&t.checkedIn&&t.playConsent===true&&t.consent===true);
 if(list.length<2||list.length>200)return {ok:false,reason:'At least two checked-in guests must opt into conversation activities.'};
 try{
 const people=scopedPeople(list,blocks,'play').map(t=>({...t,activities:['conversation']}));
 const result=draft(people,'play',{size:3,rounds:1,seed:42,activity:'conversation',minutes:Math.floor(seconds/60),duration:Math.floor(seconds/60),history,neighbours});
 const groups=result.schedule?.[0],ids=new Set(list.map(t=>t.id)),banned=new Set(blocks.map(p=>pair(...p)));
 if(!result.ok||!Array.isArray(groups)||groups.flat().length!==ids.size||new Set(groups.flat()).size!==ids.size||groups.flat().some(id=>!ids.has(id))||groups.some(g=>g.length<2||g.length>3||g.some((a,i)=>g.slice(0,i).some(b=>banned.has(pair(a,b))))))return {ok:false,reason:'No safe activity draft without isolated guests. Review the room.'};
 return {ok:true,groups,engine:'oago9'};
 }catch{return {ok:false,reason:'No safe activity draft.'}}
}
export function passportOago9(actor,guests,blocks,signals){
 if(!actor.consent||!actor.followUpConsent||!actor.checkedIn||actor.revoked)return [];
 try{
 const likes=new Set(signals.map(([a,b])=>a+'|'+b)),banned=new Set(blocks.map(p=>pair(...p)));
 const eligible=guests.filter(t=>t.id!==actor.id&&t.consent===true&&t.followUpConsent===true&&t.checkedIn&&!t.revoked&&!banned.has(pair(actor.id,t.id))&&likes.has(actor.id+'|'+t.id)&&likes.has(t.id+'|'+actor.id));
 const people=scopedPeople([actor,...eligible],blocks,'passport');
 people[0].allow=eligible.map(t=>t.id);people[0].followUp=eligible.map(t=>t.id);
 for(const t of people.slice(1)){t.allow=[actor.id];t.followUp=[actor.id]}
 const result=draft(people,'passport');
 return (result.pairs||[]).filter(x=>x.ids.includes(actor.id)).map(x=>x.ids.find(id=>id!==actor.id)).filter(id=>eligible.some(t=>t.id===id));
 }catch{return []}
}

// OAGO graph scores safe seat moves. No private preference text reaches the UI.
export function rankSeatMoves(guest,people,blocks,slots,width,moves){
 try{
  const g=graph(scopedPeople(people,blocks,'seat'),{purpose:'seat',wordHints:false}),idx=new Map(g.nodes.map((n,i)=>[n.id,i])),arrived=new Set(people.filter(t=>t.checkedIn).map(t=>t.id));
  const w=(a,b)=>g.adj[idx.get(a)]?.get(idx.get(b))?.w??0;
  const peopleById=new Map(people.map(t=>[t.id,t])),topics=new Map(g.nodes.map(n=>[n.id,n.topics]));
  function evidence(id,at,layout){const own=topics.get(id)||[],neighbors=[at-1,at+1].filter(i=>i>=0&&Math.floor(i/width)===Math.floor(at/width)&&layout[i]).map(i=>layout[i]),known=neighbors.filter(v=>peopleById.get(v)?.consent===true&&(topics.get(v)||[]).length),shared=own.length&&known.some(v=>own.some(t=>(topics.get(v)||[]).includes(t)));return !own.length||!known.length?'unknown':shared?'match':'different'}
  function score(id,at,layout){let n=0;for(const i of [at-1,at+1])if(i>=0&&Math.floor(i/width)===Math.floor(at/width)&&layout[i])n+=w(id,layout[i])*(arrived.has(layout[i])?2:1);return n}
  return moves.map(m=>{const a=slots.slice(),from=a.indexOf(guest.id),other=a[m.index];if(from>=0)a[from]=null;a[m.index]=guest.id;if(other&&other!==guest.id)a[m.replacement]=other;return {...m,advice:evidence(guest.id,m.index,a),score:score(guest.id,m.index,a)+(other&&other!==guest.id?score(other,m.replacement,a)*.5:0)}}).sort((a,b)=>Number(!!a.swap)-Number(!!b.swap)||Number(b.advice==='match')-Number(a.advice==='match')||Number(a.advice==='different')-Number(b.advice==='different')||b.score-a.score||a.index-b.index)
 }catch{return moves.slice().sort((a,b)=>Number(!!a.swap)-Number(!!b.swap)||a.index-b.index)}
}
