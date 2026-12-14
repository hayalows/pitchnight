export function sample(seed,n,noise=true){
  let x=seed
  const rand=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0; x^=x>>>13; return (x>>>0)/4294967296}
  const topic=()=> 't'+Math.floor(rand()**(1+seed%3)*Math.max(8,n/2))
  const person=()=>['p'+Math.floor(rand()*n)]
  return Array.from({length:n},(_,i)=>({
    id:'p'+i,active:!noise||rand()>.05,permissions:{connection:!noise||rand()>.1,seat:true,group:true},
    personalize:true,interests:noise&&rand()<.18?[]:[topic(),topic()],
    needs:noise&&rand()<.45?[topic()]:[],offers:noise&&rand()<.45?[topic()]:[],
    blocks:noise&&rand()<.3?person():[],met:noise?person():[],likes:noise?person():[]
  }))
}
