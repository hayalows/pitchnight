import {draft} from './engine.mjs'
import {sample} from '../data.mjs'
import {layout} from '../layout.mjs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const {interestPlan}=await import(resolve(process.argv[2],'pass/intelligence-v095.mjs'))
const {optimizeSeats}=await import(resolve(process.argv[2],'pass/seating-engine.mjs'))
const methods={
  v242(p,purpose){
    if(purpose==='group')return interestPlan(p,[],5,3,42,[],[],[],true).schedule
    const {slots}=optimizeSeats(p,[],p.length/5,5,null,42)
    return [Array.from({length:p.length/5},(_,i)=>slots.slice(i*5,i*5+5))]
  },
  oago:(p,purpose,opts)=>layout(p,{...opts,purpose}).schedule,
  next:(p,purpose,opts)=>draft(p,purpose,opts).schedule
}
for(const n of [25,50,100,200,500,2000,5000]){
  const names=Object.keys(methods).filter(x=>n<=200||x!=='v242')
  for(const purpose of ['group','seat'])for(let k=0;k<=(n<=200?30:7);k++){
    const scenario=2000000+n*100+k
    const p=sample(scenario,n,false).map((x,j)=>({...x,optIn:true,consent:true,
      interests:j%7===0?[]:[['music','finance','movies','design','business','sports','travel','art','technology','education','photography'][j%11],...x.interests.slice(0,1)]}))
    const tags=new Map(p.map(x=>[x.id,x.interests]))
    const opts={restarts:true,rounds:purpose==='group'?3:1,seed:42}
    for(let i=0;i<names.length;i++){
      const name=names[(i+k)%names.length],t=performance.now()
      const plan=methods[name](p,purpose,opts),ms=performance.now()-t
      const contacts=new Map(p.map(x=>[x.id,new Set()]))
      let repeats=0,hits=0
      assert.equal(plan.length,opts.rounds)
      for(const round of plan){
        assert.equal(new Set(round.flat()).size,n)
        assert.equal(round.flat().length,n)
        for(const row of round){
          assert.equal(row.length,5)
          row.forEach((id,a)=>{
            let hit=false
            row.forEach((other,b)=>{
              if(a===b||purpose==='seat'&&Math.abs(a-b)>1)return
              if(contacts.get(id).has(other))repeats++
              contacts.get(id).add(other)
              if(tags.get(id).some(t=>tags.get(other).includes(t)))hit=true
            })
            hits+=+hit
          })
        }
      }
      if(k)console.log(JSON.stringify({name,n,purpose,scenario,ms,hits,repeats:repeats/2,min:Math.min(...Array.from(contacts.values(),x=>x.size)),peakKiB:process.resourceUsage().maxRSS}))
    }
  }
}
