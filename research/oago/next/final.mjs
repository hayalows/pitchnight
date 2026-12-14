import {best} from "./best.mjs"
import {fast} from "./fast.mjs"
import {sample} from '../data.mjs'
import {layout} from '../layout.mjs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const methods={}
for(const dir of process.argv.slice(2)){
  const {interestPlan}=await import(resolve(dir,'pass/intelligence-v095.mjs'))
  const {optimizeSeats}=await import(resolve(dir,'pass/seating-engine.mjs'))
  methods[dir.split('/').at(-1)]=(p,purpose,seed)=>{
    if(purpose==='group')return interestPlan(p,[],5,3,seed,[],[],[],!!process.env.BOUNDED).schedule
    const result=optimizeSeats(p,[],p.length/5,5,null,seed)
    return [Array.from({length:p.length/5},(_,i)=>result.slots.slice(i*5,i*5+5))]
  }
}
methods.oago=(p,purpose,seed)=>layout(p,{purpose,rounds:purpose==='group'?3:1,seed}).schedule
methods.fast=(p,purpose,seed)=>fast(p,{purpose,rounds:purpose==="group"?3:1,seed}).schedule
methods.best=(p,purpose,seed)=>best(p,{purpose,rounds:purpose==="group"?3:1,seed}).schedule
for(const n of [25,50,100,200])for(const purpose of ['group','seat'])for(let k=0;k<21;k++){
  const scenario=(process.env.BOUNDED?720000:process.env.STRUCTURED?90000:50000)+n*100+k,seed=process.env.BOUNDED?42:scenario,p=sample(scenario,n,false).map(x=>({...x,optIn:true,consent:true}))
  if(process.env.STRUCTURED)for(const [j,x] of p.entries())x.interests=j%7===0?[]:[['music','finance','movies','design','business','sports','travel','art','technology','education','photography'][j%11],...x.interests.slice(0,1)]
  const tags=new Map(p.map(x=>[x.id,x.interests]))
  const names=Object.keys(methods)
  for(let i=0;i<names.length;i++){
    const name=names[(i+k)%names.length],start=performance.now()
    const plan=methods[name](p,purpose,seed),ms=performance.now()-start
    const contacts=new Map(p.map(x=>[x.id,new Set()]))
    let repeats=0,hits=0
    assert.equal(plan.length,purpose==='group'?3:1)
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
    if(k)console.log(JSON.stringify({name,n,purpose,scenario,seed,ms,hits,repeats:repeats/2,min:Math.min(...Array.from(contacts.values(),x=>x.size))}))
  }
}
