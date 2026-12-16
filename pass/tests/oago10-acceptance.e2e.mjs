// Exercise a built Offscript Worker only through in-process fetch and in-memory SQL.
// Usage: node tests/oago10-acceptance.e2e.mjs [--pass=/absolute/path/to/pass] [--out=flow.json]
// Run under Node 24, no remote events, no external calls, no email, no money.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {performance} from 'node:perf_hooks';
const opt=Object.fromEntries(process.argv.slice(2).map(x=>x.replace(/^--/,'').split('=')));
opt.pass??=fileURLToPath(new URL('../',import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex'),file=resolve(opt.pass,'edge.generated.mjs');
const report={worker:sha(readFileSync(file)),script:sha(readFileSync(new URL(import.meta.url))),node:process.version,counts:[],errors:[]};
const realFetch=globalThis.fetch,realNow=Date.now;
globalThis.fetch=()=>{throw Error('Outbound network is disabled in this rehearsal')};
const {default:worker}=await import(pathToFileURL(file));
const origin='http://localhost:8794',start=Date.UTC(2027,0,12,23,30),min=60_000;
const makeCookie=i=>sha('fictitious/'+i).slice(0,48);
const seen=xs=>xs.flat().slice().sort();
const complete=(group,ids,blocks,size)=>{assert.deepEqual(seen(group),seen(ids),'incorrect membership');for(const g of group){assert(g.length>0&&g.length<=size);for(const[a,b]of blocks)assert(!(g.includes(a)&&g.includes(b)),'separated pair grouped')}};
async function simulate(n){
 const reportRow={size:n,startEngine:opt.engine||'oago9',requests:0,steps:[],times:{}};
 report.counts.push(reportRow);
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(join(opt.pass,'schema.sql'),'utf8'));
 const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
 const env={PASS_DB:store,PASS_LOCAL:'1',PASS_SECRET:'fictional-acceptance-secret-for-local-only',PASS_ADMIN_KEY:'admin',PASS_HOST_KEY:'host',PASS_SCANNER_KEY:'scanner'};
 const slug='lab-night-'+n,id=i=>'lab'+String(i).padStart(3,'0');
 const seats=Math.ceil(n/10)*10,late=Math.floor(n*.84),notHere=Math.floor(n*.88);
 let clock=start-1000;
 Date.now=()=>clock;
 const people=Array.from({length:n},(_,i)=>({
  id:id(i),name:'PRIVATE_GUEST_'+i,code:'SYN'+(110000+i),reference:'mock'+i,nickname:'Alias '+i,type:'complimentary',
  consent:i%10!==9,interests:i%10===9?[]:[['music','design','food','finance'][i%4]],goal:i%10===9?'':'meet',participation:'',
  checkedIn:null,playConsent:i<16&&i!==9&&i!==14,followUpConsent:i<7,helpConsent:i%3===1,
  helpOffer:i%3===1?'design':'',helpNeed:i%3===1?'web development':'',
  generation:1,revoked:false,sessionHash:sha(makeCookie(i)),sessionExpires:start+720*min
 }));
 const blocks=[[id(0),id(2)],[id(1),id(3)]];
 const state={title:'Disposable synthetic trial',edition:'lab',venue:'',programme:'',tickets:people,payments:[],blocks,signals:[],plan:null,round:0,groupDefaults:{size:4,rounds:3,minutes:5},poll:null,audit:[],eventDate:'2027-01-12',opensAt:start,endsAt:start+180*min,seatGraceMinutes:30};
 db.prepare('INSERT INTO pass_events(slug,version,state) VALUES(?,?,?)').run(slug,10,JSON.stringify(state));
 const snapshot=()=>JSON.parse(db.prepare('SELECT state FROM pass_events WHERE slug=?').get(slug).state);
 async function request(action,body,caller='host',status=200){
  const headers={Origin:origin,'Content-Type':'application/json'};
  if(typeof caller==='number')headers.Cookie='os_pass_'+slug.replace(/-/g,'_')+'='+makeCookie(caller);
  else if(caller)headers.Authorization='Bearer '+caller;
  const req=new Request(origin+'/api/pass/'+slug+'/'+action,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});
  const t=performance.now(),res=await worker.fetch(req,env);reportRow.requests++;
  const elapsed=Math.round((performance.now()-t)*1000)/1000;
  const payload=await res.json();
  assert.equal(res.status,status,action+' expected '+status+', actual '+res.status+', '+(payload.error||''));
  if(status===200)reportRow.times[action]=Math.max(reportRow.times[action]||0,elapsed);
  return payload;
 }
 const dashboard=i=>request('dashboard',undefined,i);
 const mark=label=>reportRow.steps.push(label);
 const planBody={engine:opt.engine||'oago9'};
 try{
  const draft=(await request('seat-plan',{rows:seats/10,perRow:10})).seating;
  reportRow.seatEngine=draft.metrics?.engine;reportRow.seatAlgorithm=draft.metrics?.algorithm;
  assert.equal(draft.assigned,n);assert.equal(draft.published,false);
  assert.equal((await dashboard(0)).seat,null);
  await request('scan',{admission:people[0].code,confirmed:true},'scanner',409);
  await request('seat-publish',{expectedRevision:draft.revision-1},'host',409);
  await request('seat-publish',{expectedRevision:draft.revision});
  const seat=(await dashboard(0)).seat;assert(seat);
  assert.equal((seat.row-1)*10+seat.seat-1,draft.slots.indexOf(id(0)));
  mark('Draft hidden, early admission blocked, stale publish rejected, published chair visible');
  clock=start;
  // The doors open. Bulk-arrive the middle of the roster in the local fixture only.
  const opening=snapshot();
  for(let i=1;i<late;i++)opening.tickets[i].checkedIn=clock;
  db.prepare('UPDATE pass_events SET state=?,version=version+1 WHERE slug=?').run(JSON.stringify(opening),slug);
  await request('scan-preview',{admission:people[0].code},'scanner');
  await request('scan',{admission:people[0].code,confirmed:true},'scanner');
  await request('scan',{admission:people[0].code,confirmed:true},'scanner',409);
  const lock=(await request('seat-refresh',{})).seating;
  assert.deepEqual(lock.slots,draft.slots);
  mark('Door scan, duplicate rejection, published-seat stability');
  clock=start+30*min-1;
  const code=people[0].code;
  const before=await request('seat-options',{code});
  assert(before.options.every(o=>!o.swap),'reserved exchange one millisecond too early');
  clock++;
  const after=await request('seat-options',{code});
  const swap=after.options.find(o=>o.swap);
  assert(swap,'no safe exchange after grace window');
  const index=(swap.row-1)*10+swap.seat-1,other=lock.slots[index],from=lock.slots.indexOf(id(0));
  assert(!snapshot().tickets.find(t=>t.id===other).checkedIn);
  const move={code,row:swap.row,seat:swap.seat,swap:true,acceptAdvice:true,expectedRevision:after.revision};
  await request('seat-move',move,'host',409);
  await request('seat-move',{...move,confirmed:true,expectedRevision:after.revision-1},'host',409);
  const changed=(await request('seat-move',{...move,confirmed:true})).seating;
  assert.equal(changed.slots[from],other);assert.equal(changed.slots[index],id(0));
  assert.deepEqual(changed.slots.filter((_,i)=>i!==from&&i!==index),lock.slots.filter((_,i)=>i!==from&&i!==index));
  for(const[a,b]of blocks)assert.notEqual(Math.floor(changed.slots.indexOf(a)/10),Math.floor(changed.slots.indexOf(b)/10));
  mark('Grace boundary at midnight, manual confirmation and safe exchange');
  const suggestions=(await dashboard(0)).recommendations;
  assert(suggestions.length>0&&suggestions.every(x=>x.id!==id(2)));
  assert(!/PRIVATE_GUEST_|SYN11|web development/.test(JSON.stringify(suggestions)));
  const target=suggestions[0].id,receiver=people.findIndex(p=>p.id===target);
  const earlier=(await dashboard(receiver)).recommendations;
  await request('interest',{target,on:true},0);
  assert.deepEqual((await dashboard(receiver)).recommendations,earlier);
  assert.equal((await dashboard(receiver)).matches.length,0);
  assert((await dashboard(0)).recommendations.some(x=>x.id===target&&x.requested));
  await request('interest',{target,on:false},0);
  assert.equal((await dashboard(0)).matches.length,0);
  await request('interest',{target:id(1),on:true},0);
  await request('interest',{target:id(0),on:true},1);
  assert((await dashboard(0)).matches.some(x=>x.id===id(1)));
  mark('Private one-way interest, withdrawal and mutual visibility');
  const body={mode:'checked-in',size:4,rounds:3,...planBody};
  const first=(await request('plan',body)).plan;reportRow.planEngine=first.engine;reportRow.initialAlgorithm=first.algorithm;
  const initialIds=people.slice(0,late).map(t=>t.id);
  assert.equal(first.schedule.length,3);for(const rr of first.schedule)complete(rr,initialIds,blocks,4);
  await request('publish',{round:1,minutes:5,expectedRevision:first.revision-1},'host',409);
  await request('publish',{round:1,minutes:5,expectedRevision:first.revision});
  const live=(await dashboard(0)).group;
  assert.deepEqual(seen(live.map(t=>t.id)),seen(first.schedule[0].find(g=>g.includes(id(0)))));
  await request('play-preview',undefined,'host',409);
  clock+=min;
  await request('scan',{admission:people[late].code,confirmed:true},'scanner');
  const waiting=await dashboard(late);
  assert(waiting.waitingForGroup&&waiting.group.length===0);
  assert.deepEqual((await dashboard(0)).group,live);
  clock+=5*min;
  const repair=(await request('repair-plan',{size:4,rounds:2,...planBody})).plan;
  reportRow.repairAlgorithm=repair.algorithm;
  assert.deepEqual(repair.schedule[0],first.schedule[0]);
  const expanded=[...initialIds,id(late)];
  for(const rr of repair.schedule.slice(1))complete(rr,expanded,blocks,4);
  assert(!repair.schedule[1].flat().includes(id(notHere)));
  await request('publish',{round:2,expectedRevision:repair.revision});
  assert((await dashboard(late)).group.some(t=>t.id===id(late)));
  mark('Round pause, no-show exclusion, late guest in next round, published history locked');
  clock+=6*min;
  const play=await request('play-preview');
  assert(play.ok,play.reason);
  const invited=people.slice(0,late).filter(t=>t.consent&&t.playConsent).map(t=>t.id);
  complete(play.groups,invited,blocks,3);
  assert(play.groups.every(g=>g.length>=2));
  await request('activity',{kind:'conversation',useOago:true,expectedRevision:play.revision-1},'host',409);
  await request('activity',{kind:'conversation',useOago:true,expectedRevision:play.revision});
  const me=(await dashboard(0)).activity;
  assert.deepEqual(seen(me.group.map(t=>t.id)),seen(play.groups.find(g=>g.includes(id(0)))));
  assert(!(await dashboard(9)).activity);
  assert(!('oagoGroups'in me));
  await request('profile',{consent:false},0);
  assert(!(await dashboard(0)).activity);
  assert(!(await dashboard(1)).matches.length);
  assert(!(await dashboard(1)).recommendations.some(t=>t.id===id(0)));
  assert((await dashboard(0)).seat,'seat should survive preference opt-out');
  const snap=snapshot();
  assert(!snap.signals.some(sig=>sig.includes(id(0))));
  reportRow.playStillRunningForOthers=!!snap.activity?.oagoGroups?.length;
  if(first.engine==='oago9'||first.engine==='oago10')assert.equal(snap.plan.schedule.length,snap.round,'future personalization not withdrawn');
  mark('Opt-in-only Play, own group only, consent withdrawal, signals removed, physical seat kept');
  await request('activity',{kind:'off'});
  await request('interest',{target:id(5),on:true},4);
  await request('interest',{target:id(4),on:true},5);
  assert.equal((await request('passport',undefined,4)).followUps.length,0);
  clock=start+180*min;
  await request('complete-event',{},'admin');
  await request('scan',{admission:people[notHere].code,confirmed:true},'scanner',409);
  const follow=(await request('passport',undefined,4)).followUps;
  assert.equal(follow.length,1);assert(!('id'in follow[0]));
  assert.equal((await request('passport',undefined,0)).followUps.length,0);
  mark('Close blocks arrivals, opted-in mutual follow-up only after close');
 } finally {db.close()}
}
try{
 for(const n of [35,100,200]){
  try{await simulate(n)}catch(err){report.errors.push({n,reason:err.message.slice(0,200),at:err.stack?.split('\n').find(s=>s.includes('worker-acceptance'))?.split(':').slice(-2).join(':')});console.error(n,report.errors.at(-1))}
 }
} finally {globalThis.fetch=realFetch;Date.now=realNow}
if(opt.out)writeFileSync(opt.out,JSON.stringify(report,null,2));console.log('worker',report.worker,'requests',report.counts.reduce((n,x)=>n+x.requests,0),'errors',report.errors.length);if(report.errors.length)process.exitCode=1;
