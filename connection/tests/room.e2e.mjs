import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';

// Compile the exact production module in memory, including routing and the Neon adapter.
const source=execFileSync(process.execPath,[fileURLToPath(new URL('../build-edge.mjs',import.meta.url)),'--stdout'],{encoding:'utf8',maxBuffer:16*1024*1024});
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
const env={DATABASE_URL:'postgresql://fixture:fixture@fixture.neon.tech/fixture',HOST_KEY:'local-disposable-test-only'};
const origin='https://offscriptgh.test',unexpected=[];
let sqlCalls=0;
const realFetch=globalThis.fetch;
// Stub only the external Neon HTTP boundary; no real network or production secrets.
globalThis.fetch=async(input,init)=>{
  try{
    assert.equal(String(input),'https://api.neon.tech/sql');
    assert.equal(init.method,'POST');
    const headers=new Headers(init.headers);
    assert.equal(headers.get('Neon-Connection-String'),env.DATABASE_URL);
    assert.equal(headers.get('Neon-Raw-Text-Output'),'true');
    assert.equal(headers.get('Neon-Array-Mode'),'true');
    const {query,params}=JSON.parse(init.body);
    let count=0;
    const sql=query.replace(/\$(\d+)/g,(_,n)=>{assert.equal(Number(n),++count);return '?'});
    assert.equal(count,params.length);
    sqlCalls++;
    const q=db.prepare(sql);
    if(/^SELECT\b/i.test(sql)){
      const rows=q.all(...params),fields=q.columns().map(c=>({name:c.name}));
      return Response.json({fields,rows:rows.map(row=>fields.map(f=>row[f.name]==null?null:String(row[f.name]))),rowCount:rows.length});
    }
    return Response.json({fields:[],rows:[],rowCount:Number(q.run(...params).changes)});
  }catch(e){unexpected.push(e.message);throw e}
};
const report=[];let room,host,guests;
const run=async(path,token,body,environment=env)=>{
  const h={'Content-Type':'application/json','Origin':origin};
  if(token)h.Authorization='Bearer '+token;
  const request=new Request(origin+path,{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:JSON.stringify(body)});
  const response=await worker.fetch(request,environment,{});
  const type=response.headers.get('content-type')||'';
  assert.match(type,/application\/json/i,request.method+' '+path.split('/').slice(0,4).join('/')+': HTTP '+response.status+', expected JSON; received '+(type||'no content type'));
  let data;
  try{data=await response.json()}catch{assert.fail(request.method+': invalid JSON (HTTP '+response.status+')')}
  return {status:response.status,body:data,cache:response.headers.get('cache-control')};
};
const assertStatus=(x,status)=>{assert.equal(x.status,status,JSON.stringify(x.body));assert.equal(x.cache,'no-store');return x.body};
async function scenario(name,fn){let t=performance.now();try{await fn();report.push({name,status:'pass',ms:Math.round(performance.now()-t)})}catch(e){report.push({name,status:'fail',error:e.message});process.exitCode=1;throw e}}
try{
await scenario('Unconfigured rooms fail closed and creation requires host key',async()=>{assertStatus(await run('/api/connection/rooms','wrong',{count:6}),403);assertStatus(await run('/api/connection/rooms','wrong',{count:6},{}),503)});
await scenario('Host creates private room and invites; unauthorized users cannot read',async()=>{let x=assertStatus(await run('/api/connection/rooms',env.HOST_KEY,{count:6}),201);room=x.room;host=x.hostToken;guests=x.invites;assert.equal(guests.length,6);assertStatus(await run('/api/connection/rooms/'+room,null),401);assertStatus(await run('/api/connection/rooms/'+room,'wrong'),401);assert.equal(new Set(guests.map(g=>g.token)).size,6)});
const path=()=>'/api/connection/rooms/'+room;const act=(token,action,fields={})=>run(path(),token,{action,...fields});
await scenario('Attendee joins; host role protected; no token or other private data in views',async()=>{for(const g of guests){assertStatus(await act(g.token,'join',{optIn:true,interests:['music']}),200)}assertStatus(await act(guests[0].token,'plan',{size:3,rounds:2}),403);const x=assertStatus(await run(path(),guests[0].token),200);assert.equal(x.role,'guest');assert.ok(!JSON.stringify(x).includes(guests[1].token));assert.equal(x.matches.length,0);assert.equal(x.group.length,0)});
await scenario('One-sided interest stays private, two-sided becomes visible, withdrawal removes it',async()=>{const a=guests[0],b=guests[1];assertStatus(await act(a.token,'interest',{target:b.id,on:true}),200);let x=assertStatus(await run(path(),b.token),200);assert.deepEqual(x.matches,[]);assert.equal('signals' in x,false);let h=assertStatus(await run(path(),host),200);assert.equal('signals' in h,false);assert.equal('matches' in h,false);assertStatus(await act(b.token,'interest',{target:a.id,on:true}),200);assert.deepEqual(assertStatus(await run(path(),a.token),200).matches,[b.id]);assertStatus(await act(b.token,'interest',{target:a.id,on:false}),200);assert.deepEqual(assertStatus(await run(path(),a.token),200).matches,[])});
await scenario('Host plan and round publication expose only participant group',async()=>{const h=assertStatus(await act(host,'plan',{size:3,rounds:2}),200);assert.equal(h.plan.schedule.length,2);assertStatus(await act(host,'round',{round:1}),200);let x=assertStatus(await run(path(),guests[0].token),200);assert.equal(x.round,1);assert.equal(x.group.length,3);assert.ok(x.group.includes(guests[0].id));assert.equal('plan' in x,false)});
await scenario('Live poll, concurrent votes, duplicate replacement, host aggregate only',async()=>{assertStatus(await act(host,'poll',{question:'Choose one',options:['A','B']}),200);await Promise.all(guests.map((g,i)=>act(g.token,'vote',{option:i%2}))).then(xs=>xs.forEach(x=>assertStatus(x,200)));assertStatus(await act(guests[0].token,'vote',{option:1}),200);const h=assertStatus(await run(path(),host),200);assert.deepEqual(h.poll.counts,[2,4]);assert.equal('votes' in h.poll,false);assert.equal(assertStatus(await run(path(),guests[0].token),200).poll.myVote,1)});
await scenario('Block invalidates schedule; cross-room token refused; withdrawal revokes access',async()=>{const a=guests[0],b=guests[1];assertStatus(await act(a.token,'block',{target:b.id}),200);assert.equal(assertStatus(await run(path(),host),200).plan,null);const room2=assertStatus(await run('/api/connection/rooms',env.HOST_KEY,{count:2}),201);assertStatus(await run('/api/connection/rooms/'+room2.room,a.token),401);assertStatus(await act(a.token,'withdraw'),200);assertStatus(await run(path(),a.token),401)});
await scenario('Host closure expires all guest access',async()=>{assertStatus(await act(host,'close'),200);assertStatus(await run(path(),guests[1].token),404)});
await scenario('Generated router serves correct public routes and rejects unrelated paths',async()=>{
  const redirect=await worker.fetch(new Request(origin+'/connection?test=1'),env);
  assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),origin+'/connection/?test=1');
  const asset=await worker.fetch(new Request(origin+'/connection/'),env);
  assert.equal(asset.status,200);assert.match(asset.headers.get('content-type'),/text\/html/);
  const missing=await worker.fetch(new Request(origin+'/not-connection'),env);
  assert.equal(missing.status,404);
});
await scenario('Scheduled expiry deletes only expired rooms',async()=>{
  const alive=assertStatus(await run('/api/connection/rooms',env.HOST_KEY,{count:2}),201);
  db.prepare('INSERT INTO connection_rooms(room,version,expires_at,state) VALUES(?,0,?,?)').run('expired-test',Date.now()-1000,'{}');
  let work;await worker.scheduled({},env,{waitUntil(p){work=p}});
  assert.ok(work);await work;
  assert.equal(db.prepare('SELECT room FROM connection_rooms WHERE room=?').get('expired-test'),undefined);
  assertStatus(await run('/api/connection/rooms/'+alive.room,alive.hostToken),200);
});
assert.ok(sqlCalls>0,'Neon adapter must execute SQL');
assert.deepEqual(unexpected,[],'Unexpected outbound fetch or database fixture error');
}finally{
  globalThis.fetch=realFetch;db.close();
  console.log(JSON.stringify({utc:new Date().toISOString(),node:process.version,environment:'exact generated Connection Worker + real Neon HTTP adapter + isolated SQLite HTTP fixture; no production',sqlCalls,scenarios:report},null,2));
}
