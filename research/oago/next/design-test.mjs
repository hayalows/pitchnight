import {template,design,lower} from './design.mjs'
import {sample} from '../data.mjs'
import {layout} from '../layout.mjs'
import assert from 'node:assert/strict'
function audit(schedule,n,k){
  const seen=new Set()
  let repeats=0
  for(const round of schedule){
    assert.equal(new Set(round.flat()).size,n)
    assert.equal(round.flat().length,n)
    for(const row of round){
      assert.equal(row.length,k)
      for(const a of row)for(const b of row)if(a<b){
        const key=a+'|'+b
        if(seen.has(key))repeats++
        seen.add(key)
      }
    }
  }
  return repeats
}
let verified=0,skipped=0
for(let q=1;q<=60;q++)for(let k=2;k<=16;k++){
  const cells=template(q,k)
  if(!cells){skipped++;continue}
  const plan=[0,1,2].map(t=>{
    const groups=Array.from({length:q},()=>[])
    cells.forEach((v,i)=>groups[v[t]].push(i))
    return groups
  })
  assert.equal(audit(plan,q*k,k),lower(q*k,q))
  verified++
}
const tests=[]
for(let q=3;q<=6;q++){
  let base=0,optimal=0,baseHits=0,hits=0,baseMin=0,min=0
  for(let seed=990000;seed<990050;seed++){
    const p=sample(seed,q*5,false)
    for(const method of ['base','design']){
      const {schedule}=method==='base'?layout(p,{rounds:3,seed}):design(p,{seed})
      const repeats=audit(schedule,p.length,5)
      const counts=p.map(()=>new Set())
      let anchors=0
      for(const round of schedule)for(const row of round)for(const id of row){
        const i=+id.slice(1)
        for(const j of row)if(id!==j)counts[i].add(j)
        if(row.some(j=>j!==id&&p[i].interests.some(t=>p[+j.slice(1)].interests.includes(t))))anchors++
      }
      const floor=Math.min(...counts.map(c=>c.size))
      if(method==='base'){base+=repeats;baseHits+=anchors;baseMin+=floor}
      else{assert.equal(repeats,lower(p.length,q));optimal+=repeats;hits+=anchors;min+=floor}
    }
  }
  tests.push({q,base,optimal,baseHits,hits,baseMin,min})
}
console.log(JSON.stringify({verified,skipped,tests}))
