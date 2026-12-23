// First-party rehearsal check-in accepts a previously authorized, stage-bound ticket only.
// This adapter cannot fetch an arbitrary native operation, edit the real admission clock,
// read an original event, or run writes proposed by other native actions.
import {nativeCall,PILOT_SLUG} from './native-atomic.mjs';
const READ='SELECT version,state FROM pass_events WHERE slug=?',WRITE='UPDATE pass_events SET state=?,version=version+1 WHERE slug=? AND version=?';
const PROGRAMME='PRIVATE PAYSTACK PILOT; NO REAL ADMISSION', equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const E=s=>Object.assign(new Error(s),{status:503});
export async function practiceScan(env,{nativeSlug,slug,id,door,admission=door,operation='scan'}){
 if(!['scan','scan-preview'].includes(operation)||typeof admission!=='string'||admission.length>120||!/^(?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39}$/.test(nativeSlug)||!PILOT_SLUG.test(slug)||!/^[a-f0-9]{16}$/.test(id)||typeof door!=='string'||!door||env.DATABASE_URL||!env.PASS_DB?.prepare||!env.PASS_DB?.batch)throw E('Isolated rehearsal operation required');
 let snapshot=null;
 const db=env.PASS_DB;
 const adapter={prepare(sql){return {bind(...args){
  if(sql===READ&&args.length===1&&args[0]===slug)return {first:async()=>{
    const row=await db.prepare(READ).bind(slug).first();if(!row)throw E('Missing rehearsal event');
    const s=JSON.parse(row.state);
    if(s.edition!=='TEST ONLY'||s.programme!==PROGRAMME||s.pilotBaseline||s.completedAt||s.rehearsalEnd)throw E('Rehearsal event unavailable');
    const matches=s.tickets.filter(t=>t.id===id&&t.code===door&&!t.revoked);
    if(matches.length!==1)throw E('Rehearsal ticket changed');
    snapshot={state:s,version:row.version};
    // The original native engine has a first-class pilot mode which opens practice
    // doors. Activate that mode ONLY on this read copy of the synthetic event.
    return {version:row.version,state:JSON.stringify({...s,pilotBaseline:{}})};
  }};
  if(operation==='scan'&&sql===WRITE&&args.length===3&&args[1]===slug&&snapshot&&args[2]===snapshot.version)return {run:async()=>{
    const old=snapshot.state,next=JSON.parse(args[0]),prior=old.tickets.find(t=>t.id===id),after=next.tickets.find(t=>t.id===id);
    if(!prior||prior.checkedIn||!Number.isSafeInteger(after?.checkedIn)||after.checkedIn<=0||!Array.isArray(next.audit)||!equal(next.pilotBaseline,{}))throw E('Unexpected rehearsal attendance change');
    // Construct the expected, minimum semantic delta; reject unexpected future native mutations.
    const approved=structuredClone(old);
    approved.tickets.find(t=>t.id===id).checkedIn=after.checkedIn;
    approved.audit=next.audit;
    if(!old.round&&old.plan?.mode==='checked-in'){
     approved.plan=null;approved.roundEndsAt=null;approved.roundPaused=false;
     approved.planRevision??=old.plan.revision??0;
     if(Object.hasOwn(next,'groupHint'))approved.groupHint=next.groupHint;else delete approved.groupHint;
    }
    if(old.seating){approved.seating.revision=(old.seating.revision??0)+1}
    delete next.pilotBaseline;
    if(!equal(approved,next))throw E('Rehearsal scanner needs a compatibility review');
    const sql=WRITE+` AND EXISTS(SELECT 1 FROM pilot_native_links l JOIN pilot_orders o ON o.event_slug=l.pilot_slug WHERE l.native_slug=? AND l.pilot_slug=? AND o.reference=? AND o.state='issued' AND o.reserved=1)`;
    return db.prepare(sql).bind(JSON.stringify(approved),slug,snapshot.version,nativeSlug,slug,prior.reference).run();
  }};
  throw E('Unknown rehearsal scanner storage operation');
 }}}};
 return nativeCall(env,slug,operation,{staff:true,body:{admission,confirmed:operation==='scan'},db:adapter});
}
