import {fast} from './fast.mjs'
import {graph} from '../core.mjs'

// A feasible lower bound on hits and an upper bound from vertices with no
// compatible neighbour allow early termination of the restart search.
export function best(people,options={}){
  const p=options.purpose??'group',size=options.size??5,r=options.rounds??1
  const primary=fast(people,options)
  if(!primary.ok||options.history?.length||options.capacity!=null)return primary
  const seat=p==='seat'
  if(!seat&&people.length>40)return primary
  const g=graph(people,{...options,purpose:p}),n=g.nodes.length
  if(g.nodes.some(v=>v.met.size||v.deny.size||v.allow||v.requires.size))return primary
  const ids=new Map(g.nodes.map((v,i)=>[v.id,i]))
  const ceiling=g.adj.filter(row=>[...row.values()].some(e=>e.shared)).length*r
  function audit({schedule}){
    let hits=0,repeats=0
    const used=new Set()
    for(const round of schedule)for(const row of round)for(let i=0;i<row.length;i++){
      let hit=false
      for(let j=0;j<row.length;j++){
        if(i===j||seat&&Math.abs(i-j)!==1)continue
        const x=ids.get(row[i]),y=ids.get(row[j])
        if(g.adj[x].get(y)?.shared)hit=true
        if(x<y){
          if(used.has(x*n+y))repeats++
          used.add(x*n+y)
        }
      }
      hits+=+hit
    }
    return hits-repeats*(n*r+1)
  }
  let chosen=primary,score=audit(primary)
  // For k by q rooms choose cyclic offsets whose pairwise differences
  // are injective across lanes. Permute guests without breaking the design.
  const q=n/size
  if(!seat&&Number.isInteger(q)&&size<=q&&(size-1)*(r-1)<q){
    const candidates=[]
    for(let t=0;t<r;t++){
      const round=Array.from({length:q},()=>[])
      primary.schedule[0].forEach((row,a)=>row.forEach((id,b)=>round[(a+t*b)%q].push(id)))
      candidates.push(round)
    }
    const alt={ok:true,schedule:candidates}
    if(audit(alt)>score){chosen=alt;score=audit(alt)}
  }
  for(let trial=1;trial<=(seat?(n<=50?12:4):12)&&score<ceiling;trial++){
    const alt=fast(people,{...options,seed:((options.seed??42)+trial*7919)>>>0})
    if(!alt.ok)continue
    const next=audit(alt)
    if(next>score){chosen=alt;score=next}
  }
  return chosen
}
