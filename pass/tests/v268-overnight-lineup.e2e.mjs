import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import worker from '../edge.generated.mjs';

const db=new DatabaseSync(':memory:'), origin='http://localhost';
db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const PASS_DB={prepare(sql){return {bind(...args){return {
 first:async()=>db.prepare(sql).get(...args)??null,
 run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})
}}}}};
const env={PASS_DB,PASS_LOCAL:'1',PASS_SECRET:'fictional-overnight-lineup-test-only',PASS_ADMIN_KEY:'synthetic-admin',PASS_HOST_KEY:'synthetic-host'};
const token='a'.repeat(48), day='2027-01-20', next='2027-01-21';
const timestamp=(date,hm)=>Date.parse(date+'T'+hm+':00Z');
let clock=timestamp(day,'17:00');
const go=(date,hm)=>{clock=timestamp(date,hm)};
const dayEvent={title:'Day QA',edition:'SYNTHETIC',eventDate:day,opensAt:day+'T18:00',endsAt:day+'T23:59',
 lineup:[{at:'19:00',title:'Talk'},{at:'18:00',title:'Doors'},{at:'20:00',title:'Break'}]};
const evening={...dayEvent,title:'Overnight QA',endsAt:next+'T01:30',
 lineup:[{at:'00:10',title:'Late conversations'},{at:'23:55',title:'Count down'},{at:'17:45',title:'Host prep'},{at:'18:00',title:'Doors'},{at:'01:15',title:'Last table'}]};
const overnight='qa-overnight', sameDay='qa-day';
const headers=(slug,key,tag)=>({
 'Origin':origin,'Content-Type':'application/json',
 ...(key?{Authorization:'Bearer synthetic-'+key}:{Cookie:'os_pass_'+slug.replaceAll('-','_')+'='+token}),
 ...(tag?{'If-None-Match':tag}:{})
});
const req=(slug,action,{key,body,tag}={})=>worker.fetch(new Request(origin+'/api/pass/'+slug+'/'+action,{
 method:body===undefined?'GET':'POST',headers:headers(slug,key,tag),body:body===undefined?undefined:JSON.stringify(body)}),env);
const json=async (r,status=200)=>{assert.equal(r.status,status);return r.json()};
const row=slug=>db.prepare('SELECT version,state FROM pass_events WHERE slug=?').get(slug);
async function seed(slug,event){
 const body=await json(await req(slug,'create',{key:'admin',body:event}),201);
 const s=JSON.parse(row(slug).state);
 s.tickets=[{id:'synthetic-'+slug,name:'Fictional Guest',code:'1234-5678',checkedIn:null,revoked:false,generation:1,
   sessionHash:createHash('sha256').update(token).digest('hex'),sessionExpires:timestamp(next,'04:00')}];
 db.prepare('UPDATE pass_events SET state=? WHERE slug=?').run(JSON.stringify(s),slug);
 return body.event;
}
const items=({lineup,lineupState})=>lineupState.order.map(i=>lineup[i].title);
const active=({lineup,lineupState})=>[lineup[lineupState.currentIndex]?.title??null,lineup[lineupState.nextIndex]?.title??null];
const guest=slug=>req(slug,'dashboard');
const team=async slug=>(await json(await req(slug,'workspace',{key:'host'}))).event;
async function compare(slug,expected,phase){
 const staff=await team(slug), visitor=(await json(await guest(slug))).event;
 assert.deepEqual(staff.lineupState,visitor.lineupState);
 assert.deepEqual(active(staff),expected);
 assert.equal(staff.phase,phase);
}
const native=Date.now;
try{
 Date.now=()=>clock;
 const created=await seed(overnight,evening);await seed(sameDay,dayEvent);
 assert.deepEqual(created.lineup.map(x=>x.at),['00:10','01:15','17:45','18:00','23:55'],'do not rewrite old stored lineup index order');
 assert.deepEqual(items(created),['Host prep','Doors','Count down','Late conversations','Last table'],'only presentation follows absolute chronological order');
 await compare(overnight,[null,'Host prep'],'upcoming');
 go(day,'17:48');await compare(overnight,['Host prep','Doors'],'upcoming');
 go(day,'18:00');await compare(overnight,['Doors','Count down'],'open');
 await compare(sameDay,['Doors','Talk'],'open');
 go(day,'19:30');await compare(sameDay,['Talk','Break'],'open');
 go(day,'23:55');await compare(overnight,['Count down','Late conversations'],'open');
 const beforeMidnight=(await guest(overnight)).headers.get('etag'), baseline=row(overnight);
 go(next,'00:00');await compare(overnight,['Count down','Late conversations'],'open');
 assert.equal((await req(overnight,'dashboard',{tag:beforeMidnight})).status,304,'midnight by itself does not reset or refresh');
 go(next,'00:09');assert.equal((await req(overnight,'dashboard',{tag:beforeMidnight})).status,304);
 go(next,'00:10');const transition=await req(overnight,'dashboard',{tag:beforeMidnight});
 assert.deepEqual(active((await json(transition)).event),['Late conversations','Last table']);
 assert.notEqual(transition.headers.get('etag'),beforeMidnight);
 assert.deepEqual(row(overnight),baseline,'automatic stage changes never touch the database');
 // The Team's displayed chronological next is index 0, not the raw successor of index 4.
 go(day,'23:59');
 const state=await team(overnight);assert.equal(state.lineupState.currentIndex,4);assert.equal(state.lineupState.nextIndex,0);
 const pin=await json(await req(overnight,'now',{key:'host',body:{index:state.lineupState.nextIndex}}));
 assert.equal(pin.event.nowIndex,0,'staff still sends persisted index');
 const manualETag=(await guest(overnight)).headers.get('etag');
 go(next,'01:19');await compare(overnight,['Late conversations','Last table'],'open');
 assert.equal((await req(overnight,'dashboard',{tag:manualETag})).status,304,'the schedule does not override the host');
 const resume=await json(await req(overnight,'now',{key:'host',body:{index:null}}));
 assert.equal(resume.event.nowIndex,null);assert.deepEqual(active(resume.event),['Last table',null]);
 go(next,'01:30');await compare(overnight,[null,null],'completed');
 console.log('PASS chronological Team/guest lineup, legacy index and host override, pre-doors and same-day, quiet midnight and transition 304/200, scheduled end, no read writes');
}finally{Date.now=native;db.close()}
