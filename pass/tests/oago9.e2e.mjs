import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import w from '../edge.generated.mjs';
import {planOago9} from '../oago-adapter.mjs';
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
const env={PASS_DB:store,PASS_LOCAL:'1',PASS_SECRET:'fictional-oago-test-secret-for-local-only',PASS_ADMIN_KEY:'test-admin',PASS_HOST_KEY:'test-host',PASS_SCANNER_KEY:'test-scanner',PASS_ISSUER_KEY:'test-issuer'};
const origin='http://localhost:8794',slug='oago-test';
const tickets=Array.from({length:8},(_,i)=>({id:'g'+i,code:'CODE-'+i,name:'Fictional '+i,reference:'TEST',type:'complimentary',revoked:i===7,checkedIn:Date.now(),consent:i!==6,interests:['music'],helpConsent:true,helpNeed:i%2?'':'graphic design',helpOffer:i%2?'graphic design':'',generation:1}));
const base={title:'Disposable OAGO rehearsal',edition:'test',venue:'',programme:'',tickets,payments:[],blocks:[['g0','g1']],signals:[],plan:null,round:0,groupDefaults:{size:3,rounds:2,minutes:5},poll:null,audit:[]};
db.prepare('INSERT INTO pass_events(slug,version,state) VALUES(?,?,?)').run(slug,17,JSON.stringify(base));
async function req(action,body,key='test-host'){let r=await w.fetch(new Request(origin+'/api/pass/'+slug+'/'+action,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)}),env);return {status:r.status,data:await r.json()}}
const plan={mode:'checked-in',size:3,rounds:2,engine:'oago9'};
assert.equal((await req('plan',plan,null)).status,403);
const r=await req('plan',plan);assert.equal(r.status,200,JSON.stringify(r));const x=r.data.plan;assert.equal(x.engine,'oago9');assert.equal(x.metrics.violations,0);assert(x.metrics.skillOpportunities>0);
for(const round of x.schedule){assert.deepEqual(round.flat().sort(),['g0','g1','g2','g3','g4','g5','g6']);assert(!round.some(g=>g.includes('g0')&&g.includes('g1')))}
assert(!JSON.stringify(x).includes('graphic design'));
assert.equal((await req('publish',{round:1,expectedRevision:x.revision-1})).status,409);
assert.equal((await req('publish',{round:1,expectedRevision:x.revision})).status,200);
const repair=await req('repair-plan',{size:3,rounds:1,engine:'oago9'});assert.equal(repair.status,200,JSON.stringify(repair));assert.deepEqual(repair.data.plan.schedule[0],x.schedule[0]);assert.equal(repair.data.plan.engine,'oago9');
const roster=tickets.filter(t=>!t.revoked).map(t=>({...t,optIn:t.consent}));
const first=planOago9(roster,base.blocks,3,2), second=planOago9(roster.map(t=>t.id==='g6'?{...t,interests:['accounting'],helpNeed:'music production',helpOffer:'graphic design'}:t),base.blocks,3,2);assert.deepEqual(first,second);
const impossible=planOago9(roster,roster.flatMap((a,i)=>roster.slice(i+1).map(b=>[a.id,b.id])),3,2);assert.equal(impossible.ok,false);assert.equal(impossible.schedule,undefined);
const guest=await w.fetch(new Request(origin+'/pass/'),{});const host=await w.fetch(new Request(origin+'/pass/team/classic/'),{});const client=await w.fetch(new Request(origin+'/pass/client.mjs'),{});assert.equal(guest.status,200);assert.equal(host.status,200);assert.equal(client.status,200);
const h=await guest.text(),t=await host.text(),c=await client.text();assert(h.includes('id="help-consent"')&&h.includes('id="help-need"')&&h.includes('id="help-offer"'));assert(t.includes('id="group-engine"'));assert(c.includes("engine:$('group-engine').value"));assert(!c.includes('OAGO_REVISION'));assert.equal((await w.fetch(new Request(origin+'/pass/oago-runtime.generated.mjs'),{})).status,404);
const night=await (await w.fetch(new Request(origin+'/pass/nx-guest.mjs'),{})).text(),nightTeam=await (await w.fetch(new Request(origin+'/pass/nx-team.mjs'),{})).text();assert(night.includes('helpNeed')&&night.includes('helpOffer')&&night.includes('playConsent'));assert(nightTeam.includes("engine:engine()"));assert(!night.includes('OAGO_REVISION')&&!nightTeam.includes('OAGO_REVISION'));assert((await (await w.fetch(new Request(origin+'/pass/'),{})).text()).includes('px-ticket'));assert((await (await w.fetch(new Request(origin+'/pass/team/'),{})).text()).includes('nx-'));
console.log('PASS OAGO9 auth, private help data, membership, exclusion, stale revision, publish, repair, consent non-interference, infeasible fail-closed, UI assets and no public runtime'); db.close();
