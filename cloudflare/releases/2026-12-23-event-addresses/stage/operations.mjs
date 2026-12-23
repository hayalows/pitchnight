import {notifyIssued} from './notify.mjs';
const valid=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,39}$/.test(s)&&!/^pilot-[a-f0-9]{24}$/.test(s);
const isolated=e=>!!e.PASS_DB&&!e.DATABASE_URL&&e.PAYSTACK_SECRET_KEY?.startsWith('sk_test_');
const query=(e,s,...a)=>e.PASS_DB.prepare(s).bind(...a);
const all=async(e,s,...a)=>(await query(e,s,...a).all()).results;
const schema='CREATE TABLE IF NOT EXISTS rehearsal_tasks (event TEXT NOT NULL, kind TEXT NOT NULL, due INTEGER NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(event,kind))';
export async function operations(r,e){
 const u=new URL(r.url),no=()=>Response.json({error:'Unavailable'},{status:403});
 if(!isolated(e)||u.origin!=='https://offscript-pilot.internal'||r.method!=='POST')return no();
 const b=await r.json();
 if(b.route && (valid(b.route)||/^pilot-[a-f0-9]{24}$/.test(b.route))){
 const col=valid(b.route)?'native_slug':'pilot_slug';
 const link=await query(e,'SELECT native_slug AS name,pilot_slug AS id FROM pilot_native_links WHERE '+col+'=?',b.route).first();
 return Response.json(link||{});
 }
 if(b.lookup&&/^OS-T-[A-F0-9]{32}$/.test(b.lookup)){
  const row=await query(e,"SELECT l.native_slug slug FROM pilot_orders o JOIN pilot_native_links l ON o.event_slug=l.pilot_slug WHERE o.reference=? AND o.state='issued'",b.lookup).first();
  return Response.json({slug:row?.slug||null});
 }
 if(!/^[a-f0-9]{24}$/.test(b.actor||'')||!Array.isArray(b.scope)||!b.scope.every(valid)||b.scope.length>500)return no();
 if(b.job){
  const {event,kind,due}=b.job;
  if(!b.scope.includes(event)||!['reminder','followup'].includes(kind)||!Number.isSafeInteger(due)||due!==0&&(due<Date.now()||due>Date.now()+366*86400000))return no();
  await e.PASS_DB.prepare(schema).run();
  if(due)await query(e,"INSERT INTO rehearsal_tasks(event,kind,due,status) VALUES(?,?,?,'scheduled') ON CONFLICT(event,kind) DO UPDATE SET due=excluded.due,status='scheduled',attempts=0 WHERE status!='sending'",event,kind,due).run();
  else await query(e,"DELETE FROM rehearsal_tasks WHERE event=? AND kind=? AND status!='sending'",event,kind).run();
 }
 const scope=JSON.stringify(b.scope);
 const summary=await all(e,`SELECT l.native_slug event, ev.title, ev.enabled, ev.sales, t.name tier, t.capacity, COUNT(o.reference) attempts,
 sum(case when o.state='issued' then 1 else 0 end) paid,
 sum(case when o.state='issued' then o.quantity else 0 end) tickets,
 sum(case when o.state='issued' then o.amount else 0 end) gross,
 sum(case when o.state in ('pending','initializing','init-retry','issuing') then 1 else 0 end) pending,
 sum(case when o.state='review' then 1 else 0 end) review,
 sum(case when json_extract(o.details,'$.receiptLab')='accepted' then 1 else 0 end) accepted
 FROM pilot_native_links l JOIN pilot_events ev ON ev.slug=l.pilot_slug JOIN pilot_tiers t ON t.event_slug=l.pilot_slug LEFT JOIN pilot_orders o ON o.event_slug=t.event_slug AND o.tier_id=t.id
 WHERE l.native_slug IN (SELECT value FROM json_each(?)) GROUP BY l.native_slug,t.id ORDER BY ev.title,t.name`,scope);
 const contacts=await all(e,`SELECT l.native_slug event,json_extract(o.details,'$.contact.email') email,json_extract(o.details,'$.contact.whatsapp') phone, sum(o.quantity) tickets,sum(o.amount) gross
 FROM pilot_orders o JOIN pilot_native_links l ON o.event_slug=l.pilot_slug WHERE o.state='issued' AND l.native_slug IN (SELECT value FROM json_each(?)) AND json_type(o.details,'$.contact')='object'
 GROUP BY 1,2,3 ORDER BY max(o.created) DESC LIMIT 1001`,scope);
 const tasks=(await query(e,"SELECT name FROM sqlite_master WHERE type='table' AND name='rehearsal_tasks'").first())?await all(e,"SELECT event,kind,due,status FROM rehearsal_tasks WHERE event IN (SELECT value FROM json_each(?))",scope):[];
 return Response.json({summary,contacts:contacts.slice(0,1000),limited:contacts.length>1000,tasks,mail:!!e.RECEIPT_LAB,at:Date.now()});
}
export async function maintain(e,backend){
 if(!isolated(e))return;
 const now=Date.now();
 const rows=await all(e,`SELECT * FROM pilot_orders WHERE created>? AND updated<? AND (state IN ('pending','issuing') OR (state='issued' AND json_extract(details,'$.receiptLab')='pending')) ORDER BY random() LIMIT 4`,now-3600000,now-90000);
 for(const o of rows)try{
  if(o.state==='issued')await notifyIssued(e,o);
  else if(o.state==='issuing')await backend.recoverIssuing(e,o);
  else await backend.reconcile(e,o.reference);
 }catch{console.warn('Test order needs another check')}
 if(!await query(e,"SELECT name FROM sqlite_master WHERE type='table' AND name='rehearsal_tasks'").first())return;
 const jobs=await all(e,"SELECT * FROM rehearsal_tasks WHERE due<=? AND attempts<4 AND (status='scheduled' OR status='retry' OR (status='sending' AND due<?)) ORDER BY due LIMIT 4",now,now-900000);
 for(const j of jobs){
  const args=[j.event,j.kind,j.due];
  const lock=await query(e,"UPDATE rehearsal_tasks SET status='sending',attempts=attempts+1 WHERE event=? AND kind=? AND due=? AND attempts=? AND status=?",...args,j.attempts,j.status).run();
  if(!lock.meta.changes)continue;
  let status=j.attempts>=3?'failed':'retry';
  try{
   const out=await e.RECEIPT_LAB.fetch('https://receipt.internal/schedule',{method:'POST',body:JSON.stringify({event:j.event,kind:j.kind,due:j.due})});
   if(out.ok)status='accepted';
  }catch{}
  await query(e,"UPDATE rehearsal_tasks SET status=? WHERE event=? AND kind=? AND due=? AND attempts=?",status,...args,j.attempts+1).run();
 }
}