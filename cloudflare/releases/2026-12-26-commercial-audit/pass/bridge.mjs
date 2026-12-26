import {recoveryPage} from './rehearsal-return.mjs';
import {patchAuditTeam,patchAuditGuest} from './audit-team-ui.mjs';
import {studioAssets,studioTeam,client,draw} from './studio.mjs';
import {syncReservations} from './native.mjs';
import {patchFinalTeam} from './final-team.mjs';
import {isUnifiedDoor,unifiedDoor} from './bridge-unified.mjs';
import {routeGuestOnOriginalHost,rehearsalPassShell} from './guest-domain.mjs';
import {patchNativeTeamScript} from './patch-native-team.mjs';
import {createCatalog,D1CatalogStore,publicDetail} from './catalog.mjs';
// Native Offscript production bridge. No production payment secrets, DB schemas,
// or writes are introduced. Only a named private Worker service is contacted.
const API = '/api/pass/pilot';
const TEAM_PAGE = '/pass/team/pilot/';
const TEAM_PRIVATE = API + '/team/';
const GUEST_PAGE = '/pass/pilot/';
const TEAM_SCRIPT = '/pass/nx-team.mjs';
const TEAM_SCRIPT_SHA256 = 'd7c85debecaf750f8c4ff568109af35091d27a4a90a0a8aa9a92e61133c0eb69';
const INTERNAL_ORIGIN = 'https://offscript-pilot.internal';
const ORIGINS = new Set(['https://offscriptgh.com']);
const TOKEN = /^[a-f0-9]{64}$/;
const STAFF_ID = /^[a-f0-9]{24}$/;
const EVENT = /^pilot-[a-f0-9]{24}$/;
const NATIVE_EVENT = /^[a-z0-9][a-z0-9-]{0,39}$/;
const REFERENCE = /^OS-T-[A-F0-9]{32}$/;
const MAX_REQ_BYTES = 32_768, MAX_RESP_BYTES = 1_048_576;
const PRIVATE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store, private',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Content-Security-Policy': PRIVATE_CSP,
  'Cross-Origin-Resource-Policy': 'same-origin',
};
const json = (body, status = 200) => Response.json(body, {status, headers: PRIVATE_HEADERS});
const deny = () => json({error: 'Not found'}, 404);
const unavailable = () => json({error: 'Payment pilot unavailable. Please try again.'}, 503);
const methodDenied = () => json({error: 'Method not allowed'}, 405);
const page = (body, type, head = false) => new Response(head ? null : body, {headers:{...PRIVATE_HEADERS,'Content-Type':type}});
const redirect = path => new Response(null, {status:302, headers:{...PRIVATE_HEADERS,Location:path}});
const accountAllowed = a => !!a && (a.owner === true || a.role === 'admin') && a.disabled === false && STAFF_ID.test(a.id);

function authCookie(req) {
  // Match native's exact staff cookie format. Reject ambiguous repeated values.
  const found = (req.headers.get('Cookie') || '').split(/;\s*/).filter(v=>v.startsWith('os_staff='));
  return found.length === 1 && /^os_staff=[a-f0-9]{48}$/.test(found[0]) ? found[0] : null;
}
async function verifyStaff(native, req, env, ctx) {
  const cookie = authCookie(req);
  if (!cookie) return null;
  const url = new URL('/api/pass/staff-auth/status', req.url);
  try {
    const r = await native.fetch(new Request(url,{
      method: 'GET', headers: {Cookie:cookie,'Cache-Control':'no-cache'}, redirect:'manual'
    }),env,ctx);
    if (!r.ok || r.status !== 200) return null;
    const result = await r.json();
    // The actor cannot come from a submitted header, localStorage, or query.
    return accountAllowed(result.account) ? result.account.id : null;
  } catch { return null; }
}


// The native authenticated event directory is the source of truth. Only
// allowlist the four fields needed by the separate synthetic checkout service.
export async function verifiedNativeEvent(native,req,env,ctx,slug) {
  if(!NATIVE_EVENT.test(slug))return null;
  const cookie=authCookie(req);if(!cookie)return null;
  try {
    const r=await native.fetch(new Request(new URL('/api/pass/staff-auth/events',req.url),{headers:{Cookie:cookie,'Cache-Control':'no-cache'}}),env,ctx);
    if(r.status!==200)return null;
    const data=await r.json(),matches=Array.isArray(data.events)?data.events.filter(e=>e.slug===slug):[];
    if(matches.length!==1)return null;
    const e=matches[0];
    const clean=(v,max)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
    const title=clean(e.title,100),venue=clean(e.venue,200);if(!title)return null;
    // Native rehearsal is an authentic event, not an unknown slug. Read and
    // configure its isolated test checkout, but never publish transient rehearsal metadata.
    const rehearsal=[true,1,'true'].includes(e.pilotMode)||[true,1,'true'].includes(e.pilot);
    const iso=v=>Number.isSafeInteger(v)&&v>0&&Number.isFinite(+new Date(v))?new Date(v).toISOString():'';
    let startsAt=null;const opensAt=iso(e.opensAt),endsAt=iso(e.endsAt);
    if(opensAt)startsAt=new Date(Math.ceil(e.opensAt/60000)*60000).toISOString();
    else if(e.eventDate&&/^\d{4}-\d{2}-\d{2}$/.test(e.eventDate)){const date=new Date(e.eventDate+'T00:00:00Z');if(Number.isFinite(+date)&&date.toISOString().slice(0,10)===e.eventDate)startsAt=date.toISOString();}
    const eventDate=typeof e.eventDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.eventDate)?e.eventDate:'';
    return {slug,title,venue,startsAt,edition:clean(String(e.edition??''),60),eventDate,opensAt,endsAt,rehearsal};
  }catch{return null;}
}

// Existing native step-up contract, pinned to the recovered production build:
// POST /api/pass/staff-auth/staff-stepup mints a 5-minute signed __Host cookie
// bound to the current staff session. We verify it server-side only; the
// password and PASS_SECRET never enter the staging service. Fail closed.
const EVENT_STEP='__Host-os_event_step', NATIVE_STEP='__Host-os_staff_step', EVENT_STEP_MS=30*60*1000;
async function verifyStep(req,env,staffId,now,name,maxMs,prefix) {
  if(!STAFF_ID.test(staffId)||typeof env.PASS_SECRET!=='string'||env.PASS_SECRET.length<32)return false;
  const session=authCookie(req);
  const items=(req.headers.get('Cookie')||'').split(/;\s*/).filter(v=>v.startsWith(name+'='));
  if(!session||items.length!==1)return false;
  const value=items[0].slice(name.length+1);
  if(value.length>4096)return false;
  const match=value.match(/^([A-Za-z0-9_-]+)\.([a-f0-9]{64})$/);
  if(!match)return false;
  try {
    const [,payload,signature]=match,enc=new TextEncoder();
    const key=await crypto.subtle.importKey('raw',enc.encode(env.PASS_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
    const bytes=Uint8Array.from(signature.match(/../g),h=>parseInt(h,16));
    if(!await crypto.subtle.verify('HMAC',key,bytes,enc.encode(prefix+'|'+name+'|'+payload)))return false;
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(payload.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(payload.length/4)*4,'=')),c=>c.charCodeAt(0))));
    if(!data||!Number.isSafeInteger(data.expires)||data.expires<=now||data.expires>now+maxMs)return false;
    // A native principal is account ID, optionally followed by a session
    // generation. Native status already verified this session's current
    // principal; hash binding below prevents a previous session being reused.
    if(data.principal!==staffId&&!(typeof data.principal==='string'&&data.principal.startsWith(staffId+'.')&&/^[a-f0-9]{24}$/.test(data.principal.slice(staffId.length+1))))return false;
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(session.slice(9))));
    const sessionHash=Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');
    return data.session===sessionHash;
  } catch {return false;}
}

export async function verifyNativeStepUp(req,env,staffId,now=Date.now()) {
 return verifyStep(req,env,staffId,now,NATIVE_STEP,300_000,'staff-access-v241');
}
export async function verifyEventStepUp(req,env,staffId,now=Date.now()) {
 return await verifyStep(req,env,staffId,now,EVENT_STEP,EVENT_STEP_MS,'offscript-event-admin-v1')||await verifyNativeStepUp(req,env,staffId,now);
}
// Only the original password verifier can mint the separate routine grant.
// It is never renewed by use and never forwarded to another service.
async function confirmEventGrant(native,req,env,ctx){
 const r=await native.fetch(req,env,ctx);if(r.status!==200||!authCookie(req))return r;
 try{
  const cookies=typeof r.headers.getSetCookie==='function'?r.headers.getSetCookie():typeof r.headers.getAll==='function'?r.headers.getAll('Set-Cookie'):[r.headers.get('Set-Cookie')];
  const nativeCookie=cookies.filter(Boolean).filter(x=>x.startsWith(NATIVE_STEP+'='));if(nativeCookie.length!==1)return r;
  const fresh=new Request(req.url,{headers:{Cookie:authCookie(req)+'; '+nativeCookie[0].split(';')[0]}});
  const id=await verifyStaff(native,req,env,ctx);const now=Date.now();if(!id||!await verifyNativeStepUp(fresh,env,id,now))return r;
  const enc=new TextEncoder(),session=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(authCookie(req).slice(9)))),n=>n.toString(16).padStart(2,'0')).join('');
  const payload=btoa(JSON.stringify({principal:id,session,expires:now+EVENT_STEP_MS})).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
  const key=await crypto.subtle.importKey('raw',enc.encode(env.PASS_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('offscript-event-admin-v1|'+EVENT_STEP+'|'+payload))),n=>n.toString(16).padStart(2,'0')).join('');
  const headers=new Headers(r.headers);headers.append('Set-Cookie',EVENT_STEP+'='+payload+'.'+sig+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=1800');headers.set('Cache-Control','private, no-store');
  return new Response(r.body,{status:r.status,headers});
 }catch{return r}
}
const routineRoute=(path,route)=>route.kind==='staff-linked'||route.kind==='staff-public-access'||/^\/api\/pass\/pilot\/events\/pilot-[a-f0-9]{24}\/(enable|disable|settings)$/.test(path);

function originAllowed(req,url) {
  if (!ORIGINS.has(url.origin)) return false;
  const origin = req.headers.get('Origin');
  const fetchSite = req.headers.get('Sec-Fetch-Site');
  if (origin !== null && origin !== url.origin) return false;
  // Page navigations may be cross-site and harmless; API requests are not.
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  return req.method !== 'POST' || origin === url.origin;
}

function classify(path, method) {
  if (!path.startsWith(API+'/')) return null;
  const p = path.slice(API.length+1).split('/');
  const get = method==='GET', post = method==='POST';
  if(p[0]==='native-events'){
    if(p.length===3&&get&&p[2]==='rehearsal-money'&&/^(?!pilot-[a-f0-9]{24}$)[a-z0-9][a-z0-9-]{0,39}$/.test(p[1]))return {kind:'staff-rehearsal-bookings',slug:p[1]};
    if(!NATIVE_EVENT.test(p[1]))return false;
    if(/^(?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39}$/.test(p[1])&&p[2]==='rehearsal-bookings'&&((p.length===3&&get)||(p.length===4&&p[3]==='check-in'&&post)))return {kind:'staff-rehearsal-bookings',slug:p[1]};
    if(p.length===3&&['ticketing','discounts'].includes(p[2])&&(get||post))return {kind:'staff-linked',slug:p[1]};
    if(p.length===4&&p[2]==='public-rehearsal'&&(p[3]==='preview'&&get||['order','quote'].includes(p[3])&&post))return {kind:'public-rehearsal',slug:p[1],order:p[3]==='order',priced:post};
    if(p.length===4&&p[2]==='public-rehearsal'&&p[3]==='access'&&(get||post))return {kind:'staff-public-access',slug:p[1]};
    return false;
  }
  if(p.length===1 && p[0]==='events') return get||post ? {kind:'staff'} : false;
  if(p[0]==='events' && p.length>=2) {
    if(!EVENT.test(p[1])) return false;
    if(p.length===2) return get ? {kind:'staff'} : false;
    if(p.length===5&&p[2]==='orders'&&REFERENCE.test(p[3])&&p[4]==='recheck')return post?{kind:'staff'}:false;
    if(p.length===4&&p[2]==='native'){
      if(p[3]==='records'||p[3]==='host'||p[3]==='seating')return get?{kind:'staff'}:false;
      if(['seat-plan','seat-refresh','seat-publish','scan-preview','scan'].includes(p[3]))return post?{kind:'staff'}:false;
      return false;
    }
    if(p.length!==3) return false;
    if(p[2]==='orders'||p[2]==='export') return get ? {kind:'staff'} : false;
    if(p[2]==='gate-order') return post ? {kind:'staff-order'} : false;
    if(p[2]==='enable'||p[2]==='disable'||p[2]==='settings') return post ? {kind:'staff'} : false;
    if(p[2]==='quote') return post ? {kind:'invite'} : false;
    if(p[2]==='preview') return get ? {kind:'invite'} : false;
    if(p[2]==='order') return post ? {kind:'invite-order'} : false;
    return false;
  }
  if(p[0]==='orders' && p.length>=2) {
    if(!REFERENCE.test(p[1])) return false;
    if(p.length===2) return get ? {kind:'order'} : false;
    if(p.length===3 && p[2]==='recheck') return post ? {kind:'order'} : false;
    return false;
  }
  // Do not intercept existing native action names for a possible event
  // literally named "pilot", e.g. /api/pass/pilot/claim.
  return null;
}
function isPilotNamespace(path) {
  return path===TEAM_PAGE || path===TEAM_PAGE.slice(0,-1) ||
    path===GUEST_PAGE || path===GUEST_PAGE.slice(0,-1) ||
    path===API || path===API+'/' || path===TEAM_PRIVATE || path===TEAM_PRIVATE.slice(0,-1) ||
    path==='/pass/pilot/pilot.css' || path==='/pass/pilot/pilot.mjs' ||
    /^\/api\/pass\/pilot\/(?:events|orders|native-events)(?:\/|$)/.test(path);
}

async function limitedBytes(body, max) {
  if (!body) return new Uint8Array();
  const reader = body.getReader(), parts=[];
  let len=0;
  while (true) {
    const {done,value}=await reader.read();
    if(done) break;
    len+=value.byteLength;
    if(len>max){await reader.cancel(); throw new RangeError('Payload too large');}
    parts.push(value);
  }
  const out=new Uint8Array(len);let off=0;
  for (const b of parts){out.set(b,off);off+=b.byteLength;}
  return out;
}
async function requestBody(req) {
  if (req.method !== 'POST') return undefined;
  const type=req.headers.get('Content-Type');
  if (!type || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(type)) throw new TypeError('Use application/json');
  const contentLength=req.headers.get('Content-Length');
  if(contentLength!==null && (!/^\d+$/.test(contentLength)||Number(contentLength)>MAX_REQ_BYTES)) throw new RangeError('Payload too large');
  const bytes=await limitedBytes(req.body,MAX_REQ_BYTES);
  let parsed;
  try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new TypeError('Invalid JSON');}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new TypeError('JSON object required');
  return JSON.stringify(parsed);
}

export const patchTeamScript=patchFinalTeam;
async function serveTeamScript(native,req,env,ctx){
  // Never let a native 304 hide the patch or serve a stale pilot link.
  const h=new Headers(req.headers);
  h.delete('If-None-Match'); h.delete('If-Modified-Since'); h.delete('Range');
  const r=await native.fetch(new Request(req,{method:'GET',headers:h}),env,ctx);
  if(!r.ok) return r;
  const bytes=await r.arrayBuffer();
  const original=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const altered=digest===TEAM_SCRIPT_SHA256?await patchTeamScript(original):null;
  const headers=new Headers(r.headers);
  headers.delete('ETag');headers.delete('Content-Length');headers.delete('Last-Modified');
  headers.delete('Content-Encoding');
  headers.set('Cache-Control','no-store, private');
  return new Response(req.method==='HEAD'?null:altered?patchAuditTeam(studioTeam(patchTeam(altered))):original,{status:r.status,headers});
}

// ui must have static named exports teamHtml, guestHtml, pilotCss, pilotJs.
// Service binding must reference a named, private staging entrypoint; never a
// public URL. Cloudflare's Worker env must retain only existing production
// credentials plus PILOT_SERVICE and optional PILOT_BRIDGE_ENABLED flag.
export function createProductionBridge({native,ui}) {
  if(!native||typeof native.fetch!=='function')throw new TypeError('Native Worker required');
  for(const name of ['teamHtml','guestHtml','pilotCss','pilotJs']) if(typeof ui?.[name]!=='string')throw new TypeError('Missing pilot UI asset: '+name);
  return {...native, async scheduled(event,env,ctx){
    await native.scheduled(event,env,ctx);
    // Guest and workspace reads synchronize linked rooms on demand.
  }, async fetch(req,env,ctx){
    const url=new URL(req.url), path=url.pathname;if(req.headers.has('X-OffScript-Rehearsal-Door')||req.headers.has('X-OffScript-Rehearsal-Guest'))return deny();
    const design=await studioAssets(path,req,native,env,ctx);if(design)return design;const clean=await cleanRoutes(req,env,ctx,native);if(clean)return clean;
    // Authenticated native catalog API. Public projection belongs to the
    // actual marketing Worker (offscriptgh-site), never native Pass routes.
    if(/^\/api\/pass\/pilot-[a-f0-9]{24}(?:\/|$)/.test(path)){const scoped=await routeGuestOnOriginalHost(req,env,native,ctx);if(scoped)return scoped;}
    if((path==='/pass/'&&url.searchParams.has('event'))||path==='/pass/rehearsal-return.mjs'){const annotated=await rehearsalPassShell(req,env,ctx,native);if(annotated)return annotated;}
    if(path==='/api/pass/staff-auth/staff-stepup'&&req.method==='POST'&&!url.search&&originAllowed(req,url))return confirmEventGrant(native,req,env,ctx);
    if(path==='/api/pass/operations'){
 if(!['GET','POST'].includes(req.method)||url.search||!originAllowed(req,url)||env.PILOT_BRIDGE_ENABLED!=='1'||!env.PILOT_SERVICE)return deny();
 try{
  const cookie=authCookie(req);if(!cookie)return deny();
  const read=async action=>{
   const res=await native.fetch(new Request(new URL('/api/pass/staff-auth/'+action,url),{headers:{Cookie:cookie,'Cache-Control':'no-cache'}}),env,ctx);
   return res.ok?res.json():null
  };
  const account=(await read('status'))?.account;
  if(!accountAllowed(account)||account.owner!==true)return deny();
  const scope=(await read('events')).events.filter(e=>NATIVE_EVENT.test(e.slug)&&!EVENT.test(e.slug)).map(e=>e.slug);
  let job;
  if(req.method==='POST'){
   if(!await verifyNativeStepUp(req,env,account.id))return json({error:'Confirm your staff password.'},428);
   const b=JSON.parse(new TextDecoder().decode(await limitedBytes(req.body,2048)));
   if(!scope.includes(b.event))return deny();
   job={event:b.event,kind:b.kind,due:b.due};
  }
  const r=await env.PILOT_SERVICE.fetch(new Request(INTERNAL_ORIGIN+'/operations',{method:'POST',body:JSON.stringify({actor:account.id,scope,job})}));
  return r.ok?json(await r.json()):unavailable()
 }catch{return unavailable()}
}
    const catalogStaff=path==='/api/pass/catalog'||path.startsWith('/api/pass/catalog/');
    if(catalogStaff){
      if(env.EVENT_CATALOG_ENABLED!=='1'||typeof env.EVENT_CATALOG_DB?.prepare!=='function'||!ORIGINS.has(url.origin))return deny();
      const store=new D1CatalogStore(env.EVENT_CATALOG_DB);
      const catalog=createCatalog({store,getNativeEvent:(request,slug)=>verifiedNativeEvent(native,request,env,ctx,slug),
        staffAuthority:async(request,{mutation})=>{
          if(url.search||!originAllowed(request,url))return false;
          const id=await verifyStaff(native,request,env,ctx);if(!id)return false;
          if(mutation&&!await verifyEventStepUp(request,env,id))return json({error:'Confirm your staff password to continue.'},428);
          return true;
        }
      });
      return await catalog.staffRoute(req);
    }
    const reserved=isPilotNamespace(path)||path==='/pass/checkout/';
    const enabled=env.PILOT_BRIDGE_ENABLED==='1'&&typeof env.PILOT_SERVICE?.fetch==='function';
    if(!reserved){
      if(enabled&&ORIGINS.has(url.origin)&&path===TEAM_SCRIPT&&['GET','HEAD'].includes(req.method))return serveTeamScript(native,req,env,ctx);
      return native.fetch(req,env,ctx);
    }
    if(!enabled || !ORIGINS.has(url.origin))return deny();
    if(path===TEAM_PAGE||path===TEAM_PAGE.slice(0,-1)) {
      if(req.method!=='GET'&&req.method!=='HEAD')return methodDenied();
      return redirect(TEAM_PRIVATE);
    }
    if(path===TEAM_PRIVATE||path===TEAM_PRIVATE.slice(0,-1)) {
      if(req.method!=='GET'&&req.method!=='HEAD')return methodDenied();
      if(url.search) return deny();
      if(!await verifyStaff(native,req,env,ctx)) return deny();
      return page(ui.teamHtml,'text/html;charset=utf-8',req.method==='HEAD');
    }
    if(path==='/pass/checkout/'||path===GUEST_PAGE||path===GUEST_PAGE.slice(0,-1)) {
      if(req.method!=='GET'&&req.method!=='HEAD')return methodDenied();
      if(url.search) return deny();  // invitation and reference use URL fragment, never query
      return page(ui.guestHtml,'text/html;charset=utf-8',req.method==='HEAD');
    }
    if(path==='/pass/pilot/pilot.css'||path==='/pass/pilot/pilot.mjs') {
      if(req.method!=='GET'&&req.method!=='HEAD')return methodDenied();
      if(url.search) return deny();
      const css=path.endsWith('.css');
      return page(css?ui.pilotCss:ui.pilotJs,css?'text/css;charset=utf-8':'text/javascript;charset=utf-8',req.method==='HEAD');
    }
    if(url.search||!originAllowed(req,url))return deny();
    if(isUnifiedDoor(path))return unifiedDoor(req,env,ctx,native,{cookie:authCookie,verifyEvent:verifiedNativeEvent,verifyFresh:verifyNativeStepUp,readBody:requestBody,json});
    const route=classify(path,req.method);
    if(!route)return deny();
    const headers=new Headers({Accept:'application/json'});
    // Never reuse browser headers. In particular, no production cookies,
    // authorization, request id, CF account details, URL, or arbitrary headers.
    if(route.kind==='public-rehearsal'){
      // No public test checkout without an actually visible canonical listing.
      // Every NEW order and preview must recheck it; existing receipt recovery
      // remains on the pre-existing token-scoped order route.
      if(env.EVENT_CATALOG_ENABLED!=='1'||typeof env.EVENT_CATALOG_DB?.prepare!=='function')return deny();
      try{if(!await publicDetail(new D1CatalogStore(env.EVENT_CATALOG_DB),route.slug,Date.now()))return deny();}catch{return unavailable();}
      if(route.order){
        const token=req.headers.get('X-Pilot-Order-Token');if(!TOKEN.test(token||''))return deny();
        headers.set('X-Pilot-Order-Token',token);
      }
      if(route.priced){
        // Rotating per-event, per-10-minute opaque actor for abuse limiting.
        // Never forward or store the visitor's raw IP, staff cookies or invite.
        if(typeof env.PASS_SECRET!=='string'||env.PASS_SECRET.length<32)return unavailable();
        try{
          const ip=req.headers.get('CF-Connecting-IP')||'unknown';
          const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.PASS_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
          const digest=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('public-rehearsal-rate-v1|'+route.slug+'|'+Math.floor(Date.now()/600000)+'|'+ip.slice(0,58)));
          headers.set('X-Pilot-Public-Actor',Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''));
        }catch{return unavailable()}
      }
    }else if(route.kind==='staff-rehearsal-bookings'||route.kind==='staff'||route.kind==='staff-order'||route.kind==='staff-linked'||route.kind==='staff-public-access') {
      const id=await verifyStaff(native,req,env,ctx);
      if(!id) return deny();
      if(req.method==='POST'&&!await (routineRoute(path,route)?verifyEventStepUp:verifyNativeStepUp)(req,env,id)) return json({error:'Confirm your staff password to continue.'},428);
      headers.set('X-Pilot-Staff',id);
      if(route.kind==='staff-rehearsal-bookings'){const meta=await verifiedNativeEvent(native,req,env,ctx,route.slug);if(meta?.rehearsal!==true)return deny();headers.set('X-Pilot-Rehearsal-Scope',route.slug);}
      if(route.kind==='staff-linked'||route.kind==='staff-public-access'){const meta=await verifiedNativeEvent(native,req,env,ctx,route.slug);if(!meta)return deny();const {slug,title,venue,startsAt}=meta;headers.set('X-Pilot-Native-Meta',encodeURIComponent(JSON.stringify({slug,title,venue,startsAt})));}
      if(route.kind==='staff-order'){const token=req.headers.get('X-Pilot-Order-Token');if(!TOKEN.test(token||''))return deny();headers.set('X-Pilot-Order-Token',token);}
    } else {
      const invite=req.headers.get('X-Pilot-Invite'), order=req.headers.get('X-Pilot-Order-Token');
      if(route.kind==='invite'||route.kind==='invite-order'){
        if(!TOKEN.test(invite||''))return deny();
        headers.set('X-Pilot-Invite',invite);
      }
      if(route.kind==='order'||route.kind==='invite-order'){
        if(!TOKEN.test(order||''))return deny();
        headers.set('X-Pilot-Order-Token',order);
      }
    }
    let body;
    try{body=await requestBody(req);}catch(e){return json({error:e instanceof RangeError?'Payload too large':'Invalid JSON request'},e instanceof RangeError?413:400);}
    if(body!==undefined)headers.set('Content-Type','application/json');
    if((route.kind==='invite'||route.kind==='invite-order')&&body!==undefined&&Object.hasOwn(JSON.parse(body),'promoCode')){
      // A popular invitation may be shared by many people. Price-code limits belong to this visitor,
      // not the invitation. The raw network address never reaches the isolated store.
      if(typeof env.PASS_SECRET!=='string'||env.PASS_SECRET.length<32)return unavailable();
      try{const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.PASS_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
        const scope=path.split('/')[5],ip=(req.headers.get('CF-Connecting-IP')||'unknown').slice(0,58);
        const id=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('private-promo-v1|'+scope+'|'+Math.floor(Date.now()/600000)+'|'+ip));
        headers.set('X-Pilot-Discount-Actor',Array.from(new Uint8Array(id),n=>n.toString(16).padStart(2,'0')).join(''));
      }catch{return unavailable()}
    }
    try {
      const backendPath='/pilot-api'+path.slice(API.length);
      const internal=new Request(INTERNAL_ORIGIN+backendPath,{method:req.method,headers,body,redirect:'manual'});
      const r=await env.PILOT_SERVICE.fetch(internal);
      if(!(r instanceof Response)||r.status<200||r.status>=600||r.status>=300&&r.status<400) return unavailable();
      if(!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||'')) return unavailable();
      const bytes=await limitedBytes(r.body,MAX_RESP_BYTES);
      const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      if(!result||typeof result!=='object')return unavailable();
      if(r.ok&&result.order?.state==='issued'&&ctx?.waitUntil)ctx.waitUntil((async()=>{
 const match=await env.PILOT_SERVICE.fetch(new Request(INTERNAL_ORIGIN+'/operations',{method:'POST',body:JSON.stringify({lookup:result.order.reference})}));
 const slug=(await match.json()).slug;if(slug&&NATIVE_EVENT.test(slug)&&!EVENT.test(slug))await syncReservations(env,slug);
 })().catch(()=>{}));
      return json(result,r.status);
    }catch{return unavailable();}
  }};
}

export const bridgeContract=Object.freeze({API,TEAM_PAGE,TEAM_PRIVATE,GUEST_PAGE,TEAM_SCRIPT,INTERNAL_ORIGIN});

function patchTeam(s){
function enhance(s){
return s.replace(`(udPilot()?'<a class="btn btn--sm" href="/events/e/'+encodeURIComponent(st.event)+'/">View tickets</a>':'')`,`(uOwner()?'<button type="button" class="btn btn--sm btn--ghost" data-view="event">Event settings</button>':'')`)
.replace('id="os-pilot-start" checked>Start rehearsal for a new hidden event with test tickets. No real sales.','id="os-pilot-start">Make this a rehearsal. Leave unchecked for a real event. Paystack payments are simulated in either case.')
.replace('Ready to rehearse?','Your event is live in Team.')
.replace('Start a pilot on a demo event to test check-in, seating, rounds','Use Bookings → New pass for free guests or payments you have verified separately. Paystack is in test mode. Use a separate demo event to practise check-in, seating, rounds')
.replace('urEligible()&&customerList().length','uOwner()&&customerList().length')
.replace("for(const g of urData()?.guests||[]){\n  if(!g.buyerEmail",`if(!uOwner())return [];
 const people=urEligible()?urData()?.guests||[]:(st.rec?.tickets||[]).filter(t=>!t.revoked).map(t=>({...t,buyerEmail:t.email||'',buyerWhatsApp:String(t.phone||'').replace(/[ ().-]/g,'').replace(/^0(\\d{9})$/,'+233$1').replace(/^233(\\d{9})$/,'+233$1')}));
 for(const g of people){
  if(!g.buyerEmail`)
.replace("function showCustomers(){\n if(!urEligible())","function showCustomers(){\n if(!uOwner())")
.replace("if(!urEligible()||account!==st.signed||event!==st.event){results","if(!uOwner()||account!==st.signed||event!==st.event){results")
.replace('View current listing ↗</a>',`View current listing ↗</a> <button type="button" class="btn btn--sm btn--ghost" id="os-share-page">Copy '+(mode==='unlisted'?'unlisted':'event')+' link</button>`)
.replace(' const change=e=>{uCatalogRead(entry);',` const share=panel.querySelector('#os-share-page');
 if(share&&href)share.onclick=async()=>{
 if(!share.isConnected||!uOwner()||entry.publication!==p)return;
 const url=location.origin+href;
 try{await navigator.clipboard.writeText(url);toast(mode==='unlisted'?'Unlisted link copied. Share only with invitees.':'Saved event link copied.')}
 catch{const field=document.createElement('input');field.readOnly=true;field.value=url;field.setAttribute('aria-label','Saved event link');share.replaceWith(field);field.focus();field.select()}
 };
 const change=e=>{uCatalogRead(entry);`)
}
s=enhance(s);
return s.replace("const u=new URL(location.href);st.event=",`const u=new URL(location.href),route=u.pathname.match(/^\\/pass\\/team\\/e\\/([a-z0-9-]+)(?:\\/([a-z0-9-]+))?\\/?$/);if(route){u.searchParams.set('event',route[1]);u.searchParams.set('view',route[2]||'run')}st.event=`)
.replace("location.pathname+'?event='+st.event+(v==='run'?'':'&view='+v)","'/pass/team/e/'+st.event+'/'+(v==='run'?'':v+'/')")
.replace("location.pathname+'?event='+slug+'&view=event'","'/pass/team/e/'+slug+'/event/'")
.replaceAll("history.replaceState(null,'',location.pathname)","history.replaceState(null,'','/pass/team/')")
.replace("location.origin+'/pass/?event='+st.event+'#code='","location.origin+'/pass/e/'+st.event+'/guest/#code='")
.replace('Open rehearsal bookings','Open bookings')
.replace('Name, email or WhatsApp"><div id="contact-results"',`Name, email, phone or ticket"><div class="nx-actions" style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0"><select id="attendance" aria-label="Attendance" style="padding:10px;border-radius:8px;font:inherit"><option value="all">All guests</option><option value="wait">Still expected</option><option value="in">Checked in</option></select><button class="btn btn--ghost btn--sm" type="button" id="clear-find">Clear</button></div><div id="contact-results"`)
.replace("const rows=groups.filter(gs=>gs.some(g=>[g.name,g.buyerEmail,g.buyerWhatsApp]",`const filter=$('attendance').value;
  const rows=groups.map(gs=>gs.filter(g=>filter==='all'||(filter==='in')===!!g.checkedIn)).filter(gs=>gs.some(g=>[g.name,g.tierName,g.buyerEmail,g.buyerWhatsApp]`)
.replace("gs.map(g=>esc(g.name)).join(', ')","gs.map(g=>esc(g.name)+' · '+esc(g.tierName||'Ticket')+' · '+(g.checkedIn?'Checked in':'Expected')).join('<br>')")
.replace('input.oninput();input.focus();\n}\nfunction phoneMatch',`$('attendance').onchange=input.oninput;
 $('clear-find').onclick=()=>{input.value='';$('attendance').value='all';input.oninput();input.focus()};
 input.oninput();input.focus();
}
function phoneMatch`)
}
async function cleanRoutes(req,env,ctx,native){
const u=new URL(req.url),path=u.pathname;
if(!ORIGINS.has(u.origin)||!['GET','HEAD'].includes(req.method)||!path.startsWith('/pass/'))return;
const team=path.match(/^\/pass\/team\/e\/([a-z0-9][a-z0-9-]{0,39})(?:\/[a-z0-9-]{1,30})?\/?$/);
if(team){u.pathname='/pass/team/';return native.fetch(new Request(u,req),env,ctx)}
const page=path.match(/^\/pass\/e\/([a-z0-9][a-z0-9-]{0,39})(\/guest|\/recover)?\/?$/);
const old=path==='/pass/'&&u.searchParams.get('event');
const internal=/^pilot-[a-f0-9]{24}$/;
if(page||old){
 let id=page?.[1]||old,name=id,linked=page?page[2]!=='/guest':internal.test(id);
 if(page?.[2]==='/recover'&&(u.search||env.PILOT_BRIDGE_ENABLED!=='1'||!env.PILOT_GUEST_SERVICE?.fetch))return deny();
 if(!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)||page&&internal.test(id))return;
 if(linked){
  try{
   const r=await env.PILOT_SERVICE.fetch(new Request(INTERNAL_ORIGIN+'/operations',{method:'POST',body:JSON.stringify({route:id})}));
   const x=await r.json();
   if(!r.ok||typeof x.name!=='string'||!NATIVE_EVENT.test(x.name)||internal.test(x.name)||!internal.test(x.id)||x.name===x.id||(page?x.name:x.id)!==id)throw Error();
   name=x.name;id=x.id;
  }catch{if(!page)return;if(page[2]==='/recover')return new Response(req.method==='HEAD'?null:'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pass not found | Offscript</title></head><body><main><h1>We could not find this event’s Pass page.</h1><p>Check your original invitation or <a href="/find-my-pass/">find your Pass</a>. You can also <a href="/events/">browse events</a>.</p></main></body></html>',{status:404,headers:{...PRIVATE_HEADERS,'Content-Type':'text/html; charset=utf-8'}});return new Response('This pass page is unavailable. Open your original ticket link.',{status:404,headers:{'Cache-Control':'no-store'}})}
 }
 if(page?.[2]==='/recover')return new Response(req.method==='HEAD'?null:recoveryPage(id,name),{headers:{...PRIVATE_HEADERS,'Content-Type':'text/html; charset=utf-8'}});
 const address='/pass/e/'+name+(linked?'/':'/guest/');
 const dest=new URL('/pass/',u);dest.searchParams.set('event',id);
 const request=new Request(dest,{method:'GET',headers:{Accept:'text/html'}});
 const response=linked?await rehearsalPassShell(request,env,ctx,native):await native.fetch(request,env,ctx);
 if(!response?.ok)return response||deny();
 const h=new Headers(response.headers);for(const k of ['ETag','Content-Length','Content-Encoding','Last-Modified'])h.delete(k);
 h.set('Cache-Control','private, no-store');h.set('Referrer-Policy','no-referrer');
 const body=(await response.text()).replace('</head>','<meta name="offscript-event" content="'+id+'" data-page="'+address+'"></head>').replace('Find my rehearsal pass','Find my pass');
 return new Response(req.method==='HEAD'?null:body,{headers:h})
}
if(!['/pass/guest.mjs','/pass/guest-experience.mjs'].includes(path))return;
const original=await native.fetch(new Request(u),env,ctx);if(!original.ok)return original;
let js=await original.text();
const pre=`const osMeta=document.querySelector('meta[name="offscript-event"]'),osEvent=osMeta?.content,osPage=osMeta?.dataset.page;
function osAddress(id){return osEvent===id?osPage:'/pass/?event='+encodeURIComponent(id)}
`;
if(path==='/pass/guest.mjs'){
 js=pre+js.replace("const eventParam=new URL(location.href)","const eventParam=osEvent||new URL(location.href)")
 .replace("u.searchParams.set('event',slug);u.hash='';history.replaceState(null,'',u.pathname+u.search)","history.replaceState(null,'',osAddress(slug)+(u.searchParams.has('tab')?'?tab='+encodeURIComponent(u.searchParams.get('tab')):''))")
 .replace("const params=new URLSearchParams(u.hash.slice(1)),slug=cleanSlug","const params=new URLSearchParams(u.hash.slice(1)),slug=cleanSlug")
 .replace("if(u.origin!==location.origin||!['/pass','/pass/','/pass/classic','/pass/classic/'].includes(u.pathname)","if(osEvent&&u.pathname===osPage){u.pathname='/pass/';u.searchParams.set('event',osEvent)}if(u.origin!==location.origin||!['/pass','/pass/','/pass/classic','/pass/classic/'].includes(u.pathname)")
 .replace("if(location.hash){if(event&&code&&token)","if(osPage)history.replaceState(null,'',osPage+location.search.replace(/([?&])event=[^&]*&?/,'$1').replace(/[?&]$/,'')+location.hash);if(location.hash){if(event&&code&&token)")
 .replace("const link=parsePrivateLink($('claim-link').value);setGuestEvent",`const pasted=new URL($('claim-link').value.trim(),location.origin);if(pasted.origin===location.origin&&!pasted.username&&!pasted.password&&/^\\/pass\\/e\\/[a-z0-9-]{1,40}\\/(guest\\/)?$/.test(pasted.pathname)&&pasted.pathname!==osPage&&pasted.hash){location.assign(pasted.pathname+pasted.hash);return}const link=parsePrivateLink($('claim-link').value);setGuestEvent`);
}else js=pre+js.replace("new URL(location.href).searchParams.get('event')","osEvent||new URL(location.href).searchParams.get('event')").replace("location.origin+'/pass/'","location.origin+(osPage||'/pass/')").replace("if(u.origin===location.origin&&!u.username","if(/^\\/pass\\/e\\/[a-z0-9-]{1,40}\\/(guest\\/)?$/.test(u.pathname)&&u.origin===location.origin&&!u.username&&!u.password&&codePattern.test(h.get('code')||'')&&/^[a-f0-9]{48}$/.test(h.get('claim')||''))return u.href;if(u.origin===location.origin&&!u.username");
if(path==='/pass/guest-experience.mjs')js+=client;else {const start=js.indexOf('const tone=document.querySelector',js.indexOf('async function saveGuestTicket()')),end=js.indexOf('const blob=await new Promise',start);if(start>0&&end>start)js=js.slice(0,start)+'canvas.height=1250;('+draw+')(c,d,q);'+js.slice(end);js=js.replace("status('Pass opened.')","void 0").replace("'Ask the team where to sit.'","d.choicePending?'Choose how to get your seat.':'Ask the team where to sit.'");js=patchAuditGuest(js);}return new Response(req.method==='HEAD'?null:js,{headers:{'Content-Type':'text/javascript;charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
