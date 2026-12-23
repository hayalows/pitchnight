// Named private stage binding only, for Team's deliberately selected checkout rehearsal scanner.
import {INTERNAL_ORIGIN,linkedHelpers as H,slugOK} from './pilot.mjs';
import {practiceScan} from './practice-scan.mjs';
const PATH=/^\/pilot-api\/native-events\/(demo-00[12])\/rehearsal-door\/(summary|resolve|preview|confirm)$/;
export const doorPath=p=>PATH.test(p);
const bad='No matching checkout rehearsal pass for this event.';
const check=H.requireThat, CODE=/^[A-Z0-9]{8}$/, SIGNED=/^([a-f0-9]{16})\.[a-f0-9]{40}$/;
function normalize(raw,slug,mapped){
 check(typeof raw==='string'&&raw.length<=350,400,'Scan a rehearsal QR or enter a short door code.');
 let x=raw.trim();
 if(/^https?:/i.test(x)){
  let url;try{url=new URL(x)}catch{throw H.err(404,bad)}
  const frag=new URLSearchParams(url.hash.slice(1));
  check(url.origin==='https://offscriptgh.com'&&!url.username&&!url.password&&url.pathname==='/pass/team/'&&url.searchParams.size===1&&[slug,mapped].includes(url.searchParams.get('event'))&&frag.size===1&&frag.has('scan'),404,bad);
  x=frag.get('scan');
 }
 const m=SIGNED.exec(x);if(m)return {id:m[1],admission:x,kind:'qr'};
 // Accept common printed short-code aliases used by the original native input.
 check(/^[A-Za-z0-9 -]{8,12}$/.test(x),404,bad);
 const code=x.toUpperCase().replace(/[ -]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
 check(CODE.test(code),404,bad);return {short:code,admission:code,kind:'code'};
}
export async function handleDoor(request,e,{lnk,marker,PROGRAMME}){
 try{
  const u=new URL(request.url),m=PATH.exec(u.pathname);
  check(u.origin===INTERNAL_ORIGIN&&!u.search&&!u.hash&&m,404,'Not found');
  const [,nativeSlug,action]=m,confirm=action==='confirm';check(request.method==='POST',405,'Method not allowed');
  check(e?.PASS_DB?.prepare&&e.PASS_DB.batch&&!e.DATABASE_URL&&(!e.PAYSTACK_SECRET_KEY||/^sk_test_[A-Za-z0-9_-]+$/.test(e.PAYSTACK_SECRET_KEY)),503,'Isolated rehearsal service required');
  check(H.actorOK(request.headers.get('X-Pilot-Staff'))&&request.headers.get('X-Pilot-Rehearsal-Scope')===nativeSlug,403,'Authorized rehearsal event required');
  const b=await H.body(request);
  if(action==='summary')H.exact(b,[]);else if(action==='resolve'){H.exact(b,['kind','digest','wrapped']);check(['qr','code'].includes(b.kind)&&/^[0-9a-f]{64}$/.test(b.digest)&&(b.wrapped===null||typeof b.wrapped==='string'&&b.wrapped.length<=40),400,'Invalid selector');}
  else {H.exact(b,confirm?['admission','confirmed','expectedId']:['admission']);if(confirm)check(b.confirmed===true&&/^[0-9a-f]{16}$/.test(b.expectedId),400,'Confirm this rehearsal check-in first.');}
  // Map on the trusted stage; neither browser event metadata nor ID fields can select a different event.
  const map=await e.PASS_DB.prepare('SELECT pilot_slug FROM pilot_native_links WHERE native_slug=?').bind(nativeSlug).first();
  if(!map&&action==='summary')return H.json({registered:0,checkedIn:0});
  if(!map&&action==='resolve')return H.json({matched:false,blocked:false,collision:false,wrapperOK:b.wrapped===null||b.wrapped===nativeSlug});
  check(slugOK(map?.pilot_slug),404,bad);
  if(action==='summary'||action==='resolve'){
   const flags=await e.PASS_DB.prepare(lnk+' SELECT '+marker+' AS isolated,(SELECT valid FROM integrity) AS valid,'+(action==='summary'?'(SELECT count(*) FROM assigned WHERE COALESCE(revoked,0)=0) AS registered,(SELECT count(*) FROM assigned WHERE COALESCE(revoked,0)=0 AND arrived>0) AS checkedIn':"(SELECT json_group_array(json_object('id',id,'revoked',revoked,'key',"+(b.kind==='qr'?'id':"replace(upper(door),'-','')")+")) FROM assigned) AS minimal")+' FROM mapped').bind(nativeSlug,PROGRAMME).first();
   check(flags?.isolated===1&&flags.valid===1,503,'Rehearsal records need reconciliation');
   if(action==='summary')return H.json({registered:flags.registered,checkedIn:flags.checkedIn});
   const ids=await Promise.all(JSON.parse(flags.minimal).map(async row=>{const msg='offscript-rehearsal-door-v1|'+nativeSlug+'|'+b.kind+'|'+row.key;const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(msg))),n=>n.toString(16).padStart(2,'0')).join('');return sum===b.digest?row:null}));const hits=ids.filter(Boolean);
   return H.json({matched:hits.length===1,blocked:hits.some(h=>!!h.revoked),collision:hits.length>1,wrapperOK:!b.wrapped||b.wrapped===nativeSlug||b.wrapped===map.pilot_slug,...(hits.length===1?{id:hits[0].id}:{})});
  }
  const x=normalize(b.admission,nativeSlug,map.pilot_slug);
  const cmp=x.kind==='qr'?'a.id=?3':"replace(replace(replace(replace(upper(a.door),'-',''),'O','0'),'I','1'),'L','1')=?3";
  const sql=lnk+' SELECT m.pilot_slug, '+marker+' AS isolated,(SELECT valid FROM integrity) AS valid,json_extract(m.state,\'$.completedAt\') AS completed,json_extract(m.state,\'$.rehearsalEnd\') AS ended,json_extract(m.state,\'$.endsAt\') AS endsAt,a.id,a.door,a.label,a.tierName FROM mapped m JOIN assigned a ON '+cmp+' AND COALESCE(a.revoked,0)=0 LIMIT 2';
  const rows=(await e.PASS_DB.prepare(sql).bind(nativeSlug,PROGRAMME,x.id??x.short).all()).results;
  check(rows.length===1&&rows[0].isolated===1&&rows[0].pilot_slug===map.pilot_slug,404,bad);const r=rows[0];if(confirm)check(r.id===b.expectedId,409,'Scan again');check(r.valid===1,503,'Ticket records need reconciliation');
  check(!r.completed&&!r.ended&&(!r.endsAt||r.endsAt>Date.now()),409,'Rehearsal check-in is closed for this event');
  // The ORIGINAL scanner must authenticate the full presented QR on both requests.
  // Never convert a signed QR into a manual-code check, even if the visible id matches.
  const result=await practiceScan(e,{nativeSlug,slug:r.pilot_slug,id:r.id,door:r.door,admission:x.admission,operation:confirm?'scan':'scan-preview'});
  if(!result.ok){
   const j=await result.json();if(result.status===409&&j.error==='Already checked in')return H.json({error:'This checkout rehearsal pass is already checked in.'},409);
   if(result.status===404)return H.json({error:bad},404);
   return H.json({error:result.status===409?'Rehearsal door is not open.':'Rehearsal check-in unavailable.'},[400,409].includes(result.status)?result.status:503);
  }
  const j=await result.json();check(j.ticket?.id===r.id&&j.ticket.checkedIn===confirm,503,'Rehearsal scanner returned an unexpected result');
  const name=/^Test Guest [A-F0-9]{6}-(?:[1-9]|1[0-2])$/.test(r.label)?r.label:'Test guest';
  return H.json({mode:'rehearsal',guest:{id:r.id,name,tierName:r.tierName},checkedIn:confirm});
 }catch(err){return H.json({error:err.status?err.message:'Rehearsal scanner unavailable'},err.status||503)}
}
