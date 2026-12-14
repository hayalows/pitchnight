import {graph} from './core.mjs'

// Each row is a group or a row of seats. Seat constraints apply to adjacent seats.
// Slot indices are zero-based. No partial schedule escapes on failure.
export function layout(people,{purpose='group',size=5,rounds=1,seed=42,
  features=[],capacity,history=[],budget=32,...opts}={}){
  const g=graph(people,{purpose,...opts}),{nodes,adj,allowed}=g,n=nodes.length
  const seat=purpose==='seat',cap=capacity??n
  if(!['group','seat','play'].includes(purpose)||![size,rounds,cap,budget,seed].every(Number.isSafeInteger)
    ||size<2||size>32||rounds<1||rounds>24||cap<n||cap>20000||(!seat&&cap!==n)
    ||budget<0||budget>256||n<2)return {ok:false}
  let state=seed
  const draw=k=>((state=(Math.imul(state,1664525)+1013904223)>>>0)*k/4294967296)|0
  const seen=nodes.map(p=>new Set(p.met)),schedule=[]
  for(const round of history)for(const row of round)for(const id of row){
    const i=nodes.findIndex(p=>p.id===id)
    if(i>=0)for(const x of row)seen[i].add(x)
  }
  const fits=(i,s)=>i<0||[...nodes[i].requires].every(t=>features[s]?.includes(t)===true)
  const rows=Math.ceil(cap/size),widths=Array.from({length:rows},(_,r)=>
    seat?Math.min(size,cap-r*size):Math.floor(cap/rows)+ +(r<cap%rows))
  const start=[],rowAt=[]
  widths.forEach((w,r)=>{start.push(rowAt.length);for(let j=0;j<w;j++)rowAt.push(r)})
  const peers=Array.from({length:cap},(_,s)=>{
    const r=rowAt[s]
    return Array.from({length:widths[r]},(_,i)=>start[r]+i).filter(t=>seat?Math.abs(t-s)===1:t!==s)
  })
  for(let round=0;round<rounds;round++){
    let slots
    function legal(s,i){
      return fits(i,s)&&peers[s].every(t=>slots[t]<0||allowed(i,slots[t]))
    }
    let complete=false
    for(let trial=0;trial<12&&!complete;trial++){
      slots=new Int32Array(cap).fill(-1)
      const open=Array.from({length:cap},(_,i)=>i)
      for(let i=cap-1;i>0;i--){
        const j=draw(i+1)
        ;[open[i],open[j]]=[open[j],open[i]]
      }
      const order=nodes.map((p,i)=>[i,p.requires.size,p.deny.size,draw(n)])
        .sort((a,b)=>b[1]-a[1]||b[2]-a[2]||a[3]-b[3])
      complete=true
      for(const [i] of order){
        let j=open.length-1
        while(j>=0&&!legal(open[j],i))j--
        if(j<0){complete=false;break}
        slots[open[j]]=i
        open[j]=open.at(-1)
        open.pop()
      }
    }
    if(!complete)return {ok:false,round}
    // A repeated encounter costs more than any affinity gain in a two-row move.
    function value(r){
      let score=0
      for(let s=start[r];s<start[r]+widths[r];s++){
        const i=slots[s]
        if(i<0)continue
        let anchor=false
        for(const t of peers[s]){
          const j=slots[t]
          if(j<0)continue
          const edge=adj[i].get(j)
          if(edge?.shared)anchor=true
          if(t>s){
            if(seen[i].has(nodes[j].id)||seen[j].has(nodes[i].id))score-=1000000
            score+=edge?.w??0
          }
        }
        if(anchor)score+=4096
      }
      return score
    }
    const values=widths.map((_,r)=>value(r))
    for(let k=0;k<cap*budget;k++){
      const s=draw(cap),t=draw(cap),a=rowAt[s],b=rowAt[t],i=slots[s],j=slots[t]
      if(i===j||(!seat&&a===b))continue
      slots[s]=j;slots[t]=i
      if((j<0||legal(s,j))&&(i<0||legal(t,i))){
        const x=value(a),y=a===b?x:value(b)
        if(x+y>values[a]+values[b]){values[a]=x;values[b]=y;continue}
      }
      slots[s]=i;slots[t]=j
    }
    for(let s=0;s<cap;s++)if(slots[s]>=0){
      if(!legal(s,slots[s]))throw Error('Invalid layout')
      for(const t of peers[s])if(slots[t]>=0)seen[slots[s]].add(nodes[slots[t]].id)
    }
    schedule.push(widths.map((w,r)=>Array.from(slots.slice(start[r],start[r]+w),i=>nodes[i]?.id??null)))
  }
  return {ok:true,schedule}
}
