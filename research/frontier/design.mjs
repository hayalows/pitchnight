// Only square rooms with implemented fields. An omitted parallel class
// stores entire connected components of the exclusion graph.
function field(q){
 if([2,3,5,7,11].includes(q))return [(x,y)=>(x+y)%q,(x,y)=>x*y%q];
 if(q===4||q===8){
  const poly=q===4?7:11; // x²+x+1 and x³+x+1 over F2
  return [(x,y)=>x^y,(x,y)=>{
   let z=0;
   while(y){if(y&1)z^=x;y>>=1;x<<=1;if(x&q)x^=poly}
   return z;
  }];
 }
 if(q===9){
  // a+bt over F3 with t² = -1
  const pack=(a,b)=>(a+12)%3+3*(b%3);
  return [(x,y)=>pack(x%3+y%3,Math.floor(x/3)+Math.floor(y/3)),(x,y)=>{
   const a=x%3,b=Math.floor(x/3),c=y%3,d=Math.floor(y/3);
   return pack(a*c-b*d,a*d+b*c);
  }];
 }
}
function components(ids,links){
 const map=new Map(ids.map(a=>[a,[]]));
 for(const [a,b] of links){map.get(a).push(b);map.get(b).push(a)}
 const seen=new Set,groups=[];
 for(const id of ids)if(!seen.has(id)){
  const g=[id];seen.add(id);
  for(const a of g)for(const b of map.get(a))if(!seen.has(b)){seen.add(b);g.push(b)}
  groups.push(g);
 }
 return groups.sort((a,b)=>b.length-a.length);
}
export function design(x,c,rows){
 const {size:q,rounds,blocks=[]}=x;
 if(x.history?.length||x.draft?.length)return null;
 const ids=rows.flat().filter(Boolean),f=field(q);
 if(f&&ids.length===q*q&&rounds<=q+Number(!blocks.length)){
  const {bins}=certificate(ids,q,blocks);
  if(!bins)return null;
  const [plus,times]=f,schedule=[];
  for(let t=0;t<rounds;t++){
   const r=Array.from({length:q},()=>[]);
   bins.forEach((g,i)=>g.forEach((a,j)=>r[t===q?i:plus(j,times(t,i))].push(a)));
   schedule.push(r);
  }
  if(x.mode==='orbit')spreadAcrossRounds(schedule,bins,c);
  return {schedule,construction:'field-'+q};
 }
 // If each allowed connected component is a clique of required size,
 // every group is forced. This diagnostic path never relaxes a block.
 if(ids.length%q===0&&blocks.length&&ids.length<=200){
  const links=[];
  for(const [i,a] of ids.entries())for(const b of ids.slice(0,i))if(c.allowed([a,b]))links.push([a,b]);
  const parts=components(ids,links);
  if(parts.every(g=>g.length===q&&c.allowed(g)))return {
   schedule:Array.from({length:rounds},()=>parts.map(g=>g.slice())),construction:'forced-cliques'};
 }
 return null;
}

// A permutation inside one hidden column preserves the complete pair multiset.
// Reject every loss in individual counts of rounds with a compatible peer.
function spreadAcrossRounds(schedule,bins,c){
 const n=c.n,compatible=new Uint8Array(n*n);
 for(let i=0;i<n;i++)for(let j=0;j<i;j++)
  compatible[i*n+j]=compatible[j*n+i]=Number(c.pair(c.ids[i],c.ids[j]).sem>0);
 const idx=a=>c.index.get(a);
 const rounds=schedule.slice(0,bins.length).map(r=>{
  const which=new Int16Array(n);
  const groups=r.map((g,i)=>g.map(a=>{which[idx(a)]=i;return idx(a)}));
  return {which,groups};
 });
 const d=new Int16Array(n);
 function add(g,sign){
  for(const a of g)for(const b of g)if(compatible[a*n+b]){d[a]+=sign;break}
 }
 function exchange(a,b,measure){
  for(const {groups,which} of rounds){
   const A=groups[which[a]],B=groups[which[b]];
   if(measure){add(A,-1);add(B,-1)}
   A[A.indexOf(a)]=b;B[B.indexOf(b)]=a;
   const u=which[a];which[a]=which[b];which[b]=u;
   if(measure){add(A,1);add(B,1)}
  }
 }
 for(let pass=0;pass<3;pass++){
  let changed=false;
  for(const g of bins)for(let i=1;i<g.length;i++)for(let j=0;j<i;j++){
   const a=idx(g[i]),b=idx(g[j]);
   d.fill(0);exchange(a,b,true);
   if(d.some(v=>v<0)||!d.some(v=>v>0))exchange(a,b,false);
   else changed=true;
  }
  if(!changed)break;
 }
 rounds.forEach(({groups},r)=>{schedule[r]=groups.map(g=>g.map(i=>c.ids[i]))});
}

// The certificate concerns GROUP rotation only, q rounds on q² distinct active
// guests. No prior rounds, fixed table locks or extra grouping constraints.
export function certificate(ids,q,blocks=[]){
 const present=new Set(ids);
 if(!field(q)||!Number.isInteger(q)||ids.length!==q*q||present.size!==q*q||
    !ids.every(id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(id))||
    !Array.isArray(blocks)||!blocks.every(e=>Array.isArray(e)&&e.length===2&&e[0]!==e[1]&&e.every(a=>present.has(a))))
  throw Error('certificate domain');
 const gs=components(ids,blocks),bins=Array.from({length:q},()=>[]);
 const failed=new Set;let states=0;
 function search(i){
  if(i===gs.length)return true;
  const state=i+':'+bins.map(b=>b.length).sort((a,b)=>a-b).join(',');
  if(failed.has(state))return false;
  states++;
  const tried=new Set,g=gs[i];
  for(const b of bins){
   const n=b.length;
   if(n+g.length>q||tried.has(n))continue;
   tried.add(n);b.push(...g);
   if(search(i+1))return true;
   b.length=n;
  }
  failed.add(state);return false;
 }
 const possible=search(0);
 return {possible,states,bins:possible?bins:null};
}
