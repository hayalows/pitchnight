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
  const bins=Array.from({length:q},()=>[]);
  for(const g of components(ids,blocks)){
   const col=bins.find(b=>b.length+g.length<=q);
   if(!col)return null;
   col.push(...g);
  }
  const [plus,times]=f,schedule=[];
  for(let t=0;t<rounds;t++){
   const r=Array.from({length:q},()=>[]);
   bins.forEach((g,i)=>g.forEach((a,j)=>r[t===q?i:plus(j,times(t,i))].push(a)));
   schedule.push(r);
  }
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
