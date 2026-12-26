import {rehearsalMoney} from './rehearsal-money.mjs';
import {doorPath,handleDoor} from './door.mjs';
// Named stage-service only. No production DB access, customer PII, secrets, or invitations.
import {INTERNAL_ORIGIN,linkedHelpers as H,slugOK} from './pilot.mjs';
import {practiceScan} from './practice-scan.mjs';
const DEMO=/^(?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39}$/;
const PATH=/^\/pilot-api\/native-events\/((?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39})\/rehearsal-bookings(\/check-in)?$/;
const MONEY=/^\/pilot-api\/native-events\/((?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39})\/rehearsal-money$/;
const GUEST=/^[a-f0-9]{16}$/;
const PROGRAMME='PRIVATE PAYSTACK PILOT; NO REAL ADMISSION';
const empty=(nativeSlug,linked=false)=>({mode:'rehearsal',nativeSlug,linked,registered:0,checkedIn:0,sold:0,onlineSold:0,gateSold:0,capacity:0,remaining:0,held:0,tiers:[],guests:[]});
const need=H.requireThat, dbq=(db,s,...args)=>db.prepare(s).bind(...args);
// Materializing the bounded (<=200 tickets) projection prevents repeatedly decoding native JSON in integrity checks.
const lnk=`WITH mapped AS MATERIALIZED (
 SELECT n.pilot_slug,p.state FROM pilot_native_links n JOIN pilot_events e ON e.slug=n.pilot_slug
 LEFT JOIN pass_events p ON p.slug=n.pilot_slug WHERE n.native_slug=?1
), tickets AS MATERIALIZED (
 SELECT json_extract(j.value,'$.id') id,json_extract(j.value,'$.name') label,
        json_extract(j.value,'$.checkedIn') arrived,json_extract(j.value,'$.revoked') revoked,
        json_extract(j.value,'$.reference') ref,json_extract(j.value,'$.code') door
 FROM mapped m JOIN json_each(m.state,'$.tickets') j
), assigned AS MATERIALIZED (
 SELECT t.*,o.tier_id,o.channel,pt.name tierName,json_extract(o.details,'$.contact.email') buyerMail,json_extract(o.details,'$.contact.whatsapp') buyerWa,json_type(o.details,'$.contact') hasBuyer FROM mapped m
 JOIN pilot_orders o ON o.event_slug=m.pilot_slug AND o.state='issued' AND o.reserved=1
 JOIN pilot_tiers pt ON pt.event_slug=m.pilot_slug AND pt.id=o.tier_id
 JOIN tickets t ON t.ref=o.reference
), integrity AS (
 SELECT NOT EXISTS (SELECT 1 FROM mapped m JOIN pilot_orders o ON o.event_slug=m.pilot_slug AND o.state='issued' AND o.reserved=1
   WHERE o.quantity<>(SELECT COUNT(*) FROM tickets t WHERE t.ref=o.reference))
 AND NOT EXISTS (SELECT 1 FROM tickets t WHERE NOT EXISTS (SELECT 1 FROM assigned a WHERE a.id=t.id AND a.ref=t.ref))
 AND NOT EXISTS (SELECT 1 FROM tickets GROUP BY id HAVING COUNT(*)<>1 OR id IS NULL OR length(id)<>16 OR id GLOB '*[^0-9a-f]*') AS valid
), stock AS (
 SELECT t.id,t.name,t.capacity,t.rowid ordinal,
 COALESCE(SUM(CASE WHEN o.reserved=1 AND o.state='issued' AND o.channel='online' THEN o.quantity ELSE 0 END),0) online,
 COALESCE(SUM(CASE WHEN o.reserved=1 AND o.state='issued' AND o.channel='gate' THEN o.quantity ELSE 0 END),0) gate,
 COALESCE(SUM(CASE WHEN o.reserved=1 AND o.state<>'issued' THEN o.quantity ELSE 0 END),0) held
 FROM mapped m JOIN pilot_tiers t ON t.event_slug=m.pilot_slug
 LEFT JOIN pilot_orders o ON o.event_slug=t.event_slug AND o.tier_id=t.id GROUP BY t.id,t.name,t.capacity,t.rowid
)`;
const marker=`(state IS NULL OR (json_extract(state,'$.edition')='TEST ONLY' AND json_extract(state,'$.programme')=?2 AND COALESCE(json_type(state,'$.pilotBaseline'),'null')='null'))`;
const totalsSQL=lnk+` SELECT pilot_slug, ${marker} AS isolated,
 (SELECT json_group_array(json_object('id',id,'name',name,'capacity',capacity,'online',online,'gate',gate,'held',held)) FROM (SELECT * FROM stock ORDER BY ordinal)) AS tiers,
 (SELECT valid FROM integrity) AS valid,(SELECT COUNT(*) FROM assigned) AS issued_passes,
 (SELECT json_group_array(json_object('id',id,'name',substr(label,1,80),'buyerEmail',buyerMail,'buyerWhatsApp',buyerWa,'tierId',tier_id,'tierName',tierName,'channel',channel,'checkedIn',CASE WHEN arrived>0 THEN 1 ELSE 0 END)) FROM (SELECT * FROM assigned WHERE COALESCE(revoked,0)=0 ORDER BY tierName,id)) AS guests
 FROM mapped`;
const oneSQL=lnk+` SELECT m.pilot_slug, ${marker} AS isolated, (SELECT valid FROM integrity) AS valid,json_extract(m.state,'$.completedAt') AS completedAt,json_extract(m.state,'$.rehearsalEnd') AS rehearsalEnd,json_extract(m.state,'$.endsAt') AS endsAt,a.arrived, a.door
 FROM mapped m JOIN assigned a ON a.id=?3 AND COALESCE(a.revoked,0)=0 LIMIT 2`;
export function rehearsalPath(path){return PATH.test(path)||MONEY.test(path)||doorPath(path)}
export async function rehearsalBookings(request,e){
 try{
  if(doorPath(new URL(request.url).pathname))return handleDoor(request,e,{lnk,marker,PROGRAMME});
  const u=new URL(request.url),money=MONEY.exec(u.pathname),m=money||PATH.exec(u.pathname);
  need(u.origin===INTERNAL_ORIGIN&&m&&!u.search&&!u.hash,404,'Not found');
  const slug=m[1],mutation=!!m[2];
  need(request.method===(mutation?'POST':'GET'),405,'Method not allowed');
  need(e?.PASS_DB?.prepare&&e.PASS_DB.batch&&!e.DATABASE_URL,503,'Rehearsal storage unavailable');
  need(!e.PAYSTACK_SECRET_KEY||/^sk_test_[A-Za-z0-9_-]+$/.test(e.PAYSTACK_SECRET_KEY),503,'Test service required');
  need(H.actorOK(request.headers.get('X-Pilot-Staff'))&&DEMO.test(slug)&&request.headers.get('X-Pilot-Rehearsal-Scope')===slug,403,'Authorized rehearsal event required');
  const db=e.PASS_DB;
  if(money)return await rehearsalMoney(db,slug,PROGRAMME,H,slugOK);
  if(!mutation){
   const row=await dbq(db,totalsSQL,slug,PROGRAMME).first();if(!row)return H.json(empty(slug));
   need(slugOK(row.pilot_slug)&&row.isolated===1,503,'Rehearsal bookings unavailable');
   const out=empty(slug,true), ids=new Set();
   for(const t of JSON.parse(row.tiers)){
    const {id,name,capacity,online,gate,held}=t,sold=online+gate,remaining=capacity-sold-held;
    need(Number.isSafeInteger(remaining)&&remaining>=0,503,'Ticket inventory needs reconciliation');
    out.tiers.push({id,name,capacity,sold,onlineSold:online,gateSold:gate,held,remaining});
    out.sold+=sold;out.onlineSold+=online;out.gateSold+=gate;out.held+=held;out.capacity+=capacity;out.remaining+=remaining;
   }
   // A partial/invalid projection should never turn into an apparent zero.
   need(row.valid===1&&row.issued_passes===out.sold,503,'Ticket records need reconciliation');
   for(const g of JSON.parse(row.guests)){
    need(GUEST.test(g.id)&&!ids.has(g.id),503,'Ticket records need reconciliation');ids.add(g.id);
    g.name=String(g.name||'Guest').slice(0,80);g.checkedIn=!!g.checkedIn;g.source='paystack-test';out.guests.push(g);out.registered++;if(g.checkedIn)out.checkedIn++;
   }
   return H.json(out);
  }
  const b=await H.body(request);H.exact(b,['id']);need(typeof b.id==='string'&&GUEST.test(b.id),400,'Select a rehearsal booking');
  const read=async()=>{const rows=(await dbq(db,oneSQL,slug,PROGRAMME,b.id).all()).results;need(rows.length===1&&rows[0].isolated===1&&slugOK(rows[0].pilot_slug),404,'Rehearsal booking not found');need(rows[0].valid===1,503,'Ticket records need reconciliation');return rows[0]};
  const target=await read();
  if(target.arrived)return H.json({checkedIn:true,alreadyCheckedIn:true});
  need(!target.completedAt&&!target.rehearsalEnd&&(!target.endsAt||target.endsAt>Date.now()),409,'Rehearsal check-in is closed for this event');
  // Use the unchanged, stage-only native scanner. Do not surface pass codes.
  const result=await practiceScan(e,{nativeSlug:slug,slug:target.pilot_slug,id:b.id,door:target.door});
  if(result.ok)return H.json({checkedIn:true,alreadyCheckedIn:false});
  if(result.status===409&&(await read()).arrived)return H.json({checkedIn:true,alreadyCheckedIn:true});
  const msg=(await result.json()).error;
  return H.json({error:msg||'Rehearsal check-in unavailable'},result.status);
 }catch(e){return H.json({error:e.status?e.message:'Rehearsal bookings unavailable'},e.status||503)}
}

export const roomSQL=lnk+` SELECT pilot_slug,${marker} AS isolated,(SELECT valid FROM integrity) AS valid,
 (SELECT json_group_array(json(item)) FROM (SELECT json_set(j.value,'$.needsChoice',CASE WHEN a.hasBuyer='object' THEN 1 ELSE 0 END) AS item FROM mapped m,json_each(m.state,'$.tickets') j JOIN assigned a ON a.id=json_extract(j.value,'$.id') WHERE COALESCE(a.revoked,0)=0 ORDER BY CAST(j.key AS INTEGER))) guests FROM mapped`;
