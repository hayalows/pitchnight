import {graph,match} from '../core.mjs'
import net from './net.json' with {type:'json'}

function priority(adj){
  const max=adj.map(row=>{
    let m=0
    for(const {w} of row.values())m=Math.max(m,w)
    return m
  })
  return (i,j,w)=>{
    const x=1/adj[i].size,y=1/adj[j].size,u=(w-max[i])/10,v=(w-max[j])/10
    const f=[w/10,Math.min(x,y),Math.max(x,y),Math.min(u,v),Math.max(u,v),1]
    let z=0
    for(let h=0;h<12;h++){
      let t=0
      for(let k=0;k<6;k++)t+=f[k]*net.a[k][h]
      z+=net.b[h]*Math.tanh(t)
    }
    return z
  }
}

// Exact re-pairing of alternating path and cycle components from two proposals.
// A component can switch independently without introducing duplicate guests.
export function combine(g,a,b,protect=false){
  const ids=new Map(g.nodes.map((p,i)=>[p.id,i]))
  const parent=g.nodes.map((_,i)=>i)
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  for(const plan of [a,b])for(const {ids:[x,y]} of plan.pairs)
    parent[root(ids.get(x))]=root(ids.get(y))
  const parts=new Map()
  for(const [side,plan] of [a,b].entries())for(const edge of plan.pairs){
    const key=root(ids.get(edge.ids[0]))
    if(!parts.has(key))parts.set(key,[[],[]])
    parts.get(key)[side].push(edge)
  }
  const sum=edges=>edges.reduce((s,e)=>s+e.w,0)
  const pairs=[]
  for(const [left,right] of parts.values()){
    const d=sum(right)-sum(left)
    const cold=edges=>edges.flatMap(e=>e.ids).filter(id=>!g.nodes[ids.get(id)].topics.length).length
    const safe=!protect||(right.length>=left.length&&cold(right)>=cold(left))
    pairs.push(...(safe&&(d>0||(!d&&(right.length>left.length||cold(right)>cold(left))))?right:left))
  }
  const used=new Set(pairs.flatMap(e=>e.ids))
  return {score:sum(pairs),pairs,unmatched:[...ids.keys()].filter(id=>!used.has(id))}
}
export function variants(g){
  const classic=match(g,{alpha:6})
  const neural=match(g,{priority:priority(g.adj)})
  const union=combine(g,classic,neural)
  const portfolio=combine(g,union,match(g))
  let guarded=classic
  for(const alt of [neural,portfolio,union,match(g)])guarded=combine(g,guarded,alt,true)
  return {classic,neural,union,portfolio,guarded}
}
export function pair(people,opts={}){
  const g=graph(people,{...opts,purpose:'connection'})
  return variants(g).guarded
}
