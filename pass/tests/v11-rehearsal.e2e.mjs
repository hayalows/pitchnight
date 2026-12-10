import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../edge.generated.mjs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const output=process.env.PASS_REHEARSAL_DIR?path.resolve(process.env.PASS_REHEARSAL_DIR):fs.mkdtempSync(path.join(os.tmpdir(),'offscript-v11-rehearsal-'));fs.mkdirSync(output,{recursive:true});const folder=pathToFileURL(output+path.sep);console.log('Fictional rehearsal output: '+output);if(fs.existsSync(new URL('event.sqlite',folder)))throw Error('Use a fresh rehearsal output directory');
const db=new DatabaseSync(fileURLToPath(new URL('event.sqlite',folder)));
db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
const env={PASS_DB:store,PASS_SECRET:'fictional-local-rehearsal-only-32-bytes',PASS_ADMIN_KEY:'fictional-admin',PASS_LOCAL:'1'};
const original=Date.now;let clock=Date.parse('2026-12-10T09:00:00Z');Date.now=()=>clock;
const slug='fictional-dec20-50',origin='http://127.0.0.1:8796';
const results={steps:[],findings:[],requests:0,bursts:[]},staff={},tickets=[],cookies=[],times=[];
const time=x=>{clock=Date.parse(x);};
function log(name,detail={}){results.steps.push({name,detail,time:new Date(clock).toISOString()});console.log('PASS',name,JSON.stringify(detail));}
function finding(title,detail){results.findings.push({title,detail});console.log('FINDING',title,JSON.stringify(detail));}
async function req(action,body,cookie,options={}){
 const headers={Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(options.staff?{'X-OffScript-Staff':'1'}:{}),...(options.ip?{'CF-Connecting-IP':options.ip}:{}),...(options.tag?{'If-None-Match':options.tag}:{})};
 const start=performance.now();const r=await worker.fetch(new Request(origin+'/api/pass/'+(options.slug||slug)+'/'+action,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)}),env);const raw=await r.text();times.push(performance.now()-start);results.requests++;return {status:r.status,data:raw?JSON.parse(raw):null,cookie:r.headers.get('Set-Cookie')?.split(';')[0],tag:r.headers.get('ETag'),bytes:Buffer.byteLength(raw)};
}
const ok=(r,n=200)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r.data};
const auth=(a,b,c)=>req(a,b,c,{slug:'staff-auth'});
const act=(role,a,b,o={})=>req(a,b,staff[role],{staff:true,...o});
const g=(i,a,b,o={})=>req(a,b,cookies[i],o);
const dash=async i=>ok(await g(i,'dashboard'));
const state=()=>JSON.parse(db.prepare('SELECT state FROM pass_events WHERE slug=?').get(slug).state);
function snap(name){const p=fileURLToPath(new URL(name+'.sqlite',folder));db.prepare('VACUUM INTO ?').run(p);fs.writeFileSync(new URL(name+'-sessions.json',folder),JSON.stringify({clock,slug,staff,cookies,ids:tickets.map(t=>t.id),codes:tickets.map(t=>t.code)}));}
const topics=['finance','music','design','technology','sports','business','photography','food','books','travel','movies','fashion'];
const names=['Ama','Kojo','Akua','Kwame','Esi','Kofi','Abena','Yaw','Efua','Kwaku','Adwoa','Kwesi','Afia','Kweku','Yaa','Kwadwo','Akosua','Fiifi','Araba','Ekow','Nana','Ato','Maame','Paa','Kakra'];
const roster=Array.from({length:50},(_,i)=>({name:'Fictional '+names[i%25]+' '+String(i+1).padStart(2,'0'),phone:'+120255501'+String(i).padStart(2,'0'),email:'guest'+(i+1)+'@example.invalid',consent:i%7!==0,interests:[...new Set([topics[i%12],topics[(i*5+3)%12]])],goal:['meet','fun','professional','try','present'][i%5],participation:['conversation','observe','games','present'][i%4],paid:i%10!==0}));
const profile=i=>roster[i].consent?{consent:true,nickname:names[i%25]+' '+(i+1),interests:roster[i].interests,goal:roster[i].goal,participation:roster[i].participation}:{consent:false};
const issueBody=i=>({reference:'FICT-'+(i+1),amount:roster[i].paid?7000:0,verified:true,guests:[{name:roster[i].name,phone:roster[i].phone,email:roster[i].email}]});
let ip=0;async function onboard(i){tickets[i]=ok(await act('issuer','issue',issueBody(i)),201).passes[0];const r=await req('claim',{code:tickets[i].code,token:tickets[i].claim},null,{ip:'192.0.2.'+(++ip)});ok(r);cookies[i]=r.cookie;ok(await g(i,'profile',profile(i)));}
function verifySeats(x){assert.equal(x.assigned,new Set(x.slots.filter(Boolean)).size);for(const [a,b] of state().blocks)if(x.slots.includes(a)&&x.slots.includes(b))assert.notEqual(Math.floor(x.slots.indexOf(a)/x.perRow),Math.floor(x.slots.indexOf(b)/x.perRow));}
function verifyGroups(schedule,ids){let seen=new Set(),repeats=0;for(const round of schedule){assert.equal(round.flat().length,ids.length);assert.equal(new Set(round.flat()).size,ids.length);assert.ok(round.flat().every(x=>ids.includes(x)));for(const group of round){assert.ok(group.length<=5);for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){const [a,b]=[group[i],group[j]];assert.ok(!state().blocks.some(([x,y])=>x===a&&y===b||x===b&&y===a));const key=[a,b].sort().join('|');if(seen.has(key))repeats++;seen.add(key)}}}return {distinctPairs:seen.size,repeats}}

try{
 const a=await auth('bootstrap',{name:'Fictional owner',email:'owner@example.invalid',username:'rehearsal-owner',password:'Fictional owner password 2026',key:env.PASS_ADMIN_KEY});ok(a);staff.owner=a.cookie;
 for(const role of ['issuer','scanner','host']){const invite=ok(await auth('invite',{email:role+'@example.invalid',role},staff.owner),201);const r=await auth('accept',{token:invite.token,name:'Fictional '+role,username:'rehearsal-'+role,password:'Fictional '+role+' password 2026'});ok(r);staff[role]=r.cookie;}
 const create={title:'FICTIONAL OffScript December 20 rehearsal',edition:'TEST-020',eventDate:'2026-12-20',opensAt:'2026-12-20T17:00',endsAt:'2026-12-20T21:00',venue:'Fictional studio, Accra',programme:'17:00 doors; 18:00 introductions; 19:00 discussion; 21:00 close'};
 assert.equal(ok(await act('owner','create',create),201).event.phase,'upcoming');
 ok(await act('scanner','issue',issueBody(0)),403);ok(await act('issuer','seat-plan',{rows:10,perRow:6}),403);ok(await act('host','signal'),403);ok(await req('dashboard'),401);
 log('Staff accounts, event creation and permission boundaries');
 for(let i=0;i<48;i++)await onboard(i);
 assert.equal(new Set(tickets.map(t=>t.code)).size,48);
 ok(await act('issuer','issue',issueBody(0)),409);
 const pre=await Promise.all(tickets.map((_,i)=>dash(i)));assert.ok(pre.every((d,i)=>d.ticket.id===tickets[i].id&&d.seat===null&&d.recommendations.length===0));
 log('48 preregistered guests and private sessions',{consenting:pre.filter(d=>d.profile.consent).length,private:pre.filter(d=>!d.profile.consent).length});
 const probe='fictional-date-probe';ok(await act('owner','create',{...create,title:'Fictional date probe'},{slug:probe}),201);
 const p=ok(await act('issuer','issue',{...issueBody(0),reference:'PROBE'},{slug:probe}),201).passes[0];
 const early=await act('scanner','scan',{admission:p.code,confirmed:true},{slug:probe});
 ok(early,409);log('Early admission rejected',{status:early.status});
 ok(await g(0,'passport-stamp',{consent:true}),403);
 for(const [i,j] of [[0,1],[2,3],[4,5],[7,8],[10,11]])ok(await g(i,'block',{target:tickets[j].id}));
 ok(await act('host','seat-plan',{rows:5,perRow:8}),409);
 const draft=ok(await act('host','seat-plan',{rows:10,perRow:6,seed:42})).seating;verifySeats(draft);assert.equal(draft.assigned,48);
 ok(await g(1,'profile',{...profile(1),customInterests:['chess']}));
 ok(await act('host','seat-publish',{expectedRevision:draft.revision}),409);
 const ready=ok(await act('host','seat-refresh',{})).seating;const published=ok(await act('host','seat-publish',{expectedRevision:ready.revision})).seating;verifySeats(published);assert.equal(published.assigned,48);
 const seats=await Promise.all(tickets.map((_,i)=>dash(i)));assert.equal(new Set(seats.map(x=>x.seat.label)).size,48);assert.ok(seats.every(x=>Object.keys(x.seat).sort().join(',')==='label,row,seat'));
 log('Seating 48 guests, safety constraints and stale draft guard',{assigned:48,capacity:60,metrics:published.metrics});
 const dir=ok(await act('owner','workspace')).director;assert.equal(dir.action.code,'prepare-date');
 snap('prepare');
 time('2026-12-20T16:59:59Z');ok(await act('scanner','scan',{admission:tickets[0].code,confirmed:true}),409);time('2026-12-20T17:00:00Z');
 for(let i=0;i<44;i++){const d=await dash(i);const admission=i%2?d.admission:tickets[i].code;assert.equal(ok(await act('scanner','scan-preview',{admission})).ticket.id,tickets[i].id);ok(await act('scanner','scan',{admission,confirmed:true}));}
 ok(await act('scanner','scan',{admission:tickets[0].code,confirmed:true}),409);ok(await act('scanner','scan',{admission:'NOT-VALID',confirmed:true}),404);
 log('44 event-day admissions',{checkedIn:ok(await act('owner','workspace')).checkedIn});
 const plan=ok(await act('host','plan',{size:5,rounds:4,mode:'checked-in'})).plan;
 const firstIds=tickets.slice(0,44).map(t=>t.id);const m=verifyGroups(plan.schedule,firstIds);
 ok(await act('host','publish',{round:1,expectedRevision:plan.revision-1}),409);ok(await act('host','publish',{round:1,expectedRevision:plan.revision,minutes:5}));
 const round1=structuredClone(plan.schedule[0]);const live=await Promise.all(firstIds.map((_,i)=>dash(i)));assert.ok(live.every((d,i)=>d.round===1&&d.group.some(x=>x.id===tickets[i].id)));assert.ok(live.every((d,i)=>!tickets.some((t,j)=>i!==j&&JSON.stringify(d).includes(t.code))));
 log('Initial groups and private participant views',{...m,rounds:4});
 time('2026-12-20T17:02:00Z');for(const i of [48,49])await onboard(i);
 const after=ok(await act('host','seating')).seating;verifySeats(after);assert.equal(after.assigned,50);for(let i=0;i<published.slots.length;i++)if(published.slots[i])assert.equal(after.slots[i],published.slots[i]);
 for(const i of [44,45,48,49])ok(await act('scanner','scan',{admission:tickets[i].code,confirmed:true}));
 assert.deepEqual(ok(await act('host','host')).plan.schedule[0],round1);assert.equal(ok(await act('owner','workspace')).checkedIn,48);const late=await dash(48);assert.equal(late.group.length,0);assert.equal(late.roundEndsAt,null);assert.equal(late.nextAction.title,'Wait for the next group.');
 log('50 registered, 48 checked in, 4 late arrivals, 2 no-shows',{assigned:50,stableOriginalSeats:48});
 const firstDash=await g(1,'dashboard');const cached=await g(1,'dashboard',undefined,{tag:firstDash.tag});ok(cached,304);assert.equal(cached.bytes,0);const other=await g(2,'dashboard',undefined,{tag:firstDash.tag});ok(other);assert.equal(other.data.ticket.id,tickets[2].id);
 log('Private conditional refresh',{unchangedBody:cached.bytes,originalBody:firstDash.bytes});
 snap('live');
 time('2026-12-20T17:06:00Z');
 const expired=await dash(1);assert.equal(expired.group.length,0);assert.equal(expired.roundEndsAt,null);assert.equal(expired.nextAction.title,'Round finished.');
 const repaired=ok(await act('host','repair-plan',{size:5,rounds:3})).plan;assert.deepEqual(repaired.schedule[0],round1);
 const present=[...Array.from({length:46},(_,i)=>i),48,49],ids=present.map(i=>tickets[i].id);const repairMetrics=verifyGroups(repaired.schedule.slice(1),ids);
 for(let round=2;round<=4;round++){ok(await act('host','publish',{round,expectedRevision:repaired.revision,minutes:5}));for(const i of present){const d=await dash(i);assert.equal(d.round,round);assert.ok(d.group.some(x=>x.id===tickets[i].id));}clock+=360000;}
 log('Late repair and three remaining rounds',{...repairMetrics,present:48,historyPreserved:true});
 ok(await g(1,'interest',{target:tickets[6].id,on:true}));assert.ok(!(await dash(6)).matches.some(x=>x.id===tickets[1].id));ok(await g(6,'interest',{target:tickets[1].id,on:true}));assert.ok((await dash(1)).matches.some(x=>x.id===tickets[6].id));ok(await g(6,'profile',{consent:false}));assert.ok(!(await dash(1)).matches.some(x=>x.id===tickets[6].id));assert.equal((await dash(6)).recommendations.length,0);
 log('Mutual consent and withdrawal');
 const poll=ok(await act('host','poll-add',{question:'What should we do next?',options:['Small groups','Discussion','Games'],duration:60})).poll;
 ok(await g(46,'vote',{pollId:poll.id,option:0}),409);
 const start=performance.now(),votes=await Promise.all(present.map(i=>g(i,'vote',{pollId:poll.id,option:i%3})));const statuses={};votes.forEach(v=>statuses[v.status]=(statuses[v.status]||0)+1);let retried=0;
 for(let j=0;j<votes.length;j++)if(votes[j].status!==200){assert.equal(votes[j].status,409);ok(await g(present[j],'vote',{pollId:poll.id,option:present[j]%3}));retried++;}
 results.bursts.push({concurrent:48,statuses,retried,ms:Math.round(performance.now()-start)});assert.equal(retried,0);
 assert.equal('counts' in (await dash(1)).polls.find(p=>p.id===poll.id),false);
 const counts=ok(await act('host','host')).polls.find(p=>p.id===poll.id).counts;assert.equal(counts.reduce((a,b)=>a+b,0),48);clock+=61000;assert.deepEqual((await dash(1)).polls.find(p=>p.id===poll.id).counts,counts);ok(await g(1,'vote',{pollId:poll.id,option:2}),409);
 ok(await act('host','activity',{kind:'conversation',seconds:120}));assert.equal((await dash(1)).activity.kind,'conversation');assert.equal((await dash(46)).activity,null);clock+=121000;assert.equal((await dash(1)).activity,null);
 log('48-person poll, timed results and Phones Down',{counts,burst:results.bursts[0]});
 const old=tickets[12];const oldCookie=cookies[12];const oldAdmission=(await dash(12)).admission;const recovered=ok(await act('issuer','recover',{code:old.code})).pass;assert.notEqual(recovered.code,old.code);ok(await req('dashboard',undefined,oldCookie),401);ok(await act('scanner','scan-preview',{admission:oldAdmission}),404);const newClaim=await req('claim',{code:recovered.code,token:recovered.claim},null,{ip:'192.0.2.'+(++ip)});ok(newClaim);cookies[12]=newClaim.cookie;tickets[12]=recovered;assert.equal((await dash(12)).ticket.checkedIn,true);
 log('Lost-phone recovery retains attendance and retires old access');
 const cash=(reference,kind,amount,target='')=>act('owner','finance-entry',{reference,kind,amount,target,note:'Fictional verified entry',verified:true});
 ok(await cash('FICT-VENUE','expense',120000),201);ok(await cash('FICT-FOOD','expense',65000),201);ok(await cash('FICT-MISTAKE','expense',15000),201);ok(await cash('FICT-CORRECTION','reverse',0,'FICT-MISTAKE'),201);
 const refunds=await Promise.all([cash('FICT-REFUND-A','refund',4000,'FICT-2'),cash('FICT-REFUND-B','refund',4000,'FICT-2')]);assert.deepEqual(refunds.map(r=>r.status).sort(),[201,409]);
 const f=ok(await act('owner','signal')).finance;assert.deepEqual([f.receipts,f.refunds,f.expenses,f.recordedBalance],[315000,4000,185000,126000]);log('Manual finance reconciliation and refund concurrency',{receipts:3150,expenses:1850,refunds:40,balance:1260});
 time('2026-12-20T20:50:00Z');ok(await act('owner','rehearse-end',{on:true}));ok(await g(1,'passport-stamp',{consent:true}),403);ok(await act('owner','rehearse-end',{on:false}));ok(await act('owner','complete-event',{}),409);
 time('2026-12-20T21:01:00Z');const done=ok(await act('owner','workspace'));assert.equal(done.event.phase,'completed');assert.equal(done.director.action.code,'complete');ok(await act('scanner','scan',{admission:tickets[46].code,confirmed:true}),409);
 const stamp=await g(1,'passport-stamp',{consent:true});ok(stamp);cookies[1]+='; '+stamp.cookie;const passport=ok(await g(1,'passport'));assert.equal(passport.stamps.length,1);assert.equal(passport.stamps[0].verifiedDate,true);ok(await g(46,'passport-stamp',{consent:true}),403);
 log('Automatic completion and verified attendance stamp',{booked:done.booked,checkedIn:done.checkedIn,noShow:2});snap('completed');
 results.final={booked:done.booked,checkedIn:done.checkedIn,paid:45,complimentary:5,recordedBalance:1260};assert.equal(results.findings.length,0);results.completed=true;
 fs.writeFileSync(new URL('roster.json',folder),JSON.stringify(roster.map((p,i)=>({...p,number:i+1,checkedIn:present.includes(i),seat:after.slots.indexOf(tickets[i].id)+1})),null,2));
}catch(e){results.completed=false;results.error=String(e.stack||e);console.error(results.error);process.exitCode=1;}
finally{Date.now=original;db.close();times.sort((a,b)=>a-b);results.latency={p50:+(times[Math.floor(times.length*.5)]||0).toFixed(2),p95:+(times[Math.floor(times.length*.95)]||0).toFixed(2),max:+(times.at(-1)||0).toFixed(2)};fs.writeFileSync(new URL('report.json',folder),JSON.stringify(results,null,2));console.log('SUMMARY',JSON.stringify({completed:results.completed,steps:results.steps.length,requests:results.requests,findings:results.findings,bursts:results.bursts,final:results.final,latency:results.latency}));}
