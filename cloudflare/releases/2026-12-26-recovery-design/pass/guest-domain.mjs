import {returnJs,returnGuide,returnForm} from './rehearsal-return.mjs';
// An event's existing Pass shell remains on the original site. Only the
// synthetic guest API is delegated to a narrow named service (never a URL).
const PUBLIC='https://offscriptgh.com', INTERNAL='https://offscript-pilot.internal', STAGE='https://offscript-pass-paystack-test.hayalowsventures.workers.dev';
const PATH=/^\/api\/pass\/(pilot-[a-f0-9]{24})\/([a-z-]+)$/;
const RESERVED=/^\/api\/pass\/pilot-[a-f0-9]{24}(?:\/|$)/;
const CODE=/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/i,SESSION=/^[a-f0-9]{48}$/;
const GETS=new Set(['dashboard','passport']), POSTS=new Set(['claim','profile','private-key','logout','passport-stamp','passport-delete','interest','block','vote','recover-private-code']);
const security={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
const fail=(message='Not found',s=404)=>Response.json({error:message},{status:s,headers:security});
const names=slug=>({pass:'os_pass_'+slug.replaceAll('-','_'),passport:'os_rehearsal_passport_'+slug.replaceAll('-','_')});
const cookieFor=(request,name)=>{const vals=(request.headers.get('Cookie')||'').split(';').map(v=>v.trim()).filter(v=>v.startsWith(name+'=')).map(v=>v.slice(name.length+1));return vals.length===1&&SESSION.test(vals[0])?vals[0]:null};
const isMethod=(m,op)=>m==='GET'?GETS.has(op):m==='POST'&&POSTS.has(op);
const etag=v=>typeof v==='string'&&/^"[^"\r\n]{1,180}"$/.test(v);
async function asJSON(r,max){
 const size=r.headers.get('Content-Length');if(size!==null&&(!/^\d+$/.test(size)||Number(size)>max))throw Error();
 const reader=r.body?.getReader();if(!reader)throw Error();const parts=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error()}parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(n);let off=0;for(const a of parts){bytes.set(a,off);off+=a.length}
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;
}
async function actorKey(req,env,slug){
 if(typeof env.PASS_SECRET!=='string'||env.PASS_SECRET.length<32)return null;
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(env.PASS_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const ip=(req.headers.get('CF-Connecting-IP')||'unknown').slice(0,64);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('rehearsal-native-guest-rate-v1|'+slug+'|'+Math.floor(Date.now()/86400000)+'|'+ip))),x=>x.toString(16).padStart(2,'0')).join('');
}
function getSetCookies(h){return typeof h.getSetCookie==='function'?h.getSetCookie():typeof h.getAll==='function'?h.getAll('Set-Cookie'):h.has('Set-Cookie')?[h.get('Set-Cookie')]:[]}
function boundedCookie(line,slug,side){
 const {pass,passport}=names(slug);const [pair,...attrs]=line.split(';').map(x=>x.trim());const a=pair.indexOf('=');if(a<0)return null;
 const key=pair.slice(0,a),value=pair.slice(a+1),isPass=key===pass,isPassport=key===(side==='stage'?'os_passport':passport);
 if(!isPass&&!isPassport||value!==''&&!SESSION.test(value))return null;
 // Reject merged/foreign cookies; reissue fixed attributes, never raw upstream directives.
 const path=attrs.find(s=>/^path=/i.test(s))?.slice(5),age=attrs.find(s=>/^max-age=/i.test(s))?.slice(8);
 if(path!==(side==='stage'&&isPassport?'/api/pass/':'/api/pass/'+slug+'/')||!/^\d+$/.test(age||'')||!attrs.some(v=>/^httponly$/i.test(v))||!attrs.some(v=>/^samesite=strict$/i.test(v))||attrs.some(v=>/^domain=/i.test(v))||!value&&age!=='0')return null;
 return (isPass?pass:passport)+'='+value+'; Path=/api/pass/'+slug+'/; HttpOnly; Secure; SameSite=Strict; Max-Age='+Math.min(Number(age),isPass?2592000:31536000);
}
async function response(out,slug,side){
 if(!(out instanceof Response)||out.status>=300&&out.status<400&&out.status!==304)return fail('Please reopen your original pass.',503);
 const h=new Headers(security),tag=out.headers.get('ETag');if(etag(tag))h.set('ETag',tag);const retry=out.headers.get('Retry-After');if(/^\d{1,6}$/.test(retry||''))h.set('Retry-After',retry);
 if(out.status===304)return new Response(null,{status:304,headers:h});
 if(!/^application\/json(?:;|$)/i.test(out.headers.get('Content-Type')||''))return fail('Please reopen your original pass.',503);
 for(const raw of getSetCookies(out.headers)){const cookie=boundedCookie(raw,slug,side);if(!cookie)return fail('Could not save your private pass session.',503);h.append('Set-Cookie',cookie)}
 try{return Response.json(await asJSON(out,1048576),{status:out.status,headers:h})}catch{return fail('Please reopen your original pass.',503)}
}
export async function routeGuestOnOriginalHost(req,env,native,ctx){
 const u=new URL(req.url);if(!RESERVED.test(u.pathname))return null;
 const m=PATH.exec(u.pathname),b=env.PILOT_GUEST_SERVICE;
 if(!m||u.origin!==PUBLIC||u.search||env.PILOT_BRIDGE_ENABLED!=='1'||!b?.fetch||!isMethod(req.method,m[2]))return fail();
 const [,slug,op]=m,origin=req.headers.get('Origin'),site=req.headers.get('Sec-Fetch-Site');
 if(origin!==null&&origin!==PUBLIC||req.method==='POST'&&origin!==PUBLIC||site&&!['same-origin','none'].includes(site))return fail('Please open this pass on Offscript.',403);
 const h=new Headers({Accept:'application/json'}),{pass,passport}=names(slug),c=[];
 for(const k of [pass,passport]){const v=cookieFor(req,k);if(v)c.push(k+'='+v)}if(c.length)h.set('Cookie',c.join('; '));
 const tag=req.headers.get('If-None-Match');// Room assignments can change independently of the checkout version.
 let body;if(req.method==='POST'){
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('Content-Type')||''))return fail('Use JSON',415);
  try{body=JSON.stringify(await asJSON(req,24000))}catch{return fail('Invalid request',400)}
  h.set('Content-Type','application/json');h.set('Origin',INTERNAL);
  if(op==='claim'||op==='recover-private-code'){
   const key=await actorKey(req,env,slug);if(!key)return fail('Pass service unavailable',503);h.set('X-Rehearsal-Guest-Rate',key)
  }
 }
 try{
  const shared=['dashboard','interest','block','vote'].includes(op);
  const source=await b.fetch(new Request(INTERNAL+(shared?'/api/pass/'+slug+'/dashboard':u.pathname),{method:shared?'GET':req.method,body:shared?undefined:body,headers:h,redirect:'manual'}));
  if(!shared||source.status!==200)return await response(source,slug,'edge');
  const event=source.headers.get('X-Room-Event');
  if(!/^(?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39}$/.test(event||'')){
   if(op==='dashboard')return await response(source,slug,'edge');
   return await response(await b.fetch(new Request(INTERNAL+u.pathname,{method:'POST',body,headers:h})),slug,'edge');
  }
  const ticket=await asJSON(source,1048576),id=ticket.ticket?.id;
  if(!/^[a-f0-9]{16}$/.test(id))return fail();
  const local=new Request(PUBLIC+'/api/pass/'+event+'/'+op,{method:req.method,body,headers:{Origin:PUBLIC,'Content-Type':'application/json'}});
  const live=await native.fetch(local,{...env,roomIdentity:{id,slug}},ctx);
  if(op!=='dashboard')return response(live,slug,'edge');
  if(live.ok){
   const room=await live.json();
   for(const k of ['seat','connectionAlias','nextAction','round','roundTotal','groupNumber','roundEndsAt','paused','waitingForGroup','roundFinished','group','recommendations','matches','activity','poll','polls','serverTime'])ticket[k]=room[k];
   ticket.event={...room.event,slug:ticket.event.slug};
   ticket.choicePending=!!room.choicePending;
  }
  return Response.json(ticket,{headers:security});
 }catch{return fail('Pass service unavailable',503)}
}
// The native access/open implementation uses this single MATCH query to locate
// a private code, then natively checks status/expiry and conditionally rotates its
// session. Limit the native lookup itself to THIS event, before any native write.
// A different native version/SQL shape fails closed (including on read).
function scopedPrivateCodeDb(db,slug){
 const expected="WITH matches AS (SELECT slug,version,state FROM pass_events WHERE EXISTS (SELECT 1 FROM json_each(pass_events.state,'$.tickets') j WHERE json_extract(j.value,'$.privateKeyHash')=? OR json_extract(j.value,'$.assistHash')=?) LIMIT 2) SELECT slug,version,state FROM matches WHERE (SELECT COUNT(*) FROM matches)=1";
 return {prepare(q){
  if(q===expected){const x=db.prepare(q.replace('WHERE EXISTS','WHERE slug=? AND EXISTS'));return {bind(...args){if(args.length!==2)throw Error('Lookup contract changed');return x.bind(slug,...args)}}}
  if(q.startsWith('INSERT INTO pass_claim_limits('))return db.prepare(q);
  if(q.startsWith('UPDATE pass_events SET state=')&&q.includes('WHERE slug=? AND ')&&q.includes(' AS INTEGER)'))return {bind(...args){if(args.length<5||args.at(-5)!==slug)throw Error('Pass scope changed');return db.prepare(q).bind(...args)}};
  throw Error('Private code lookup contract changed');
 }};
}
export async function stageGuestEntrypoint(req,env,ctx,native){
 const u=new URL(req.url),m=PATH.exec(u.pathname),isolated=env.PASS_DB?.prepare&&typeof env.PASS_DB.batch==='function'&&!env.DATABASE_URL;
 if(!isolated||!m||u.origin!==INTERNAL||u.search||!isMethod(req.method,m[2])||req.method==='POST'&&req.headers.get('Origin')!==INTERNAL)return fail();
 const [,slug,op]=m,h=new Headers({Accept:'application/json'}),{pass,passport}=names(slug),pc=cookieFor(req,pass),pp=cookieFor(req,passport);
 if(pc||pp)h.set('Cookie',[pc&&pass+'='+pc,pp&&'os_passport='+pp].filter(Boolean).join('; '));
 const tag=req.headers.get('If-None-Match');if(op==='dashboard'&&etag(tag))h.set('If-None-Match',tag);
 let body;try{
  if(req.method==='POST'){
   if(req.headers.get('Content-Type')!=='application/json')return fail('Use JSON',415);
   const data=await asJSON(req,24000);
   if(op==='claim'&&(!CODE.test(data.code||'')||!SESSION.test(data.token||'')))return fail('Invalid private link',401);
   if(op==='recover-private-code'&&!(typeof data.key==='string'&&/^[0-9A-HJKMNP-TV-Z-]{16,19}$/i.test(data.key)))return fail('Invalid private code',401);
   if(op==='claim'||op==='recover-private-code'){const rate=req.headers.get('X-Rehearsal-Guest-Rate');if(!/^[a-f0-9]{64}$/.test(rate||''))return fail();h.set('CF-Connecting-IP',rate)}
   h.set('Content-Type','application/json');h.set('Origin',STAGE);body=JSON.stringify(op==='recover-private-code'?{key:data.key}:data);
  }
  if(!await env.PASS_DB.prepare('SELECT slug FROM pilot_events WHERE slug=?').bind(slug).first())return fail();
  const recover=op==='recover-private-code';const target=recover?'/api/pass/access/open':u.pathname;
  const out=await native.fetch(new Request(STAGE+target,{method:req.method,body,headers:h,redirect:'manual'}),{PASS_DB:recover?scopedPrivateCodeDb(env.PASS_DB,slug):env.PASS_DB,PASS_SECRET:env.PASS_SECRET,PASS_LOCAL:'1'},ctx);
  return await response(out,slug,'stage');
 }catch{return fail('Test pass service unavailable',503)}
}
// Preserve all native code/assets. On an explicitly requested rehearsal event
// only, add contextual copy to the genuine Pass HTML and its full-screen QR.
export async function rehearsalPassShell(req,env,ctx,native){
 const u=new URL(req.url);
 if(u.pathname==='/pass/rehearsal-return.mjs'){
  if(u.origin!==PUBLIC||u.search||!['GET','HEAD'].includes(req.method)||env.PILOT_BRIDGE_ENABLED!=='1'||!env.PILOT_GUEST_SERVICE?.fetch)return fail();
  return new Response(req.method==='HEAD'?null:returnJs,{headers:{...security,'Content-Type':'text/javascript; charset=utf-8'}});
 }
 if(u.origin!==PUBLIC||u.pathname!=='/pass/'||u.searchParams.size!==1||!/^pilot-[a-f0-9]{24}$/.test(u.searchParams.get('event')||'')||!['GET','HEAD'].includes(req.method)||env.PILOT_BRIDGE_ENABLED!=='1'||!env.PILOT_GUEST_SERVICE?.fetch)return null;
 const h=new Headers({'Accept':'text/html'});const out=await native.fetch(new Request(req.url,{headers:h}),env,ctx);
 if(!out.ok||!(out.headers.get('Content-Type')||'').startsWith('text/html'))return out;
 const original=await out.text(),main='<main id="main" class="ui-scope ps ps2">',card='<div class="px-doormode-in">';
 if(!original.includes(main)||!original.includes(card))return fail('The rehearsal pass is being updated. Please try again shortly.',503);
 const note='<aside data-rehearsal-notice aria-label="Test ticket notice" style="padding:.68rem 1rem;text-align:center;color:#1d1914;background:#ffda4a;border-bottom:1px solid #1d1914;font:600 .88rem/1.4 system-ui"><strong>Rehearsal pass.</strong> Test only. Not valid for real admission.</aside>';
 const notice=original.replace('<div class="px-side"><div class="pg-ticket-tools">','<div class="px-side"><div class="pg-ticket-tools">'+returnGuide)
  .replace('<button id="guest-pref-edit"','<button class="btn btn--ghost" type="button" data-return-shortcut>Save for later</button><button id="guest-pref-edit"')
  .replace('id="passkey-entry"','inert style="display:none!important" id="passkey-entry"')
  .replace('id="passkey-settings"','inert style="display:none!important" id="passkey-settings"')
  .replace('<form id="key-form"',returnForm+'<form hidden inert id="key-form"')
  .replace('id="recovery-panel"', 'hidden inert id="recovery-panel"')
  .replace('</body>','<script type="module" src="/pass/rehearsal-return.mjs"></script></body>')
  .replace(main,main+note).replace(card,card+'<strong data-rehearsal-door-note style="display:block;text-align:center;color:#161616;background:#ffda4a;padding:.3rem .5rem">Rehearsal QR · not valid for real admission</strong>');
 const headers=new Headers(out.headers);['ETag','Content-Encoding','Content-Length','Last-Modified'].forEach(k=>headers.delete(k));headers.set('Cache-Control','private, no-store');
 return new Response(req.method==='HEAD'?null:notice,{status:out.status,headers})
}
