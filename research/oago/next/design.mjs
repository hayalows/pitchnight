import {graph} from '../core.mjs'

export function lower(n,q,rounds=3){
  const a=Math.floor(n/(q*q)),extra=n-a*q*q
  return (rounds-1)*(q*q*a*(a-1)/2+extra*a)
}

// Choose a q-by-q Latin square and d-regular subset of cells.
// Each selected cell adds one person to all three incident groups.
export function template(q,k){
  if(!Number.isInteger(q)||q<1||!Number.isInteger(k)||k<2||q*k>5000)throw RangeError()
  const a=Math.floor(k/q),d=k%q
  const extend=q%2===0&&d%2===1
  if(extend&&(q===2||(d!==1&&d!==q-1)))return null
  const out=[]
  for(let x=0;x<q;x++)for(let y=0;y<q;y++){
    let z=(x+y)%q,extra=(y+q-x)%q<d
    if(extend){
      const last=q-1
      z=x===y?last:x===last?(2*y)%last:y===last?(2*x)%last:(x+y)%last
      const diagonal=x===last?y===last:y===(x+1)%last
      extra=d===1?diagonal:!diagonal
    }
    for(let m=0;m<a+Number(extra);m++)out.push([x,y,z])
  }
  return out
}

// Relabel all three rounds together. The incidence pattern and proof survive.
export function design(people,{size=5,seed=42,budget=20,aliases,history=[]}={}){
  const {nodes,adj}=graph(people,{purpose:'group',aliases,wordHints:false}),n=nodes.length,q=n/size
  if(!Number.isSafeInteger(size)||size<2||size>32||!Number.isInteger(q)||!q||n>5000||
    !Number.isSafeInteger(budget)||budget<0||budget>128||!Number.isSafeInteger(seed)||
    history.length||nodes.some(p=>p.requires.size||p.met.size||p.deny.size||p.allow))
    return {ok:false,reason:'unsupported'}
  const cells=template(q,size)
  if(!cells)return {ok:false,reason:'unsupported'}
  const rows=Array.from({length:3*q},()=>[])
  const incident=cells.map((triple,i)=>triple.map((v,r)=>{
    const j=v+q*r
    rows[j].push(i)
    return j
  }))
  let state=seed
  const draw=m=>((state=(Math.imul(state,1664525)+1013904223)>>>0)*m/4294967296)|0
  const label=nodes.map((_,i)=>i)
  for(let i=n-1;i>0;i--){
    const j=draw(i+1)
    ;[label[i],label[j]]=[label[j],label[i]]
  }
  function value(r){
    const row=rows[r]
    let v=0
    for(const i of row){
      let hit=false
      for(const j of row)if(i!==j){
        const edge=adj[label[i]].get(label[j])
        if(edge?.shared)hit=true
        if(i<j)v+=edge?.w??0
      }
      if(hit)v+=200000
    }
    return v
  }
  const cache=rows.map((_,r)=>value(r))
  for(let step=0;step<budget*n;step++){
    const i=draw(n),j=draw(n)
    if(i===j)continue
    const affected=[...new Set([...incident[i],...incident[j]])]
    ;[label[i],label[j]]=[label[j],label[i]]
    const next=affected.map(value)
    if(affected.reduce((s,r,h)=>s+next[h]-cache[r],0)>0)
      affected.forEach((r,h)=>{cache[r]=next[h]})
    else [label[i],label[j]]=[label[j],label[i]]
  }
  return {ok:true,minimumRepeats:lower(n,q),schedule:[0,1,2].map(t=>
    rows.slice(q*t,q*t+q).map(row=>row.map(i=>nodes[label[i]].id)))}
}
