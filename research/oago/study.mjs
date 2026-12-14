import {graph,match} from './core.mjs'
import {sample} from './data.mjs'
import fs from 'node:fs'
const grid=[0,1,3,6,9,15,25],totals=grid.map(()=>0)
for(let seed=1;seed<=3000;seed++){
  const g=graph(sample(seed,12+seed%42))
  grid.forEach((alpha,i)=>totals[i]+=match(g,{alpha}).score)
}
const alpha=grid[totals.indexOf(Math.max(...totals))]
fs.writeFileSync('model.json',JSON.stringify({grid,totals,alpha})+'\n')
for(let seed=40001;seed<=40500;seed++){
  const g=graph(sample(seed,16+seed%40)),edges=[]
  g.adj.forEach((row,i)=>{for(const [j,e] of row)if(i<j)edges.push([i,j,e.w])})
  const results=[{repair:false},{},{alpha}].map(opts=>{
    const t=performance.now(),m=match(g,opts)
    return [m.score,m.pairs.length,performance.now()-t]
  })
  console.log(JSON.stringify([seed,g.nodes.length,edges,results]))
}
