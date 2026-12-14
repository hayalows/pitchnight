import {variants} from './pairs.mjs'
import {graph,match} from '../core.mjs'
import {sample} from '../data.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
for(let shard=+process.argv[2];shard<20;shard+=4){
  const file='runs/'+shard+'.json'
  if(fs.existsSync(file))continue
  const start=performance.now(),cpu=process.cpuUsage()
  let evaluated=0,pairs=0,eligible=0,cold=0,coldMatched=0
  for(let s=0;s<10000;s++){
    const people=sample(1500000+shard*10000+s,8+s%25),g=graph(people),{guarded:m,classic}=variants(g)
    assert(m.score>=classic.score&&m.pairs.length>=classic.pairs.length)
    const coldSet=new Set(g.nodes.filter(x=>!x.topics.length).map(x=>x.id))
    assert(m.unmatched.filter(id=>coldSet.has(id)).length<=classic.unmatched.filter(id=>coldSet.has(id)).length)
    evaluated+=g.evaluated
    const seen=new Set()
    for(const {ids} of m.pairs){
      pairs++
      for(const id of ids){
        const p=people[+id.slice(1)]
        assert(!seen.has(id)&&p.active&&p.permissions.connection&&!p.blocks.includes(ids.find(x=>x!==id)))
        seen.add(id)
        if(!p.interests.length)coldMatched++
      }
    }
    eligible+=g.nodes.length
    cold+=g.nodes.filter(p=>!p.topics.length).length
    assert.equal(seen.size+m.unmatched.length,g.nodes.length)
  }
  fs.writeFileSync(file+'.tmp',JSON.stringify({shard,events:10000,evaluated,pairs,eligible,cold,coldMatched,ms:performance.now()-start,cpu:process.cpuUsage(cpu),peakKiB:process.resourceUsage().maxRSS})+'\n')
  fs.renameSync(file+'.tmp',file)
}
