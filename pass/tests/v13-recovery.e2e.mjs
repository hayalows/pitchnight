import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import worker from '../edge.generated.mjs';
const schema=fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'),origin='https://offscript.test';
const sha=x=>createHash('sha256').update(x).digest('hex');
const known='AABB-CCDD',email='guest@example.invalid',claim='a'.repeat(48),previous='b'.repeat(48),id='1234567890abcdef';
const originalNow=Date.now,realFetch=globalThis.fetch;
let clock=Date.now(),mails=[],deliveryFails=false;
Date.now=()=>clock;
globalThis.fetch=async(url,options)=>{
 assert.equal(url,'https://api.resend.com/emails');assert.equal(options.headers.Authorization,'Bearer fictional-only');
 const body=JSON.parse(options.body);assert.ok(body.to[0].endsWith('.invalid'));assert.match(body.text,/\b\d{6}\b/);
 assert.ok(!body.subject.includes(known));mails.push({to:body.to[0],otp:body.text.match(/\b\d{6}\b/)[0]});
 return new Response('{}',{status:deliveryFails?503:200})
};
async function backend(local){
 if(local){const db=new DatabaseSync(':memory:');db.exec(schema);return {close:()=>db.close(),store:{prepare(sql){return{bind(...args){return{first:async()=>db.prepare(sql).get(...args)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}}}}}}
 const {PGlite}=await import(process.env.PASS_PGLITE_MODULE);const pg=new PGlite();await pg.exec(schema);
 return {close:()=>pg.close(),store:{prepare(sql){return{bind(...args){let n=0;const stmt=sql.replace(/\?/g,()=>'$'+(++n));assert.equal(n,args.length);const query=()=>pg.query(stmt,args.map(x=>x===null?null:String(x)));return {first:async()=>{const r=await query();return r.rows[0]??null},run:async()=>({meta:{changes:(await query()).affectedRows}})}}}}}}
}
const state=(code=known,address=email)=>({title:'Fictional recovery',edition:'TEST',venue:'Fictional',programme:'',tickets:[{id,code,email:address,name:'Fictional Guest',phone:'+12025550101',reference:'FICT',type:'paid',generation:1,claimHash:sha(claim),claimExpires:clock+86400000,sessionHash:sha(previous),sessionExpires:clock+86400000,checkedIn:clock-1000,revoked:false,consent:true,nickname:'Fictional',interests:['music'],goal:'meet',participation:'conversation',profileSavedAt:clock-1000}],payments:[{reference:'FICT',amount:100,quantity:1}],seating:{published:true,slots:[id],rows:1,perRow:1,revision:1},blocks:[],signals:[],plan:null,round:0,poll:null,audit:[]});
async function suite(local){
 const {store,close}=await backend(local),env={PASS_DB:store,PASS_SECRET:'fictional-test-secret-recovery-only',PASS_RECOVERY_EMAIL_KEY:'fictional-only',PASS_LOCAL:local?'1':'0'};
 const sql=(s,...args)=>store.prepare(s).bind(...args);const seed=async(slug,s)=>sql('INSERT INTO pass_events(slug,version,state) VALUES(?,0,?)',slug,JSON.stringify(s)).run();
 const read=async slug=>JSON.parse((await sql('SELECT state FROM pass_events WHERE slug=?',slug).first()).state);
 let ip=0;const req=async(path,body,opts={})=>{const pending=[];const r=await worker.fetch(new Request(origin+'/api/pass/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:opts.origin||origin,'Content-Type':'application/json','CF-Connecting-IP':opts.ip||'192.0.2.'+(++ip),...(opts.cookie?{Cookie:opts.cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env,{waitUntil(p){pending.push(p)}});await Promise.all(pending);return{status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],cache:r.headers.get('cache-control')}};
 const ok=(r,n)=>{assert.equal(r.status,n,JSON.stringify(r.data));assert.equal(r.cache,'no-store');return r.data};
 const request=(code,email)=>req('recovery/request',{code,email}),verify=(code,email,otp)=>req('recovery/verify',{code,email,otp});
 const session=slug=>'os_pass_'+slug.replace(/-/g,'_')+'='+previous;
 try{
  mails=[];await seed('first-event',state());await seed('phone-only',state('AAAA-BBBB',''));await seed('locked-event',state('CCCC-DDDD','locked@example.invalid'));await seed('expired-event',state('EEEE-FFFF','expired@example.invalid'));await seed('provider-event',state('GGGG-HHHH','provider@example.invalid'));await seed('ambiguous-a',state('JJJJ-KKKK','dup@example.invalid'));await seed('ambiguous-b',state('JJJJ-KKKK','dup@example.invalid'));await seed('race-event',state('MMMM-NNNN','race@example.invalid'));
  ok(await req('recovery/request',{code:known,email},{origin:'https://foreign.test'}),403);
  ok(await req('recovery/request'),405);ok(await request('invalid',email),400);
  const generic=ok(await request('ZZZZ-YYYY',email),202);assert.equal(mails.length,0);
  for(let i=0;i<5;i++)assert.deepEqual(ok(await request(known,'wrong@example.invalid'),202),generic);assert.equal(mails.length,0);
  assert.deepEqual(ok(await request('AAAA-BBBB',email),202),generic);assert.equal(mails.length,0);
  assert.deepEqual(ok(await request('JJJJ-KKKK','dup@example.invalid'),202),generic);assert.equal(mails.length,0);
  const before=ok(await req('first-event/dashboard',undefined,{cookie:session('first-event')}),200);
  assert.deepEqual(ok(await request(known,email.toUpperCase()),202),generic);assert.equal(mails.length,1);assert.equal(mails[0].to,email);
  const otp=mails[0].otp,stored=(await read('first-event')).tickets[0].recovery;
  assert.equal(stored.digest.length,64);assert.ok(!Object.values(stored).includes(otp));assert.equal(stored.attempts,0);
  assert.deepEqual(ok(await request(known,email),202),generic);assert.equal(mails.length,1);
  ok(await verify(known,email,otp==='000000'?'000001':'000000'),401);
  const recovered=await verify(known,email,otp);assert.deepEqual(ok(recovered,200),{recovered:true,event:'first-event'});assert.ok(recovered.cookie);
  const after=ok(await req('first-event/dashboard',undefined,{cookie:recovered.cookie}),200);
  assert.notEqual(after.ticket.code,before.ticket.code);assert.notEqual(after.admission,before.admission);
  assert.deepEqual(after.profile,before.profile);assert.deepEqual(after.seat,before.seat);assert.equal(after.ticket.checkedIn,true);
  const row=await read('first-event');assert.equal(row.tickets[0].generation,2);assert.equal(row.tickets[0].claimHash,null);assert.equal(row.tickets[0].recovery,null);assert.equal(row.payments[0].amount,100);assert.equal(row.audit.at(-1).action,'self-recover');
  ok(await req('first-event/dashboard',undefined,{cookie:session('first-event')}),401);
  ok(await req('first-event/claim',{code:known,token:claim}),401);
  ok(await verify(known,email,otp),401);
  ok(await request('CCCC-DDDD','locked@example.invalid'),202);const locked=mails.at(-1).otp;
  for(let i=0;i<5;i++)ok(await verify('CCCC-DDDD','locked@example.invalid',locked==='111111'?'222222':'111111'),401);
  ok(await verify('CCCC-DDDD','locked@example.invalid',locked),401);assert.equal((await read('locked-event')).tickets[0].recovery.attempts,5);
  ok(await request('EEEE-FFFF','expired@example.invalid'),202);const expired=mails.at(-1).otp;clock+=600001;
  ok(await verify('EEEE-FFFF','expired@example.invalid',expired),401);
  deliveryFails=true;assert.deepEqual(ok(await request('GGGG-HHHH','provider@example.invalid'),202),generic);deliveryFails=false;
  ok(await request('MMMM-NNNN','race@example.invalid'),202);const race=mails.at(-1).otp;
  const rs=await Promise.all([verify('MMMM-NNNN','race@example.invalid',race),verify('MMMM-NNNN','race@example.invalid',race)]);
  assert.deepEqual(rs.map(x=>x.status).sort(),[200,401]);
  const good=rs.find(x=>x.status===200);ok(await req('race-event/dashboard',undefined,{cookie:good.cookie}),200);
  const count=mails.length;env.PASS_RECOVERY_EMAIL_KEY='';ok(await request('ZZZZ-YYYY',email),503);assert.equal(mails.length,count);
  console.log('PASS '+(local?'SQLite':'PostgreSQL (PGlite)')+': generic responses, identity match, no email/no duplicate disclosure, cooldown, hashed OTP, expiry, five guesses, provider failure, session/QR/code rotation, old link denial, preserved seat/profile/payment, concurrent single-use, disabled delivery')
 }finally{await close()}
}
try{await suite(true);if(process.env.PASS_PGLITE_MODULE)await suite(false)}finally{globalThis.fetch=realFetch;Date.now=originalNow}
