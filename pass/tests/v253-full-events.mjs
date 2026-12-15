// Reproducible full lifecycle stress on real generated Worker and in-memory SQL.
// All names and payments fictional. No external network. Use --candidate / --baseline path.
import assert from 'node:assert/strict';import fs from 'node:fs';import {DatabaseSync} from 'node:sqlite';import {pathToFileURL} from 'node:url';import path from 'node:path';
const file=process.argv[2]||'pass/edge.generated.mjs',out=process.argv[3]||'events.json',count=Number(process.argv[4]||30);
const worker=(await import(pathToFileURL(path.resolve(file)).href)).default;
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync('pass/schema.sql','utf8'));
const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
const env={PASS_DB:store,PASS_LOCAL:'1',PASS_SECRET:'fictional-full-lifecycle-secret-32-bytes',PASS_ADMIN_KEY:'fictional-admin',PASS_ISSUER_KEY:'fictional-issuer',PASS_HOST_KEY:'fictional-host',PASS_SCANNER_KEY:'fictional-scanner'};
const origin='http://localhost:8794';let clock=Date.parse('2027-01-02T10:00:00Z');Date.now=()=>clock;
let calls=0,checks=0;const results=[],failures=[],timings=[];let seed=253;
const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const check=(b,m)=>{checks++;assert(b,m)};
async function request(slug,action,body,{role,cookie,staff=false,expected=200}={}){
 const start=performance.now(),r=await worker.fetch(new Request(origin+'/api/pass/'+slug+'/'+action,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...(role?{Authorization:'Bearer fictional-'+role}:{}),...(cookie?{Cookie:cookie}:{}),...(staff?{'X-OffScript-Staff':'1'}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env,{});const raw=await r.text(),data=raw?JSON.parse(raw):null;calls++;check(Array.isArray(expected)?expected.includes(r.status):r.status===expected,slug+' '+action+' expected '+expected+' got '+r.status+' '+(data?.error||''));if(action==='plan'||action==='repair-plan'||action==='seat-plan')timings.push({action,ms:performance.now()-start});return {data,cookie:r.headers.get('set-cookie')?.split(';')[0],status:r.status}
}
const auth=(a,b,cookie,expected=200)=>request('staff-auth',a,b,{cookie,expected});
let owner=await auth('bootstrap',{name:'Fictional Lab Owner',username:'lab-owner',email:'owner@example.invalid',password:'Synthetic owner password 2027',key:'fictional-admin'});
let staffCookies={};
for(const role of ['issuer','scanner','host']){const inv=await auth('invite',{email:role+'@example.invalid',role},owner.cookie,201);const s=await auth('accept',{token:inv.data.token,name:'Fictional '+role,username:'lab-'+role,password:'Synthetic staff password 2027'});staffCookies[role]=s.cookie;await auth('accept',{token:inv.data.token,name:'Replay',username:'replay-'+role,password:'Synthetic staff password 2027'},null,403)}
const tags=['design','business','technology','music','finance','sports','food','books','photography','travel','movies','fashion'],skills=['graphic design','web development','accounting','public speaking','data analysis','digital marketing'];
const sizes=[2,3,5,8,12,17,24,31,40,48,60,72,90,120,150,200,7,13,21,32,50,80,100,6,11,27,45,65,110,180];
for(let i=0;i<count;i++){
 const slug='lab-'+String(i).padStart(3,'0'),n=sizes[i%sizes.length],start=performance.now(),startCalls=calls,startChecks=checks;
 const date=new Date(Date.UTC(2027,0,5+i)).toISOString().slice(0,10),open=Date.parse(date+'T18:00:00Z');clock=open-86400000;
 const seating=i%5!==2,groups=i%6!==3,questions=i%7!==4,lateN=n>5&&i%3===0?Math.min(4,n-2):0,noN=n>4?Math.max(1,Math.floor(n*.1)):0;
 owner=await auth('login',{username:'lab-owner',password:'Synthetic owner password 2027'});for(const role of ['issuer','scanner','host'])staffCookies[role]=(await auth('login',{username:'lab-'+role,password:'Synthetic staff password 2027'})).cookie;
 const staff=(a,b,role='admin',expected=200)=>request(slug,a,b,{cookie:role==='admin'?owner.cookie:staffCookies[role],staff:true,expected});
 const guest=(g,a,b,expected=200)=>request(slug,a,b,{cookie:g.cookie,expected});
 const roster=[];let published=0,registered=0,arrived=0,rounds=0,votes=0,unique=0,repeats=0;let stage='create';
 try{
  await staff('create',{title:'Synthetic edition '+i,edition:String(i+1),venue:'Fictional venue',eventDate:date,opensAt:date+'T18:00',endsAt:date+'T22:00',features:{seating,groups,questions,phones:true,bonus:true,label:i%4===0?'Scene':'Round',prompts:['What are you working on?']},lineup:[{at:'18:00',title:'Doors open',kind:'doors'},{at:'19:00',title:'Conversation',kind:'talk'}]},'admin',201);
  await staff('workspace',undefined,'scanner');await staff('records',undefined,'scanner',403);
  stage='booking';
  for(let j=0;j<n;j+=Math.min(6,n-j)){
   const k=Math.min(6,n-j),payload={reference:'PAY-'+i+'-'+j,amount:7000*k,verified:true,guests:Array.from({length:k},(_,z)=>({name:'Synthetic Guest '+i+' '+(j+z),phone:'+23324'+String(4000000+j+z)}))};
   const d=(await staff('issue',payload,'issuer',201)).data;registered+=d.passes.length;roster.push(...d.passes);
   if(j===0)await staff('issue',payload,'issuer',409);
  }
  stage='claim/preferences';
  for(let j=0;j<n;j++){
   const g=roster[j],cl=await request(slug,'claim',{code:g.code,token:g.claim});g.cookie=cl.cookie;g.consent=rnd()>.22;g.play=g.consent&&rnd()>.45;g.follow=g.consent&&rnd()>.4;
   const interest=[tags[j%tags.length],tags[(j+3)%tags.length]];
   await guest(g,'profile',g.consent?{consent:true,nickname:'Guest '+j,interests:interest,helpConsent:true,helpNeed:skills[j%6],helpOffer:skills[(j+1)%6],playConsent:g.play,followUpConsent:g.follow}:{consent:false});
   if(j===0){await request(slug,'claim',{code:g.code,token:g.claim},{expected:401});await guest(g,'profile',{consent:g.consent,interests:interest,playConsent:g.play,followUpConsent:g.follow});}
  }
  check((await staff('workspace')).data.booked===n,'registered count');await staff('scan-preview',{admission:roster[0].code},'scanner',409);
  stage='seating';
  if(seating){
   const w=n>195?5:Math.min(6,Math.max(2,n)),rows=Math.ceil(n/w);
   const seat=(await staff('seat-plan',{rows,perRow:w},'host')).data.seating;check(new Set(seat.slots.filter(Boolean)).size===n,'seat uniqueness');check(!(await guest(roster[0],'dashboard')).data.seat,'draft is private');
   await staff('seat-publish',{expectedRevision:seat.revision-1},'host',409);const p=(await staff('seat-publish',{expectedRevision:seat.revision},'host')).data.seating;published=p.assigned;
   check(!!(await guest(roster[0],'dashboard')).data.seat,'published seat visible BEFORE arrival');
  }else await staff('seat-plan',{rows:2,perRow:3},'host',409);
  stage='arrival';clock=open+60000;
  const early=roster.slice(0,n-noN-lateN),late=roster.slice(n-noN-lateN,n-noN);
  for(const g of early){const d=(await guest(g,'dashboard')).data;check(d.ticket.id===g.id,'guest identity');check(!JSON.stringify(d).includes('+233'),'no phone leak');await staff('scan',{admission:d.admission,confirmed:true},'scanner');arrived++}
  await staff('scan',{admission:early[0].code,confirmed:true},'scanner',409);
  if(noN)await guest(roster.at(-1),'interest',{target:early[0].id,on:true},[400,403,409]);
  stage='groups';
  if(groups&&early.length>=2){
   let size=Math.min(5,early.length),a=early[0],b=early[1];
   if(early.length>=4&&i%2===0)await guest(a,'block',{target:b.id});
   let first=await staff('plan',{mode:'checked-in',size,rounds:3,engine:'oago9'},'host',[200,409]);if(first.status===409){check(early.length>=4&&i%2===0,'unexpected infeasible draft');size=2;first=await staff('plan',{mode:'checked-in',size,rounds:3,engine:'oago9'},'host')}const plan=first.data.plan;
   check(plan.ok,'plan feasible');unique=plan.metrics.uniquePairs;repeats=plan.metrics.repeatPairs;
   for(const r of plan.schedule){check(r.flat().length===early.length&&new Set(r.flat()).size===early.length,'round partition');if(early.length>=4&&i%2===0)check(!r.some(g=>g.includes(a.id)&&g.includes(b.id)),'blocked pair')}
   await staff('publish',{round:1,expectedRevision:plan.revision-1,minutes:5},'host',409);await staff('publish',{round:1,expectedRevision:plan.revision,minutes:5},'host');rounds++;
   check((await guest(a,'dashboard')).data.group.some(g=>g.id===a.id),'own group visible');
   for(const g of late){await staff('scan',{admission:g.code,confirmed:true},'scanner');arrived++;check((await guest(g,'dashboard')).data.waitingForGroup,'late guest waits')}
   clock+=6*60000;
   let p=plan;if(late.length)p=(await staff('repair-plan',{size,rounds:2,engine:'oago9'},'host')).data.plan;
   check(p.schedule[0].flat().length===early.length,'published history preserved');
   await staff('publish',{round:2,expectedRevision:p.revision,minutes:5},'host');rounds++;
   check(p.schedule[1].flat().length===arrived,'late arrivals included');clock+=6*60000;
   await staff('publish',{round:3,expectedRevision:p.revision,minutes:5},'host');rounds++;clock+=6*60000;
  }else{if(!groups)await staff('plan',{mode:'checked-in',size:3,rounds:2,engine:'oago9'},'host',409);for(const g of late){await staff('scan',{admission:g.code,confirmed:true},'scanner');arrived++}}
  stage='poll/connection';const inside=roster.slice(0,arrived);
  if(questions){const p=(await staff('poll-add',{question:'Choose one',options:['A','B'],duration:300},'host')).data.poll;for(const g of inside.slice(0,Math.min(8,inside.length))){const v=(await guest(g,'vote',{pollId:p.id,option:0})).data.poll;check(!('counts'in v),'blind voting');votes++}if(noN)await guest(roster.at(-1),'vote',{pollId:p.id,option:1},409);await staff('poll-close',{pollId:p.id},'host')}
  const pair=inside.filter(g=>g.consent).slice(2,4);
  if(pair.length===2){await guest(pair[0],'interest',{target:pair[1].id,on:true});check(!(await guest(pair[0],'dashboard')).data.matches.some(x=>x.id===pair[1].id),'one-way not mutual');await guest(pair[1],'interest',{target:pair[0].id,on:true});check((await guest(pair[0],'dashboard')).data.matches.some(x=>x.id===pair[1].id),'mutual shown');await guest(pair[0],'profile',{consent:false});check(!(await guest(pair[1],'dashboard')).data.matches.some(x=>x.id===pair[0].id),'withdrawal removes match')}
  await staff('announce',{text:'New timing for tonight.'},'host');check((await guest(inside[0],'dashboard')).data.event.announcement.text==='New timing for tonight.','announcement');await staff('now',{index:1},'host');
  stage='completion';await guest(inside[0],'passport-stamp',{consent:true},403);clock=open+4*3600000+1000;
  const report=(await staff('report')).data;check(report.booked===n&&report.checkedIn===arrived&&report.noShows===n-arrived,'final counts');
  const stamp=await guest(inside[0],'passport-stamp',{consent:true});check(!!stamp.cookie,'stamp issued');if(noN)await guest(roster.at(-1),'passport-stamp',{consent:true},403);
  results.push({i,n,registered,arrived,published,rounds,votes,unique,repeats,checks:checks-startChecks,calls:calls-startCalls,ms:Math.round(performance.now()-start),ok:true});
 }catch(e){failures.push({i,n,stage,error:e.message});results.push({i,n,registered,arrived,published,rounds,votes,checks:checks-startChecks,calls:calls-startCalls,ok:false});}
 console.log(JSON.stringify(results.at(-1)),failures.at(-1)?.i===i?JSON.stringify(failures.at(-1)):'');
 fs.writeFileSync(out,JSON.stringify({count,calls,checks,results,failures,timings},null,2));
}
db.close();console.log('SUMMARY',JSON.stringify({count,calls,checks,completed:results.filter(x=>x.ok).length,guests:results.reduce((a,x)=>a+x.registered,0),arrived:results.reduce((a,x)=>a+x.arrived,0),failures}));if(failures.length)process.exitCode=1;
