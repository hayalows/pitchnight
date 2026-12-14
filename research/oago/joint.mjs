import {planEvent,propose} from './index.mjs'
import {sample} from './data.mjs'
import assert from 'node:assert/strict'
const summary={cases:0,independent:[0,0,0],joint:[0,0,0]}
for(let s=520000;s<520300;s++){
  const p=sample(s,[25,50,100][s%3],false)
  const group={rounds:3,seed:s}
  const {ok,seating,groups}=planEvent(p,{guard:!!process.env.GUARD,group,seat:{seed:s}})
  assert(ok)
  const seats=new Set(),key=(a,b)=>[a,b].sort().join('|')
  for(const row of seating.schedule[0])for(let i=1;i<row.length;i++)seats.add(key(row[i-1],row[i]))
  for(const [name,plan] of [['independent',propose(p,'group',group)],['joint',groups]]){
    const seen=new Set(),counts=summary[name]
    for(const round of plan.schedule)for(const row of round)for(const a of row){
      if(row.some(b=>a!==b&&p[+a.slice(1)].interests.some(t=>p[+b.slice(1)].interests.includes(t))))counts[2]++
      for(const b of row)if(a<b){
        const k=key(a,b)
        counts[0]+=Number(seats.has(k))
        counts[1]+=Number(seen.has(k))
        seen.add(k)
      }
    }
  }
  summary.cases++
}
console.log(JSON.stringify(summary))
