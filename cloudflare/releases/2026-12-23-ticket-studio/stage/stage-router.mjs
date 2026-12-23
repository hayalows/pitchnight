import {operations} from './operations.mjs';
import {room} from "./room.mjs";
import {rehearsalBookings,rehearsalPath} from './roster.mjs';
// TEST WORKER ONLY. This does not modify the production Worker or existing demo module.
import {stageGuestEntrypoint} from './guest-domain.mjs';
import {createLinkedHandler} from './linked.mjs';
import old from './legacy-worker.mjs';
import native from './native.mjs';
import {createNativeEvent,issueNativeAtomic,pilotNativeOps} from './native-atomic.mjs';
import {createPilotBackend,STAGE_ORIGIN,INTERNAL_ORIGIN,slugOK} from './pilot.mjs';
export function createStageRouter(deps={}){
 const linked=createLinkedHandler(deps);
 const backend=createPilotBackend({nativeIssuer:issueNativeAtomic,createNativeEvent,nativeOps:pilotNativeOps,...deps});
 const isolated=e=>e?.PASS_DB?.prepare&&typeof e.PASS_DB.batch==='function'&&!e.DATABASE_URL;
 const error=(message,status=404)=>Response.json({error:message},{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
 async function route(r,e,ctx){
   try{
    const u=new URL(r.url);if(u.origin!==STAGE_ORIGIN||!isolated(e))return error('Isolated staging only',403);
    // A public request can never invoke the private staff/service API, regardless of headers.
    if(u.pathname==='/pilot-api'||u.pathname.startsWith('/pilot-api/'))return error('Not found');
    const handled=await backend.fetchExternal(r,e,ctx,old);if(handled)return handled;
    // Native guest shell/assets remain the original stage router. Only explicit pass actions for a known pilot event here.
    const m=u.pathname.match(/^\/api\/pass\/([^/]+)\/([^/]+)$/);
    if(m&&slugOK(m[1])){
      const slug=m[1],action=m[2];
      if(!['claim','dashboard','me','guest','profile','passport','passport-stamp','logout','key','now','private-key','key-rotate','live','pulse','play'].includes(action))return error('Not found');
      if(!['GET','POST'].includes(r.method))return error('Not found');
      // Native enforces private claim, session cookie and correct action method. Strip all authority-like headers.
      const event=await e.PASS_DB.prepare('SELECT slug FROM pilot_events WHERE slug=?').bind(slug).first();
      if(!event)return error('Not found');
      const h=new Headers(r.headers);for(const k of ['Authorization','X-Pilot-Staff','X-Pilot-Invite','X-Pilot-Order-Token','X-OffScript-Staff'])h.delete(k);
      const out=await native.fetch(new Request(r,{headers:h}),{PASS_DB:e.PASS_DB,PASS_SECRET:e.PASS_SECRET,PASS_ADMIN_KEY:e.PASS_ADMIN_KEY,PASS_LOCAL:'1'},ctx);
      const headers=new Headers(out.headers);if(headers.has('Set-Cookie'))headers.set('Set-Cookie',headers.get('Set-Cookie')+'; Secure');headers.set('Cache-Control','no-store');headers.set('Referrer-Policy','no-referrer');headers.set('X-Robots-Tag','noindex, nofollow');
      return new Response(out.body,{status:out.status,headers})
    }
    return old.fetch(r,e,ctx)
   }catch{return error('Test service unavailable; recheck existing order',503)}
 }
 const fetchInternal=(r,e)=>{const p=new URL(r.url).pathname;if(p==='/operations')return operations(r,e);if(p.startsWith('/room/'))return room(r,e);if(rehearsalPath(p))return rehearsalBookings(r,e);return p.startsWith('/pilot-api/native-events/')&&!p.includes('/public-rehearsal/')&&!p.endsWith('/discounts')?linked(r,e):backend.fetchInternal(r,e)};
 async function readPublicPreview(r,e){
   const u=new URL(r.url);
   if(r.method!=='GET'||u.origin!==INTERNAL_ORIGIN||u.search||u.hash||!/^\/pilot-api\/native-events\/[a-z0-9-]{1,40}\/public-rehearsal\/preview$/.test(u.pathname))return error('Not found');
   // Do not forward caller headers; this narrow binding cannot request
   // order, staff, or invite privileges even if its caller holds another token.
   return backend.fetchInternal(new Request(u.href,{method:'GET'}),e)
 }
 return {...backend,fetchInternal,readPublicPreview,route,nativeGuest:(r,e,ctx)=>stageGuestEntrypoint(r,e,ctx,native)}
}
