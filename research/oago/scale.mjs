import {sample} from './data.mjs'
import {graph,match} from './core.mjs'
import {layout} from './layout.mjs'
import assert from 'node:assert/strict'
const n=+process.argv[2],window=+process.argv[3]
for(let seed=80001;seed<=80005;seed++){
  const p=sample(seed,n,false),t=performance.now()
  const g=graph(p,{window}),m=match(g,{alpha:6}),ms=performance.now()-t
  const start=performance.now()
  const x=layout(p,{rounds:3,window,budget:8})
  assert(x.ok)
  const seen=new Set()
  let repeats=0,hits=0
  for(const r of x.schedule){
    assert.equal(new Set(r.flat()).size,n)
    for(const row of r)for(const id of row){
      if(row.some(j=>j!==id&&p[+id.slice(1)].interests.some(t=>p[+j.slice(1)].interests.includes(t))))hits++
      for(const j of row)if(j>id){
        const k=id+'|'+j
        if(seen.has(k))repeats++
        seen.add(k)
      }
    }
  }
  console.log(JSON.stringify({n,window,seed,evaluated:g.evaluated,ms,score:m.score,pairs:m.pairs.length,
    layoutAndCheckMs:performance.now()-start,hits,repeats,peakKiB:process.resourceUsage().maxRSS}))
}
