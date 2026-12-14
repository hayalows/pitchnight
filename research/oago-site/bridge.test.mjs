import {shadow} from './bridge.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('private preview drops unneeded data, checks staff context and freshness',async()=>{
  const p={id:'a',phone:'fictional',name:'Demo',active:true,interests:['private'],permissions:{group:true}}
  const snapshot={people:[p],event:'demo',version:2,staffAuthorized:true}
  const service={draft([person]){
    assert(!('phone' in person||'interests' in person||'name' in person))
    return {ok:true}
  }}
  await assert.rejects(shadow(service,{...snapshot,staffAuthorized:false},'group',{},()=>2))
  assert.equal((await shadow(service,snapshot,'group',{},()=>3)).reason,'stale')
  assert((await shadow(service,snapshot,'group',{},()=>2)).previewOnly)
})
