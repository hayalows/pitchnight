import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {operations,maintain} from './stage/operations.mjs'
const db=new DatabaseSync(':memory:')
db.exec(`create table pilot_native_links(native_slug,pilot_slug);
create table pilot_events(slug,title,enabled,sales);
create table pilot_tiers(event_slug,id,name,capacity);
create table pilot_orders(event_slug,tier_id,reference,state,quantity,amount,details,created,updated);
insert into pilot_native_links values ('demo-003','test'),('hidden','private');
insert into pilot_events values ('test','Demo 003',1,'open'),('private','private event',1,'open');
insert into pilot_tiers values ('test','x','Regular',25),('private','y','Private',100);
insert into pilot_orders values ('test','x','a','issued',2,9000,'{"contact":{"email":"fixture@example.com","whatsapp":""}}',0,0),('private','y','b','issued',1,5000,'{"contact":{"email":"other@example.com"}}',0,0)`)
const q=s=>({run:()=>db.exec(s),bind:(...a)=>({run:()=>({meta:db.prepare(s).run(...a)}),first:()=>db.prepare(s).get(...a),all:()=>({results:db.prepare(s).all(...a)})})})
const e={PASS_DB:{prepare:q},PAYSTACK_SECRET_KEY:'sk_test_fixture'}
const call=(b={},env=e)=>operations(new Request('https://offscript-pilot.internal/operations',{method:'POST',body:JSON.stringify({scope:['demo-003'],actor:'b'.repeat(24),...b})}),env)
for(const b of [{actor:''},{scope:['../bad']},{job:{event:'hidden',kind:'reminder',due:Date.now()+10000}}])assert.equal((await call(b)).status,403)
assert.equal((await call({},{...e,DATABASE_URL:'blocked'})).status,403)
const r=await (await call()).json()
assert.equal(r.contacts.length,1);assert.equal(r.summary.length,1);assert.equal(r.summary[0].gross,9000);assert.equal(r.summary[0].tickets,2)
const job={event:'demo-003',kind:'reminder',due:Date.now()+60000}
assert.equal((await (await call({job})).json()).tasks.length,1)
await call({job:{...job,due:0}});assert.equal((await (await call()).json()).tasks.length,0)
await call({job})
db.exec("UPDATE rehearsal_tasks SET due=1")
let sent=0,verified=0
db.prepare("insert into pilot_orders values ('test','x','pending','pending',1,3000,'{}',?,?)").run(Date.now()-120000,Date.now()-120000)
e.RECEIPT_LAB={fetch:async()=>({ok:++sent>1})}
const backend={reconcile:async()=>verified++}
for(let i=0;i<3;i++)await maintain(e,backend)
assert.equal(verified,3);assert.equal(sent,2);assert.equal((await (await call()).json()).tasks[0].status,'accepted')
console.log('Passed isolation, summary totals, scheduler, cancellation, retry and recovery checks')
