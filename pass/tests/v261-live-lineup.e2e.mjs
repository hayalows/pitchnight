import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import worker from '../edge.generated.mjs';
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const PASS_DB={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
const env={PASS_DB,PASS_LOCAL:'1',PASS_SECRET:'fictional-lineup-test-only-not-production'};
const cookie='a'.repeat(48),slug='qa-clock',day='2027-01-20',at=when=>Date.parse(day+'T'+when+'Z');
const state={title:'Fictional event',edition:'TEST',eventDate:day,opensAt:at('17:00:00'),endsAt:at('23:00:00'),tickets:[{id:'fictional',name:'QA Guest',code:'1234-5678',checkedIn:at('17:10:00'),revoked:false,generation:1,sessionHash:createHash('sha256').update(cookie).digest('hex'),sessionExpires:at('23:00:00')}],payments:[],signals:[],blocks:[],round:0,lineup:[{at:'17:00',title:'Doors'},{at:'18:15',title:'Welcome'},{at:'19:00',title:'Food'}]};
db.prepare('INSERT INTO pass_events(slug,version,state)VALUES(?,?,?)').run(slug,1,JSON.stringify(state));
async function dash(tag,auth=true){
 return worker.fetch(new Request('http://localhost/api/pass/'+slug+'/dashboard',{headers:{...(auth?{Cookie:'os_pass_qa_clock='+cookie}:{}),...(tag?{'If-None-Match':tag}:{})}}),env);
}
const native=Date.now;
try{
 Date.now=()=>at('18:14:30');
 const before=await dash();assert.equal(before.status,200);
 const tag=before.headers.get('etag');assert(tag);
 assert.equal((await before.json()).event.nowIndex,null,'automatic mode remains automatic');
 assert.equal((await dash(tag,false)).status,401,'cached validator does not bypass authentication');
 Date.now=()=>at('18:14:59');assert.equal((await dash(tag)).status,304,'no change before transition');
 Date.now=()=>at('18:15:00');const flip=await dash(tag);assert.equal(flip.status,200,'clock transition refreshes uncached guest data');
 const nextTag=flip.headers.get('etag');assert.notEqual(nextTag,tag);
 assert.equal((await flip.json()).serverTime,at('18:15:00'));
 Date.now=()=>at('18:19:00');assert.equal((await dash(nextTag)).status,304,'do not refresh every minute');
 assert.equal(db.prepare('SELECT version FROM pass_events WHERE slug=?').get(slug).version,1,'no write during automatic transition');
 db.prepare('UPDATE pass_events SET state=?,version=2 WHERE slug=?').run(JSON.stringify({...state,lineupNow:0}),slug);
 const pinned=await dash();assert.equal((await pinned.json()).event.nowIndex,0);
 Date.now=()=>at('19:05:00');assert.equal((await dash(pinned.headers.get('etag'))).status,304,'scheduled change does not override the host');
 console.log('PASS automatic lineup transition, stable quiet interval, authentication, no DB write, and manual host override');
}finally{Date.now=native}
