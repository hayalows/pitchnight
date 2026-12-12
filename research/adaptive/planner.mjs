// Pure offline proposal. Input is the organizer's current snapshot, never a change log.
const check = (ok, message) => { if (!ok) throw Error(message) }
const valid = s => typeof s==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s)
const int = n => Number.isSafeInteger(n) && n>=0
const edge = (a,b) => a<b ? a+'|'+b : b+'|'+a
const pairs = function* (g) {
  for(let i=0;i<g.length;i++) for(let j=0;j<i;j++) yield [g[i],g[j]]
}
const flat = groups => groups.flat().filter(a=>a!==null)
function validate(groups) {
  check(Array.isArray(groups) && groups.every(g=>Array.isArray(g)&&g.length<=12),'shape')
  const ids=flat(groups)
  check(ids.every(valid)&&new Set(ids).size===ids.length,'duplicate or invalid assignment')
}

// Integer-minute dynamic program. Keep protected starts, minimum durations and hard close.
// For each reachable finish minute only the highest utility prefix is needed.
export function timetable({now,end,activities}) {
  check(int(now)&&int(end)&&end>=now&&end-now<=1440&&activities.length<=48,'clock')
  let states=new Map([[now,{value:0,slots:[]}]])
  const keys=new Set()
  for(const {id,start,min,duration,weight=1,fixed=false,optional=false} of activities) {
    check(valid(id)&&!keys.has(id)&&[start,min,duration,weight].every(int)&&
      min>0&&min<=duration&&duration<=1440&&weight<=1000&&
      typeof fixed==='boolean'&&typeof optional==='boolean'&&!(fixed&&optional),'activity')
    keys.add(id)
    const next=new Map()
    for(const [time,p] of states) {
      const at=Math.max(time,start)
      function add(finish,value,slot) {
        if(value>(next.get(finish)?.value??-Infinity))
          next.set(finish,{value,slots:[...p.slots,slot]})
      }
      if(optional) add(time,p.value,{id,skipped:true})
      if(fixed && at!==start) continue
      for(let d=Math.min(duration,end-at);d>=min;d--)
        add(at+d,p.value+d*weight-(at!==start?1:0),{id,start:at,duration:d})
    }
    states=next
  }
  return [...states.values()].sort((a,b)=>b.value-a.value)[0]??null
}

function context(x) {
  check(int(x.revision)&&Array.isArray(x.guests)&&x.guests.length<=10000,'snapshot')
  const people=new Map(), units=new Map()
  for(const g of x.guests) {
    check(valid(g.id)&&!people.has(g.id)&&!g.revoked&&!g.withdrawn&&g.active!==false,'roster')
    check(g.party==null||valid(g.party),'party')
    check(g.fixed==null||int(g.fixed),'fixed')
    check(g.access==null||typeof g.access==='boolean','access')
    const topics=g.consent===true ? g.interests??[] : []
    check(Array.isArray(topics)&&topics.length<=12&&topics.every(t=>typeof t==='string'&&t.length<=64),'interests')
    people.set(g.id,{fixed:g.fixed,access:g.access,topics:new Set(topics)})
    const key=g.party==null?'solo:'+g.id:'party:'+g.party
    if(!units.has(key)) units.set(key,[])
    units.get(key).push(g.id)
  }
  const banned=new Set(),seen=new Set(),degree=new Map(),neighbors=new Set()
  for(const p of x.blocks??[]) {
    check(Array.isArray(p)&&p.length===2&&p.every(valid)&&p[0]!==p[1],'block')
    banned.add(edge(...p))
  }
  function record(groups) {
    for(const group of groups) for(const [a,b] of pairs(group)) {
      const k=edge(a,b)
      if(!seen.has(k)&&people.has(a)&&people.has(b)) {
        seen.add(k)
        for(const id of [a,b]) degree.set(id,(degree.get(id)??0)+1)
      }
    }
  }
  for(const r of x.history??[]) { validate(r); record(flatRound(r)) }
  function flatRound(r) {return r.map(g=>g.filter(Boolean))}
  function common(a,b) {
    for(const t of people.get(a).topics) if(people.get(b).topics.has(t)) return true
    return false
  }
  return {people,units:[...units.values()],banned,seen,degree,neighbors,record,common}
}

// Enumerate row occupants to displace, then solve the nested seat eligibility
// sets (fixed, accessible, ordinary). Try to keep each incumbent at their slot.
function place(ids,slots,people,old) {
  const free=new Set(slots.filter(s=>!s.closed)), result=new Map()
  const eligible=(a,s)=>s&&(!people.get(a).access||s.access)
  for(const a of ids) {
    const f=people.get(a).fixed
    if(f==null) continue
    const s=slots.find(s=>s.index===f)
    if(!free.has(s)||!eligible(a,s)) return null
    result.set(s.index,a);free.delete(s)
  }
  for(const access of [true,false]) {
    const rest=ids.filter(a=>people.get(a).fixed==null&&!!people.get(a).access===access)
    const pending=[]
    for(const a of rest) {
      const s=slots.find(s=>s.index===old.get(a))
      if(free.has(s)&&eligible(a,s)) {result.set(s.index,a);free.delete(s)}
      else pending.push(a)
    }
    for(const a of pending) {
      const s=[...free].filter(s=>eligible(a,s)).sort((l,r)=>
        Number(ids.includes(l.prior))-Number(ids.includes(r.prior))||
        Number(!!l.access)-Number(!!r.access))[0]
      if(!s) return null
      result.set(s.index,a);free.delete(s)
    }
  }
  return slots.map(s=>result.get(s.index)??null)
}

function repair(c, prior, bins, seating, budget) {
  validate(prior)
  const {people,units,banned,seen,neighbors,degree,common}=c
  const old=new Map(),home=new Map()
  let index=0
  prior.forEach((g,i)=>g.forEach(a=>{
    if(people.has(a)){old.set(a,index);home.set(a,i)}
    index++
  }))
  const containers=bins.map(()=>[]), pending=[]
  function fit(i,list) {
    const ids=list.flat()
    if(ids.length>bins[i].length) return null
    for(const [a,b] of pairs(ids)) if(banned.has(edge(a,b))) return null
    return seating?place(ids,bins[i],people,old):ids
  }
  const priority=u=>100*Number(seating&&u.some(a=>people.get(a).fixed!=null))+
    20*Number(seating&&u.some(a=>people.get(a).access))+u.length
  const ordered=units.slice().sort((a,b)=>priority(b)-priority(a))
  for(const u of ordered) {
    const i=home.get(u[0])
    if(i!=null&&containers[i]&&u.every(a=>home.get(a)===i)&&fit(i,[...containers[i],u]))
      containers[i].push(u)
    else pending.push(u)
  }
  function score(g,i) {
    let value=0
    for(let j=0;j<g.length;j++) {
      const a=g[j]
      if(!a) continue
      if(home.has(a)&&(seating?old.get(a)!==bins[i][j].index:home.get(a)!==i)) value-=10000
      if(seating&&bins[i][j].access&&!people.get(a).access) value-=2
      for(let k=0;k<j;k++) {
        const b=g[k]
        if(!b||seating&&k!==j-1) continue
        const key=edge(a,b)
        value+=seen.has(key)?-20:4+4/(1+(degree.get(a)??0))+4/(1+(degree.get(b)??0))
        if(common(a,b)) value+=3
        if(neighbors.has(key)) value-=5
      }
    }
    return value
  }
  // Iterative deepening by displaced parties. Keep unchanged bins outside the search.
  const layouts=containers.map((list,i)=>fit(i,list))
  function search(queue,left,locked) {
    if(!queue.length) return true
    if(++budget.nodes>budget.limit) return false
    const [u,...rest]=queue,choices=[]
    for(let i=0;i<bins.length;i++) {
      const here=containers[i]
      const baseline=score(layouts[i],i)
      function consider(drop) {
        if(++budget.checks>budget.maxChecks) return false
        const list=here.filter(v=>!drop.includes(v)).concat([u])
        const g=fit(i,list)
        if(!g) return false
        choices.push({i,list,g,drop,value:score(g,i)-baseline-10000*drop.length})
        return true
      }
      if(consider([])||!left) continue
      const movable=here.filter(v=>!locked.has(v))
      for(let j=0;j<movable.length;j++) {
        if(consider([movable[j]])||left<2) continue
        for(let k=0;k<j;k++) consider([movable[j],movable[k]])
      }
    }
    choices.sort((a,b)=>b.value-a.value)
    for(const {i,list,g,drop} of choices) {
      const prev=containers[i],layout=layouts[i]
      containers[i]=list;layouts[i]=g;locked.add(u)
      if(search([...drop,...rest],left-drop.length,locked)) return true
      locked.delete(u);containers[i]=prev;layouts[i]=layout
      if(budget.nodes>budget.limit||budget.checks>budget.maxChecks) return false
    }
    return false
  }
  for(let depth=0;depth<=3;depth++) if(search(pending,depth,new Set())) return layouts
  return null
}

export function propose(x) {
  const c=context(x), actions=[], budget={nodes:0,checks:0,limit:3000,maxChecks:250000}
  const hold=reason=>({status:'hold',revision:x.revision,reason,actions:[reason],budget})
  const clock=timetable(x)
  if(!clock) return hold('Review the fixed times or extend the closing time.')
  let index=0
  validate(x.rows)
  const closed=new Set(x.closed??[]),access=new Set(x.accessible??[])
  const bins=x.rows.map(g=>g.map(prior=>({prior,index,access:access.has(index),closed:closed.has(index++)})))
  check([...closed,...access].every(i=>int(i)&&i<index),'venue')
  if(index-closed.size<c.people.size) return hold('Open more seats or pause admission.')
  const rows=repair(c,x.rows,bins,true,budget)
  if(!rows) return hold('Review seat locks, parties, access and exclusions.')
  for(const row of rows) for(let j=1;j<row.length;j++)
    if(row[j]&&row[j-1]) c.neighbors.add(edge(row[j],row[j-1]))
  const reserve=rows.flat().filter((a,i)=>!a&&access.has(i)&&!closed.has(i)).length
  if(reserve<(x.expectedAccess??0)) actions.push('Confirm additional accessible seating before arrivals.')
  const rounds=[]
  for(const slot of clock.slots) {
    const activity=x.activities.find(a=>a.id===slot.id)
    if(slot.skipped) {actions.push('Review skipping '+slot.id);continue}
    if(slot.start!==activity.start||slot.duration!==activity.duration) actions.push('Review timing for '+slot.id)
    if(!activity.groups) continue
    const caps=activity.capacities
    check(Array.isArray(caps)&&caps.every(n=>int(n)&&n>0&&n<=12),'group capacity')
    const groups=repair(c,activity.groups,caps.map(n=>Array(n)),false,budget)
    if(!groups) return hold('Review group capacity or exclusions for '+slot.id)
    const opportunities=[]
    for(const g of groups) for(const [a,b] of pairs(g))
      if(!c.seen.has(edge(a,b))&&c.common(a,b)) opportunities.push([a,b])
    c.record(groups)
    if(groups.some(g=>g.length===1)) actions.push('Review solo participation in '+slot.id)
    rounds.push({id:slot.id,groups,opportunities})
  }
  return {status:'review',revision:x.revision,rows,rounds,slots:clock.slots,actions,budget}
}
