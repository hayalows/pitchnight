import {propose,timetable,pressure} from './planner.mjs'
import assert from 'node:assert/strict'
let seed=76091
const rand=n=>Math.floor(((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)*n)
const ids=n=>Array.from({length:n},(_,i)=>'g'+i)
const partition=(a,k)=>Array.from({length:Math.ceil(a.length/k)},(_,i)=>a.slice(i*k,i*k+k))
const guest=id=>({id,consent:true,interests:['tag'+rand(6)]})
function sample(n) {
  const rows=partition(ids(n),5)
  return {revision:3,rows,guests:ids(n).map(guest),accessible:[0,5],blocks:[],
    now:3,end:30,activities:[{id:'mix',start:0,min:6,duration:10,groups:rows,capacities:rows.map(g=>g.length)},
    {id:'close',fixed:true,start:12,min:5,duration:5}]}
}
function audit(x,p) {
  const byId=new Map(x.guests.map(g=>[g.id,g]))
  function partitionCheck(groups) {
    assert.deepEqual(groups.flat().filter(Boolean).sort(),[...byId.keys()].sort())
    const party=new Map()
    for(const group of groups) {
      for(const [a,b] of x.blocks) assert(!(group.includes(a)&&group.includes(b)))
      for(const id of group) if(id) {
        const k=byId.get(id).party
        if(k) {if(party.has(k)) assert.equal(party.get(k),group);party.set(k,group)}
      }
    }
  }
  partitionCheck(p.rows)
  p.rows.flat().forEach((a,i)=>{
    if(!a) return
    assert(!x.closed?.includes(i))
    const g=byId.get(a)
    if(g.access) assert(x.accessible.includes(i))
    if(g.fixed!=null) assert.equal(g.fixed,i)
  })
  assert.equal(p.rounds.length,1)
  const r=p.rounds[0]
  partitionCheck(r.groups)
  r.groups.forEach((g,i)=>assert(g.length<=x.activities[0].capacities[i]))
  for(const [a,b] of r.opportunities) {
    const u=byId.get(a),v=byId.get(b)
    assert(u.consent&&v.consent&&u.interests.some(t=>v.interests.includes(t)))
    assert(r.groups.some(g=>g.includes(a)&&g.includes(b)))
    assert(!x.history?.some(round=>round.some(g=>g.includes(a)&&g.includes(b))))
  }
  assert.equal(p.slots[1].start,12)
  assert(p.slots[0].start>=x.now&&p.slots[0].start+p.slots[0].duration<=12)
}
const x=sample(10)
x.guests[0].consent=false
const a=propose(x)
x.guests[0].interests=['changed']
assert.deepEqual(propose(x),a)
assert.equal(a.slots[0].duration,9)
assert.throws(()=>propose({...x,guests:[...x.guests,x.guests[0]]}))
assert.throws(()=>propose({...x,guests:[{id:'p',withdrawn:true}]}))
assert.equal(propose({...x,now:8}).status,'hold')
assert.equal(pressure([{snapshot:x,weight:3},{snapshot:{...x,now:8},weight:1}]).holdShare,.25)
assert.equal(propose({...x,expectedAccess:1}).actions.includes('Confirm additional accessible seating before arrivals.'),true)
const conflict=structuredClone(x)
conflict.guests[0].fixed=0; conflict.guests[1].fixed=0
assert.equal(propose(conflict).status,'hold')
const stale=JSON.stringify(x)
propose(x)
assert.equal(stale,JSON.stringify(x))
const optional=timetable({now:0,end:10,activities:[
  {id:'extra',start:0,min:5,duration:6,optional:true},
  {id:'main',start:4,min:6,duration:6,fixed:true}]})
assert(optional.slots[0].skipped)
for(let trial=0;trial<500;trial++) {
  const now=rand(6),end=8+rand(12)
  const activities=ids(3).map((id,i)=>({id,start:i*4,min:1+rand(3),duration:3+rand(4),weight:1+rand(4),fixed:rand(5)===0}))
  let best=-Infinity
  for(let a=1;a<=6;a++) for(let b=1;b<=6;b++) for(let d=1;d<=6;d++) {
    let time=now,total=0
    for(const [i,len] of [a,b,d].entries()) {
      const v=activities[i]
      if(len<v.min||len>v.duration||v.fixed&&time>v.start){total=-Infinity;break}
      total+=len*v.weight-Number(time>v.start)
      time=Math.max(time,v.start)+len
    }
    if(time<=end) best=Math.max(best,total)
  }
  assert.equal(timetable({now,end,activities})?.value??-Infinity,best)
}
console.log('500 clock optima verified, privacy, holds, reserve, skip and immutable input checks passed')
for(const n of [10,25,50,100,200,500,1000]) {
  const times=[]
  let holds=0,moves=0,groupChanges=0
  for(let trial=0;trial<60;trial++) {
    const x=sample(n)
    // A known feasible solution swaps the last two guests with the first two.
    // Depending on the trial, leave vacancies or replace one more guest.
    const last=n-1
    x.guests[last].access=true
    x.guests[last].fixed=0
    x.guests[last].party=x.guests[last-1].party='pair'
    x.guests[2].fixed=2
    x.blocks=[['g'+last,'g'+(last-2)],['g0','g2'],['g1','g3']]
    x.history=[[['g2','g3']]]
    if(trial%3===0) {x.guests.splice(4,1);x.closed=[4]}
    if(trial%3===1) x.guests[4]=guest('late')
    x.guests[3].consent=false
    const start=performance.now()
    const p=propose(x)
    times.push(performance.now()-start)
    if(p.status==='hold'){holds++;continue}
    audit(x,p)
    const old=x.rows.flat()
    p.rows.flat().forEach((a,i)=>{if(a&&a!=='late'&&old[i]!==a)moves++})
    p.rounds[0].groups.forEach((g,i)=>{for(const a of g)if(a!=='late'&&!x.rows[i].includes(a))groupChanges++})
  }
  console.log({n,holds,moves,groupChanges,p95ms:+times.sort((a,b)=>a-b)[56].toFixed(3)})
}
