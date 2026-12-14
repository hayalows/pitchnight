// Pure, event-local computations. Results are private proposals only.
const valid = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id)
const norm = s => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ')
const intersects = (a,b) => a.some(t=>b.includes(t))
function requireValid(ok){ if(!ok) throw Error('Invalid OAGO input') }

export function graph(people,{aliases=new Map(),window=24,wordHints=true,purpose='connection'}={}){
  requireValid(['connection','group','seat','play','passport','pulse'].includes(purpose)
    && Number.isInteger(window) && window>0 && window<=256 && people.length<=20000)
  const ids=new Set(), nodes=[]
  for(const p of people){
    requireValid(valid(p.id)&&!ids.has(p.id))
    ids.add(p.id)
    if(p.active!==true || p.permissions?.[purpose]!==true || p.revoked) continue
    const list=k=>{
      const a=p[k]===undefined?[]:p[k]
      requireValid(Array.isArray(a)&&a.every(valid))
      return new Set(a)
    }
    const tags=k=>{
      if(p.personalize!==true) return []
      const a=p[k]===undefined?[]:p[k]
      requireValid(Array.isArray(a)&&a.length<=24&&a.every(x=>typeof x==='string'&&x.length<=100))
      return [...new Set(a.map(norm).filter(Boolean).map(t=>aliases.get(t)??t))]
    }
    const topics=tags('interests')
    nodes.push({id:p.id,topics,words:wordHints?[...new Set(topics.flatMap(t=>t.split(' ').filter(s=>s.length>=4)))]:[],
      offers:tags('offers'),needs:tags('needs'),goals:tags('goals'),
      likes:list('likes'),met:list('met'),deny:new Set([...list('blocks'),...list('declined')]),
      allow:p.allow===undefined?null:list('allow'),requires:list('requires')})
  }
  const n=nodes.length, adj=nodes.map(()=>new Map()),index=new Map()
  function allowed(i,j){
    const a=nodes[i],b=nodes[j]
    return i!==j && !a.deny.has(b.id)&&!b.deny.has(a.id)
      && (!a.allow||a.allow.has(b.id))&&(!b.allow||b.allow.has(a.id))
  }
  function post(k,i){
    if(!index.has(k)) index.set(k,[])
    index.get(k).push(i)
  }
  nodes.forEach((p,i)=>{
    for(const k of ['topics','words','goals','offers','needs'])
      for(const t of p[k]) post((k==='offers'?'needs':k)+':'+t,i)
    post('id:'+p.id,i)
    for(const id of p.likes) post('id:'+id,i)
  })
  let evaluated=0
  function visit(i,j){
    if(!allowed(i,j)||adj[i].has(j)) return
    evaluated++
    const a=nodes[i],b=nodes[j],mutual=a.likes.has(b.id)&&b.likes.has(a.id)
    if(purpose==='passport'&&!mutual) return
    const shared=intersects(a.topics,b.topics),related=!shared&&intersects(a.words,b.words)
    const complementary=+intersects(a.needs,b.offers)+ +intersects(b.needs,a.offers)
    const goal=intersects(a.goals,b.goals), repeat=a.met.has(b.id)||b.met.has(a.id)
    const w=8*shared+2*related+6*complementary+4*goal+12*mutual-10*repeat
    if(w<=0)return
    const edge={i,j,w,shared,related,complementary,goal,mutual,repeat}
    adj[i].set(j,edge)
    adj[j].set(i,edge)
  }
  if(n<=256){
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)visit(i,j)
  }else{
    for(const [k,L] of index){
      if(k.startsWith('id:'))continue
      L.forEach((i,r)=>{
        for(let d=1;d<=Math.min(window,L.length-1);d++)visit(i,L[(r+d)%L.length])
      })
    }
    const positions=new Map(nodes.map((p,i)=>[p.id,i]))
    nodes.forEach((p,i)=>{for(const id of p.likes)if(positions.has(id))visit(i,positions.get(id))})
  }
  return {nodes,adj,allowed,evaluated,purpose}
}

// Priority model learned offline. Local changes always use original utility.
export function match({nodes,adj,purpose},{alpha=0,repair=true,priority}={}){
  requireValid(['connection','passport'].includes(purpose)&&Number.isFinite(alpha))
  const mate=new Int32Array(nodes.length).fill(-1),edges=[]
  const link=(i,j)=>{mate[i]=j;mate[j]=i}
  adj.forEach((row,i)=>{
    for(const [j,e] of row)if(i<j)
      edges.push([i,j,priority?priority(i,j,e.w):e.w+alpha*(1/row.size+1/adj[j].size)])
  })
  edges.sort((a,b)=>b[2]-a[2])
  for(const [i,j] of edges)if(mate[i]<0&&mate[j]<0)link(i,j)
  const weight=(i,j)=>adj[i].get(j)?.w??-Infinity
  if(repair)for(let pass=0;pass<2;pass++){
    for(const [i,j] of edges){
      const a=mate[i],b=mate[j]
      if(a===j) continue
      if(a>=0&&b>=0){
        if(weight(i,j)+weight(a,b)>weight(i,a)+weight(j,b)){
          link(i,j);link(a,b)
        }
      }else if(a!==b){
        const free=a<0?i:j, used=a<0?j:i, other=mate[used]
        for(const k of adj[other].keys()){
          if(mate[k]<0&&k!==free&&weight(free,used)+weight(other,k)>=weight(used,other)){
            link(free,used);link(other,k);break
          }
        }
      }
    }
  }
  const pairs=[],unmatched=[]
  let score=0
  mate.forEach((j,i)=>{
    if(j<0)unmatched.push(nodes[i].id)
    if(i<j){
      const {w,shared,related,complementary,goal}=adj[i].get(j)
      score+=w
      pairs.push({ids:[nodes[i].id,nodes[j].id],w,shared,related,complementary,goal})
    }
  })
  return {pairs,unmatched,score}
}
