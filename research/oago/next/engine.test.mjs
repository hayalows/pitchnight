import test from 'node:test'
import assert from 'node:assert/strict'
import {draft,review} from './engine.mjs'
import {recover} from './venue.mjs'
import {sample} from '../data.mjs'
import {lower} from './design.mjs'
import {variants} from './pairs.mjs'
import {graph} from '../core.mjs'
test('no cross-scope signals, no stale contact',()=>{
  const p=sample(2,2,false)
  for(const [i,x] of p.entries()){
    x.interests=['new topic'];x.permissions.passport=true;x.likes=[p[1-i].id]
  }
  assert.equal(draft(p,'passport').pairs.length,0)
  for(const x of p)x.followUp=x.likes
  const state={event:'room',version:1,people:p}
  const d=review(state,'passport')
  assert.equal(d.plan.pairs.length,1)
  assert.equal(d.recheck({...state,version:2}).reason,'stale')
  p[0].revoked=true
  assert.equal(d.recheck(state).pairs.length,0)
})
test('play duration and explicit activity, pulse threshold',()=>{
  const p=sample(3,6,false)
  for(const x of p){x.interests=['topic'];x.permissions.play=x.permissions.pulse=true;x.activities=['story']}
  p[0].activities=[]
  const opts={activity:'story',minutes:20,duration:10,rounds:2}
  assert.equal(draft(p,'play',opts).schedule.flat(2).length,10)
  assert(!draft(p,'play',{...opts,minutes:19}).ok)
  assert.deepEqual(draft(p,'pulse',{menu:['topic']}),[['topic',6]])
  assert.deepEqual(draft(p.slice(0,4),'pulse',{menu:['topic']}),[])
})
test('constrained route preserves veto even with approved synonyms',()=>{
  const p=sample(6,2,false)
  p[0].interests=['film'];p[1].interests=['cinema']
  const aliases=new Map([['film','cinema']])
  assert.equal(draft(p,'connection',{aliases}).pairs.length,1)
  p[1].declined=['p0']
  assert.equal(draft(p,'connection',{aliases}).pairs.length,0)
  for(const purpose of ['group','seat'])assert(!draft(p,purpose,{size:2,rounds:3}).ok)
})
test('certified route, capacity conflict, budget and lock handling',()=>{
  const p=sample(3,20,false)
  assert.equal(draft(p,'group',{rounds:3}).minimumRepeats,lower(20,4))
  assert(!draft(p,'seat',{capacity:19}).ok)
  const slots=p.map(x=>({id:x.id,features:[]}))
  assert.equal(recover(p,{slots,near:[],limit:1}).reason,'budget')
  assert.throws(()=>draft(p,'seat',{locked:new Set()}))
  assert.equal(draft(p,'seat',{venue:{slots,near:[],locked:new Set(['cancelled'])}}).reason,'stale lock')
})
test('component guard on 1000 independent noisy snapshots',()=>{
  for(let seed=1100000;seed<1101000;seed++){
    const g=graph(sample(seed,10+seed%60)),{classic,guarded}=variants(g)
    const cold=new Set(g.nodes.filter(v=>!v.topics.length).map(v=>v.id))
    const left=m=>m.unmatched.filter(id=>cold.has(id)).length
    assert(guarded.score>=classic.score&&guarded.unmatched.length<=classic.unmatched.length&&left(guarded)<=left(classic))
  }
})
test('an overlapping word alone cannot authorize a proposed pair',()=>{
  const p=sample(58,2,false)
  p[0].interests=['no political debate']
  p[1].interests=['political debate']
  assert.equal(draft(p,'connection',{wordHints:true}).pairs.length,0)
})
