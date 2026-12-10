// OffScript Connection Engine v0.1. Deterministic, dependency-free, no personal data persistence.
const MAX=200;
const check=(x,m)=>{if(!x)throw Error(m)};
const int=(x,min,max,name)=>{check(Number.isInteger(x)&&x>=min&&x<=max,name+' out of range');return x};
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;
function rng(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)>>>0;let t=x;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}
function shuffle(a,r){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function prepare(input){
  check(Array.isArray(input.guests)&&input.guests.length>=2&&input.guests.length<=MAX,'Use 2–200 guests');
  const ids=new Set();const guests=input.guests.map(g=>{check(g&&typeof g.id==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(g.id)&&!ids.has(g.id),'Invalid or duplicate guest ID');ids.add(g.id);return {id:g.id,optIn:g.optIn===true,interests:[...new Set((Array.isArray(g.interests)?g.interests:[]).filter(x=>typeof x==='string'&&x.length<=40).slice(0,12).map(x=>x.trim().toLowerCase()).filter(Boolean))]}});
  function edges(xs,directed=false){check(xs===undefined||Array.isArray(xs)&&xs.length<=MAX*MAX,'Invalid pairs');return new Set((xs||[]).map(p=>{check(Array.isArray(p)&&p.length===2&&ids.has(p[0])&&ids.has(p[1])&&p[0]!==p[1],'Invalid pair');return directed?p[0]+'|'+p[1]:key(...p)}))}
  check(input.withdrawn===undefined||Array.isArray(input.withdrawn)&&input.withdrawn.every(x=>ids.has(x)),'Invalid withdrawals');
  const withdrawn=new Set(input.withdrawn||[]);
  return {guests:guests.filter(g=>!withdrawn.has(g.id)),avoid:edges(input.avoid),signals:edges(input.signals,true),declined:edges(input.declined,true)};
}
function pairs(group,fn){for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++)fn(group[i],group[j])}
function sizes(n,max){const k=Math.ceil(n/max);return Array.from({length:k},(_,i)=>Math.floor(n/k)+(i<n%k?1:0))}
function metrics(schedule,ids,avoid){const seen=new Set(),contacts=new Map(ids.map(id=>[id,new Set()]));let total=0,violations=0;for(const round of schedule)for(const group of round)pairs(group,(a,b)=>{const k=key(a,b);seen.add(k);contacts.get(a).add(b);contacts.get(b).add(a);total++;if(avoid.has(k))violations++});const counts=[...contacts.values()].map(x=>x.size);return {uniquePairs:seen.size,repeatPairs:total-seen.size,violations,minContacts:Math.min(...counts),maxContacts:Math.max(...counts),meanContacts:2*seen.size/ids.length,upperBound:Math.min(total,ids.length*(ids.length-1)/2),totalPairSlots:total}}
function better(a,b){return !b||a.violations<b.violations||a.violations===b.violations&&(a.uniquePairs>b.uniquePairs||a.uniquePairs===b.uniquePairs&&(a.minContacts>b.minContacts||a.minContacts===b.minContacts&&a.maxContacts-a.minContacts<b.maxContacts-b.minContacts))}
function randomPlan(ids,ss,rounds,r){return Array.from({length:rounds},()=>{const a=shuffle(ids,r);let i=0;return ss.map(s=>a.slice(i,i+=s))})}
function isPrime(q){if(q<2)return false;for(let i=2;i*i<=q;i++)if(q%i===0)return false;return true}
function affine(ids,q,rounds){return Array.from({length:rounds},(_,t)=>{const groups=Array.from({length:q},()=>[]);for(let x=0;x<q;x++)for(let y=0;y<q;y++){const b=t===q?x:(y+t*x)%q;groups[b].push(ids[x*q+y])}return groups})}
function greedy(ids,ss,rounds,avoid,r,maxTrials=18){
  const history=new Map(), schedule=[];
  for(let t=0;t<rounds;t++){
    let best=null, bestCost=Infinity;
    for(let trial=0;trial<maxTrials;trial++){
      const groups=ss.map(()=>[]), order=shuffle(ids,r);let cost=0,failed=false;
      for(const a of order){
        let pick=-1,score=Infinity,raw=0;
        for(let i=0;i<groups.length;i++){
          const group=groups[i];if(group.length>=ss[i]||group.some(b=>avoid.has(key(a,b))))continue;
          let penalty=0;for(const b of group)penalty+=history.get(key(a,b))||0;
          // Strong repeat penalty; filling groups evenly preserves options.
          const v=penalty*100+(group.length/ss[i])*2+r();
          if(v<score){score=v;pick=i;raw=penalty}
        }
        if(pick<0){failed=true;break}groups[pick].push(a);cost+=raw;
      }
      if(!failed&&cost<bestCost){best=groups;bestCost=cost;if(cost===0)break}
    }
    if(!best)return null;
    schedule.push(best);for(const group of best)pairs(group,(a,b)=>{const k=key(a,b);history.set(k,(history.get(k)||0)+1)});
  }
  return schedule;
}
function improve(schedule,ids,avoid,r,maxSteps=14000){
  const counts=new Map();for(const round of schedule)for(const group of round)pairs(group,(a,b)=>{const k=key(a,b);counts.set(k,(counts.get(k)||0)+1)});
  let repeat=Array.from(counts.values()).reduce((s,c)=>s+Math.max(0,c-1),0);
  for(let step=0;step<Math.min(maxSteps,ids.length*120)&&repeat>0;step++){
    const round=schedule[Math.floor(r()*schedule.length)];if(round.length<2)break;
    const i=Math.floor(r()*round.length),j=Math.floor(r()*round.length);if(i===j)continue;
    const A=round[i],B=round[j],ai=Math.floor(r()*A.length),bi=Math.floor(r()*B.length),a=A[ai],b=B[bi];
    if(A.some((x,k)=>k!==ai&&avoid.has(key(b,x)))||B.some((x,k)=>k!==bi&&avoid.has(key(a,x))))continue;
    const changes=new Map();function add(x,y,d){const k=key(x,y);changes.set(k,(changes.get(k)||0)+d)}
    for(let k=0;k<A.length;k++)if(k!==ai){add(a,A[k],-1);add(b,A[k],1)}
    for(let k=0;k<B.length;k++)if(k!==bi){add(b,B[k],-1);add(a,B[k],1)}
    let delta=0;for(const [k,d] of changes){const c=counts.get(k)||0;delta+=Math.max(0,c+d-1)-Math.max(0,c-1)}
    if(delta<0||(delta===0&&r()<0.04)){A[ai]=b;B[bi]=a;repeat+=delta;for(const [k,d] of changes){const c=(counts.get(k)||0)+d;if(c)counts.set(k,c);else counts.delete(k)}}
  }
  return schedule
}
export function plan(input){
  const {guests,avoid}=prepare(input),ids=guests.map(g=>g.id);check(ids.length>=2,'Not enough active guests');
  const size=int(input.size,2,12,'Group size'),rounds=int(input.rounds,1,12,'Rounds'),seed=int(input.seed??42,0,4294967295,'Seed'),ss=sizes(ids.length,size);
  const r=rng(seed), baselineSchedule=randomPlan(ids,ss,rounds,r),baseline=metrics(baselineSchedule,ids,avoid);
  let best=null,bm=null,algorithm='greedy + swap search';
  if(!avoid.size&&ids.length===size*size&&isPrime(size)&&rounds<=size+1){best=affine(shuffle(ids,r),size,rounds);bm=metrics(best,ids,avoid);algorithm='exact prime-field construction'}
  else{
    if(!baseline.violations){best=baselineSchedule;bm=baseline;algorithm='random baseline'}
    const constrained=input.bounded===true&&ids.length*size*rounds>5000;for(let k=0;k<(constrained?2:8);k++){let s=greedy(ids,ss,rounds,avoid,r,constrained?4:18);if(!s)continue;s=improve(s,ids,avoid,r,constrained?500:14000);const m=metrics(s,ids,avoid);if(m.violations===0&&better(m,bm)){best=s;bm=m;algorithm='greedy + swap search'}if(bm&&bm.repeatPairs===0)break}
  }
  if(!best)return {ok:false,error:'No safe schedule found within search budget. Reduce constraints or change group size; infeasibility is not proven.'};
  return {ok:true,algorithm,schedule:best,metrics:bm,baseline,groupSizes:ss,seed,optimalUniquePairs:bm.uniquePairs===bm.upperBound}
}
export function connections(input){const {guests,avoid,signals,declined}=prepare(input);const ids=guests.filter(g=>g.optIn).map(g=>g.id).sort(),out=[];pairs(ids,(a,b)=>{if(!avoid.has(key(a,b))&&!declined.has(a+'|'+b)&&!declined.has(b+'|'+a)&&signals.has(a+'|'+b)&&signals.has(b+'|'+a))out.push([a,b])});return {ok:true,pairs:out}}
export function recommend(input){const {guests,avoid,declined}=prepare(input),a=guests.find(x=>x.id===input.actor&&x.optIn);check(a,'Active opted-in participant required');const out=guests.filter(b=>b.optIn&&b.id!==a.id&&!avoid.has(key(a.id,b.id))&&!declined.has(a.id+'|'+b.id)&&!declined.has(b.id+'|'+a.id)).map(b=>{const shared=a.interests.filter(x=>b.interests.includes(x));const total=new Set([...a.interests,...b.interests]).size;return {id:b.id,sharedInterests:shared,score:total?shared.length/total:0}}).sort((x,y)=>y.score-x.score||x.id.localeCompare(y.id));return {ok:true,recommendations:out.slice(0,8)}}
export function execute(input){try{check(input&&typeof input==='object','Invalid input');if(input.action==='plan')return plan(input);if(input.action==='connections')return connections(input);if(input.action==='recommend')return recommend(input);throw Error('Unknown action')}catch(e){return {ok:false,error:e.message}}}
