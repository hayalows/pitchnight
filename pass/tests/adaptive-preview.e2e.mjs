// End-to-end actual Worker with disposable SQLite; no network or real data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createPassWorker} from '../worker.mjs';
const worker=process.argv.includes('--bundle')?(await import('../edge.generated.mjs')).default:createPassWorker({});
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const store={prepare(sql){return{bind(...args){return{first:async()=>db.prepare(sql).get(...args)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}}}};
const env={PASS_DB:store,PASS_SECRET:'fictional-adapt-secret-at-least-32',PASS_LOCAL:'1',PASS_HOST_KEY:'test-host',PASS_ADMIN_KEY:'test-admin',PASS_SCANNER_KEY:'test-scanner',PASS_ISSUER_KEY:'test-issuer'};
const origin='http://localhost:8794',slug='adapt-test';
const ids=['a','b','c','d','e','f'];
const tickets=ids.map(id=>({id,code:'CODE-'+id,name:'Fictional '+id,phone:'',reference:'TEST',type:'complimentary',revoked:id==='d',checkedIn:Date.now(),consent:id!=='f',interests:['film'],generation:1}));
const base={title:'Disposable Adapt rehearsal',edition:'test',venue:'',programme:'',tickets,payments:[],blocks:[['a','e']],signals:[],plan:{mode:'checked-in',revision:4,schedule:[[['a','b'],['c','d']],[['a','c',null],['b','d',null]]]},publishedHistory:[[['a','b'],['c','d']]],round:1,roundEndsAt:Date.now()+60000,groupDefaults:{size:3,rounds:2,minutes:5},poll:null,audit:[]};
db.prepare('INSERT INTO pass_events(slug,version,state) VALUES(?,?,?)').run(slug,17,JSON.stringify(base));
const before=()=>db.prepare('SELECT version,state FROM pass_events WHERE slug=?').get(slug);
async function req(key,method='GET'){const headers={Origin:origin,'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})};const r=await worker.fetch(new Request(origin+'/api/pass/'+slug+'/adaptive-preview',{method,headers,...(method==='POST'?{body:'{}'}:{})}),env);return {status:r.status,body:await r.json(),cache:r.headers.get('Cache-Control')}}
try{
 const initial=before();
 for(const key of [null,'test-scanner','test-issuer'])assert.equal((await req(key)).status,403);
 assert.equal((await req('test-host','POST')).status,404);
 const r=await req('test-host');assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.cache,'no-store');
 const p=r.body;assert.equal(p.status,'review');assert.equal(p.revision,17);assert.equal(p.rounds.length,1);assert.equal(p.rounds[0].round,2);
 assert.deepEqual(p.rounds[0].groups.flat().sort(),['a','b','c','e','f']);
 assert(!p.rounds[0].groups.some(g=>g.includes('a')&&g.includes('e')));
 assert(!JSON.stringify(p).includes('film'));assert(!JSON.stringify(p).includes('Fictional'));assert(!('opportunities' in p.rounds[0]));assert.deepEqual(before(),initial);
 const fresh=structuredClone(base);fresh.blocks=[];fresh.tickets=fresh.tickets.filter(t=>t.id!=='f');db.prepare('UPDATE pass_events SET version=?,state=? WHERE slug=?').run(18,JSON.stringify(fresh),slug);
 const newer=await req('test-host');assert.equal(newer.status,200);assert.equal(newer.body.status,'review');assert.equal(newer.body.revision,18);assert.deepEqual(newer.body.rounds[0].groups.flat().sort(),['a','b','c','e']);
 const noPlan={...base,plan:null};db.prepare('UPDATE pass_events SET version=?,state=? WHERE slug=?').run(19,JSON.stringify(noPlan),slug);
 const hold=await req('test-host');assert.equal(hold.status,200);assert.equal(hold.body.status,'hold');assert.equal(hold.body.revision,19);assert(!hold.body.rounds);
 console.log('PASS host-only read-only preview, unpublished rounds, vacant groups, arrivals, blocks, revision, privacy, hold and no write');
}finally{db.close()}
