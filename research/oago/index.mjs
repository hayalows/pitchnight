import {graph,match} from './core.mjs'
import {layout} from './layout.mjs'
import model from './model.json' with {type:'json'}

// opt-in to a specific activity never carries to another one
export function propose(people,purpose,options={}){
  if(typeof purpose!=='string')throw TypeError()
  if(['group','seat','play'].includes(purpose))return layout(people,{...options,purpose})
  const g=graph(people,{...options,purpose})
  if(purpose==='pulse'){
    // Only return counts for pre-approved public options.
    const counts=new Map()
    for(const topic of new Set(options.menu??[])){
      const count=g.nodes.filter(p=>p.topics.includes(topic)).length
      if(count>=5)counts.set(topic,count)
    }
    return [...counts].sort((a,b)=>b[1]-a[1])
  }
  const result=match(g,{alpha:model.alpha})
  if(purpose!=='connection'||options.openRound!==true)return result
  return addOpenRound(g,people,result)
}

export function addOpenRound(g,people,result){
  const open=new Set(people.filter(p=>p.openRound===true).map(p=>p.id))
  const byId=new Map(g.nodes.map((p,i)=>[p.id,i]))
  const waiting=result.unmatched.filter(id=>open.has(id))
  const used=new Set()
  for(let r=0;r<waiting.length;r++){
    const a=waiting[r]
    if(used.has(a))continue
    const i=byId.get(a)
    for(let t=r+1;t<Math.min(waiting.length,r+65);t++){
      const b=waiting[t],j=byId.get(b)
      if(used.has(b)||!g.allowed(i,j)||g.nodes[i].met.has(b)||g.nodes[j].met.has(a))continue
      result.pairs.push({ids:[a,b],w:0,openRound:true})
      used.add(a);used.add(b)
      break
    }
  }
  result.unmatched=result.unmatched.filter(id=>!used.has(id))
  return result
}

// Explicit feedback for a directed topic alias. Keep state event-local.
// Caller must supply deduplicated, consented moderation judgements.
export function learn(state,from,to,approved){
  if(typeof approved!=='boolean'||![from,to].every(x=>typeof x==='string'&&x.length&&x.length<=100))throw TypeError()
  const next=new Map(state),key=JSON.stringify([from,to])
  const [yes,no]=next.get(key)??[0,0]
  next.set(key,[yes+Number(approved),no+Number(!approved)])
  return next
}
export function dictionary(state){
  const aliases=new Map(),conflict=new Set()
  for(const [key,[yes,no]] of state){
    const [from,to]=JSON.parse(key)
    if((yes+1)/(yes+no+2)<.9)continue
    if(aliases.has(from))conflict.add(from)
    aliases.set(from,to)
  }
  for(const t of conflict)aliases.delete(t)
  return aliases
}

// Feed seat neighbours into future group planning as a soft diversity cost.
// The caller passes only a current, trusted draft and revalidates before release.
export function planEvent(people,{seat,group,guard=true}={}){
  const seating=propose(people,'seat',seat)
  if(!seating.ok)return {ok:false,stage:'seat'}
  const neighbours=[]
  for(const row of seating.schedule[0])for(let i=1;i<row.length;i++){
    if(row[i-1]&&row[i])neighbours.push([row[i-1],row[i]])
  }
  const groups=propose(people,'group',{...group,history:[...(group?.history??[]),neighbours]})
  if(!groups.ok)return {ok:false,stage:'group'}
  if(!guard)return {ok:true,seating,groups}
  const base=propose(people,'group',group)
  if(!base.ok)return {ok:true,seating,groups}
  const key=(a,b)=>a<b?a+'|'+b:b+'|'+a
  const seats=new Set(neighbours.map(([a,b])=>key(a,b)))
  const topics=new Map(graph(people,{...group,purpose:'group'}).nodes.map(p=>[p.id,p.topics]))
  function audit(plan){
    const seen=new Set()
    for(const round of group?.history??[])for(const row of round)
      for(const a of row)for(const b of row)if(a<b)seen.add(key(a,b))
    let repeats=0,overlaps=0,hits=0
    for(const round of plan.schedule)for(const row of round)for(const a of row){
      if(row.some(b=>a!==b&&topics.get(a).some(t=>topics.get(b).includes(t))))hits++
      for(const b of row)if(a<b){
        const k=key(a,b)
        repeats+=Number(seen.has(k))
        overlaps+=Number(seats.has(k))
        seen.add(k)
      }
    }
    return {repeats,overlaps,hits}
  }
  const x=audit(base),y=audit(groups)
  const accept=y.repeats<=x.repeats&&y.hits>=x.hits&&y.overlaps<=x.overlaps
  return {ok:true,seating,groups:accept?groups:base,accepted:accept}
}
