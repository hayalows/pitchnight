import {fixture} from './baseline.mjs'
import {propose} from './planner.mjs'
import {alternative} from './alternative.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const controls=readFileSync('holdout.jsonl','utf8').trim().split('\n').map(JSON.parse).filter(r=>r.mode==='adaptive')
const times=[]
let changes=0,hits=0,better=0,overlap=0
for(const {n,seed,anchors} of controls) {
  const {next}=fixture(n,seed+1100)
  next.guests.forEach((g,i)=>{
    if(i%4===0) g.interests=['tag'+((i+seed)%5)]
    if(i%7===0) g.consent=false
  })
  const x={revision:1,now:0,end:30,rows:next.locked,guests:next.guests,
    activities:next.draft.map((groups,i)=>({id:'r'+i,start:i*10,min:8,duration:10,
      groups,capacities:groups.map(g=>g.length)}))}
  const cap=Math.floor(n*.05),before=propose(x)
  const start=performance.now(),p=alternative(x,cap)
  times.push(performance.now()-start)
  const seen=new Set(),adjacent=new Set()
  for(const row of p.rows) for(let j=1;j<row.length;j++) adjacent.add([row[j-1],row[j]].sort().join('|'))
  let value=0
  const tags=new Map(x.guests.map(g=>[g.id,g.consent?g.interests:[]]))
  for(const [t,r] of p.rounds.entries()) {
    assert.deepEqual(r.groups.flat().sort(),[...tags.keys()].sort())
    const prior=new Set(before.rounds[t].opportunities.flat())
    const covered=new Set()
    let moves=0
    for(const [i,g] of r.groups.entries()) for(const a of g) {
      if(!before.rounds[t].groups[i].includes(a)) moves++
      for(const b of g) if(a<b) {
        const k=a+'|'+b
        assert(!seen.has(k));seen.add(k)
        if(adjacent.has(k)) overlap++
        if(tags.get(a).some(v=>tags.get(b).includes(v))) {covered.add(a);covered.add(b)}
      }
    }
    assert.equal(moves,r.changes.moves)
    assert(moves<=cap&&[...prior].every(a=>covered.has(a)))
    changes+=moves
    value+=covered.size
  }
  assert(value>=anchors)
  hits+=value
  better+=Number(value>anchors)
}
times.sort((a,b)=>a-b)
console.log({changes,hits,better,overlap,median:times[79],p95:times[151]})
