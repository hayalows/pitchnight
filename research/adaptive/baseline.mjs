// Import the original Frontier wrapper from a separate pinned checkout.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const root = process.env.FRONTIER
if (!root) throw Error('Set FRONTIER to the pinned Frontier checkout')
const {solve} = await import(pathToFileURL(resolve(root,'research/frontier/frontier.mjs')))
export function fixture(n, seed) {
  let state = seed
  const rand = m => Math.floor(((state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*m)
  const guest = id => ({id,consent:rand(10)>0,interests:['tag'+rand(8),'tag'+rand(14)]})
  const guests = Array.from({length:n},(_,i)=>guest('p'+i))
  const x = {guests,width:5,size:5,rounds:3,blocks:[],mode:'base'}
  const before = solve(x)
  const count = seed%2 ? 1 : Math.ceil(n/10)
  const gone = new Set()
  while(gone.size<count) gone.add('p'+rand(n))
  const active = guests.filter(g=>!gone.has(g.id))
  for(let i=0;i<count;i++) active.push(guest('late'+i))
  const locked = before.rows.map(row=>row.map(a=>gone.has(a)?null:a))
  return {before, next:{...x,guests:active,locked,draft:before.schedule}}
}
export function replay(next,mode) {
  return solve({...next,mode})
}

// Same arguments as Frontier initial(), timing the two engines without
// Frontier's graph construction, verification or metric calculation.
const {optimizeSeats}=await import(pathToFileURL(resolve(root,'pass/seating-engine.mjs')))
const {interestPlan}=await import(pathToFileURL(resolve(root,'pass/intelligence-v095.mjs')))
export function direct(x) {
  const people=x.guests.map(g=>({id:g.id,consent:g.consent,optIn:g.consent,
    interests:g.consent?g.interests:[],reference:g.reference,goal:null,participation:null}))
  const seats=optimizeSeats(people,x.blocks,x.locked.length,x.width,
    {published:true,slots:x.locked.flat()},42)
  if(!seats.ok) throw Error(seats.error)
  const rows=x.locked.map((_,i)=>seats.slots.slice(i*x.width,(i+1)*x.width))
  const adjacent=rows.flatMap(g=>g.slice(1).flatMap((b,i)=>b&&g[i]?[[g[i],b]]:[]))
  const p=interestPlan(people,x.blocks,x.size,x.rounds,42,[],x.draft,adjacent,true)
  if(!p.ok) throw Error(p.error)
  return {rows,schedule:p.schedule}
}
