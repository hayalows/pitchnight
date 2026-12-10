import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../edge.generated.mjs';
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
const env={PASS_DB:store,PASS_SECRET:'fictional-reliability-test-32-bytes-only',PASS_ADMIN_KEY:'fictional-admin',PASS_HOST_KEY:'fictional-host',PASS_LOCAL:'1'};
const origin='http://127.0.0.1:8794',slug='v11-burst';
async function req(action,body,{key,cookie,ip='192.0.2.1'}={}){const r=await worker.fetch(new Request(origin+'/api/pass/'+slug+'/'+action,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':ip,...(key?{Authorization:'Bearer '+key}:{}),...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)}),env);return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
const staff=(a,b)=>req(a,b,{key:env.PASS_ADMIN_KEY}),ok=(r,n=200)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r.data};
const tickets=[],cookies=[];
function summarize(rs){return rs.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{})}
try{
 ok(await staff('create',{title:'Fictional 200-person load rehearsal',edition:'TEST'}),201);
 for(let i=0;i<200;i+=10){tickets.push(...ok(await staff('issue',{reference:'FICT-'+i,amount:0,verified:true,guests:Array.from({length:10},(_,j)=>({name:'Fictional '+(i+j),phone:'+12025550100'}))}),201).passes)}
 for(let i=0;i<200;i+=50){const batch=tickets.slice(i,i+50),start=performance.now();const rs=await Promise.all(batch.map(t=>req('claim',{code:t.code,token:t.claim})));console.log('Shared network claim burst',i,JSON.stringify(summarize(rs)),Math.round(performance.now()-start)+'ms');for(let j=0;j<rs.length;j++){ok(rs[j]);cookies[i+j]=rs[j].cookie;}}
 const invalid=await Promise.all(Array.from({length:13},()=>req('claim',{code:tickets[0].code,token:'invalid'})));
 const limits=summarize(invalid);assert.equal(limits[429],2);assert.equal(limits[401],11);console.log('Per-pass rate limit preserved',JSON.stringify(limits));
 const profileStart=performance.now(),profiles=await Promise.all(cookies.slice(0,50).map((cookie,i)=>req('profile',{consent:i%5!==0,nickname:'Fictional '+i,interests:['finance','design'],goal:'meet',participation:'conversation'},{cookie})));
 console.log('Profile burst 50',JSON.stringify(summarize(profiles)),Math.round(performance.now()-profileStart)+'ms');
 for(const r of profiles)ok(r);
 for(const t of tickets)ok(await staff('scan',{admission:t.code,confirmed:true}));
 for(const n of [50,100,200]){
  const p=ok(await staff('poll-add',{question:'Fictional '+n,options:['A','B'],duration:300})).poll,start=performance.now();
  const rs=await Promise.all(cookies.slice(0,n).map((cookie,i)=>req('vote',{pollId:p.id,option:i%2},{cookie})));
  rs.forEach(r=>ok(r));assert.ok(rs.every(r=>!('counts' in r.data.poll)));const h=ok(await staff('host'));assert.deepEqual(h.polls.find(x=>x.id===p.id).counts,[n/2,n/2]);
  console.log('Voting burst',n,JSON.stringify(summarize(rs)),Math.round(performance.now()-start)+'ms');
  ok(await staff('poll-close',{pollId:p.id}));ok(await req('vote',{pollId:p.id,option:1},{cookie:cookies[0]}),409);
 }
 console.log('PASS 200 shared-network claims, 350 votes, zero retries');
}finally{db.close()}
