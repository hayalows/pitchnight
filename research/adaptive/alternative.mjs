import {propose} from './planner.mjs'
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a
// Explicit organizer request only. A per-round cap includes each changed guest.
// Restrict to uncomplicated drafts. Never relax a party, block or prior encounter.
export function alternative(x,cap) {
  if(!Number.isInteger(cap)||cap<0) throw Error('move cap')
  const p=propose(x)
  if(p.status!=='review'||!cap||x.blocks?.length||x.history?.length||
     x.guests.length>200||x.guests.some(g=>g.party!=null)||p.rounds.some(r=>r.changes.moves))
    return p
  const tags=new Map(x.guests.map(g=>[g.id,new Set(g.consent===true?g.interests??[]:[])]))
  const match=(a,b)=>{
    for(const t of tags.get(a)) if(tags.get(b).has(t)) return true
    return false
  }
  const pairs=function* (g) {
    for(let j=0;j<g.length;j++) for(let i=0;i<j;i++) yield [g[i],g[j]]
  }
  const used=new Set()
  for(const r of p.rounds) for(const g of r.groups) for(const [a,b] of pairs(g)) {
    if(used.has(key(a,b))) return p
    used.add(key(a,b))
  }
  const covered=g=>g.filter(a=>g.some(b=>a!==b&&match(a,b)))
  for(const r of p.rounds) {
    const original=new Set(x.activities.find(a=>a.id===r.id).groups.flat())
    const moved=new Set()
    const byId=new Map()
    for(const g of r.groups) for(const a of g) byId.set(a,g)
    function swap(a,b) {
      const g=byId.get(a),h=byId.get(b)
      if(g===h||moved.has(a)||moved.has(b)||!original.has(a)||!original.has(b)) return false
      if(g.some(v=>v!==a&&used.has(key(v,b)))||h.some(v=>v!==b&&used.has(key(v,a)))) return false
      const before=[...covered(g),...covered(h)]
      const i=g.indexOf(a),j=h.indexOf(b)
      g[i]=b;h[j]=a
      const after=new Set([...covered(g),...covered(h)])
      if(after.size<=before.length||before.some(v=>!after.has(v))) {
        g[i]=a;h[j]=b
        return false
      }
      for(const v of g) if(v!==b){used.delete(key(v,a));used.add(key(v,b))}
      for(const v of h) if(v!==a){used.delete(key(v,b));used.add(key(v,a))}
      byId.set(a,h);byId.set(b,g)
      moved.add(a);moved.add(b)
      return true
    }
    for(const [a,g] of byId) {
      if(moved.size+2>cap) break
      if(!tags.get(a).size||covered(g).includes(a)) continue
      for(const [v,h] of byId) {
        if(h!==g&&match(a,v)&&h.some(b=>b!==v&&swap(a,b))) break
      }
    }
    if(moved.size) {
      p.strategy='optional-swaps'
      p.actions.push('Review '+moved.size+' guest changes in '+r.id)
      r.changes.moves=moved.size
      r.opportunities=r.groups.flatMap(g=>[...pairs(g)].filter(([a,b])=>match(a,b)))
    }
  }
  return p
}
