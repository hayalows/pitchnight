import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
const {PGlite}=await import(process.env.PASS_PGLITE_MODULE||'@electric-sql/pglite');
import worker from '../edge.generated.mjs';
import path from 'node:path';
const rehearsal=process.env.PASS_REHEARSAL_DIR;if(!rehearsal)throw Error('Set PASS_REHEARSAL_DIR to the fictional rehearsal output directory');
const pg=new PGlite();await pg.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const source=new DatabaseSync(path.join(rehearsal,'live.sqlite'),{readOnly:true});
for(const [table,cols] of [['pass_events',['slug','version','state']],['pass_staff_config',['id','version','state']],['pass_staff_sessions',['id','account_id','expires_at']]]){
 for(const row of source.prepare('SELECT * FROM '+table).all())await pg.query('INSERT INTO '+table+'('+cols.join(',')+') VALUES('+cols.map((_,i)=>'$'+(i+1)).join(',')+')',cols.map(c=>row[c]));
}
source.close();
const sess=JSON.parse(fs.readFileSync(path.join(rehearsal,'live-sessions.json'),'utf8'));
const real=Date.now;Date.now=()=>sess.clock;
let beforeWrite=null;
const store={prepare(sql){return{bind(...args){let n=0;const statement=sql.replace(/\?/g,()=>'$'+(++n));assert.equal(n,args.length);const query=async()=>{if(beforeWrite&&sql.startsWith('UPDATE pass_events SET state=')&&sql.includes('sessionHash')){const hook=beforeWrite;beforeWrite=null;await hook()}return pg.query(statement,args.map(x=>x===null?null:String(x)))};return{first:async()=>{const r=await query();return r.rows[0]??null},run:async()=>({meta:{changes:(await query()).affectedRows}})}}}}};
const env={PASS_DB:store,PASS_SECRET:'fictional-local-rehearsal-only-32-bytes',PASS_ADMIN_KEY:'fictional-admin',PASS_LOCAL:'0'};
async function req(a,b,cookie,staff=false){const r=await worker.fetch(new Request('http://localhost/api/pass/'+sess.slug+'/'+a,{method:b===undefined?'GET':'POST',headers:{Origin:'http://localhost','Content-Type':'application/json',Cookie:cookie,...(staff?{'X-OffScript-Staff':'1'}:{})},body:b===undefined?undefined:JSON.stringify(b)}),env);return {status:r.status,data:await r.json()};}
const host=(a,b)=>req(a,b,sess.staff.host,true);
const ok=(r,n=200)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r.data};
const present=[...Array.from({length:46},(_,i)=>i),48,49];
try{
 const newTickets=[];
 for(let j=0;j<5;j++)newTickets.push(...ok(await req('issue',{reference:'PG-FICT-'+j,amount:0,verified:true,guests:Array.from({length:10},(_,i)=>({name:'Fictional PG guest '+j+'-'+i,phone:'+12025550100'}))},sess.staff.owner,true),201).passes);
 const claimResults=await Promise.all(newTickets.map(t=>req('claim',{code:t.code,token:t.claim},'')));claimResults.forEach(r=>ok(r));
 const stored=JSON.parse((await pg.query('SELECT state FROM pass_events WHERE slug=$1',[sess.slug])).rows[0].state);
 assert.equal(stored.tickets.filter(t=>newTickets.some(n=>n.id===t.id)&&t.sessionHash&&t.claimHash===null).length,50);
 assert.equal(stored.audit.filter(a=>a.action==='claim'&&newTickets.some(n=>n.id===a.detail)).length,50);
 ok(await req('claim',{code:newTickets[0].code,token:newTickets[0].claim},''),401);
 const extra=ok(await req('issue',{reference:'PG-RACE',amount:0,verified:true,guests:[{name:'Fictional race guest',phone:'+12025550100'}]},sess.staff.owner,true),201).passes[0];
 const duplicate=await Promise.all([req('claim',{code:extra.code,token:extra.claim},''),req('claim',{code:extra.code,token:extra.claim},'')]);assert.deepEqual(duplicate.map(r=>r.status).sort(),[200,401]);
 console.log('PASS PostgreSQL 50/50 shared network atomic claims, audit entries and one-time replay race');
 const p=ok(await host('poll-add',{question:'PostgreSQL rehearsal',options:['A','B','C'],duration:60})).poll;
 const start=performance.now();const r=await Promise.all(present.map(i=>req('vote',{pollId:p.id,option:i%3},sess.cookies[i])));r.forEach(x=>ok(x));assert.ok(r.every(x=>!('counts' in x.data.poll)));
 const counts=ok(await host('host')).polls.find(x=>x.id===p.id).counts;assert.equal(counts.reduce((a,b)=>a+b,0),48);console.log('PASS PostgreSQL engine: 48/48 atomic votes, counts '+JSON.stringify(counts)+' elapsed '+Math.round(performance.now()-start)+'ms');
 const second=ok(await host('poll-add',{question:'Second concurrent poll',options:['X','Y'],duration:60})).poll;
 ok(await req('vote',{pollId:p.id,option:2},sess.cookies[1]));ok(await req('vote',{pollId:second.id,option:0},sess.cookies[1]));let h=ok(await host('host'));assert.equal(h.polls.find(x=>x.id===p.id).counts.reduce((a,b)=>a+b,0),48);assert.deepEqual(h.poll.counts,[1,0]);
 ok(await host('poll-close',{pollId:p.id}));ok(await req('vote',{pollId:p.id,option:0},sess.cookies[2]),409);ok(await req('vote',{pollId:second.id,option:0},sess.cookies[46]),409);
 const revoke=await req('revoke',{code:sess.codes[2]},sess.staff.owner,true);ok(revoke);ok(await req('vote',{pollId:second.id,option:0},sess.cookies[2]),401);
 const raced=ok(await host('poll-add',{question:'Race with close',options:['A','B'],duration:60})).poll;
 beforeWrite=async()=>{ok(await host('poll-close',{pollId:raced.id}))};
 ok(await req('vote',{pollId:raced.id,option:0},sess.cookies[1]),409);
 assert.deepEqual(ok(await host('host')).polls.find(x=>x.id===raced.id).counts,[0,0]);
 console.log('PASS PostgreSQL forced stale vote vs closure');
 console.log('PASS PostgreSQL: legacy mirror, independent polls, closed poll, no-show and revoked session');
 // Legacy state has only the current poll, no polls array.
 let row=(await pg.query('SELECT state FROM pass_events WHERE slug=$1',[sess.slug])).rows[0];let state=JSON.parse(row.state);state.poll=state.polls.find(p=>p.id===second.id);delete state.polls;await pg.query('UPDATE pass_events SET state=$1,version=version+1 WHERE slug=$2',[JSON.stringify(state),sess.slug]);
 ok(await req('vote',{pollId:second.id,option:1},sess.cookies[3]));assert.deepEqual(ok(await host('host')).poll.counts,[1,1]);console.log('PASS PostgreSQL legacy single poll compatibility');
}finally{Date.now=real;await pg.close()}
