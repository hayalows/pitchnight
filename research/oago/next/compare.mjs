import {variants} from './pairs.mjs'
import targets from './targets.json' with {type:'json'}
import {graph} from '../core.mjs'
import {sample} from '../data.mjs'
import assert from 'node:assert/strict'
for(const [seed,opt] of targets){
  const p=sample(seed,12+seed%45),g=graph(p)
  const index=new Map(g.nodes.map((v,i)=>[v.id,i]))
  const row=[seed,opt]
  for(const plan of Object.values(variants(g))){
    const used=new Set()
    let score=0,cold=0
    for(const {ids:[x,y],w} of plan.pairs){
      assert(!used.has(x)&&!used.has(y)&&x!==y)
      assert.equal(g.adj[index.get(x)].get(index.get(y)).w,w)
      used.add(x);used.add(y)
      score+=w
      for(const id of [x,y])if(!g.nodes[index.get(id)].topics.length)cold++
    }
    assert(score<=opt&&score===plan.score&&used.size+plan.unmatched.length===index.size)
    row.push([score,used.size,cold])
  }
  console.log(JSON.stringify(row))
}
