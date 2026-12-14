import {recover} from './venue.mjs'
import {sample} from '../data.mjs'
import assert from 'node:assert/strict'
const result={feasible:0,infeasible:0,moved:0,cuts:0,large:[]}
for(let seed=0;seed<1000;seed++){
  const n=4+seed%4
  const p=sample(910000+seed,n,false)
  p[0].requires=['stepFree']
  p[1].blocks=['p2']
  p[n-1].active=seed%3!==0
  const slots=p.map((x,i)=>({id:'s'+i,features:i===seed%n?['stepFree']:[]}))
  const previous=new Map(p.map((x,i)=>[x.id,'s'+i]))
  const near=slots.map((s,i)=>[s.id,slots[(i+1)%n].id])
  const locked=new Set(seed%5?['p1']:[])
  const out=recover(p,{previous,locked,slots,near})
  let optimum=Infinity
  // Exhaustively permute, including the empty slot for a cancellation.
  function enumerate(a){
    const i=a.length
    if(i<n){
      for(let k=0;k<n;k++)if(!a.includes(k))enumerate([...a,k])
      return
    }
    const delta=Math.abs(a[1]-a[2])
    if(a[0]!==seed%n||(locked.size&&a[1]!==1)||delta===1||delta===n-1)return
    optimum=Math.min(optimum,a.filter((k,j)=>p[j].active&&k!==j).length)
  }
  enumerate([])
  assert.equal(out.ok,Number.isFinite(optimum))
  if(!out.ok){assert.equal(out.reason,'infeasible');result.infeasible++;continue}
  assert.equal(out.moved,optimum)
  assert(out.optimal)
  assert.equal(new Set(out.placements.values()).size,p.filter(x=>x.active).length)
  result.feasible++;result.moved+=optimum
}
for(const n of [25,50,100,200]){
  const p=sample(960000+n,n,false)
  const previous=new Map(p.map((v,i)=>[v.id,'s'+i]))
  const slots=p.map((v,i)=>({id:'s'+i,features:i===n-1?['ramp']:[]}))
  p[0].requires=['ramp']
  p[n-1].active=false
  const start=performance.now()
  const out=recover(p,{slots,previous,near:[],locked:new Set(['p1']),limit:1000})
  assert(out.ok&&out.moved===1&&out.optimal)
  result.large.push({n,visits:out.visits,ms:performance.now()-start})
}
console.log(JSON.stringify(result))
