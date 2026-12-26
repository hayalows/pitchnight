import {syncReservations} from './native.mjs';
// Native and checkout rehearsals share one Door without sharing a pass credential or roster.
// Nothing is sent to the other database until a single source is identified.
const RE=/^\/api\/pass\/pilot\/native-events\/((?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39})\/unified-door\/(summary|preview|confirm)$/;
const header='X-OffScript-Rehearsal-Door',need=(ok,code,msg)=>{if(!ok)throw Object.assign(Error(msg),{status:code})};
const bad='No matching pass for this rehearsal.';
export const isUnifiedDoor=path=>RE.test(path);
const canon=x=>x.trim().toUpperCase().replace(/[ -]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
async function read(r){try{return await r.json()}catch{throw Object.assign(Error('Door temporarily unavailable.'),{status:503})}}
export async function unifiedDoor(req,env,ctx,native,{cookie,verifyEvent,verifyFresh,readBody,json}){
 try{
  const u=new URL(req.url),[,slug,action]=RE.exec(u.pathname),summary=action==='summary',confirm=action==='confirm';
  need(req.method===(summary?'GET':'POST'),405,'Method not allowed.');
  const session=cookie(req);need(session,404,'Not found');
  const call=(path,{post,guard=false,guestId}={})=>native.fetch(new Request(new URL(path,u),{method:post?'POST':'GET',headers:{Cookie:session,'X-OffScript-Staff':'1',...(guard?{[header]:'1'}:{}),...(guestId?{'X-OffScript-Rehearsal-Guest':guestId}:{}),...(post?{'Content-Type':'application/json',Origin:u.origin}:{})},...(post?{body:JSON.stringify(post)}:{})}),env,ctx);
  const auth=await call('/api/pass/staff-auth/status');need(auth.ok,404,'Not found');const {account:a}=await read(auth);
  need(a&&/^[a-f0-9]{24}$/.test(a.id)&&a.disabled===false&&(a.owner===true||a.role==='admin'||a.role==='scanner'||a.role==='custom'&&a.permissions?.includes('scanner')),404,'Not found');
  const meta=await verifyEvent(native,req,env,ctx,slug);need(meta?.rehearsal===true,404,'Not found');
  if(!summary)need(await verifyFresh(req,env,a.id),428,'Confirm your staff password to continue.');
  const dir=await call('/api/pass/'+slug+'/door-roster',{guard:true});need(dir.ok,dir.status===409?409:404,'This event is not open for rehearsal.');
  const d=await read(dir);need(d.rehearsalDoorGuard===true&&Array.isArray(d.tickets),503,'Rehearsal door is not ready.');
  const stage=(action,post)=>env.PILOT_SERVICE.fetch(new Request('https://offscript-pilot.internal/pilot-api/native-events/'+slug+'/rehearsal-door/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Pilot-Staff':a.id,'X-Pilot-Rehearsal-Scope':slug},body:JSON.stringify(post)}));
  if(summary){const r=await stage('summary',{});need(r.ok,503,'Checkout rehearsal counts unavailable.');const s=await read(r);need(Number.isSafeInteger(s.registered)&&Number.isSafeInteger(s.checkedIn),503,'Checkout rehearsal counts unavailable.');return json({mode:'rehearsal',registered:s.registered,checkedIn:s.checkedIn})}
  const body=JSON.parse(await readBody(req));
  const allow=confirm?['admission','confirmed','expectedSource','expectedGuestId']:['admission'];
  need(Object.keys(body).every(k=>allow.includes(k))&&(!confirm||body.confirmed===true&&['original','paystack-test'].includes(body.expectedSource)&&/^[a-f0-9]{16}$/.test(body.expectedGuestId)),400,'Confirm the previewed guest before check-in.');
  need(typeof body.admission==='string'&&body.admission.trim().length>0&&body.admission.length<=350,400,'Scan a QR or enter a short door code.');
  let v=body.admission.trim(),wrapped=null;
  if(/^https?:/i.test(v)){let x;try{x=new URL(v)}catch{throw Object.assign(Error(bad),{status:404})}
   const frag=new URLSearchParams(x.hash.slice(1));wrapped=x.searchParams.get('event');
   need(x.origin===u.origin&&!x.username&&!x.password&&x.pathname==='/pass/team/'&&x.searchParams.size===1&&frag.size===1&&frag.has('scan')&&(wrapped===slug||/^pilot-[a-f0-9]{24}$/.test(wrapped??'')),404,bad);v=frag.get('scan')}
  const qr=/^([a-f0-9]{16})\.[a-f0-9]{40}$/.exec(v),kind=qr?'qr':'code',candidate=qr?qr[1]:canon(v);
  need(qr||/^[A-Za-z0-9 -]{8,12}$/.test(v)&&/^[A-Z0-9]{8}$/.test(candidate),404,bad);
  const same=t=>(qr?t.id===candidate:canon(String(t.code))===candidate);
  const match=d.tickets.filter(t=>!t.revoked&&same(t));
  const msg='offscript-rehearsal-door-v1|'+slug+'|'+kind+'|'+candidate;
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(msg))),b=>b.toString(16).padStart(2,'0')).join('');
  const probe=await stage('resolve',{kind,digest,wrapped});need(probe.ok,503,'Could not check both booking lists. Nothing was scanned.');
  const sr=await read(probe);need(typeof sr.matched==='boolean'&&typeof sr.collision==='boolean'&&typeof sr.wrapperOK==='boolean',503,'Could not check both booking lists.');
  need(sr.blocked!==true&&!(d.rehearsalRetired||[]).some(same),404,bad);
  need(!sr.collision&&match.length+(sr.matched?1:0)<=1,409,'This code matches more than one booking. Ask for the guest’s QR.');
  need((match.length===1||sr.matched)&&sr.wrapperOK&&(!match.length||!wrapped||wrapped===slug),404,bad);
  const source=match.length?'original':'paystack-test';
  if(confirm)need(body.expectedSource===source&&(match[0]?.id??sr.id)===body.expectedGuestId,409,'The booking has changed. Scan again.');
  let response;
  if(source==='original'){
   response=await call('/api/pass/'+slug+'/'+(confirm?'scan':'scan-preview'),{guard:true,guestId:match[0].id,post:{admission:v,confirmed:confirm}});
  }else{
   response=await stage(confirm?'confirm':'preview',confirm?{admission:v,confirmed:true,expectedId:body.expectedGuestId}:{admission:v});
  }
  const out=await read(response);
  if(!response.ok){if(response.status===404)return json({error:bad},404);if(response.status===409)return json({error:/already checked in/i.test(out.error)?'This pass has already checked in.':'Rehearsal check-in is closed or the booking changed.'},409);return json({error:'Could not complete the rehearsal scan.'},response.status===403?403:503)}
  const who=source==='original'?out.ticket:out.guest,arrived=source==='original'?out.ticket?.checkedIn:out.checkedIn;
  need(typeof who?.id==='string'&&who.id===(match[0]?.id??sr.id)&&arrived===confirm,503,'Refresh the door roster before trying again.');
  const seat=confirm?await syncReservations(env,slug,who.id).catch(()=>null):null;
  return json({mode:'rehearsal',source,seat,guest:{id:who.id,name:String(who.name||'Guest').slice(0,80),tierName:source==='original'?'Original booking':who.tierName},checkedIn:confirm});
 }catch(e){return json({error:e.status?e.message:'Rehearsal door unavailable.'},e.status||503)}
}
