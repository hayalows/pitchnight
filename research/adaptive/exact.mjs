import {propose} from './planner.mjs'
import assert from 'node:assert/strict'
let s=76641
const rand=n=>Math.floor(((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)*n)
const ids=['a','b','c','d','e','f']
function* permutations(list) {
  if(!list.length) yield []
  for(const a of list) for(const rest of permutations(list.filter(b=>a!==b))) yield [a,...rest]
}
const all=[...permutations(ids)]
const stats={possible:0,impossible:0,missed:0,invalid:0,optimal:0,excess:0,maxExcess:0}
for(let trial=0;trial<2000;trial++) {
  const guests=ids.map(id=>({id,access:rand(6)===0,fixed:rand(6)===0?rand(6):null,party:rand(4)===0?'pair':null}))
  const blocks=[]
  for(let j=0;j<rand(5);j++){
    const a=rand(6),b=rand(6)
    if(a!==b) blocks.push([ids[a],ids[b]])
  }
  const x={revision:trial,rows:[ids.slice(0,3),ids.slice(3)],guests,blocks,
    accessible:[0,3],now:0,end:20,activities:[]}
  function feasible(seats) {
    let party
    for(const g of guests) {
      const seat=seats.indexOf(g.id)
      if(seat<0||g.access&&seat%3!==0||g.fixed!=null&&seat!==g.fixed) return false
      if(g.party) {
        if(party!=null&&party!==Math.floor(seat/3)) return false
        party=Math.floor(seat/3)
      }
    }
    return blocks.every(([a,b])=>(seats.indexOf(a)<3)!==(seats.indexOf(b)<3))
  }
  const cost=seats=>seats.reduce((v,a,i)=>v+(a!==ids[i]),0)
  const opt=Math.min(...all.filter(feasible).map(cost))
  const p=propose(x)
  stats[isFinite(opt)?'possible':'impossible']++
  if(p.status==='hold'){if(isFinite(opt))stats.missed++;continue}
  const seats=p.rows.flat()
  if(!feasible(seats)){stats.invalid++;continue}
  const gap=cost(seats)-opt
  if(!gap) stats.optimal++
  stats.excess+=gap
  stats.maxExcess=Math.max(stats.maxExcess,gap)
  if((gap||stats.missed)&&process.env.DEBUG) console.log(JSON.stringify({x,opt,seats,gap}))
}
console.log(stats)
assert.equal(stats.invalid,0)
assert.equal(stats.missed,0)
assert.equal(stats.optimal,stats.possible)
