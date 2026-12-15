// Regression tests for two event-day fixes found in synthetic events (Night UI release):
// 1. A guest changing or withdrawing preferences during a live round no longer pauses that round.
// 2. A published seating layout can grow by whole rows of the same width, so walk-ins get seats
//    while every seated guest keeps their seat.
import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {DatabaseSync} from 'node:sqlite';import worker from '../edge.generated.mjs';
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
const env={PASS_DB:store,PASS_LOCAL:'1',PASS_SECRET:'fictional-night-secret-for-test-only',PASS_HOST_KEY:'host',PASS_ADMIN_KEY:'admin'};
const origin='http://localhost:8794',slug='night-fixes',now=Date.now(),cookie='b'.repeat(48),hash=createHash('sha256').update(cookie).digest('hex');
const people=Array.from({length:12},(_,i)=>({id:'n'+i,name:'Night '+i,code:'NGT'+String(i).padStart(5,'0'),reference:'r'+i,checkedIn:now,revoked:false,consent:true,interests:i%2?['music','food']:['finance'],goal:'meet',participation:'conversation',sessionHash:i===0?hash:null,sessionExpires:now+3600000,generation:1,helpConsent:i===0,helpNeed:i===0?'accounting':'',helpOffer:''}));
db.prepare('INSERT INTO pass_events(slug,version,state) VALUES(?,?,?)').run(slug,1,JSON.stringify({title:'Night fixes',edition:'t',venue:'',programme:'',tickets:people,payments:[],blocks:[],signals:[],plan:null,round:0,poll:null,audit:[]}));
const req=async(action,body,key='admin',guest=false)=>{const r=await worker.fetch(new Request(origin+'/api/pass/'+slug+'/'+action,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{}),...(guest?{Cookie:'os_pass_night_fixes='+cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);return {status:r.status,data:await r.json()}};
const ok=(r,status=200)=>{assert.equal(r.status,status,JSON.stringify(r));return r.data};
// 1. Live round survives preference edits
const plan=ok(await req('plan',{mode:'checked-in',size:4,rounds:3,engine:'oago9'})).plan;
ok(await req('publish',{round:1,expectedRevision:plan.revision,minutes:10}));
ok(await req('profile',{consent:true,interests:['finance','music'],goal:'meet',participation:'conversation',helpConsent:true,helpNeed:'accounting',helpOffer:''},null,true));
let h=ok(await req('host'));assert.equal(h.paused,false);assert.equal(h.plan.schedule.length,3,'adding an interest keeps unplayed rounds');
ok(await req('profile',{consent:false},null,true));
h=ok(await req('host'));assert.equal(h.paused,false,'withdrawal must not pause the live round');assert(h.roundEndsAt>now);assert.equal(h.plan.schedule.length,1,'withdrawal clears unplayed rounds');
const g=ok(await req('dashboard',undefined,null,true));assert.equal(g.round,1);assert(g.group.length>0,'guest still sees their table');
const repaired=ok(await req('repair-plan',{size:4,rounds:2,engine:'oago9'})).plan;assert.equal(repaired.schedule.length,3);
// 2. Published seating grows by rows
const seat=ok(await req('seat-plan',{rows:3,perRow:4})).seating;ok(await req('seat-publish',{expectedRevision:seat.revision}));
const issued=ok(await req('issue',{reference:'DOOR-1',amount:50,verified:true,guests:[{name:'Walk In One',phone:'+233244000001'},{name:'Walk In Two',phone:'+233244000002'}]}),201);
let s=ok(await req('seating')).seating;assert.equal(s.waiting,2);
assert.equal((await req('seat-plan',{rows:3,perRow:5})).status,409,'width stays locked');
assert.equal((await req('seat-plan',{rows:2,perRow:4})).status,409,'rows cannot shrink');
const grown=ok(await req('seat-plan',{rows:4,perRow:4})).seating;assert.equal(grown.waiting,0);assert.equal(grown.published,true);
for(let i=0;i<s.slots.length;i++)if(s.slots[i])assert.equal(grown.slots[i],s.slots[i],'seated guests keep their seats');
console.log('PASS live round survives preference edits and withdrawal; published seating grows by rows without moving anyone');
