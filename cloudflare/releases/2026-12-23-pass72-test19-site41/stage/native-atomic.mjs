// Private TEST worker only. Do not bind the production DATABASE_URL here.
// Use the untouched archived native Worker to generate native claims, seating
// mutations, ticket IDs and admission state. Commit its exact proposed write
// together with the verified order receipt. No independent pass generator.
import native from './native.mjs';
export const STAGE_ORIGIN='https://offscript-pass-paystack-test.hayalowsventures.workers.dev';
export const PILOT_SLUG=/^pilot-[a-f0-9]{24}$/;
const REF=/^OS-T-[A-F0-9]{32}$/;
const READ='SELECT version,state FROM pass_events WHERE slug=?';
const WRITE='UPDATE pass_events SET state=?,version=version+1 WHERE slug=? AND version=?';
const PROGRAMME='PRIVATE PAYSTACK PILOT; NO REAL ADMISSION';
const dbOf=env=>{
  if(!env?.PASS_DB?.prepare||!env.PASS_DB.batch||env.DATABASE_URL||typeof env.PASS_SECRET!=='string'||env.PASS_SECRET.length<32||!env.PASS_ADMIN_KEY) throw Error('Isolated pilot bindings required');
  return env.PASS_DB;
};
function checkSlug(slug){if(typeof slug!=='string'||!PILOT_SLUG.test(slug))throw Error('Private pilot event required')}
const st=(db,sql,...args)=>db.prepare(sql).bind(...args);
function ne(env,db){return {PASS_DB:db,PASS_SECRET:env.PASS_SECRET,PASS_ADMIN_KEY:env.PASS_ADMIN_KEY,PASS_LOCAL:'1'}}
export async function nativeCall(env,slug,action,{body,staff=false,cookie,headers={},db}={}){
  checkSlug(slug);const database=db??dbOf(env);const h=new Headers(headers);h.set('Origin', STAGE_ORIGIN);
  if(body!==undefined)h.set('Content-Type','application/json');
  if(staff) h.set('Authorization','Bearer '+env.PASS_ADMIN_KEY);
  if(cookie)h.set('Cookie',cookie);
  return native.fetch(new Request(STAGE_ORIGIN+'/api/pass/'+slug+'/'+action,{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:JSON.stringify(body)}),ne(env,database),{waitUntil:()=>{}});
}
// Backend validates and canonicalizes startsAt in Ghana time (UTC), at the
// same minute precision supported by the native event scheduler. Reject any
// non-canonical input rather than let the native door open earlier than Team.
function nativeSchedule(startsAt){
  if(startsAt==null||startsAt==='')return {};
  if(typeof startsAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/.test(startsAt))throw Error('Canonical Ghana event minute required');
  const t=Date.parse(startsAt);
  if(!Number.isFinite(t)||new Date(t).toISOString()!==startsAt)throw Error('Invalid private event date');
  return {eventDate:startsAt.slice(0,10),opensAt:startsAt.slice(0,16)};
}
export async function createNativeEvent(env,event){
  const db=dbOf(env);checkSlug(event?.slug);
  if(typeof event.title!=='string'||!event.title.trim())throw Error('Title required');
  const title=('TEST • '+event.title.trim()).slice(0,100);
  const schedule=nativeSchedule(event.startsAt);
  const args={...schedule,title,edition:'TEST ONLY',programme:PROGRAMME,venue:String(event.venue||'Private pilot').slice(0,200)};
  // Sales windows are separate from the native doors-opening clock. Practice
  // admission now using an undated test event or a same-day one already open.
  // Only the first pilot enable uses this optional linked CAS, to couple the
  // native initial snapshot with the editorial state read by that enable.
  // A concurrent native metadata sync, disable or settings save can win; do
  // not create an obsolete native snapshot after the edit.
  let createDb=db;
  if(event.expectedPilotRevision!==undefined){
    const rev=event.expectedPilotRevision;
    if(!Number.isSafeInteger(rev)||rev<0)throw Error('Invalid pilot revision');
    const insert='INSERT INTO pass_events(slug,version,state) VALUES(?,0,?) ON CONFLICT(slug) DO NOTHING';
    const protectedInsert='INSERT INTO pass_events(slug,version,state) SELECT ?,0,? WHERE EXISTS(SELECT 1 FROM pilot_events WHERE slug=? AND revision=? AND enabled=0 AND title=? AND venue=? AND starts_at IS ?) ON CONFLICT(slug) DO NOTHING';
    createDb={prepare(sql){
      if(sql!==insert)throw Error('Native create contract changed; review required');
      return {bind:(slug,state)=>{if(slug!==event.slug)throw Error('Native create scope changed');return st(db,protectedInsert,slug,state,slug,rev,event.title,event.venue,event.startsAt??null)}}
    }};
  }
  const resp=await nativeCall(env,event.slug,'create',{body:args,staff:true,db:createDb});
  if(resp.status===201)return {slug:event.slug,created:true};
  if(resp.status===409){const row=await st(db,READ,event.slug).first();const s=JSON.parse(row?.state||'{}');
    if(s.title===title&&s.edition==='TEST ONLY'&&s.programme===PROGRAMME&&s.eventDate===(schedule.eventDate??null)&&s.opensAt===(schedule.opensAt?Date.parse(schedule.opensAt+':00Z'):null))return {slug:event.slug,created:false};
  }
  if(resp.status===409&&event.expectedPilotRevision!==undefined)throw Object.assign(Error('Pilot changed before enabling. Reopen its settings and try again.'),{status:409});
  throw Error('Private native event could not be created');
}
function expectedReceipt(row){const p=JSON.parse(row.receipt||'null');if(!p||!Array.isArray(p.passes)||p.passes.length!==row.quantity)throw Error('Recorded receipt needs review');return p}
function captureIssue(db,slug){
  let proposed=null; const wrapped={prepare(sql){return {bind(...args){
    if(sql===READ&&args.length===1&&args[0]===slug)return {first:async()=>{
      const row=await st(db,sql,...args).first();const s=JSON.parse(row?.state||'{}');if(s.edition!=='TEST ONLY'||s.programme!==PROGRAMME||s.pilotBaseline)throw Error('Expected untouched synthetic event');return row;
    }};
    if(sql===WRITE&&args.length===3&&args[1]===slug&&Number.isSafeInteger(args[2]))return {run:async()=>{
      if(proposed)throw Error('Native write pattern changed');proposed={state:args[0],version:args[2]};return {meta:{changes:1}};
    }};
    throw Error('Native issuance changed; review required');
  }}}};
  return {wrapped,record:()=>proposed};
}
export async function issueNativeAtomic(env,{slug,reference,amount,guests,transactionId,now=Date.now(),linkOrigin=STAGE_ORIGIN}){
  const db=dbOf(env);checkSlug(slug);
  if(!REF.test(reference)||!Array.isArray(guests)||guests.length<1||guests.length>12||!Number.isSafeInteger(amount)||amount<1||!['string','number'].includes(typeof transactionId)||(typeof transactionId==='number'&&!Number.isSafeInteger(transactionId))||!String(transactionId).trim()||!Number.isSafeInteger(now)||now<0||linkOrigin!==STAGE_ORIGIN)throw Error('Invalid private issuance parameters');
  const txn=String(transactionId), quantity=guests.length;
  const args=[reference,slug,txn,amount,quantity];
  const match="reference=? AND event_slug=? AND transaction_id=? AND amount=? AND quantity=?";
  const guard=match+" AND state='issuing' AND reserved=1";
  for(let attempt=0;attempt<5;attempt++){
    const current=await st(db,'SELECT state,receipt,quantity,reserved FROM pilot_orders WHERE '+match,...args).first();
    if(current?.state==='issued')return expectedReceipt(current);
    if(current?.state!=='issuing'||current.reserved!==1)throw Error('Order not eligible for issuance');
    const cap=captureIssue(db,slug);
    const resp=await nativeCall(env,slug,'issue',{body:{reference,amount,guests,verified:true},staff:true,db:cap.wrapped});
    if(resp.status!==201){
      const prior=await st(db,'SELECT state,receipt,quantity FROM pilot_orders WHERE '+match,...args).first();
      if(prior?.state==='issued')return expectedReceipt(prior);
      throw Error('Native issue refused ('+resp.status+')');
    }
    const r=await resp.json(), proposed=cap.record();if(!proposed||!Array.isArray(r.passes)||r.passes.length!==quantity)throw Error('Native contract changed');
    const passes=r.passes.map(p=>({name:p.name,code:p.code,link:linkOrigin+'/pass/?event='+slug+'#'+new URLSearchParams({code:p.code,claim:p.claim})}));
    const receipt={passes}, receiptJSON=JSON.stringify(receipt);
    // D1 batch is transaction-scoped. Statement 1 requires both the native
    // event version and the verified+reserved order. Statement 2 proves that
    // the exact native candidate is present before publishing the receipt; it
    // does not depend on connection-local SQLite changes() across statements.
    const [nativeWrite,receiptWrite]=await db.batch([
      st(db,WRITE+' AND EXISTS(SELECT 1 FROM pilot_orders WHERE '+guard+')',proposed.state,slug,proposed.version,...args),
      st(db,"UPDATE pilot_orders SET state='issued',receipt=?,updated=? WHERE "+guard+" AND EXISTS(SELECT 1 FROM pass_events WHERE slug=? AND version=? AND state=?)",
        receiptJSON,now,...args,slug,proposed.version+1,proposed.state),
      // Stop the transaction INSIDE SQLite on one-sided writes, including a
      // future trigger silently returning IGNORE. CASE evaluates lazily;
      // abs(INT64_MIN) is a documented SQLite error, forcing batch rollback.
      // A normal optimistic race changes neither side; it is safe to retry.
      st(db,`SELECT CASE WHEN
        EXISTS(SELECT 1 FROM pass_events WHERE slug=? AND version=? AND state=?)
        <> EXISTS(SELECT 1 FROM pilot_orders WHERE `+match+` AND state='issued' AND receipt=?)
        THEN abs(-9223372036854775808) ELSE 1 END AS atomic_pair`,
        slug,proposed.version+1,proposed.state,...args,receiptJSON)
    ]);
    if(nativeWrite?.meta?.changes===1&&receiptWrite?.meta?.changes===1)return receipt;
    if(nativeWrite?.meta?.changes!==0||receiptWrite?.meta?.changes!==0)throw Error('Inconsistent native transaction; review required');
    // A different writer updated the event; re-run the unchanged native
    // planner using the new version. If our own commit was already applied,
    // the idempotent order read returns exactly the original receipt.
  }
  throw Error('Pilot event changed; retry the same order');
}

// Backend service-binding handler MUST authenticate staff/roles/CSRF before
// calling this internal facade. The facade itself rechecks synthetic scope and
// never accepts raw account bindings, arbitrary native actions, or cookies.
const opsRead=new Set(['records','seating','host']);
const opsWrite=new Set(['seat-plan','seat-refresh','seat-publish','scan-preview','scan']);
const pick=(src,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(src||{},k)).map(k=>[k,src[k]]));
const noCache=(result,code=200)=>Response.json(result,{status:code,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
function safeSeating(s){return s?pick(s,['rows','perRow','published','assigned','dirty','updated','revision','waiting']):null}
function safeGuest(t){return {...pick(t,['id','checkedIn','revoked','type']),name:/^Test Guest\b/i.test(t?.name||'')?String(t.name).slice(0,70):'Pilot guest'}}
export async function pilotNativeOps(env,slug,action,{body}={}){
  const db=dbOf(env);if(!PILOT_SLUG.test(slug)||!(opsRead.has(action)||opsWrite.has(action)))return noCache({error:'Not found'},404);
  if(opsRead.has(action)&&body!==undefined||opsWrite.has(action)&&(!body||typeof body!=='object'||Array.isArray(body)))return noCache({error:'Method or body not allowed'},405);
  const row=await st(db,READ,slug).first();const state=row?JSON.parse(row.state):null;if(!state||state.edition!=='TEST ONLY'||state.programme!==PROGRAMME||state.pilotBaseline)return noCache({error:'Not found'},404);
  let b;
  if(action==='seat-plan')b=pick(body,['rows','perRow','seed']);
  if(action==='seat-refresh')b={};
  if(action==='seat-publish')b=pick(body,['expectedRevision']);
  if(action==='scan'||action==='scan-preview'){
    if(body.code!=null&&body.admission!=null)return noCache({error:'Use either a QR or a manual code'},400);
    b=pick(body,['admission','confirmed']);if(body.code!=null)b.admission=body.code;
  }
  const res=await nativeCall(env,slug,action,{staff:true,body:b,db}), out=await res.json();
  if(!res.ok)return noCache({error:out.error||'Unable to complete pilot operation'},res.status);
  if(action==='records')return noCache({booked:out.tickets?.filter(t=>!t.revoked).length??0, checkedIn:out.tickets?.filter(t=>t.checkedIn&&!t.revoked).length??0,
    payments:(out.payments||[]).map(p=>pick(p,['reference','amount','quantity','verifiedAt'])),tickets:(out.tickets||[]).map(safeGuest)});
  if(action==='host')return noCache({event:pick(out.event,['title','edition','phase','eventDate','opensAt','endsAt']), booked:state.tickets.filter(t=>!t.revoked).length,checkedIn:state.tickets.filter(t=>t.checkedIn&&!t.revoked).length, seating:safeSeating(state.seating),round:state.round||0});
  if(action==='scan'||action==='scan-preview')return noCache({ticket:safeGuest(out.ticket),seat:out.seat?pick(out.seat,['label','row','seat']):null,checkedIn:!!out.ticket?.checkedIn});
  const seating=safeSeating(out.seating);
  if(seating){const byId=new Map(state.tickets.filter(t=>!t.revoked).map(t=>[t.id,safeGuest(t)]));seating.seats=(out.seating.slots||[]).map((id,index)=>({row:Math.floor(index/seating.perRow)+1,seat:index%seating.perRow+1,occupied:!!id,guest:id?byId.get(id)?.name||'Pilot guest':null}));}
  return noCache({seating});
}
