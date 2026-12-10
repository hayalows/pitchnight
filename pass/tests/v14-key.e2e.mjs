import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHmac,randomBytes} from 'node:crypto';
import worker from '../edge.generated.mjs';
const schema=fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
const indexes=fs.readFileSync(new URL('../schema-v14-postgres.sql',import.meta.url),'utf8');
const secret='fictional-v14-32-byte-test-secret-only',origin='https://offscript.test';
const valid=/^[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/;
const hash=v=>createHmac('sha256',secret).update('offscript-private-key-v1|'+v.replaceAll('-','')).digest('hex');
const clock=Date.now(),realNow=Date.now;
let time=clock;Date.now=()=>time;
const authState={accounts:[{id:'a'.repeat(16),username:'fictional-owner',owner:true,role:'admin',sessionGeneration:'b'.repeat(24)}],invites:[]};
const result=(r,status=200)=>{assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
async function connect(local){
 if(local){const db=new DatabaseSync(':memory:');db.exec(schema);return{close:()=>db.close(),store:{prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}}}}
 const {PGlite}=await import(process.env.PASS_PGLITE_MODULE);const pg=new PGlite();await pg.exec(schema);await pg.exec(indexes);
 return{close:()=>pg.close(),store:{prepare(sql){return{bind(...a){let i=0;const query=()=>pg.query(sql.replace(/\?/g,()=>'$'+(++i)),a.map(v=>v===null?null:String(v)));return{first:async()=>{const r=await query();return r.rows[0]??null},run:async()=>({meta:{changes:(await query()).affectedRows}})}}}}},pg};
}
async function suite(local){
 const {store,close,pg}=await connect(local),env={PASS_DB:store,PASS_SECRET:secret,PASS_ADMIN_KEY:'fictional-admin',PASS_HOST_KEY:'fictional-host',PASS_SCANNER_KEY:'fictional-scanner',PASS_LOCAL:local?'1':'0'};
 const q=(sql,...a)=>store.prepare(sql).bind(...a);
 const read=async slug=>JSON.parse((await q('SELECT state FROM pass_events WHERE slug=?',slug).first()).state);
 const write=async(slug,s)=>q('UPDATE pass_events SET state=?,version=version+1 WHERE slug=?',JSON.stringify(s),slug).run();
 let counter=0;
 const req=async(path,body,opts={})=>{const r=await worker.fetch(new Request(origin+'/api/pass/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:opts.origin||origin,'Content-Type':'application/json','CF-Connecting-IP':opts.ip||'192.0.2.'+(++counter),...(opts.staff?{Authorization:'Bearer fictional-'+opts.staff}:{}),...(opts.cookie?{Cookie:opts.cookie}:{}),...(opts.webStaff?{'X-OffScript-Staff':'1'}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);return{status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],header:r.headers.get('set-cookie'),cache:r.headers.get('cache-control')}};
 const staff=(slug,action,b)=>req(slug+'/'+action,b,{staff:'admin'});
 const open=(key,opts={})=>req('access/open',{key},opts);
 const ticket=(i)=>({id:i.toString(16).padStart(16,'0'),code:'ABCD-'+i.toString(16).toUpperCase().padStart(4,'0'),name:'Fictional '+i,phone:'+12025550101',email:'',reference:'FICT',type:'complimentary',generation:1,revoked:false,checkedIn:null,consent:false,nickname:'',interests:[],goal:'',participation:'',claimHash:null,claimExpires:0,sessionHash:null,sessionExpires:0});
 const event=tickets=>({title:'Fictional test',edition:'TEST',venue:'',programme:'',tickets,payments:[],blocks:[],signals:[],plan:null,round:0,poll:null,audit:[]});
 const insert=async(slug,s)=>q('INSERT INTO pass_events(slug,version,state) VALUES(?,0,?)',slug,JSON.stringify(s)).run();
 const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
 function randomKey(){let n=BigInt('0x'+randomBytes(10).toString('hex')),out='';for(let i=0;i<16;i++){out=alphabet[Number(n&31n)]+out;n>>=5n}return out.match(/.{4}/g).join('-')}
 try{
  const initial=event([ticket(1),ticket(2),ticket(3)]);
  const k=randomKey(),other=randomKey(),expired=randomKey();
  Object.assign(initial.tickets[0],{privateKeyHash:hash(k),privateKeyExpires:time+86400000,checkedIn:time-1000,consent:true,interests:['music'],nickname:'Fictional',goal:'meet',participation:'conversation'});
  Object.assign(initial.tickets[1],{privateKeyHash:hash(other),privateKeyExpires:time+86400000,revoked:true});
  Object.assign(initial.tickets[2],{privateKeyHash:hash(expired),privateKeyExpires:time-1});
  initial.seating={published:true,slots:[initial.tickets[0].id,null,null],rows:1,perRow:3,revision:1};
  await insert('key-test',initial);
  result(await open('ABCD-0001'),400);result(await open(k,{origin:'https://wrong.test'}),403);result(await open(other),401);result(await open(expired),401);
  result(await req('access/open'),405);
  const first=await open(k.toLowerCase().replaceAll('-',' '));result(first);assert.ok(first.cookie);assert.match(first.header,/HttpOnly/);assert.match(first.header,/SameSite=Strict/);if(!local)assert.match(first.header,/Secure/);
  const before=result(await req('key-test/dashboard',undefined,{cookie:first.cookie}));assert.equal(before.ticket.id,initial.tickets[0].id);assert.equal(before.ticket.code,'ABCD-0001');assert.equal(before.privateKeyReady,true);assert.equal(before.profile.interests[0],'music');assert.equal(before.ticket.checkedIn,true);assert.ok(before.seat);assert.ok(!JSON.stringify(before).includes(hash(k)));
  const persisted=await read('key-test');assert.ok(!JSON.stringify(persisted).includes(k));assert.equal(persisted.tickets[0].privateKeyHash,hash(k));
  const second=await req('access/open',{key:k,includeDashboard:true});result(second);assert.notEqual(second.cookie,first.cookie);assert.equal(second.data.dashboard.ticket.id,initial.tickets[0].id);assert.equal(second.data.dashboard.privateKeyReady,true);assert.ok(second.data.dashboardTag);assert.ok(!JSON.stringify(second.data).includes(hash(k)));assert.ok(!JSON.stringify(second.data).includes('sessionHash'));result(await req('key-test/dashboard',undefined,{cookie:first.cookie}),401);
  const after=result(await req('key-test/dashboard',undefined,{cookie:second.cookie}));assert.deepEqual(after.seat,before.seat);assert.deepEqual(after.profile,before.profile);assert.notEqual(after.admission,before.admission);
  const repeat=await open(k);result(repeat);assert.notEqual(repeat.cookie,second.cookie);result(await req('key-test/dashboard',undefined,{cookie:second.cookie}),401);
  const rotate=result(await req('key-test/private-key',{confirmed:true},{cookie:repeat.cookie}));assert.match(rotate.key,valid);result(await open(k),401);const rotated=await open(rotate.key);result(rotated);
  result(await req('key-test/private-key',{confirmed:true},{cookie:first.cookie}),401);
  if(local){
   result(await staff('key-test','assist',{code:'ABCD-0001'}),400);
   result(await req('key-test/assist',{code:'ABCD-0001',confirmed:true},{staff:'scanner'}),403);
   const short=result(await staff('key-test','assist',{code:'ABCD-0001',confirmed:true}));assert.match(short.key,valid);
   const responses=await Promise.all([open(short.key),open(short.key)]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,401]);
   const assistSession=responses.find(r=>r.status===200);result(await open(short.key),401);result(await open(rotate.key),401);result(await req('key-test/dashboard',undefined,{cookie:rotated.cookie}),401);
   const d=result(await req('key-test/dashboard',undefined,{cookie:assistSession.cookie}));assert.equal(d.privateKeyReady,false);assert.deepEqual(d.profile,before.profile);assert.deepEqual(d.seat,before.seat);
   const timeKey=result(await staff('key-test','assist',{code:'ABCD-0001',confirmed:true}));time+=300001;result(await open(timeKey.key),401);time=clock;
   const issued=result(await staff('key-test','issue',{reference:'FICT-V14',amount:0,verified:true,guests:[{name:'No email',phone:'+12025550101'}]}),201).passes[0];assert.match(issued.key,valid);assert.equal(issued.email,'');const guest=await open(issued.key);result(guest);result(await req('key-test/claim',{code:issued.code,token:issued.claim}),401);
   const recovery=result(await staff('key-test','recover',{code:issued.code})).pass;assert.match(recovery.key,valid);result(await open(issued.key),401);result(await open(recovery.key));
   result(await staff('key-test','revoke',{code:recovery.code}));result(await open(recovery.key),401);
  }
  const duplicate=event([ticket(9)]);Object.assign(duplicate.tickets[0],{privateKeyHash:hash(rotate.key),privateKeyExpires:time+86400000});
  if(!local){await insert('duplicate-key',duplicate);result(await open(rotate.key),401);const plan=await pg.query("EXPLAIN SELECT slug FROM pass_events WHERE jsonb_path_query_array(state::jsonb,'$.tickets[*].privateKeyHash') @> '[\""+hash(rotate.key)+"\"]'::jsonb");console.log('PostgreSQL index exists; small-table planner: '+plan.rows[0]['QUERY PLAN']);}
  console.log('PASS '+(local?'SQLite':'PostgreSQL')+' key access: code only, legacy denial, expiry, revoked, secure cookie, no raw verifier disclosure, session rotation, stable state, private-key rotation'+(local?', staff assist replay/expiry/roles, issuance without email, staff recovery and revocation':', ambiguous duplicate denial'));
  if(local){
   const n=500,fixtures=[];for(let i=0;i<n;i++){const key=randomKey(),t=ticket(i+1000);Object.assign(t,{privateKeyHash:hash(key),privateKeyExpires:time+86400000});fixtures.push({key,t,slug:'load-'+Math.floor(i/200)})}
   for(let i=0;i<n;i+=200)await insert(fixtures[i].slug,event(fixtures.slice(i,i+200).map(x=>x.t)));
   const times=[],start=performance.now();
   for(let i=0;i<n;i+=50){const group=fixtures.slice(i,i+50);await Promise.all(group.map(async f=>{const at=performance.now(),r=await open(f.key,{ip:'198.51.100.22'});times.push(performance.now()-at);result(r);assert.equal(r.data.event,f.slug)}))}
   times.sort((a,b)=>a-b);console.log(JSON.stringify({scenario:'500 shared-network private-key opens across three 200-capacity events',success:times.length,totalMs:Math.round(performance.now()-start),p50Ms:+times[250].toFixed(2),p95Ms:+times[475].toFixed(2),maxMs:+times.at(-1).toFixed(2)}));
   const badStart=performance.now();let denied=0,limited=0;
   const count=100000;
   for(let i=0;i<count;i+=250){await Promise.all(Array.from({length:Math.min(250,count-i)},async()=>{const r=await open(randomKey(),{ip:'198.51.100.99'});if(r.status===401)denied++;else if(r.status===429)limited++;else assert.fail('Unexpected status '+r.status)}))}
   assert.equal(denied+limited,count);assert.equal(denied,600);assert.equal(limited,99400);
   console.log(JSON.stringify({scenario:'100000 hostile guesses from one network',denied,rateLimited:limited,unauthorizedSessions:0,elapsedMs:Math.round(performance.now()-badStart)}));
  }
 }finally{await close()}
}
try{await suite(true);if(process.env.PASS_PGLITE_MODULE)await suite(false)}finally{Date.now=realNow}
