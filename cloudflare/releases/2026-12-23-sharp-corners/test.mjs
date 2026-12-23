import worker from './pass/native.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash,createHmac,timingSafeEqual} from 'node:crypto';
const mode='SIMULATION ONLY';const slug='demo-003';const key='fictional-lab-admin';const signingSecret='whsec_fixture_only';
const db=new DatabaseSync(process.env.LAB_DB||':memory:');
db.exec(`CREATE TABLE IF NOT EXISTS pass_events(slug TEXT PRIMARY KEY,version INTEGER,state TEXT);
CREATE TABLE IF NOT EXISTS pass_claim_limits(bucket TEXT PRIMARY KEY,attempts INTEGER,expires_at BIGINT);
CREATE TABLE IF NOT EXISTS pass_passports(id TEXT PRIMARY KEY,version INTEGER,state TEXT,expires_at BIGINT);
CREATE TABLE IF NOT EXISTS pass_staff_config(id TEXT PRIMARY KEY,version INTEGER,state TEXT);
CREATE TABLE IF NOT EXISTS pass_staff_sessions(id TEXT PRIMARY KEY,account_id TEXT,expires_at BIGINT);
CREATE TABLE IF NOT EXISTS orders(reference TEXT PRIMARY KEY,recovery TEXT UNIQUE NOT NULL, details TEXT NOT NULL,state TEXT NOT NULL,checkout TEXT,receipt TEXT,txn TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS provider_fixture(reference TEXT PRIMARY KEY,state TEXT NOT NULL,data TEXT NOT NULL);`);
const sql={prepare(s){return {bind(...a){return {first:async()=>db.prepare(s).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(s).run(...a).changes)}})}}}}};
const env={PASS_DB:sql,PASS_SECRET:'fictional-isolated-test-secret-32-bytes',PASS_ADMIN_KEY:key,PASS_LOCAL:'1'};
const port=Number(process.env.PORT||8794),origin='http://127.0.0.1:'+port;
let queue=Promise.resolve();function serial(fn){const job=queue.then(fn);queue=job.catch(()=>{});return job;}
const hash=x=>createHash('sha256').update(x).digest('hex'), random=n=>randomBytes(n).toString('hex');
const read=ref=>db.prepare('SELECT * FROM orders WHERE reference=?').get(ref);
const req=async(action,b)=>{const r=await worker.fetch(new Request(origin+'/api/pass/'+slug+'/'+action,{method:b?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+key},body:b?JSON.stringify(b):undefined}),env);const body=await r.json();return {status:r.status,body}};
if(!db.prepare('SELECT 1 FROM pass_events WHERE slug=?').get(slug)){const r=await req('create',{title:'Give People Their Flowers',edition:'TEST',venue:'Test venue only',programme:'Fictional event'});if(r.status!==201)throw Error('Fixture creation failed');}
import assert from 'node:assert/strict'
import {room} from './stage/room.mjs'
const exec=(q,...a)=>db.prepare(q).run(...a)
const readState=()=>JSON.parse(db.prepare('select state from pass_events where slug=?').get(slug).state)
const saveState=s=>exec('update pass_events set state=? where slug=?',JSON.stringify(s),slug)
const pilot='pilot-'+'b'.repeat(24)
db.exec('create table pilot_native_links(native_slug,pilot_slug); create table pilot_events(slug); create table pilot_orders(event_slug,tier_id,state,reserved,reference,quantity,channel,details);create table pilot_tiers(event_slug,id,name,capacity)')
exec('insert into pilot_native_links values(?,?)',slug,pilot)
exec('insert into pilot_events values(?)',pilot)
exec("insert into pilot_tiers values(?,'r','Regular',20)",pilot)
const guests=Array.from({length:4},(_,i)=>({id:'a'.repeat(15)+i,name:'Test Guest 123456-'+(i+1),reference:'test',checkedIn:i<2?Date.now():null,revoked:false,consent:i===0,interests:['Music'],code:'SECRET',claimHash:'SECRET'}))
exec("insert into pilot_orders values(?,'r','issued',1,'test',4,'online','{}')",pilot)
exec('insert into pass_events values(?,0,?)',pilot,JSON.stringify({edition:'TEST ONLY',programme:'PRIVATE PAYSTACK PILOT; NO REAL ADMISSION',tickets:guests}))
import {operations} from './stage/operations.mjs';const binding={fetch:r=>r.url.endsWith('/operations')?operations(r,{PASS_DB:sql,PAYSTACK_SECRET_KEY:'sk_test_fixture'}):room(r,{PASS_DB:sql,PAYSTACK_SECRET_KEY:'sk_test_fixture'})}
const check=async(a,b)=>{let r=await req(a,b);if(r.status>=400)throw Error(a+JSON.stringify(r.body));return r.body}
let state=readState();state.pilotBaseline=structuredClone(state);state.tickets=Array.from({length:8},(_,i)=>({...guests[0],id:'b'.repeat(15)+i,name:'Guest '+i,checkedIn:i<7?Date.now():null,code:'DEMO-000'+i,consent:false,interests:[],claimHash:null}));saveState(state)
let plan=await check('seat-plan',{rows:4,perRow:2})
await check('seat-publish',{expectedRevision:plan.seating.revision})
Object.assign(env,{PILOT_SERVICE:binding,PILOT_BRIDGE_ENABLED:'1'})
let projection=await (await binding.fetch(new Request('https://offscript-pilot.internal/room/demo-003'))).text()
assert(!projection.includes('SECRET'));assert.equal(JSON.parse(projection).guests.length,4)
const w=await check('workspace');console.log(w.director.facts)
assert.equal(w.booked,12);assert.equal(w.checkedIn,9);assert.equal(w.director.facts.seatPending,0)
const seating=await check('seating');assert.equal(seating.guests.length,12)
assert.equal((await req('seat-plan',{rows:4,perRow:2})).status,409)
const updated=seating;assert.equal(updated.seating.metrics.engine,'oago10');console.log(updated.seating.metrics.algorithm)
assert.deepEqual(updated.seating.slots.slice(0,8),plan.seating.slots);assert.equal(updated.seating.assigned,12)
assert.equal(readState().tickets.length,8)
import {syncReservations,reserveRoom} from './pass/native.mjs'
const id=guests[0].id,code='room-'+id
assert(seating.guests.some(g=>g.code===code))
const before=await syncReservations(env,slug,id)
assert(before?.label)
const choices=await check('seat-options',{code})
const free=choices.options.find(o=>!o.swap)
assert(free)
const move={code,row:free.row,seat:free.seat,expectedRevision:choices.revision,acceptAdvice:true}
const moved=await check('seat-move',move)
assert.equal((await req('seat-move',move)).status,409)
await Promise.all([check('workspace'),check('seating'),syncReservations(env,slug,id)])
assert.equal((await syncReservations(env,slug,id)).label,free.label)
assert.equal(readState().seating.revision,moved.seating.revision)
assert.equal(readState().tickets.length,8)
for(const extra of [{pilotBaseline:null},{completedAt:1},{rehearsalEnd:true},{seating:{published:false}},{features:{seating:false}},{tickets:Array.from({length:201},(_,id)=>({id}))}])assert.equal(reserveRoom({...readState(),...extra},new Set([id])),false)
console.log('Reserved, moved, stale rejected, stable, closed and capacity guards passed')
const host=await check('host');console.log('host',host.guests.length)
const preview=await check('plan',{size:3,rounds:3,mode:'checked-in',engine:'oago9',seed:42});console.log('plan',Object.keys(preview))
const asGuest=async(id,action,body)=>worker.fetch(new Request(origin+'/api/pass/'+slug+'/'+action,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),{...env,roomIdentity:{slug:pilot,id}})
const t=await (await asGuest(guests[0].id,'dashboard')).json();console.log('seat',t.seat,t.error);assert(t.seat)
assert.equal((await asGuest('f'.repeat(16),'dashboard')).status,403)
assert.equal((await req('records')).body.tickets.length,8)
assert(preview.plan.schedule.every(r=>r.flat().length===9&&r.flat().includes(id)))
const snapshot=readState()
await check('publish',{round:1,minutes:5,expectedRevision:preview.plan.revision})
const running=readState()
exec("update pass_events set state=json_set(state,'$.tickets[2].checkedIn',?) where slug=?",Date.now(),pilot)
await syncReservations(env,slug,id)
const repaired=readState()
assert.deepEqual(repaired.plan.schedule[0],running.plan.schedule[0])
assert.equal(repaired.roundEndsAt,running.roundEndsAt)
assert(repaired.plan.schedule.slice(1).every(r=>r.flat().length===10&&r.flat().includes(guests[2].id)))
assert.deepEqual(repaired.seating.slots,running.seating.slots)
console.log('Late guest joins both future rounds, active round intact',repaired.plan.algorithm)
saveState(snapshot)
import {bookingContact} from './stage/pilot.mjs'
const contact={names:['Ama Doe'],whatsapp:'+233240000000',email:''}
assert(bookingContact(contact,1))
assert(bookingContact({...contact,whatsapp:'',email:'ama@example.com'},1))
assert(bookingContact({...contact,email:'ama@example.com'},1))
assert(!bookingContact({...contact,whatsapp:''},1))
assert(!bookingContact({...contact,names:['<img>']},1))
assert(!bookingContact({...contact,whatsapp:'111'},1))
assert(!bookingContact(contact,2))
const draft=readState()
const stageBefore=db.prepare("select state from pass_events where slug=?").get(pilot).state
const fresh={...guests[3],name:'Ama Doe',id:'c'.repeat(16),reference:'new',consent:false,checkedIn:null}
exec("insert into pilot_orders values(?,'r','issued',1,'new',1,'online',?)",pilot,JSON.stringify({contact}))
const trial=JSON.parse(stageBefore);trial.tickets.push(fresh)
const stageSave=()=>exec('update pass_events set state=? where slug=?',JSON.stringify(trial),pilot)
stageSave()
const lookup=async()=> (await (await asGuest(fresh.id,'dashboard')).json())
const initial=await lookup()
assert.equal(initial.seat,null);assert(initial.choicePending);assert.equal(initial.ticket.name,'Ama Doe')
assert.equal((await req('seat-options',{code:'room-'+fresh.id})).status,409)
assert.equal((await req('seat-move',{code:'room-'+fresh.id,row:7,seat:2})).status,409)
const raw=await (await binding.fetch(new Request('https://offscript-pilot.internal/room/demo-003'))).text()
assert(!raw.includes(contact.whatsapp))
sql.batch=async()=>[]
const roster=await rehearsalBookings(new Request('https://offscript-pilot.internal/pilot-api/native-events/demo-003/rehearsal-bookings',{headers:{'X-Pilot-Staff':'c'.repeat(24),'X-Pilot-Rehearsal-Scope':slug}}),{PASS_DB:sql,PAYSTACK_SECRET_KEY:'sk_test_fixture'})
const data=await roster.json()
assert(data.guests.find(g=>g.id===fresh.id).buyerWhatsApp===contact.whatsapp)
for(const consent of [true,false]){
 saveState(draft);fresh.consent=consent;fresh.profileSavedAt=Date.now();stageSave()
 const seat=(await lookup()).seat;assert(seat)
 assert.deepEqual((await lookup()).seat,seat)
 assert(!JSON.stringify(readState()).includes(contact.whatsapp))
 assert.equal(readState().tickets.length,8)
}
exec("delete from pilot_orders where reference='new'")
exec("update pass_events set state=? where slug=?",stageBefore,pilot)
saveState(draft)
console.log('Contact validation, staff visibility, private choice, preferences, host move guard and seat stability passed')
import edge from './pass/worker.mjs'
import {stageGuestEntrypoint} from './stage/guest-domain.mjs'
import stage from './stage/native.mjs'
import {renderEventDetail} from './site/detail-template.mjs'
import {rehearsalBookings} from './stage/roster.mjs'
import http from 'node:http'
if(process.argv.includes('serve')){
const stageEnv={...env,PAYSTACK_SECRET_KEY:'sk_test_fixture'}
sql.batch=async()=>[]
env.PILOT_GUEST_SERVICE={fetch:r=>stageGuestEntrypoint(r,stageEnv,{},stage)}
const ref='OS-T-'+'A'.repeat(32),base='https://offscriptgh.com',token='a'.repeat(48),code='ABCD-1234'
const event={slug:pilot,nativeSlug:slug,generatedAt:Date.now(),tiers:[{id:'regular',name:'Regular',available:true,capacity:20,sold:3,held:0,amount:5000}]}
let count=0
const response=async r=>{
 const u=new URL(r.url),p=u.pathname,a=p.split('/').pop()
 if(p==='/events/e/demo-003/')return new Response(renderEventDetail({slug,path:p,title:'Demo-001',eventDate:'2027-02-14',venue:'Los Barbados'},event),{headers:{'Content-Type':'text/html'}})
 if(p.endsWith('/staff-auth/status'))return Response.json({account:{id:'c'.repeat(24),role:'admin',owner:true,name:'Host',disabled:false}})
 if(p.endsWith('/rehearsal-bookings'))return rehearsalBookings(new Request('https://offscript-pilot.internal/pilot-api/native-events/demo-003/rehearsal-bookings',{headers:{'X-Pilot-Staff':'c'.repeat(24),'X-Pilot-Rehearsal-Scope':slug}}),stageEnv)
 if(p.startsWith('/api/pass/demo-003/')){const result=await req(a,r.method==='POST'?await r.json():undefined);return Response.json(result.body,{status:result.status})}
 if(a==='preview')return Response.json({event})
 if(a==='order'){const b=await r.json();assert(bookingContact(b.contact,b.quantity));guests[0].name=b.contact.names[0];guests[0].consent=false;guests[0].profileSavedAt=null;exec("update pilot_orders set details=?",JSON.stringify({contact:b.contact}));exec("update pass_events set state=json_set(state,'$.tickets[0].name',?,'$.tickets[0].consent',json('false')) where slug=?",guests[0].name,pilot);const reset=readState();reset.seating.slots=reset.seating.slots.map(x=>x===id?null:x);saveState(reset);count=0;return Response.json({order:{reference:ref,quantity:1,state:'pending',amount:5000,checkout:'https://checkout.paystack.com/fixture'}})}
 if(p.includes('/orders/'))return Response.json({order:{reference:ref,quantity:1,state:count++?'issued':'pending',amount:5000,passes:[{link:base+'/pass/?event='+pilot+'#code='+code+'&claim='+token,code}]}})
 return edge.fetch(r,env,{waitUntil:()=>{}})
}
http.createServer(async (rq,rs)=>{try{
 const u=new URL(rq.url,base);let buf='';for await(const b of rq)buf+=b
 const r=await response(new Request(u,{method:rq.method,headers:{...rq.headers,origin:base},body:buf||undefined}))
 const head=Object.fromEntries(r.headers);delete head['content-length'];delete head['content-encoding'];delete head['content-security-policy']
 rs.writeHead(r.status,head);rs.end(Buffer.from(await r.arrayBuffer()))
}catch(e){console.error(e.message);rs.writeHead(500);rs.end()}}).listen(8901,'127.0.0.1')
const ss=structuredClone(readState());delete ss.pilotBaseline;ss.title='Demo-001';ss.edition='TEST ONLY';ss.programme='PRIVATE PAYSTACK PILOT; NO REAL ADMISSION';ss.tickets=guests;ss.seating=null;ss.plan=null;ss.round=0;
if(process.env.PRE_ENTRY==="yes")guests[0].checkedIn=null;guests[0].code=code;guests[0].claimHash=hash(token);guests[0].claimExpires=Date.now()+360000;guests[0].generation=1;
exec('update pass_events set state=? where slug=?',JSON.stringify(ss),pilot);
}
