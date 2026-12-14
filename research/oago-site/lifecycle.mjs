import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {shadow} from './bridge.mjs'
const engine=process.env.OAGO_ENTRY?await import(resolve(process.env.OAGO_ENTRY)):null
const pass=resolve(process.argv[2])
const worker=(await import(pass+'/releases/v2.4.2-worker.mjs')).default
const origin='http://127.0.0.1:8794'
for(const route of ['/pass/','/pass/team/','/pass/pass.css']){
  const r=await worker.fetch(new Request(origin+route),{PASS_LOCAL:'1'})
  assert.equal(r.status,200)
  assert((await r.text()).length>500)
}
const start=Date.parse('2026-12-14T18:00Z')
for(let j=+process.argv[3];j<+process.argv[4];j+=+process.argv[5]){
  Date.now=()=>start
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync(pass+'/schema.sql','utf8'))
  const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,
    run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}}
  const env={PASS_DB:store,PASS_SECRET:crypto.randomUUID(),PASS_ADMIN_KEY:crypto.randomUUID(),PASS_LOCAL:'1'}
  let calls=0
  async function call(action,body,cookie,status=200){
    const r=await worker.fetch(new Request(origin+'/api/pass/demo-'+j+'/'+action,{
      method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',
      ...(cookie?{Cookie:cookie}:{Authorization:'Bearer '+env.PASS_ADMIN_KEY})},body:JSON.stringify(body)}),env)
    const data=await r.json()
    calls++
    assert.equal(r.status,status,action+' '+r.status+' '+(data.error??''))
    return {...data,session:r.headers.get('set-cookie')?.split(';')[0]}
  }
  const n=[35,65,55,200][j]??(35+5*((j*13)%34))
  await call('create',{title:'Pitch Night Demo',edition:'002',venue:'Demo Hall',eventDate:'2026-12-14',endsAt:'2026-12-14T20:00'},null,201)
  const tickets=[],cookies=[],people=[]
  for(let i=0;i<n;i+=10){
    const guests=Array.from({length:Math.min(10,n-i)},(_,k)=>({name:'Demo Guest '+(i+k),phone:'+23320'+String(i+k).padStart(7,'0')}))
    tickets.push(...(await call('issue',{guests,amount:7000*guests.length,reference:'DEMO-'+i,verified:true},null,201)).passes)
  }
  if(n===200)await call('issue',{guests:[{name:'Overflow',phone:'+233200000000'}],amount:7000,reference:'DEMO-X',verified:true},null,409)
  for(const [i,t] of tickets.entries()){
    if((i+1)%(8+j%11)===0)continue
    const {session}=await call('claim',{code:t.code,token:t.claim})
    assert(session)
    cookies.push(session)
    people.push({id:'p'+i,active:true,personalize:!!(i%5),
      interests:[['design','music','books','business'][i%4]],permissions:{group:true,seat:true,feedback:true},
      role:i%8?'listen':'pitch',activities:['demo'],openFeedback:false})
    if(i%5)await call('profile',{consent:true,nickname:'Guest '+i,interests:[['design','music','books','business'][i%4]],goal:'meet',participation:'conversation'},session)
    const {admission}=await call('dashboard',undefined,session)
    await call('scan',{admission})
    if(i===0)await call('scan',{admission},null,409)
  }
  const {seating}=await call('seat-plan',{rows:n/5,perRow:5,seed:j+1})
  await call('seat-publish',{expectedRevision:seating.revision})
  const rounds=1+j%3
  let preview
  if(engine){
    const snapshot={people,event:'demo-'+j,staffAuthorized:true,version:1}
    const run=async(scope,opts)=> (await shadow(engine,snapshot,scope,opts,()=>1)).result
    const groups=await run('group',{size:4+j%4,rounds})
    const seats=await run('seat',{size:5})
    const f=await run('feedback',{activity:'demo',duration:3,minutes:6})
    assert(groups.ok&&seats.ok&&f.ok)
    for(const r of [...groups.schedule,...seats.schedule]){
      assert.deepEqual(r.flat().sort(),people.map(p=>p.id).sort())
    }
    preview={checked:people.length,reviews:f.reviews.length,waiting:f.waiting.length}
  }
  const {plan}=await call('plan',{mode:'checked-in',size:4+j%4,rounds})
  for(let round=1;round<=rounds;round++)await call('publish',{round,expectedRevision:plan.revision})
  await call('activity',{kind:'conversation',seconds:120})
  await call('activity',{kind:'off'})
  const {poll}=await call('poll',{question:'Choose a pitch',options:['A','B','C']})
  for(const [i,c] of cookies.entries())if(i%3!==2)await call('vote',{pollId:poll.id,option:(i+j)%3},c)
  await call('poll-close',{pollId:poll.id})
  await call('vote',{pollId:poll.id,option:0},cookies[0],409)
  Date.now=()=>start+7300000
  await call('complete-event',{})
  await call('passport-stamp',{consent:true},cookies[0])
  db.close()
  console.log(JSON.stringify({j,n,checkedIn:cookies.length,rounds,calls,preview}))
}
