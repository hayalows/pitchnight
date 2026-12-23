import native from './native.mjs';
import {testProvider,safeReference} from './provider.mjs';
import {html,css,js} from './ui.mjs';
const ORIGIN='https://offscript-pass-paystack-test.hayalowsventures.workers.dev', SLUG='paystack-test';
const enc=new TextEncoder(), hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join(''),random=n=>hex(crypto.getRandomValues(new Uint8Array(n))),hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const json=(x,status=200,h={})=>Response.json(x,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',...h}});
const q=(e,s,...a)=>e.PASS_DB.prepare(s).bind(...a);
const row=(e,ref)=>q(e,'SELECT * FROM orders WHERE reference=?',ref).first();
const cookie=r=>r.headers.get('Cookie')?.match(/(?:^|;\s*)os_test=([a-f0-9]{64})(?:;|$)/)?.[1];
const owned=async(e,r)=>cookie(r)?q(e,'SELECT * FROM orders WHERE recovery=?',await hash(cookie(r))).first():null;
const envNative=e=>({PASS_DB:e.PASS_DB,PASS_SECRET:e.PASS_SECRET,PASS_ADMIN_KEY:e.PASS_ADMIN_KEY,PASS_LOCAL:'1'});
const provider=e=>testProvider({secret:e.PAYSTACK_SECRET_KEY,signingSecret:e.PAYSTACK_WEBHOOK_SECRET,callbackOrigin:ORIGIN});
async function internal(e,action,body){const r=await native.fetch(new Request(ORIGIN+'/api/pass/'+SLUG+'/'+action,{method:body?'POST':'GET',headers:{Origin:ORIGIN,'Content-Type':'application/json',Authorization:'Bearer '+e.PASS_ADMIN_KEY},body:body?JSON.stringify(body):undefined}),envNative(e));return {status:r.status,data:await r.json()}}
async function setup(e){if(await q(e,'SELECT slug FROM pass_events WHERE slug=?',SLUG).first())return;const result=await internal(e,'create',{title:'Give People Their Flowers',edition:'TEST ONLY',venue:'Fictional venue',programme:'Paystack sandbox'});if(result.status!==201&&!await q(e,'SELECT slug FROM pass_events WHERE slug=?',SLUG).first())throw Error('Test event unavailable')}
function view(o){if(!o)return {state:'new'};const d=JSON.parse(o.details);return {reference:o.reference,state:o.state,amount:d.amount,quantity:d.guests.length,checkout:o.state==='pending'?o.checkout:undefined,passes:o.state==='issued'?JSON.parse(o.receipt):undefined}}
async function reconcile(e,ref){let o=await row(e,ref);if(!o||['issued','issuing','review'].includes(o.state))return o;let v;try{v=await provider(e).verify(JSON.parse(o.details))}catch(err){
 if(o.state==='initializing'&&err.message==='Paystack reference not found'){
   const lock=await q(e,"UPDATE orders SET state='init-retry',updated=? WHERE reference=? AND state='initializing'",Date.now(),ref).run();if(!lock.meta.changes)return row(e,ref);
   try{const x=await provider(e).initialize(JSON.parse(o.details));await q(e,"UPDATE orders SET state='pending',checkout=?,diagnostic=NULL,updated=? WHERE reference=? AND state='init-retry'",x.url,Date.now(),ref).run()}catch(err){await q(e,"UPDATE orders SET state='initializing',diagnostic=?,updated=? WHERE reference=? AND state='init-retry'",String(err.message).slice(0,100),Date.now(),ref).run()}
   return row(e,ref)
 }return o}
 if(v.state!=='verified'){await q(e,"UPDATE orders SET state=?,updated=? WHERE reference=? AND state IN ('pending','initializing','failed')",v.state,Date.now(),ref).run();return row(e,ref)}
 const lock=await q(e,"UPDATE orders SET state='issuing',txn=?,updated=? WHERE reference=? AND state IN ('pending','initializing','failed')",v.transactionId,Date.now(),ref).run();if(!lock.meta.changes)return row(e,ref);
 // Only the lock owner can issue. Ambiguous outcomes require reconciliation, never automatic reissue.
 try{const d=JSON.parse(o.details);const result=await internal(e,'issue',{reference:ref,amount:d.amount,verified:true,guests:d.guests});if(result.status!==201)throw Error('native issue not confirmed');
 const passes=result.data.passes.map(p=>({name:p.name,code:p.code,link:'/pass/?event='+SLUG+'#'+new URLSearchParams({code:p.code,claim:p.claim})}));
 await q(e,"UPDATE orders SET state='issued',receipt=?,updated=? WHERE reference=? AND state='issuing'",JSON.stringify(passes),Date.now(),ref).run()
 }catch{await q(e,"UPDATE orders SET state='review',updated=? WHERE reference=? AND state='issuing'",Date.now(),ref).run()}
 return row(e,ref)
}
const staff=async(e,r)=>{const a=r.headers.get('Authorization');if(!a?.startsWith('Bearer '))return false;const key=await hash(e.PASS_ADMIN_KEY),presented=await hash(a.slice(7));let d=0;for(let i=0;i<key.length;i++)d|=key.charCodeAt(i)^presented.charCodeAt(i);return d===0};
const shell=(s,type)=>new Response(s,{headers:{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
async function handle(r,e,ctx){const u=new URL(r.url),p=u.pathname;if(u.origin!==ORIGIN)return json({error:'Wrong host'},403);
 if(p==='/'||p==='/checkout'||p==='/paystack/return'||p==='/paystack/operations')return shell(html,'text/html;charset=utf-8');
 if(p==='/stage.css')return shell(css,'text/css');if(p==='/stage.js')return shell(js,'text/javascript');
 if(p==='/paystack/webhook'&&r.method==='POST'){if(Number(r.headers.get('Content-Length')||0)>131072)return json({error:'Too large'},413);const reader=r.body?.getReader(),parts=[];let n=0;if(!reader)return json({error:'No body'},400);while(true){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>131072){await reader.cancel();return json({error:'Too large'},413)}parts.push(x.value)}const raw=new Uint8Array(n);let i=0;for(const b of parts){raw.set(b,i);i+=b.length}
 if(!await provider(e).authenticate(raw,r.headers))return json({error:'Invalid signature'},401);let event;try{event=JSON.parse(new TextDecoder().decode(raw))}catch{return json({error:'Invalid event'},400)}
 if(event.event==='charge.success'&&safeReference(event.data?.reference)){const ref=event.data.reference;await q(e,'UPDATE orders SET webhook=webhook+1 WHERE reference=?',ref).run();const o=await reconcile(e,ref);if(o&&['initializing','pending'].includes(o.state))return json({error:'Verification pending'},503)}
 return json({ok:true})}
 if(p.startsWith('/stage-api/')){
  if(r.method==='POST'&&r.headers.get('Origin')!==ORIGIN)return json({error:'Origin refused'},403);
  if(p==='/stage-api/status'&&r.method==='GET'){const token=cookie(r)||random(32);return json(view(await owned(e,r)),200,{'Set-Cookie':'os_test='+token+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400'})}
  if(p==='/stage-api/start'&&r.method==='POST'){if(!cookie(r))return json({error:'Refresh to start'},409);let o=await owned(e,r);if(o)return json(view(o));let b;try{b=await r.json()}catch{return json({error:'Invalid request'},400)}if(b.walkIn&&!await staff(e,r))return json({error:'Staff access required'},403);
  // Fictional records only: fixed sample contact details and random attendee label. No real attendee information accepted.
  const ref='OS-T-'+random(16).toUpperCase(), d={reference:ref,id:random(16),event:SLUG,amount:5000,currency:'GHS',email:'offscript-sandbox@example.com',guests:[{name:'Test Guest '+ref.slice(-6),phone:'+233200000001',email:'offscript-sandbox@example.com'}],walkIn:b.walkIn===true};
  await setup(e);const now=Date.now();const ins=await q(e,"INSERT OR IGNORE INTO orders (reference,recovery,details,state,created,updated) SELECT ?,?,?,'initializing',?,? WHERE (SELECT count(*) FROM orders)<30",ref,await hash(cookie(r)),JSON.stringify(d),now,now).run();if(!ins.meta.changes){o=await owned(e,r);return o?json(view(o)):json({error:'Test capacity reached'},409)}
  try{const x=await provider(e).initialize(d);await q(e,"UPDATE orders SET state='pending',checkout=?,updated=? WHERE reference=? AND state='initializing'",x.url,Date.now(),ref).run()}catch(err){await q(e,'UPDATE orders SET diagnostic=? WHERE reference=?',String(err.message).slice(0,100),ref).run()}
  return json(view(await row(e,ref)),201)}
  if(p==='/stage-api/reconcile'&&r.method==='POST'){const o=await owned(e,r);return o?json(view(await reconcile(e,o.reference))):json({error:'No order'},404)}
  if(p==='/stage-api/admin'&&r.method==='GET'){if(!await staff(e,r))return json({error:'Staff access required'},403);const orders=await q(e,'SELECT reference,state,txn,webhook,created FROM orders ORDER BY created DESC').all();const rec=await internal(e,'records');return json({orders:orders.results,booked:rec.data.tickets?.length||0,admitted:rec.data.tickets?.filter(t=>t.checkedIn).length||0})}
  if(p==='/stage-api/scan'&&r.method==='POST'){if(!await staff(e,r))return json({error:'Staff access required'},403);const b=await r.json();const x=await internal(e,'scan',b);return json(x.data,x.status)}
  return json({error:'Not found'},404)
 }
 // Expose only guest routes on the synthetic event. No native staff/management API or page.
 if(p.startsWith('/api/pass/')){const m=p.match(/^\/api\/pass\/paystack-test\/(claim|dashboard|me|guest|profile|passport|passport-stamp|logout|key|now|private-key|key-rotate|live|pulse|play)$/);if(!m)return json({error:'Not found'},404);const h=new Headers(r.headers);h.delete('Authorization');const out=await native.fetch(new Request(r,{headers:h}),envNative(e),ctx);const headers=new Headers(out.headers);if(headers.has('Set-Cookie'))headers.set('Set-Cookie',headers.get('Set-Cookie')+'; Secure');headers.set('Cache-Control','no-store');return new Response(out.body,{status:out.status,headers})}
 if((r.method==='GET'||r.method==='HEAD')&&(p==='/pass/'||p==='/pass'||p.startsWith('/assets/')||/^\/pass\/[a-z0-9._-]+\.(?:mjs|js|css|svg|woff2)$/.test(p)))return native.fetch(r,envNative(e),ctx);
 return json({error:'Not found'},404)
}
export default {async fetch(r,e,ctx){try{return await handle(r,e,ctx)}catch{return json({error:'Staging unavailable. Do not repeat payment; use recovery.'},503)}}};
