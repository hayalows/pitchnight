import {graph} from '../core.mjs'
import {sample} from '../data.mjs'
import {variants} from './pairs.mjs'
import assert from 'node:assert/strict'
for(let seed=3000000;seed<3000500;seed++){
  const p=sample(seed,18+seed%35)
  p.forEach((v,i)=>{
    if(i%3===0)v.interests=[]
    if(i%5===0)v.goals=['collaboration']
    if(i%4===0)v.declined=[p[(i+1)%p.length].id]
    if(i%7===0)v.needs=['editing']
    if(i%8===0)v.offers=['editing']
  })
  const g=graph(p),edges=[]
  g.adj.forEach((row,i)=>{for(const [j,e] of row)if(i<j)edges.push([i,j,e.w])})
  const {classic,neural,portfolio,guarded}=variants(g)
  const plain=variantsWithout(g)
  const out=[classic,neural,portfolio,plain,guarded].map(m=>[m.score,m.pairs.length,
    g.nodes.filter(v=>!v.topics.length&&!m.unmatched.includes(v.id)).length])
  assert(out[4].every((x,i)=>x>=out[0][i]))
  console.log(JSON.stringify([seed,g.nodes.length,edges,out]))
}
import {combine} from './pairs.mjs'
import {match} from '../core.mjs'
function variantsWithout(g){return combine(g,match(g,{alpha:6}),match(g),true)}
