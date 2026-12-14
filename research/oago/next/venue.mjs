import {graph} from '../core.mjs'

// Stable slot IDs allow a new geometry after a room swap. Enumerate candidates
// by increasing disruption. A cut-off never certifies infeasibility.
export function recover(people,{slots,near,previous=new Map(),locked=new Set(),limit=30000}){
  const {nodes,allowed}=graph(people,{purpose:'seat'})
  const n=nodes.length,m=slots.length
  const index=new Map(slots.map(({id},i)=>[id,i]))
  const guests=new Map(nodes.map((p,i)=>[p.id,i]))
  if(!Number.isSafeInteger(limit)||limit<1||!Array.isArray(near)||index.size!==m||
    m>300||!slots.every(s=>typeof s.id==='string'&&s.id.length&&Array.isArray(s.features)))
    throw Error('Invalid venue')
  const links=slots.map(()=>new Set())
  for(const [a,b] of near){
    if(!index.has(a)||!index.has(b)||a===b)throw Error('Invalid adjacency')
    links[index.get(a)].add(index.get(b))
    links[index.get(b)].add(index.get(a))
  }
  if([...locked].some(id=>!guests.has(id)||!previous.has(id)))return {ok:false,reason:'stale lock'}
  const old=nodes.map(p=>previous.has(p.id)?index.get(previous.get(p.id))??-2:-1)
  const domain=nodes.map((p,i)=>slots.flatMap((s,k)=>
    (!locked.has(p.id)||old[i]===k)&&[...p.requires].every(t=>s.features.includes(t))?[k]:[])
    .sort((a,b)=>Number(b===old[i])-Number(a===old[i])))
  const assigned=new Int32Array(n).fill(-1),owner=new Int32Array(m).fill(-1)
  const changes=(i,k)=>Number(old[i]!==-1&&old[i]!==k)
  function legal(i,k){
    if(owner[k]!==-1)return false
    for(const t of links[k])if(owner[t]!==-1&&!allowed(i,owner[t]))return false
    return true
  }
  let visits=0,best=n+1,solution,cut=false,rootBound=0
  function search(depth,cost){
    if(cost>=best||best===rootBound||cut)return
    if(visits++>=limit){cut=true;return}
    if(depth===n){best=cost;solution=Array.from(assigned);return}
    let chosen,options,bound=cost
    for(let i=0;i<n;i++)if(assigned[i]===-1){
      const free=domain[i].filter(k=>legal(i,k))
      if(!free.length)return
      if(old[i]!==-1&&!free.includes(old[i]))bound++
      if(bound>=best)return
      if(!options||free.length<options.length){chosen=i;options=free}
    }
    if(depth===0)rootBound=bound
    for(const k of options){
      assigned[chosen]=k;owner[k]=chosen
      search(depth+1,cost+changes(chosen,k))
      owner[k]=-1;assigned[chosen]=-1
      if(cut||best===bound)break
    }
  }
  if(n<=m)search(0,0)
  if(!solution)return {ok:false,reason:cut?'budget':'infeasible',visits}
  const placements=new Map(nodes.map((p,i)=>[p.id,slots[solution[i]].id]))
  return {ok:true,placements,moved:best,optimal:!cut,visits,lower:cut?rootBound:best}
}
