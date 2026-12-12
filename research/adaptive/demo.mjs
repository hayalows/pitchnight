import {propose,pressure} from './planner.mjs'
import assert from 'node:assert/strict'
const rows=[['a','b','c','d','e'],['f','g','h','i','j']]
const guests=rows.flat().filter(a=>a!=='b').map(id=>({id,consent:true,interests:['film']}))
guests[0].fixed=0
guests.push({id:'k',access:true,party:'two'})
guests.find(g=>g.id==='c').party='two'
const x={revision:8,rows,guests,accessible:[1],expectedAccess:1,
  now:7,end:35,activities:[
    {id:'meet',groups:rows,capacities:[5,5],start:0,duration:15,min:8},
    {id:'talk',start:18,min:15,duration:15,fixed:true}]}
const p=propose(x)
assert.equal(p.status,'review')
assert.equal(p.rows[0][1],'k')
assert.equal(p.slots[0].duration,11)
const worlds=[{weight:6,snapshot:x},{weight:3,snapshot:{...x,now:12}},
  {weight:1,snapshot:{...x,closed:[1]}}]
console.log(JSON.stringify({seatChanges:p.seatChanges,groupChanges:p.rounds[0].changes,
  times:p.slots,scenarios:pressure(worlds)},null,2))
