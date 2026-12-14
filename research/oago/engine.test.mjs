import test from 'node:test'
import assert from 'node:assert/strict'
import {propose,learn,dictionary} from './index.mjs'
import {graph,match} from './core.mjs'
const guest=id=>({id,active:true,permissions:{connection:true,group:true,seat:true,play:true,pulse:true,passport:true},personalize:true,interests:['batik']})
const a=guest('a'),b=guest('b')
const link=(x,y,options)=>propose([x,y],'connection',options).pairs.length
test('permissions, negatives and malformed inputs',()=>{
  for(const change of [{permissions:{}},{active:false},{revoked:true},{blocks:['b']},{declined:['b']},{allow:[]},{personalize:false}]){
    assert.equal(link({...a,...change,likes:['b']},b),0)
  }
  assert.throws(()=>link(a,a))
  assert.throws(()=>link({...a,blocks:null},b))
  assert.throws(()=>propose([a,b],undefined))
  assert.equal(link({...a,openRound:true,blocks:['b']},{...b,openRound:true},{openRound:true}),0)
})
test('scope and withdrawal',()=>{
  const p=[a,b,guest('c'),guest('d')]
  assert.equal(propose(p,'passport').pairs.length,0)
  assert.equal(propose([{...a,likes:['b']},{...b,likes:['a']}],'passport').pairs.length,1)
  assert.deepEqual(propose(p,'pulse',{menu:['batik']}),[])
  assert.deepEqual(propose([...p,guest('e')],'pulse',{menu:['batik']}),[['batik',5]])
  const before=propose(p,'play')
  const after=propose(p.slice(1),'play')
  assert.equal(before.schedule.flat(2).length,4)
  assert(!after.schedule.flat(2).includes('a'))
  assert.equal(propose([{...a,blocks:['b']},b],'group').ok,false)
})
test('custom meanings, complements, repeat penalty, reversible learning',()=>{
  const other={...b,interests:['wax printing']}
  assert.equal(link(a,other),0)
  assert.equal(link({...a,offers:['Kente']},{...other,needs:[' kente ']}),1)
  assert.equal(link({...a,met:['b']},b),0)
  let state=new Map()
  for(let i=0;i<8;i++)state=learn(state,'wax printing','batik',true)
  assert.equal(link(a,other,{aliases:dictionary(state)}),1)
  assert.equal(dictionary(learn(state,'wax printing','batik',false)).size,0)
  assert.equal(dictionary(state).size,1)
})
test('venue changes and no silent relaxation',()=>{
  const p=[{...a,requires:['ramp']},b]
  assert.equal(propose(p,'seat').ok,false)
  assert.equal(propose(p,'seat',{features:['no-ramp']}).ok,false)
  assert.equal(propose(p,'seat',{features:[[],['ramp']]}).schedule[0][0][1],'a')
  assert.equal(propose(p,'seat',{capacity:1}).ok,false)
  assert.equal(propose([{...a,blocks:['b']},b],'seat',{capacity:3,size:3}).schedule[0][0][1],null)
})
test('explicit mutual preferences survive posting cap',()=>{
  const p=Array.from({length:400},(_,i)=>guest('x'+i))
  p[0].likes=['x300'];p[300].likes=['x0']
  assert(match(graph(p,{window:1})).pairs.some(x=>x.ids.includes('x0')&&x.ids.includes('x300')))
})
import {planEvent} from './index.mjs'
test('joint drafts discard failed plans and respect separate scopes',()=>{
  const p=Array.from({length:20},(_,i)=>guest('x'+i))
  p[0].permissions.group=false
  const plan=planEvent(p)
  assert(plan.ok)
  assert(!plan.groups.schedule.flat(2).includes('x0'))
  assert.deepEqual(planEvent(p,{seat:{capacity:12}}),{ok:false,stage:'seat'})
})
