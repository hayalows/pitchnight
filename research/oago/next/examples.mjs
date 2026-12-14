import {sample} from '../data.mjs'
import {graph} from '../core.mjs'
for(let seed=600000;seed<602500;seed++){
  const g=graph(sample(seed,12+seed%45)),edges=[]
  g.adj.forEach((row,i)=>{for(const [j,e] of row)if(i<j)edges.push([i,j,e.w])})
  console.log(JSON.stringify([seed,g.nodes.length,edges]))
}
