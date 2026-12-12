import {fixture,replay,direct} from './baseline.mjs'
import {propose} from './planner.mjs'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
const key=(a,b)=>[a,b].sort().join('|')
const percentile=(xs,p)=>xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]
export function snapshot(next) {
  return {revision:1,now:0,end:30,rows:next.locked,guests:next.guests,
    activities:next.draft.map((groups,i)=>({id:'r'+i,start:i*10,min:8,duration:10,
      groups,capacities:groups.map(g=>g.length)}))}
}
function measure({rows,schedule},next) {
  const people=new Map(next.guests.map(g=>[g.id,g.consent?g.interests:[]]))
  const contacts=new Map([...people.keys()].map(a=>[a,new Set()]))
  const ids=[...people.keys()].sort()
  let changes=0,repeat=0,anchors=0,overlap=0,seatMoves=0,touched=0
  const adjacent=new Set()
  assert.deepEqual(rows.flat().sort(),ids)
  const locks=next.locked.flat()
  rows.flat().forEach((a,i)=>{if(locks[i]&&locks[i]!==a)seatMoves++})
  for(const r of rows) for(let i=1;i<r.length;i++) adjacent.add(key(r[i],r[i-1]))
  assert.equal(schedule.length,next.rounds)
  schedule.forEach((r,t)=>{
    assert.deepEqual(r.flat().sort(),ids)
    r.forEach((g,i)=>{
      assert.equal(g.length,5)
      const old=next.draft[t][i]
      if(g.some(a=>!old.includes(a))) touched++
      for(const a of g) {
        if(!old.includes(a)&&!a.startsWith('late')) changes++
        if(g.some(b=>b!==a&&people.get(a).some(v=>people.get(b).includes(v)))) anchors++
        for(const b of g) if(a!==b) {
          if(a<b&&contacts.get(a).has(b)) repeat++
          if(a<b&&adjacent.has(key(a,b))) overlap++
          contacts.get(a).add(b)
        }
      }
    })
  })
  return {changes,touched,seatMoves,repeat,anchors,overlap,minContacts:Math.min(...[...contacts.values()].map(s=>s.size))}
}
const rows=[]
for(const n of [25,50,100,200]) for(let seed=1;seed<=40;seed++) {
  const held=process.env.HOLDOUT==='1'
  const {next}=fixture(n,held?seed+1100:seed)
  if(held) {
    // Change volunteered interests after the initial draft, including opt-outs.
    next.guests.forEach((g,i)=>{
      if(i%4===0) g.interests=['tag'+((i+seed)%5)]
      if(i%7===0) g.consent=false
    })
  }
  const x=snapshot(next)
  const cases=['direct','stable','adaptive']
  for(const mode of cases.slice(seed%3).concat(cases.slice(0,seed%3))) {
    const start=performance.now()
    const out=mode==='adaptive'?propose(x):mode==="direct"?direct(next):replay(next,mode)
    const ms=performance.now()-start
    if(mode==='adaptive') out.schedule=out.rounds.map(r=>r.groups)
    if(mode==='direct'&&seed<=2) {const ref=replay(next,'base');assert.deepEqual(out,{rows:ref.rows,schedule:ref.schedule})}
    rows.push({n,seed,mode,ms:+ms.toFixed(4),...measure(out,next)})
  }
}
writeFileSync(process.argv[2]??'paired.jsonl',rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
for(const n of [0,25,50,100,200]) for(const mode of ['direct','stable','adaptive']) {
  const r=rows.filter(a=>(!n||a.n===n)&&a.mode===mode)
  const times=r.map(a=>a.ms)
  console.log(n,mode,percentile(times,.5),percentile(times,.95),...Object.keys(r[0]).slice(4).map(k=>r.reduce((s,a)=>s+a[k],0)))
}
