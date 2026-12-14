import {draft as propose} from './engine.mjs'
import {sample} from '../data.mjs'
import assert from 'node:assert/strict'
const summary={events:0,failed:0,repeats:0,affected:0,cold:[0,0,0],warm:[0,0,0]}
for(let seed=1200000;seed<1202000;seed++){
  const p=sample(seed,15+seed%39)
  for(const x of p)x.openRound=true
  const active=p.filter(x=>x.active)
  active[0].requires=['access']
  const lookup=new Map(active.map(x=>[x.id,x]))
  const verify=(a,b)=>assert(a!==b&&lookup.has(a)&&lookup.has(b)&&!lookup.get(a).blocks.includes(b)&&!lookup.get(b).blocks.includes(a))
  for(const openRound of [false,true]){
    const m=propose(p,'connection',{openRound})
    const used=new Set()
    for(const {ids} of m.pairs){
      verify(...ids)
      for(const id of ids){
        assert(lookup.get(id).permissions.connection&&!used.has(id))
        used.add(id)
      }
    }
    for(const x of active)if(x.permissions.connection){
      const counts=x.interests.length?summary.warm:summary.cold
      if(!openRound)counts[0]++
      if(used.has(x.id))counts[1+Number(openRound)]++
    }
  }
  const purpose=seed%2?'group':'seat',features=[['access']]
  const opts={rescue:!!process.env.RESCUE,seed,purpose,features,rounds:purpose==='seat'?1:3,size:5}
  const plan=propose(p,purpose,opts)
  summary.events++
  if(!plan.ok){summary.failed++;continue}
  const pairs=new Set()
  let repeats=0
  for(const round of plan.schedule){
    assert.deepEqual(round.flat().sort(),[...lookup.keys()].sort())
    assert.equal(round[0][0],active[0].id)
    for(const row of round)for(let i=0;i<row.length;i++)for(let j=i+1;j<row.length;j++){
      if(purpose==='seat'&&j!==i+1)continue
      verify(row[i],row[j])
      const k=[row[i],row[j]].sort().join('|')
      if(pairs.has(k))repeats++
      pairs.add(k)
    }
  }
  summary.repeats+=repeats
  summary.affected+=Number(repeats>0)
}
console.log(JSON.stringify(summary))
