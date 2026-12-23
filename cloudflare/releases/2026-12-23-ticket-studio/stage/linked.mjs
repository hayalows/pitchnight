// Service binding only. The production bridge must authenticate a native admin,
// validate native-event membership/existence with its own native worker, check
// step-up on writes, and replace the metadata header. Never bind production DB.
import {INTERNAL_ORIGIN,linkedHelpers as H,slugOK} from './pilot.mjs';
const {config,when,clean,exact,body,json,eventView,eventRow,requireThat:need}=H;
const q=(e,s,...vals)=>e.PASS_DB.prepare(s).bind(...vals);
export const NATIVE_META='X-Pilot-Native-Meta';
export const nativeSlugOK=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(s)&&!slugOK(s);
const tierID=s=>typeof s==='string'&&/^tier-[0-9a-f]{16}$/.test(s);
const validText=(s,max,empty=false)=>typeof s==='string'&&s===clean(s,max)&&(empty||!!s);
function fromEnvelope(r,slug){
 const h=r.headers.get(NATIVE_META);need(h&&h.length<=5600,403,'Native event confirmation required');let n;
 try{n=JSON.parse(decodeURIComponent(h))}catch{throw H.err(403,'Native event confirmation required')}
 need(n&&typeof n==='object'&&!Array.isArray(n)&&Object.keys(n).length===4&&Object.keys(n).every(k=>['slug','title','venue','startsAt'].includes(k))&&n.slug===slug&&validText(n.title,100)&&validText(n.venue,200,true),403,'Invalid native event confirmation');
 const s=n.startsAt,t=typeof s==='string'?Date.parse(s):NaN;
 need(s===null||typeof s==='string'&&s.length===24&&Number.isFinite(t)&&new Date(t).toISOString()===s&&s.endsWith(':00.000Z'),403,'Invalid native event schedule');
 return n;
}
function tierInput(items,existing=null){
 need(Array.isArray(items)&&items.length>=1&&items.length<=8,400,'Add 1–8 ticket types');
 const out=items.map(o=>{need(o&&typeof o==='object'&&!Array.isArray(o),400,'Invalid ticket type');exact(o,['id','name','amount','capacity','opensAt','closesAt']);
  const id=o.id??null,name=clean(o.name,50),opens=when(o.opensAt),closes=when(o.closesAt);
  need(id===null||tierID(id)&&existing?.some(x=>x.id===id),400,'Unrecognized ticket type');
  need(name&&Number.isSafeInteger(o.amount)&&o.amount>0&&o.amount<=10000000&&Number.isSafeInteger(o.capacity)&&o.capacity>=1&&o.capacity<=200,400,'Invalid ticket price or quantity');
  need(!Number.isNaN(opens)&&!Number.isNaN(closes)&&(opens===null||closes===null||closes>opens),400,'Invalid ticket sales window');
  return {id,name,amount:o.amount,capacity:o.capacity,opens,closes};
 });
 const ids=out.map(t=>t.id).filter(Boolean),names=out.map(t=>t.name.toLowerCase());
 need(new Set(names).size===names.length&&new Set(ids).size===ids.length&&out.reduce((a,t)=>a+t.capacity,0)<=200,400,'Duplicate types or capacity greater than 200');return out;
}
const mapping=(e,slug)=>q(e,'SELECT * FROM pilot_native_links WHERE native_slug=?',slug).first();
const caps=async(e,ev)=>{const c=await q(e,'SELECT EXISTS(SELECT 1 FROM pilot_orders WHERE event_slug=?) AS used, EXISTS(SELECT 1 FROM pass_events WHERE slug=?) AS provisioned',ev.slug,ev.slug).first();return {used:!!c.used,provisioned:!!c.provisioned}};
// Only staff see these aggregate edit constraints, never individual order records.
const stockSQL=`SELECT t.id,t.name,COUNT(o.reference) orderCount,COALESCE(SUM(o.quantity*o.reserved),0) reserved
 FROM pilot_tiers t LEFT JOIN pilot_orders o ON o.event_slug=t.event_slug AND o.tier_id=t.id
 WHERE t.event_slug=? GROUP BY t.id,t.name`;
const tierStocks=async(e,id)=>(await q(e,stockSQL,id).all()).results;
function stockCheck(tiers,old){
 for(const row of old)if(row.orderCount){
  const next=tiers.find(t=>t.id===row.id);
  need(next,400,'A ticket type with order history cannot be removed.');
  need(next.name===row.name,400,'Keep the name of a ticket type with order history. Add a new type instead.');
  need(next.capacity>=row.reserved,400,'Ticket quantity must cover all sold and held tickets.');
 }
}
const isStale=(n,ev)=>n.title!==ev.title||n.venue!==ev.venue||n.startsAt!==ev.starts_at;
async function readView(e,link,n,time){
 if(!link)return {linked:false,event:null,tierEditAllowed:false,metadataOutOfDate:false};
 const ev=await eventRow(e,link.pilot_slug);need(ev,503,'Linked pilot unavailable');
 const c=await caps(e,ev),stale=isStale(n,ev);
 const event=await eventView(e,ev,true,time),history=new Set(c.used?(await tierStocks(e,ev.slug)).filter(x=>x.orderCount).map(x=>x.id):[]);
 for(const t of event.tiers)t.hasOrders=history.has(t.id);
 return {linked:true,event,tierEditAllowed:!ev.enabled,metadataOutOfDate:stale,canSyncNative:stale&&!c.used&&!c.provisioned&&!ev.enabled};
}
const initialSpec=(conf,tiers)=>JSON.stringify({conf,tiers});
export function createLinkedHandler({clock=Date.now,random=H.secureRandom}={}){
 return async function linked(r,e){
  try{
   const u=new URL(r.url);need(u.origin===INTERNAL_ORIGIN&&!u.search&&!u.hash,404,'Not found');
   const m=/^\/pilot-api\/native-events\/([a-z0-9-]{1,40})\/ticketing$/.exec(u.pathname);need(m&&nativeSlugOK(m[1]),404,'Not found');
   need(['GET','POST'].includes(r.method),405,'Method not allowed');
   need(e?.PASS_DB?.prepare&&e.PASS_DB.batch&&!e.DATABASE_URL,503,'Isolated pilot storage required');
   const actor=r.headers.get('X-Pilot-Staff');need(H.actorOK(actor),403,'Owner or administrator required');
   const slug=m[1],n=fromEnvelope(r,slug),time=clock();let link=await mapping(e,slug);
   if(r.method==='GET')return json(await readView(e,link,n,time));
   const b=await body(r);exact(b,['tiers','visibility','sales','publishAt','salesAt','expectedRevision','syncNative']);
   const editing=Object.hasOwn(b,'expectedRevision');
   if(!editing){
    need(!Object.hasOwn(b,'syncNative'),400,'Use a current revision to sync settings');
    const conf=config(b),tiers=tierInput(b.tiers),spec=initialSpec(conf,tiers);
    if(link){need(link.initial_spec===spec,409,'Ticketing already exists. Reopen settings to edit.');return json(await readView(e,link,n,time))}
    const id='pilot-'+random(12);
    try{
     await e.PASS_DB.batch([
      q(e,'INSERT INTO pilot_events(slug,title,venue,starts_at,enabled,visibility,sales,publish_at,sales_at,created,updated) VALUES(?,?,?,?,0,?,?,?,?,?,?)',id,n.title,n.venue,n.startsAt,conf.visibility,conf.sales,conf.publishAt,conf.salesAt,time,time),
      ...tiers.map(t=>q(e,'INSERT INTO pilot_tiers(event_slug,id,name,amount,capacity,opens_at,closes_at) VALUES(?,?,?,?,?,?,?)',id,'tier-'+random(8),t.name,t.amount,t.capacity,t.opens,t.closes)),
      q(e,'INSERT INTO pilot_native_links(native_slug,pilot_slug,initial_spec,created) VALUES(?,?,?,?)',slug,id,spec,time),
      q(e,'INSERT INTO pilot_audit(actor,event_slug,action,at) VALUES(?,?,?,?)',actor,id,'native-team-link',time)
     ]);
    }catch(x){link=await mapping(e,slug);if(!link)throw x;need(link.initial_spec===spec,409,'Another ticket setup was saved. Reopen settings.');return json(await readView(e,link,n,time))}
    return json(await readView(e,await mapping(e,slug),n,time),201);
   }
   need(link,404,'No ticketing setup for this event');
   need(Number.isSafeInteger(b.expectedRevision)&&b.expectedRevision>=0,400,'Invalid settings revision');
   if('syncNative'in b)need(b.syncNative===true,400,'Invalid event sync');
   const ev=await eventRow(e,link.pilot_slug),id=link.pilot_slug;
   // Canonical sorted wire object so a lost response can be replayed once, but
   // not after another writer has advanced the revision. No capability tokens stored.
   const sort=o=>Array.isArray(o)?o.map(sort):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).sort().map(k=>[k,sort(o[k])])):o;
   const sig=JSON.stringify(sort({b,n}));if(ev.revision===b.expectedRevision+1&&link.last_edit===sig)return json(await readView(e,link,n,time));
   need(ev.revision===b.expectedRevision,409,'Settings changed. Reopen before saving.');
   const c=await caps(e,ev),conf=config(b,ev),changedTiers='tiers'in b;
   if(changedTiers)need(!ev.enabled,409,'Turn off test checkout before changing ticket types.');
   if(b.syncNative)need(!c.used&&!ev.enabled&&!c.provisioned,409,'The issued or provisioned test event keeps its original details.');
   const old=changedTiers?await tierStocks(e,id):[];
   const tiers=changedTiers?tierInput(b.tiers,old):null,token=random(16),guard='EXISTS(SELECT 1 FROM pilot_events WHERE slug=? AND last_change=?)';
   // Assign IDs once. Re-check order history and live reservations inside the same D1
   // write transaction: a late payment can re-acquire stock even while sales are off.
   if(tiers){stockCheck(tiers,old);for(const t of tiers)if(!t.id)t.id='tier-'+random(8)}
   const stockGuard=tiers?` AND enabled=0 AND NOT EXISTS(
      SELECT 1 FROM (${stockSQL}) stock
      LEFT JOIN json_each(?) plan ON json_extract(plan.value,'$.id')=stock.id
      WHERE stock.orderCount>0 AND (plan.value IS NULL OR stock.name<>json_extract(plan.value,'$.name')
        OR stock.reserved>json_extract(plan.value,'$.capacity')))`:'';
   const list=[q(e,`UPDATE pilot_events SET title=?,venue=?,starts_at=?,visibility=?,sales=?,publish_at=?,sales_at=?,updated=?,last_change=?,revision=revision+1 WHERE slug=? AND revision=?
    ${stockGuard}
    AND (?=0 OR (enabled=0 AND NOT EXISTS(SELECT 1 FROM pass_events WHERE slug=?) AND NOT EXISTS(SELECT 1 FROM pilot_orders WHERE event_slug=?)))`,
    b.syncNative?n.title:ev.title,b.syncNative?n.venue:ev.venue,b.syncNative?n.startsAt:ev.starts_at,conf.visibility,conf.sales,conf.publishAt,conf.salesAt,time,token,id,b.expectedRevision,...(tiers?[id,JSON.stringify(tiers)]:[]),b.syncNative?1:0,id,id)];
   if(tiers){
    // Never delete/reinsert a referenced tier. Stable ids preserve receipt/refund joins.
    list.push(q(e,`DELETE FROM pilot_tiers WHERE event_slug=? AND id NOT IN (${tiers.map(()=>'?').join(',')}) AND `+guard,id,...tiers.map(t=>t.id),id,token));
    for(const t of tiers)list.push(q(e,`INSERT INTO pilot_tiers(event_slug,id,name,amount,capacity,opens_at,closes_at)
     SELECT ?,?,?,?,?,?,? WHERE `+guard+` ON CONFLICT(event_slug,id) DO UPDATE SET name=excluded.name,amount=excluded.amount,capacity=excluded.capacity,opens_at=excluded.opens_at,closes_at=excluded.closes_at`,id,t.id,t.name,t.amount,t.capacity,t.opens,t.closes,id,token))
   }
   list.push(q(e,'UPDATE pilot_native_links SET last_edit=? WHERE native_slug=? AND '+guard,sig,slug,id,token),q(e,"INSERT INTO pilot_audit(actor,event_slug,action,at) SELECT ?,?,'native-team-edit',? WHERE "+guard,actor,id,time,id,token));
   const written=await e.PASS_DB.batch(list);if(!written[0]?.meta?.changes){
    const last=await mapping(e,slug),current=await eventRow(e,id);
    if(current.revision===b.expectedRevision+1&&last.last_edit===sig)return json(await readView(e,last,n,time));
    if(tiers&&current.revision===b.expectedRevision&&!current.enabled)stockCheck(tiers,await tierStocks(e,id));
    throw H.err(409,'Ticketing changed. Reopen before saving.')
   }
   return json(await readView(e,await mapping(e,slug),n,time));
  }catch(x){return json({error:x?.status?x.message:'Private ticketing unavailable'},x?.status||503)}
 }
}
