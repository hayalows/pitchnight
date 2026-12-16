import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import worker from '../edge.generated.mjs';
const schema=fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
const at=s=>Date.parse(s+'Z');
let clock=at('2027-01-19T17:59:59');Date.now=()=>clock;
async function database(local){
 if(local){const db=new DatabaseSync(':memory:');db.exec(schema);return {close:()=>db.close(),store:{prepare(sql){return{bind(...args){return{first:async()=>db.prepare(sql).get(...args)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}}}}}}
 const pg=new PGlite({extensions:{pgcrypto}});await pg.exec('CREATE EXTENSION IF NOT EXISTS pgcrypto;');await pg.exec(schema);
 return {close:()=>pg.close(),store:{prepare(sql){return{bind(...args){let i=0;const q=sql.replace(/\?/g,()=>'$'+(++i)),run=()=>pg.query(q,args.map(v=>v===null?null:String(v)));return{first:async()=>(await run()).rows[0]??null,run:async()=>({meta:{changes:(await run()).affectedRows}})}}}}}}
}
for(const local of [true,false]){
 const {store,close}=await database(local),origin=local?'http://localhost:8799':'https://offscriptgh.com';
 const env={PASS_LOCAL:local?'1':'0',PASS_DB:store,PASS_SECRET:'fictional-event-picker-test-secret-ONLY',PASS_ADMIN_KEY:'fictional-owner-key'};
 const req=async(path,{body,cookie='',n=200,admin=false}={})=>{
  const r=await worker.fetch(new Request(origin+'/api/pass/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,...(admin?{Authorization:'Bearer '+env.PASS_ADMIN_KEY}:{'X-OffScript-Staff':'1'})},body:body===undefined?undefined:JSON.stringify(body)}),env,{});
  const data=await r.json();assert.equal(r.status,n,JSON.stringify(data));return {data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
 };
 try{
  clock=at('2027-01-19T17:59:59');
  await req('staff-auth/events',{n:401});
  const {cookie}=await req('staff-auth/bootstrap',{body:{username:'picker-owner',name:'Fictional Owner',email:'owner@example.invalid',password:'Fictional owner password',key:env.PASS_ADMIN_KEY}});
  const fixtures=[
   ['overnight','2027-01-19T18:00','2027-01-20T01:30'],
   ['same-day','2027-01-20T19:00','2027-01-20T23:00'],
   ['past','2027-01-02T18:00','2027-01-02T22:00'],
   ['pilot','2027-01-02T18:00','2027-01-02T22:00',{pilotBaseline:{}}],
   ['rehearsal','2027-01-20T18:00','2027-01-20T22:00',{rehearsalEnd:true}],
  ];
  for(const [slug,opens,ends,extra] of fixtures){
   const state={title:'Fictional '+slug,edition:'QA',venue:'Example Hall',eventDate:opens.slice(0,10),opensAt:at(opens),endsAt:at(ends),tickets:[],payments:[],plan:null,round:0,audit:[],...extra};
   await store.prepare('INSERT INTO pass_events(slug,version,state) VALUES(?,?,?)').bind(slug,0,JSON.stringify(state)).run();
  }
  const snapshots=()=>Promise.all(fixtures.map(([slug])=>store.prepare('SELECT version,state FROM pass_events WHERE slug=?').bind(slug).first()));
  const before=await snapshots();
  for(const [time,overnight,day] of [
   ['2027-01-19T17:59:59','upcoming','upcoming'],['2027-01-19T18:00:00','open','upcoming'],
   ['2027-01-20T00:35:00','open','upcoming'],['2027-01-20T01:30:00','completed','upcoming'],
   ['2027-01-20T19:00:00','completed','open'],
  ]){
   clock=at(time);
   const {data}=await req('staff-auth/events',{cookie}),list=Object.fromEntries(data.events.map(e=>[e.slug,e]));
   assert.equal(data.serverTime,clock);assert.equal(list.overnight.phase,overnight);assert.equal(list['same-day'].phase,day);
   assert.equal(list.past.phase,'completed');assert.equal(list.pilot.phase,'open');assert.equal(list.pilot.pilotMode,true);
   if(clock<at('2027-01-20T22:00'))assert.equal(list.rehearsal.phase,'rehearsal');
   assert.equal(list.overnight.opensAt,at('2027-01-19T18:00'));assert.equal(list.overnight.endsAt,at('2027-01-20T01:30'));
   for(const e of data.events)assert.deepEqual(Object.keys(e).sort(),['completedAt','edition','endsAt','eventDate','opensAt','phase','pilot','pilotMode','slug','title','venue']);
   assert.equal((await req('overnight/workspace',{cookie})).data.event.phase,overnight);
  }
  assert.deepEqual(await snapshots(),before);
  console.log('PASS '+(local?'SQLite':'PostgreSQL')+': exact phases, same-day and overnight boundaries, rehearsal/pilot, session gate and no database changes');
 }finally{await close()}
}
