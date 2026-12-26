import {notifyIssued} from './notify.mjs';
export function bookingContact(x,q){
 if(!x||typeof x!=='object'||!Array.isArray(x.names)||x.names.length!==q||typeof x.email!=='string'||typeof x.whatsapp!=='string')return null;
 const names=x.names.map(n=>typeof n==='string'?n.trim().replace(/\s+/g,' '):'');
 if(names.some(n=>!/^\p{L}[\p{L}\p{M} .’'\-]{0,79}$/u.test(n)))return null;
 const email=x.email.trim(),whatsapp=x.whatsapp.trim();
 if(!email&&!whatsapp||email&&(email.length>160||!/^[-a-zA-Z0-9_+.%]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(email))||whatsapp&&!/^\+(?:233[25]\d{8}|(?!233)[1-9]\d{7,14})$/.test(whatsapp))return null;
 return {names,email,whatsapp}
}
import * as D from './discounts.mjs';
import {testProvider} from './pilot-provider.mjs';

export const STAGE_ORIGIN='https://offscript-pass-paystack-test.hayalowsventures.workers.dev';
export const PUBLIC_ORIGIN='https://offscriptgh.com';
export const INTERNAL_ORIGIN='https://offscript-pilot.internal';
export const slugOK=s=>typeof s==='string'&&/^pilot-[a-f0-9]{24}$/.test(s);
export const tokenOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export const refOK=s=>typeof s==='string'&&/^OS-T-[A-F0-9]{32}$/.test(s);
const actorOK=s=>typeof s==='string'&&/^(?:[a-f0-9]{24}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(s);
const T=new TextEncoder(), hex=x=>Array.from(new Uint8Array(x),v=>v.toString(16).padStart(2,'0')).join('');
const secureRandom=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',T.encode(s)));
const json=(o,s=200)=>Response.json(o,{status:s,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
const q=(e,s,...v)=>e.PASS_DB.prepare(s).bind(...v);
const changes=r=>Number(r?.meta?.changes||0);
const row=(e,ref)=>q(e,'SELECT * FROM pilot_orders WHERE reference=?',ref).first();
const eventRow=(e,slug)=>q(e,'SELECT * FROM pilot_events WHERE slug=?',slug).first();
const own=(e,h)=>q(e,'SELECT * FROM pilot_orders WHERE order_hash=?',h).first();
const err=(status,message)=>Object.assign(new Error(message),{status});
const requireThat=(condition,status,message)=>{if(!condition)throw err(status,message)};
const clean=(x,max)=>typeof x==='string'?x.trim().replace(/[\u0000-\u001F\u007F]/g,'').slice(0,max):'';
// HTML datetime-local and Date.toISOString() both accepted; reject silently normalized impossible dates.
// Ghana time is UTC; a timezone-free picker is normalized explicitly instead of using runtime locale.
function sanitizeDate(x){
  if(typeof x!=='string')return null;
  const m=/^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]{1,3}))?)?(Z|[+-][0-9]{2}:[0-9]{2})?$/.exec(x);
  if(!m)return null;
  const [,yy,mm,dd,hh,min,ss='00',ms='0',zone='Z']=m;
  const [y,mo,d,h,mi,se]=[yy,mm,dd,hh,min,ss].map(Number);
  const leap=y%4===0&&(y%100!==0||y%400===0),days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  if(y<1||mo<1||mo>12||d<1||d>days[mo-1]||h>23||mi>59||se>59)return null;
  if(zone!=='Z'){const oh=Number(zone.slice(1,3)),om=Number(zone.slice(4));if(oh>14||om>59||oh===14&&om!==0)return null}
  const normalized=yy+'-'+mm+'-'+dd+'T'+hh+':'+min+':'+ss+'.'+ms.padEnd(3,'0')+zone;
  const value=Date.parse(normalized);
  return Number.isFinite(value)?new Date(value).toISOString():null;
}
function when(x){if(x===null||x===undefined||x==='')return null;const valid=sanitizeDate(x);return valid===null?NaN:Date.parse(valid)}
const iso=x=>x===null||x===undefined?null:new Date(x).toISOString();
function config(b,existing={}){
  const visibility=b.visibility??existing.visibility??'draft',sales=b.sales??existing.sales??'open';
  const publishAt=('publishAt' in b)?when(b.publishAt):(existing.publish_at??null),salesAt=('salesAt' in b)?when(b.salesAt):(existing.sales_at??null);
  requireThat(['draft','private','scheduled','public-preview'].includes(visibility)&&['scheduled','open','paused','closed'].includes(sales),400,'Invalid pilot settings');
  requireThat(!Number.isNaN(publishAt)&&!Number.isNaN(salesAt)&&(visibility!=='scheduled'||publishAt!==null)&&(sales!=='scheduled'||salesAt!==null),400,'Scheduled visibility or sales requires a valid date');
  return {visibility,sales,publishAt,salesAt}
}
const isVisible=(ev,time)=>ev.visibility==='private'||ev.visibility==='public-preview'||ev.visibility==='scheduled'&&ev.publish_at!==null&&ev.publish_at<=time;
const hasSales=(ev,time)=>ev.sales==='open'||ev.sales==='scheduled'&&ev.sales_at!==null&&ev.sales_at<=time;
const orderView=(o,allowCheckout=false)=>({reference:o.reference,state:o.state,amount:o.amount,quantity:o.quantity,...(allowCheckout&&o.state==='pending'&&o.checkout?{checkout:o.checkout}:{}),...(o.state==='issued'&&o.receipt?JSON.parse(o.receipt):{})});
const dashboardOrder=o=>({reference:o.reference,state:o.state,tierId:o.tier_id,channel:o.channel,quantity:o.quantity,amount:o.amount,created:o.created,updated:o.updated,webhook:o.webhook,transactionRecorded:!!o.transaction_id,...(o.diagnostic?{note:o.diagnostic}:{})});
const csvCell=x=>'"'+String(x??'').replaceAll('"','""')+'"';
const exportRows=orders=>[['mode','reference','channel','tier_id','state','quantity','gross_amount_pesewas','currency','verified_transaction_recorded','created_utc','updated_utc'],
  ...orders.map(o=>['TEST ONLY',o.reference,o.channel,o.tierId,o.state,o.quantity,o.amount,'GHS',o.transactionRecorded?'yes':'no',iso(o.created),iso(o.updated)])].map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';
const checkoutOK=u=>{try{const x=new URL(u);return x.origin==='https://checkout.paystack.com'&&!x.username&&!x.password&&!x.port}catch{return false}};
async function body(request){
  const reader=request.body?.getReader();
  requireThat(reader,400,'A JSON body is required');
  let n=0;const chunks=[];
  try{while(true){const r=await reader.read();if(r.done)break;n+=r.value.length;if(n>16384){await reader.cancel();throw err(413,'Request too large')}chunks.push(r.value)}}
  finally{reader.releaseLock()}
  const b=new Uint8Array(n);let i=0;for(const c of chunks){b.set(c,i);i+=c.length}
  let v;try{v=JSON.parse(new TextDecoder().decode(b))}catch{throw err(400,'Invalid JSON')}
  requireThat(v&&typeof v==='object'&&!Array.isArray(v),400,'Invalid body');return v
}
function exact(b,keys){requireThat(Object.keys(b).every(k=>keys.includes(k)),400,'Unexpected input; test data only')}
async function eventView(e,ev,staff=false,time=Date.now()){
  const r=await q(e,`SELECT t.id,t.name,t.amount,t.capacity,t.opens_at,t.closes_at,
    COALESCE(SUM(CASE WHEN o.reserved=1 AND o.state='issued' THEN o.quantity ELSE 0 END),0) sold,
    COALESCE(SUM(CASE WHEN o.reserved=1 AND o.state<>'issued' THEN o.quantity ELSE 0 END),0) held
    FROM pilot_tiers t LEFT JOIN pilot_orders o ON o.event_slug=t.event_slug AND o.tier_id=t.id
    WHERE t.event_slug=? GROUP BY t.id,t.name,t.amount,t.capacity,t.opens_at,t.closes_at ORDER BY t.rowid`,ev.slug).all();
  return {discounts:await D.summary(e,ev.slug,time),slug:ev.slug,title:ev.title,venue:ev.venue,startsAt:ev.starts_at,enabled:ev.enabled===1,visibility:ev.visibility,sales:ev.sales,publishAt:iso(ev.publish_at),salesAt:iso(ev.sales_at),salesOpen:ev.enabled===1&&hasSales(ev,time),
    tiers:r.results.map(t=>({id:t.id,name:t.name,amount:t.amount,capacity:t.capacity,sold:t.sold,held:t.held,remaining:t.capacity-t.sold-t.held,opensAt:iso(t.opens_at),closesAt:iso(t.closes_at),available:ev.enabled===1&&hasSales(ev,time)&&(t.opens_at===null||t.opens_at<=time)&&(t.closes_at===null||t.closes_at>time)&&t.capacity>t.sold+t.held})),
    ...(staff?{created:ev.created,updated:ev.updated,revision:ev.revision}:{}),testOnly:true};
}
const WebhookLimit=131072;
async function rawBody(r){
  if(Number(r.headers.get('Content-Length')||0)>WebhookLimit)return null;
  const reader=r.body?.getReader();if(!reader)return null;
  let n=0;const parts=[];
  try{while(true){const p=await reader.read();if(p.done)break;n+=p.value.length;if(n>WebhookLimit){await reader.cancel();return null}parts.push(p.value)}}
  finally{reader.releaseLock()}
  const raw=new Uint8Array(n);let p=0;for(const c of parts){raw.set(c,p);p+=c.length}return raw
}
function parseEvent(raw){try{return JSON.parse(new TextDecoder().decode(raw))}catch{return null}}
const defaultProvider=e=>testProvider({secret:e.PAYSTACK_SECRET_KEY,signingSecret:e.PAYSTACK_WEBHOOK_SECRET,callbackOrigin:STAGE_ORIGIN});
export function createPilotBackend({providerFactory=defaultProvider,nativeIssuer,createNativeEvent,nativeOps,clock=Date.now,random=secureRandom}={}){
  if(typeof nativeIssuer!=='function'||typeof createNativeEvent!=='function')throw Error('Pilot native adapter required');
  // Only the authenticated, internal native-event route can select public
  // rehearsal. A normal invite or a browser-supplied header never selects it.
  const publicGuard = `EXISTS(SELECT 1 FROM pilot_public_access pa JOIN pilot_native_links l ON l.native_slug=pa.native_slug AND l.pilot_slug=pa.pilot_slug WHERE pa.enabled=1 AND pa.pilot_slug=ev.slug AND pa.native_slug=?) AND ev.enabled=1 AND ev.visibility='public-preview'`;
  async function publicEnabled(e,slug,nativeSlug){return !!await q(e,'SELECT 1 FROM pilot_events ev WHERE ev.slug=? AND '+publicGuard,slug,nativeSlug).first()}
  async function canStart(e,o){
    const ev=await eventRow(e,o.event_slug);
    if(!ev||ev.enabled!==1||!isVisible(ev,clock())||!hasSales(ev,clock()))return false;
    const d=JSON.parse(o.details);
    if(d.testAccess==='public-rehearsal'&&!await publicEnabled(e,o.event_slug,d.nativeSlug))return false;
    const tier=await q(e,'SELECT opens_at,closes_at FROM pilot_tiers WHERE event_slug=? AND id=?',o.event_slug,o.tier_id).first();
    return !!tier&&(tier.opens_at===null||tier.opens_at<=clock())&&(tier.closes_at===null||tier.closes_at>clock());
  }
  async function orderOutput(e,o){const v=orderView(o,o.state==='pending'&&await canStart(e,o));const pricing=JSON.parse(o.details).pricing;if(pricing)v.pricing=pricing;return v}
  async function startProvider(e,stored,previous){
    if(!await canStart(e,stored)){
      await q(e,"UPDATE pilot_orders SET state='initializing',checkout=NULL,diagnostic='Sales disabled; provider not initialized',updated=? WHERE reference=? AND state=?",clock(),stored.reference,previous).run();
      return row(e,stored.reference)
    }
    const details=JSON.parse(stored.details);let x;
    try{x=await providerFactory(e).initialize(details);if(x.reference!==stored.reference||!checkoutOK(x.url))throw Error('Invalid provider checkout')}
    catch{
      await q(e,'UPDATE pilot_orders SET state=\'initializing\',checkout=NULL,diagnostic=\'Initialization uncertain; recheck same reference\',updated=? WHERE reference=? AND state=?',clock(),stored.reference,previous).run();
      return row(e,stored.reference)
    }
    await q(e,"UPDATE pilot_orders SET state='pending',checkout=?,diagnostic=NULL,updated=? WHERE reference=? AND state=?",x.url,clock(),stored.reference,previous).run();
    return row(e,stored.reference)
  }
  // A storage timeout is not evidence of a duplicate payment. A confirmed conflict
  // is operator review; all other failures must remain retriable on this reference.
  async function duplicateOrRetry(e,ref,transactionId,err){
    const duplicate=await q(e,'SELECT 1 FROM pilot_orders WHERE transaction_id=? AND reference<>? LIMIT 1',transactionId,ref).first();
    if(!duplicate)throw err;
    await q(e,"UPDATE pilot_orders SET state='review',checkout=NULL,diagnostic='Duplicate provider transaction; do not issue',updated=? WHERE reference=? AND state IN ('pending','initializing','init-retry','failed')",clock(),ref).run();
    return row(e,ref)
  }
  async function reconcile(e,ref){
    let o=await row(e,ref);if(!o||['issued','review','issuing'].includes(o.state))return notifyIssued(e,o);
    let v;
    try{v=await providerFactory(e).verify(JSON.parse(o.details))}
    catch(x){
      if((['initializing','init-retry'].includes(o.state)&&clock()-o.updated>60000)&&x?.message==='Paystack reference not found'&&await canStart(e,o)){
        // Never create a second reference. Only one authoritative not-found retry can initialize again.
        const locked=await q(e,"UPDATE pilot_orders SET state='init-retry',updated=? WHERE reference=? AND state IN ('initializing','init-retry') AND updated<?",clock(),ref,clock()-60000).run();
        if(changes(locked))return startProvider(e,o,'init-retry');
      }
      return row(e,ref)
    }
    if(v.state==='review'){
      await q(e,"UPDATE pilot_orders SET state='review',checkout=NULL,diagnostic='Provider fields or status require review',updated=? WHERE reference=? AND state IN ('pending','initializing','init-retry','failed')",clock(),ref).run();return row(e,ref)
    }
    if(v.state==='failed'){
      // Only an authenticated explicit failed/abandoned result releases the reservation; never a timeout.
      await q(e,"UPDATE pilot_orders SET state='failed',reserved=0,checkout=NULL,updated=? WHERE reference=? AND state IN ('pending','initializing','init-retry','failed')",clock(),ref).run();return row(e,ref)
    }
    if(v.state!=='verified'||typeof v.transactionId!=='string'||!v.transactionId||v.transactionId.length>128)return row(e,ref);
    // CAS + reservation availability on late success (a previously failed order may have been sold to another person).
    let claim;
    try{claim=await q(e,`UPDATE pilot_orders SET state='issuing',reserved=1,transaction_id=?,checkout=NULL,updated=?
      WHERE reference=? AND state IN ('initializing','pending','init-retry','failed') AND
      (reserved=1 OR (json_extract(details,'$.appliedPromo') IS NULL AND (SELECT capacity FROM pilot_tiers WHERE event_slug=pilot_orders.event_slug AND id=pilot_orders.tier_id)
       >= quantity+COALESCE((SELECT SUM(p.quantity) FROM pilot_orders p WHERE p.event_slug=pilot_orders.event_slug AND p.tier_id=pilot_orders.tier_id AND p.reference<>pilot_orders.reference AND p.reserved=1),0)))`,v.transactionId,clock(),ref).run()}
    catch(error){return duplicateOrRetry(e,ref,v.transactionId,error)}
    if(!changes(claim)){
      // This may also be a competing successful CAS; only untouched failed/pending states get review.
      try{await q(e,"UPDATE pilot_orders SET state='review',transaction_id=?,checkout=NULL,diagnostic='Late verified payment cannot restore ticket or promo reservation; manual review',updated=? WHERE reference=? AND state IN ('pending','initializing','init-retry','failed')",v.transactionId,clock(),ref).run()}catch(error){return duplicateOrRetry(e,ref,v.transactionId,error)}return row(e,ref)
    }
    const details=JSON.parse(o.details);
    try{
      // Native adapter batches native CAS + receipt update in the isolated D1 DB. No post-commit receipt gap.
      await nativeIssuer(e,{slug:o.event_slug,reference:ref,amount:o.amount,guests:details.guests,transactionId:v.transactionId,now:clock(),linkOrigin:STAGE_ORIGIN});
      o=await row(e,ref);
      if(o.state!=='issued'||!o.receipt)throw Error('Atomic issuance not confirmed')
    }catch{
      // If D1 committed but response was lost, do not change issued. If no commit, safe recovery from issuing is supported by staff recheck.
      await q(e,"UPDATE pilot_orders SET diagnostic='Verified, pending native atomic issuance; use reconciliation',updated=? WHERE reference=? AND state='issuing'",clock(),ref).run();
    }
    return notifyIssued(e,await row(e,ref))
  }
  async function recoverIssuing(e,o){
    if(o.state!=='issuing'||!o.transaction_id)return reconcile(e,o.reference);
    // Provider may have reversed a formerly verified payment. Reverify before ANY recovery of a stalled issuance.
    let v;
    try{v=await providerFactory(e).verify(JSON.parse(o.details))}catch{return row(e,o.reference)}
    if(v.state==='review'||v.state==='failed'||v.state==='verified'&&v.transactionId!==o.transaction_id){
      await q(e,"UPDATE pilot_orders SET state='review',checkout=NULL,diagnostic='Payment no longer matches the recorded verification; do not issue',updated=? WHERE reference=? AND state='issuing'",clock(),o.reference).run();
      return row(e,o.reference)
    }
    if(v.state!=='verified'||v.transactionId!==o.transaction_id)return row(e,o.reference);
    // Retrying the atomic adapter is safe: the guard checks the exact order and no receipt exists.
    try{await nativeIssuer(e,{slug:o.event_slug,reference:o.reference,amount:o.amount,guests:JSON.parse(o.details).guests,transactionId:o.transaction_id,now:clock(),linkOrigin:STAGE_ORIGIN})}catch{}
    return notifyIssued(e,await row(e,o.reference))
  }
  async function fetchInternal(r,e){
    try{
      requireThat(e?.PASS_DB?.prepare&&typeof e.PASS_DB.batch==='function'&&!e.DATABASE_URL,503,'Pilot database unavailable');const u=new URL(r.url);requireThat(u.origin===INTERNAL_ORIGIN&&!u.search&&!u.hash,404,'Not found');
      let p=u.pathname.split('/').filter(Boolean),publicNative=null,publicActor=null;const m=r.method;if(p[0]!=='pilot-api')return json({error:'Not found'},404);
      const actor=r.headers.get('X-Pilot-Staff'),staff=actorOK(actor);
      const needStaff=()=>requireThat(staff,403,'Owner or administrator required');
      const needInvite=async ev=>{
        const t=r.headers.get('X-Pilot-Invite');requireThat(ev&&ev.enabled===1&&isVisible(ev,clock())&&tokenOK(t)&&ev.invite_hash===await hash(t),404,'Pilot event unavailable');
      };
      if(p.length===4&&p[1]==='native-events'&&p[3]==='discounts'){
        const native=p[2];requireThat(/^[a-z0-9][a-z0-9-]{0,39}$/.test(native)&&!slugOK(native)&&u.pathname==='/pilot-api/native-events/'+native+'/discounts',404,'Not found');
        needStaff();let meta;try{const h=r.headers.get('X-Pilot-Native-Meta');if(h&&h.length<6000)meta=JSON.parse(decodeURIComponent(h))}catch{}
        requireThat(meta?.slug===native&&typeof meta?.title==='string',403,'Native event confirmation required');
        if(m==='GET')return json(await D.staffView(e,native));if(m==='POST')return json(await D.saveRules(e,native,await body(r),actor,clock()));
        return json({error:'Not found'},404)
      }
      if(p[1]==='native-events'&&p[3]==='public-rehearsal'){
        const nativeSlug=p[2],act=p[4];
        requireThat(p.length===5&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(nativeSlug)&&!slugOK(nativeSlug)&&u.pathname==='/pilot-api/native-events/'+nativeSlug+'/public-rehearsal/'+act,404,'Not found');
        if(act==='access'){
          needStaff();
          const raw=r.headers.get('X-Pilot-Native-Meta');let meta=null;try{if(raw&&raw.length<6000)meta=JSON.parse(decodeURIComponent(raw))}catch{}
          requireThat(meta?.slug===nativeSlug&&typeof meta.title==='string',403,'Native event confirmation required');
          requireThat(m==='GET'||m==='POST',405,'Method not allowed');
        }else{
          requireThat(!r.headers.has('X-Pilot-Staff')&&!r.headers.has('X-Pilot-Invite')&&!r.headers.has('Cookie')&&!r.headers.has('Authorization'),404,'Not found');
          requireThat((act==='preview'&&m==='GET')||(['order','quote'].includes(act)&&m==='POST'),404,'Not found');
        }
        const link=await q(e,'SELECT pilot_slug FROM pilot_native_links WHERE native_slug=?',nativeSlug).first();
        if(!link&&act==='access'&&m==='GET')return json({enabled:false,eligible:false,canEnable:false});
        requireThat(link&&slugOK(link.pilot_slug),404,'Pilot event unavailable');const slug=link.pilot_slug;
        if(act==='access'){
          if(m==='POST'){
            const b=await body(r);exact(b,['enabled']);requireThat(typeof b.enabled==='boolean',400,'Choose whether public test checkout is on');
            if(b.enabled){
              const w=await q(e,`INSERT INTO pilot_public_access(native_slug,pilot_slug,enabled,updated)
                SELECT l.native_slug,ev.slug,1,? FROM pilot_events ev JOIN pilot_native_links l ON l.pilot_slug=ev.slug WHERE ev.slug=? AND l.native_slug=? AND ev.enabled=1 AND ev.visibility='public-preview'
                ON CONFLICT(native_slug) DO UPDATE SET enabled=1,updated=excluded.updated WHERE pilot_public_access.pilot_slug=excluded.pilot_slug`,clock(),slug,nativeSlug).run();
              requireThat(changes(w)===1,409,'Enable the pilot and select public-preview before opting in');
            }else await q(e,'DELETE FROM pilot_public_access WHERE native_slug=? AND pilot_slug=?',nativeSlug,slug).run();
          }
          const live=await q(e,`SELECT ev.enabled AS active,ev.visibility,COALESCE(pa.enabled,0) AS access FROM pilot_events ev LEFT JOIN pilot_public_access pa ON pa.pilot_slug=ev.slug AND pa.native_slug=? WHERE ev.slug=?`,nativeSlug,slug).first();
          const eligible=live?.active===1&&live.visibility==='public-preview';return json({enabled:eligible&&live.access===1,eligible,canEnable:eligible});
        }
        requireThat(await publicEnabled(e,slug,nativeSlug),404,'Pilot event unavailable');
        if(act==='preview'){
          const ev=await eventRow(e,slug),v=await eventView(e,ev,false,clock());
          requireThat(await publicEnabled(e,slug,nativeSlug),404,'Pilot event unavailable');return json({event:v});
        }
        publicActor=r.headers.get('X-Pilot-Public-Actor');requireThat(tokenOK(publicActor),403,'Private service request required');
        publicNative=nativeSlug;p=['pilot-api','events',slug,act];
      }
      if(p[1]==='events'&&p.length===2&&m==='GET'){
        needStaff();const es=await q(e,'SELECT * FROM pilot_events ORDER BY created DESC').all(),result=[];
        for(const ev of es.results)result.push(await eventView(e,ev,true,clock()));return json({events:result})
      }
      if(p[1]==='events'&&p.length===2&&m==='POST'){
        needStaff();const b=await body(r);exact(b,['title','venue','startsAt','tiers','visibility','sales','publishAt','salesAt']);const conf=config(b);
        const title=clean(b.title,100),venue=clean(b.venue,120),startsAt=b.startsAt?sanitizeDate(b.startsAt):null;
        requireThat(title&&(!b.startsAt||startsAt&&/:00\.000Z$/.test(startsAt)),400,'Enter a title and valid optional event date to the minute');
        requireThat(Array.isArray(b.tiers)&&b.tiers.length>=1&&b.tiers.length<=8,400,'Add 1–8 ticket tiers');
        const tiers=b.tiers.map(x=>{requireThat(x&&typeof x==='object',400,'Invalid ticket tier');exact(x,['name','amount','capacity','opensAt','closesAt']);const opensAt=when(x.opensAt),closesAt=when(x.closesAt);requireThat(!Number.isNaN(opensAt)&&!Number.isNaN(closesAt)&&(opensAt===null||closesAt===null||opensAt<closesAt),400,'Invalid ticket sales window');
          const name=clean(x.name,50);requireThat(name&&Number.isSafeInteger(x.amount)&&x.amount>0&&x.amount<=10000000&&Number.isSafeInteger(x.capacity)&&x.capacity>=1&&x.capacity<=200,400,'Tier needs a name, positive integer pesewas and 1–200 tickets');
          return {id:'tier-'+random(8),name,amount:x.amount,capacity:x.capacity,opensAt,closesAt}});
        requireThat(tiers.reduce((v,x)=>v+x.capacity,0)<=200,400,'Maximum 200 pilot tickets per event');
        requireThat(new Set(tiers.map(t=>t.name.toLowerCase())).size===tiers.length,400,'Use different tier names');
        const slug='pilot-'+random(12),time=clock();
        // Staff only, disabled by default. No native event is created until enable.
        await e.PASS_DB.batch([q(e,'INSERT INTO pilot_events(slug,title,venue,starts_at,enabled,visibility,sales,publish_at,sales_at,created,updated) VALUES(?,?,?,?,0,?,?,?,?,?,?)',slug,title,venue,startsAt,conf.visibility,conf.sales,conf.publishAt,conf.salesAt,time,time),
          ...tiers.map(t=>q(e,'INSERT INTO pilot_tiers(event_slug,id,name,amount,capacity,opens_at,closes_at) VALUES(?,?,?,?,?,?,?)',slug,t.id,t.name,t.amount,t.capacity,t.opensAt,t.closesAt)),q(e,'INSERT INTO pilot_audit(actor,event_slug,action,at) VALUES(?,?,?,?)',actor,slug,'create-draft',time)]);
        return json({event:await eventView(e,await eventRow(e,slug),true,clock())},201)
      }
      if(p[1]==='events'&&slugOK(p[2])){
        const slug=p[2],ev=await eventRow(e,slug),action=p[3];
        if(p.length===3&&m==='GET'){needStaff();requireThat(ev,404,'Pilot event not found');return json({event:await eventView(e,ev,true,clock())})}
        if(p.length===6&&action==='orders'&&refOK(p[4])&&p[5]==='recheck'&&m==='POST'){
          needStaff();requireThat(ev,404,'Pilot event not found');const o=await row(e,p[4]);requireThat(o?.event_slug===slug,404,'Pilot order not found');
          const updated=o.state==='issuing'?await recoverIssuing(e,o):await reconcile(e,o.reference);
          return json({order:dashboardOrder(updated)})
        }
        if(p.length===5&&action==='native'&&nativeOps){
          needStaff();requireThat(ev,404,'Pilot event not found');const op=p[4];
          // Staff may inspect prior records and perform a rehearsal on the synthetic native event only.
          if(['records','host','seating'].includes(op)&&m==='GET')return nativeOps(e,slug,op);
          if(['seat-plan','seat-refresh','seat-publish','scan-preview','scan'].includes(op)&&m==='POST'){
            requireThat(ev.enabled===1,409,'Enable this pilot before running a rehearsal');
            const b=await body(r);return nativeOps(e,slug,op,{body:b})
          }
          return json({error:'Not found'},404)
        }
        if(p.length!==4)return json({error:'Not found'},404);
        if((action==='enable'||action==='disable')&&m==='POST'){
          needStaff();requireThat(ev,404,'Pilot event not found');const b=await body(r);exact(b,[]);
          if(action==='disable'){
            // Always advance revision, including a repeated disable. This invalidates a pending enable
            // that has not yet finished creating its synthetic native event.
            const mutation=random(16),now=clock();
            await e.PASS_DB.batch([q(e,'UPDATE pilot_events SET enabled=0,invite_hash=NULL,updated=?,revision=revision+1,last_change=? WHERE slug=?',now,mutation,slug),q(e,'INSERT INTO pilot_audit(actor,event_slug,action,at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM pilot_events WHERE slug=? AND last_change=?)',actor,slug,'disable',now,slug,mutation)]);
            return json({event:await eventView(e,await eventRow(e,slug),true,clock())})
          }
          requireThat(!ev.enabled,409,'Disable before enabling a new invitation');
          await createNativeEvent(e,{slug,title:ev.title,venue:ev.venue,startsAt:ev.starts_at,expectedPilotRevision:ev.revision});
          const invite=random(32),digest=await hash(invite),mutation=random(16),now=clock();
          const result=await e.PASS_DB.batch([q(e,"UPDATE pilot_events SET enabled=1,invite_hash=?,updated=?,revision=revision+1,last_change=?,visibility=CASE WHEN visibility='draft' THEN 'private' ELSE visibility END WHERE slug=? AND enabled=0 AND revision=?",digest,now,mutation,slug,ev.revision),q(e,'INSERT INTO pilot_audit(actor,event_slug,action,at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM pilot_events WHERE slug=? AND enabled=1 AND invite_hash=? AND last_change=?)',actor,slug,'enable',now,slug,digest,mutation)]);
          requireThat(changes(result[0])===1,409,'Pilot changed while enabling. Review the latest settings and try again.');
          const latest=await eventRow(e,slug);
          requireThat(latest.enabled===1&&latest.invite_hash===digest,409,'Pilot changed after enabling. Review its current state.');
          return json({event:await eventView(e,latest,true,clock()),invite})
        }
        if(action==='settings'&&m==='POST'){
          needStaff();requireThat(ev,404,'Pilot event not found');const b=await body(r);exact(b,['visibility','sales','publishAt','salesAt','expectedRevision']);
          if('expectedRevision' in b)requireThat(Number.isSafeInteger(b.expectedRevision)&&b.expectedRevision>=0,400,'Invalid settings revision');
          // Reapply only requested fields to a current revision and retry a bounded CAS.
          // This prevents simultaneous independent settings edits reverting each other.
          const mutation=random(16);
          for(let attempt=0;attempt<5;attempt++){
            const current=await eventRow(e,slug);requireThat(current,404,'Pilot event not found');
            if('expectedRevision' in b)requireThat(current.revision===b.expectedRevision,409,'Settings changed. Refresh and reopen the form before saving.');
            const c=config(b,current),now=clock();
            const result=await e.PASS_DB.batch([q(e,'UPDATE pilot_events SET visibility=?,sales=?,publish_at=?,sales_at=?,updated=?,revision=revision+1,last_change=? WHERE slug=? AND revision=?',c.visibility,c.sales,c.publishAt,c.salesAt,now,mutation,slug,current.revision),q(e,'INSERT INTO pilot_audit(actor,event_slug,action,at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM pilot_events WHERE slug=? AND last_change=?)',actor,slug,'settings',now,slug,mutation)]);
            if(changes(result[0])===1)return json({event:await eventView(e,await eventRow(e,slug),true,clock())});
          }
          return json({error:'Pilot settings changed repeatedly; reload and retry'},409)
        }
        if(action==='orders'&&m==='GET'){
          needStaff();requireThat(ev,404,'Pilot event not found');const a=await q(e,'SELECT * FROM pilot_orders WHERE event_slug=? ORDER BY created DESC',slug).all();
          const orders=a.results.map(dashboardOrder),verified=orders.filter(o=>o.transactionRecorded),issued=orders.filter(o=>o.state==='issued');
          const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0);
          return json({orders,summary:{testOnly:true,orders:orders.length,issuedPasses:sum(issued,x=>x.quantity),grossVerified:sum(verified,x=>x.amount),issuedAmount:sum(issued,x=>x.amount),verifiedNeedsReview:sum(verified.filter(x=>x.state!=='issued'),x=>x.amount),fees:null,net:null,settled:null,refunds:null}})
        }
        if(action==='export'&&m==='GET'){
          needStaff();requireThat(ev,404,'Pilot event not found');const a=await q(e,'SELECT reference,state,channel,tier_id,quantity,amount,created,updated,webhook,transaction_id FROM pilot_orders WHERE event_slug=? ORDER BY created DESC',slug).all();
          return json({filename:'offscript-pilot-orders.csv',csv:exportRows(a.results.map(dashboardOrder))})
        }
        if(action==='preview'&&m==='GET'){await needInvite(ev);return json({event:await eventView(e,ev,false,clock())})}
        if(action==='quote'&&m==='POST'){
          if(!publicNative)await needInvite(ev);
          if(!hasSales(ev,clock()))return json({error:'Ticket sales are paused or closed.',code:'TICKET_UNAVAILABLE',orderCreated:false},409);
          const b=await body(r);exact(b,['tierId','quantity','promoCode']);
          requireThat(typeof b.tierId==='string'&&/^tier-[a-f0-9]{16}$/.test(b.tierId)&&Number.isSafeInteger(b.quantity)&&b.quantity>=1&&b.quantity<=12,400,'Select valid tickets and quantity 1–12');
          const time=clock(),tier=await q(e,`SELECT t.*,t.capacity-COALESCE((SELECT SUM(o.quantity) FROM pilot_orders o WHERE o.event_slug=t.event_slug AND o.tier_id=t.id AND o.reserved=1),0) AS left FROM pilot_tiers t WHERE t.event_slug=? AND t.id=?`,slug,b.tierId).first();
          if(!tier||tier.left<b.quantity||tier.opens_at!==null&&tier.opens_at>time||tier.closes_at!==null&&tier.closes_at<=time)return json({error:'These tickets are not available.',code:'TICKET_UNAVAILABLE',orderCreated:false},409);
          if(b.promoCode!==undefined&&b.promoCode!=='')await D.promoAttempt(e,slug,publicActor||r.headers.get('X-Pilot-Discount-Actor')||ev.invite_hash,time);
          const calc=await D.calculate(e,slug,tier.amount,b.quantity,b.promoCode,time);
          if(publicNative)requireThat(await publicEnabled(e,slug,publicNative),404,'Pilot event unavailable');
          return json({pricing:calc.pricing})
        }
        if((action==='order'||action==='gate-order')&&m==='POST'){
          const gate=action==='gate-order',channel=gate?'gate':'online';if(gate)needStaff();
          const t=r.headers.get('X-Pilot-Order-Token');requireThat(tokenOK(t),400,'Start a private checkout first');const orderHash=await hash(t),existing=await own(e,orderHash);
          const b=await body(r);exact(b,gate?['tierId','quantity','expectedUnitAmount']:['tierId','quantity','expectedUnitAmount','promoCode','expectedTotal','expectedPricingRevision','contact']);
          // Displayed price is an expectation, never the source of a charge. Existing tokens recover their original snapshot.
          if('expectedUnitAmount' in b)requireThat(Number.isSafeInteger(b.expectedUnitAmount)&&b.expectedUnitAmount>=1&&b.expectedUnitAmount<=10000000,400,'Invalid displayed ticket price');
          if(existing){requireThat(existing.event_slug===slug&&existing.tier_id===b.tierId&&existing.quantity===b.quantity&&existing.channel===channel,409,'This checkout token belongs to another order');return json({order:await orderOutput(e,existing),orderToken:t})}
          if(gate){requireThat(ev&&ev.enabled===1&&isVisible(ev,clock()),404,'Pilot event unavailable');requireThat(b.quantity===1,400,'Gate sales issue one pass at a time')}else if(!publicNative)await needInvite(ev);if(!hasSales(ev,clock()))return json({error:'Ticket sales are paused or closed.',code:'TICKET_UNAVAILABLE',orderCreated:false},409);
          requireThat(typeof b.tierId==='string'&&/^tier-[a-f0-9]{16}$/.test(b.tierId)&&Number.isSafeInteger(b.quantity)&&b.quantity>=1&&b.quantity<=12,400,'Select valid tickets and quantity 1–12');
          const tier=await q(e,'SELECT * FROM pilot_tiers WHERE event_slug=? AND id=?',slug,b.tierId).first();if(!tier){if('expectedUnitAmount' in b)return json({error:'This ticket type is no longer available.',code:'TICKET_UNAVAILABLE',orderCreated:false},409);throw err(400,'Ticket tier not found')}
          const quoteChanged=()=>json({error:'The ticket price changed. Review the new total before continuing.',code:'PRICE_CHANGED',orderCreated:false},409);
          if('expectedUnitAmount' in b&&tier.amount!==b.expectedUnitAmount)return quoteChanged();
          if(b.promoCode!==undefined&&b.promoCode!=='')await D.promoAttempt(e,slug,publicActor||r.headers.get('X-Pilot-Discount-Actor')||ev.invite_hash,clock());
          const calc=await D.calculate(e,slug,tier.amount,b.quantity,b.promoCode,clock());
          const hasExpectation='expectedTotal' in b||'expectedPricingRevision' in b;
          if((hasExpectation||calc.pricing.discountAmount>0||b.promoCode)&&(b.expectedTotal!==calc.pricing.total||b.expectedPricingRevision!==calc.pricing.revision))return quoteChanged();
          const linkedPrivate=!gate&&!publicNative?await q(e,'SELECT native_slug FROM pilot_native_links WHERE pilot_slug=?',slug).first():null;const buyer=(publicNative||linkedPrivate)?bookingContact(b.contact,b.quantity):null;
          if((publicNative||linkedPrivate)&&!buyer)return json({code:'CONTACT_REQUIRED',orderCreated:false,error:'Enter a guest name for each pass and one booking contact.'},409);
          const reference='OS-T-'+random(16).toUpperCase(),amount=calc.pricing.total;
          requireThat(amount<=1e8,400,'Pilot order amount exceeds limit');
          const details={...(publicNative?{testAccess:'public-rehearsal',nativeSlug:publicNative}:linkedPrivate?{nativeSlug:linkedPrivate.native_slug}:{}),reference,id:random(16),event:slug,amount,...(hasExpectation||calc.pricing.discountAmount?{pricing:calc.pricing}:{}),...(calc.chosen?{appliedPromo:calc.chosen.code}:{}),currency:'GHS',channel,email:'offscript-sandbox@example.com',
            ...(buyer?.email==='delivered@resend.dev'?{receiptLab:'pending'}:{}),...(buyer?{contact:{email:buyer.email,whatsapp:buyer.whatsapp}}:{}),
            guests:Array.from({length:b.quantity},(_,i)=>({name:buyer?.names[i]||`Test Guest ${reference.slice(-6)}-${i+1}`,phone:'+233200000001',email:'offscript-sandbox@example.com'}))};
          // Single conditional insertion handles concurrent purchases, disable/invite rotation, and timeout replay.
          const slot=Math.floor(clock()/600000);
          const reservation=q(e,`INSERT OR IGNORE INTO pilot_orders(reference,order_hash,event_slug,tier_id,quantity,channel,amount,state,reserved,details,created,updated)
            SELECT ?,?,?,?,?,?,?,'initializing',1,?,?,? FROM pilot_events ev JOIN pilot_tiers t ON t.event_slug=ev.slug
            WHERE ev.slug=? AND t.id=? AND t.amount=? AND ev.enabled=1 AND ${publicNative ? publicGuard+' AND (SELECT COUNT(*) FROM pilot_public_rate WHERE pilot_slug=ev.slug AND actor=? AND bucket=?) < 6' : 'ev.invite_hash=?'}
             AND (ev.visibility IN ('private','public-preview') OR ev.visibility='scheduled' AND ev.publish_at<=?)
             AND (ev.sales='open' OR ev.sales='scheduled' AND ev.sales_at<=?)
             AND (t.opens_at IS NULL OR t.opens_at<=?) AND (t.closes_at IS NULL OR t.closes_at>?)
             AND ${D.reservationGuard} AND t.capacity >= ? + COALESCE((SELECT SUM(p.quantity) FROM pilot_orders p WHERE p.event_slug=ev.slug AND p.tier_id=t.id AND p.reserved=1),0)`,
            reference,orderHash,slug,tier.id,b.quantity,channel,amount,JSON.stringify(details),clock(),clock(),slug,tier.id,tier.amount,...(publicNative?[publicNative,publicActor,slot]:[ev.invite_hash]),clock(),clock(),clock(),clock(),...D.guardArgs(calc,slug,clock===Date.now?null:clock()),b.quantity);
          // Only a successful, genuinely new reservation consumes the rotating
          // actor quota. Both writes occur in the same D1 transaction.
          const ins=publicNative?(await e.PASS_DB.batch([
            q(e,'DELETE FROM pilot_public_rate WHERE bucket<?',slot-1),
            reservation,
            q(e,'INSERT OR IGNORE INTO pilot_public_rate(reference,pilot_slug,actor,bucket) SELECT reference,event_slug,?,? FROM pilot_orders WHERE reference=? AND order_hash=? AND event_slug=?',publicActor,slot,reference,orderHash,slug)
          ]))[1]:await reservation.run();
          if(!changes(ins)){const retry=await own(e,orderHash);if(retry){requireThat(retry.event_slug===slug&&retry.tier_id===b.tierId&&retry.quantity===b.quantity&&retry.channel===channel,409,'This checkout token belongs to another order');return json({order:await orderOutput(e,retry),orderToken:t})}
            if(publicNative){requireThat(await publicEnabled(e,slug,publicNative),404,'Pilot event unavailable');
              const limit=await q(e,'SELECT count(*) AS n FROM pilot_public_rate WHERE pilot_slug=? AND actor=? AND bucket=?',slug,publicActor,slot).first();
              if((limit?.n??0)>=6)return json({error:'Too many new test orders. Try again in ten minutes.',code:'ORDER_LIMIT',orderCreated:false},429);}
            const latest=await q(e,'SELECT amount FROM pilot_tiers WHERE event_slug=? AND id=?',slug,tier.id).first();
            if(latest&&'expectedUnitAmount' in b&&latest.amount!==b.expectedUnitAmount)return quoteChanged();
            if(await D.promoExpired(e,calc.chosen,clock===Date.now?null:clock()))throw D.unavailable();
            if(latest){const fresh=await D.calculate(e,slug,latest.amount,b.quantity,b.promoCode,clock());if(fresh.pricing.total!==calc.pricing.total||fresh.pricing.revision!==calc.pricing.revision)return quoteChanged();}
            return json({error:'These tickets are no longer available in the selected quantity.',code:'TICKET_UNAVAILABLE',orderCreated:false},409)}
          const o=await startProvider(e,await row(e,reference),'initializing');return json({order:await orderOutput(e,o),orderToken:t},201)
        }
      }
      if(p[1]==='orders'&&refOK(p[2])){
        let o=await row(e,p[2]);const t=r.headers.get('X-Pilot-Order-Token');
        requireThat(o&&tokenOK(t)&&o.order_hash===await hash(t),404,'Private order not found');
        if(p.length===3&&m==='GET')return json({order:await orderOutput(e,o)})
        if(p.length===4&&p[3]==='recheck'&&m==='POST'){o=o.state==='issuing'?await recoverIssuing(e,o):await reconcile(e,o.reference);return json({order:await orderOutput(e,o)})}
      }
      return json({error:'Not found'},404)
    }catch(x){return json({error:x.status?x.message:'Pilot temporarily unavailable. Recheck your existing order.',...(x.discountCode?{code:x.discountCode,orderCreated:false}:{})},x.status||503)}
  }
  async function fetchExternal(r,e,ctx,baseWorker){
    const u=new URL(r.url);if(u.origin!==STAGE_ORIGIN)return null;
    if(u.pathname==='/pilot/paystack/return'&&r.method==='GET'){
      const reference=u.searchParams.get('reference')||u.searchParams.get('trxref');
      const o=refOK(reference)?await row(e,reference):null;
      // No receipt, invite, secret or order token on the staging callback. Browser owns its saved token.
      if(!o)return json({error:'Pilot order unavailable'},404);
      return new Response(null,{status:303,headers:{Location:PUBLIC_ORIGIN+'/pass/checkout/#reference='+reference,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
    }
    if((u.pathname==='/paystack/webhook'||u.pathname==='/pilot/paystack/webhook')&&r.method==='POST'){
      const raw=await rawBody(r.clone());if(!raw)return json({error:'Invalid or oversized webhook'},400);
      const payload=parseEvent(raw),ref=payload?.data?.reference;
      const o=refOK(ref)?await row(e,ref):null;
      if(!o)return u.pathname==='/pilot/paystack/webhook'?json({error:'Not found'},404):null;
      let authentic=false;try{authentic=await providerFactory(e).authenticate(raw,r.headers)}catch{}
      if(!authentic)return json({error:'Invalid signature'},401);
      if(payload.event==='charge.success'){
        await q(e,'UPDATE pilot_orders SET webhook=webhook+1 WHERE reference=?',ref).run();
        const latest=await row(e,ref);
        // A crash after verification before native issue can be repaired by the webhook retry or owner's recheck.
        const after=latest.state==='issuing'?await recoverIssuing(e,latest):await reconcile(e,ref);
        if(['initializing','init-retry','pending','issuing'].includes(after?.state))return json({error:'Verification or issuance pending'},503)
      }
      return json({ok:true})
    }
    return null
  }
  return {fetchInternal,fetchExternal,reconcile,recoverIssuing}
}

// Helpers shared by the isolated native-Team linking handler, not public routes.
export const linkedHelpers=Object.freeze({config,when,clean,exact,body,err,json,eventView,eventRow,requireThat,secureRandom,actorOK});
