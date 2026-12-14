import {graph} from '../core.mjs'
import {layout} from '../layout.mjs'

// Byte kernel for full rectangular rooms without hard placement constraints.
// 0..36 weight, bit 6 exact anchor, bit 7 previous contact.
export function fast(people,options={}){
  const {size:k=5,rounds=1,seed=42,purpose='group',budget=32,polish=true}=options
  const seat=purpose==='seat'
  const fallback=()=>layout(people,options)
  if(!['group','play','seat'].includes(purpose)||options.capacity!=null||
     ![k,rounds,seed,budget].every(Number.isSafeInteger)||k<2||k>12||
     rounds<1||rounds>24||budget<0||budget>256||people.length>5000)return fallback()
  const {nodes,adj}=graph(people,{...options,purpose}),n=nodes.length
  if(!n||n%k||nodes.some(p=>p.allow||p.deny.size||p.requires.size))return fallback()
  const pos=new Map(nodes.map((p,i)=>[p.id,i]))
  const code=new Uint8Array(n*n),choices=[]
  function remember(i,j){
    if(i===undefined||j===undefined||i===j)return
    code[i*n+j]|=128;code[j*n+i]|=128
  }
  for(let i=0;i<n;i++){
    choices.push([...adj[i].keys()])
    for(const [j,e] of adj[i])code[i*n+j]=e.w|(e.shared?64:0)
  }
  nodes.forEach((p,i)=>{for(const id of p.met)remember(i,pos.get(id))})
  for(const r of options.history??[])for(const row of r)
    for(const a of row)for(const b of row)remember(pos.get(a),pos.get(b))
  let state=seed
  const draw=m=>((state=(Math.imul(state,1664525)+1013904223)>>>0)*m/4294967296)|0
  const slots=new Int32Array(n),at=new Int32Array(n),values=new Int32Array(n/k)
  const schedule=[]
  function value(r){
    let hits=0,v=0
    const stop=r+k
    for(let s=r;s<stop-1;s++){
      const offset=slots[s]*n
      for(let t=s+1;t<(seat?s+2:stop);t++){
        const c=code[offset+slots[t]]
        if(c&64)hits|=(1<<(s-r))|(1<<(t-r))
        v+=(c&63)-(c>>7)*1000000
      }
    }
    while(hits){v+=4096;hits&=hits-1}
    return v
  }
  function swap(s,t){
    const a=(s/k)|0,b=(t/k)|0
    if(s===t||(!seat&&a===b))return
    const i=slots[s],j=slots[t]
    slots[s]=j;slots[t]=i
    const x=value(a*k),y=a===b?x:value(b*k)
    if(x+y>values[a]+values[b]){
      at[i]=t;at[j]=s;values[a]=x;values[b]=y
    }else{slots[s]=i;slots[t]=j}
  }
  for(let r=0;r<rounds;r++){
    for(let i=0;i<n;i++){
      const j=draw(i+1)
      slots[i]=slots[j];slots[j]=i
    }
    for(let i=0;i<n;i++)at[slots[i]]=i
    for(let i=0;i<n;i+=k)values[i/k]=value(i)
    for(let step=0;step<n*budget;step++){
      const s=draw(n),list=choices[slots[s]]
      let t=draw(n)
      if(step%2&&list.length){
        const near=at[list[draw(list.length)]],d=near%k
        if(seat)t=near+(d===0?1:d===k-1?-1:draw(2)?1:-1)
        else t=near-d+(d+1+draw(k-1))%k
      }
      swap(s,t)
    }
    // Focus remaining effort on unsupported guests and repeated contacts.
    if(polish)for(let pass=0;pass<2;pass++){
      for(let s=0;s<n;s++){
        const a=s-s%k,i=slots[s]
        let hit=false
        for(let t=a;t<a+k;t++)if((!seat||Math.abs(s-t)===1)&&(code[i*n+slots[t]]&64))hit=true
        if(!hit&&choices[i].length){
          for(const j of choices[i]){
            const t=at[j],b=t-t%k
            for(let u=b;u<b+k&&at[i]===s;u++)if(!seat||Math.abs(t-u)===1)swap(s,u)
            if(at[i]!==s)break
          }
        }
        if(values[a/k]<0&&n<=256)for(let t=0;t<n&&values[a/k]<0;t++)swap(s,t)
      }
    }
    const round=[]
    for(let a=0;a<n;a+=k){
      round.push(Array.from(slots.subarray(a,a+k),i=>nodes[i].id))
      for(let s=a;s<a+k;s++)for(let t=s+1;t<(seat?s+2:a+k);t++)remember(slots[s],slots[t])
    }
    schedule.push(round)
  }
  return {ok:true,schedule}
}
