import {sample} from '../data.mjs'
import {draft} from './engine.mjs'
import {best} from './best.mjs'
import {layout} from '../layout.mjs'
import assert from 'node:assert/strict'
const opts={purpose:'seat',size:5,budget:10}
const methods={oago:p=>layout(p,{purpose:'seat'}),restarts:p=>best(p,opts),single:p=>draft(p,'seat')}
for(const n of [500,2000,5000])for(let k=0;k<=7;k++){
  const scenario=4000000+n*100+k
  const p=sample(scenario,n,false).map((x,j)=>({...x,interests:j%7===0?[]:['topic'+j%11,x.interests[0]]}))
  for(let i=0;i<3;i++){
    const name=Object.keys(methods)[(k+i)%3],t=performance.now()
    const {schedule:[round]}=methods[name](p),ms=performance.now()-t
    assert.equal(new Set(round.flat()).size,n)
    let hits=0
    for(const row of round)row.forEach((a,s)=>{
      if(row.some((b,t)=>Math.abs(s-t)===1&&p[+a.slice(1)].interests.some(x=>p[+b.slice(1)].interests.includes(x))))hits++
    })
    if(k)console.log(JSON.stringify({n,scenario,name,ms,hits}))
  }
}
