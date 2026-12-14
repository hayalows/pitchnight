import assert from 'node:assert/strict'
import {draft} from './engine.mjs'
import {sample} from '../data.mjs'
for(const mode of ['uniform','empty','revoked','veto','complements','negation']){
  const n=mode==='veto'?120:mode==='negation'?2:5000
  const p=sample(4190000,n,false)
  for(const [i,x] of p.entries()){
    x.interests=mode==='empty'||mode==='complements'?[]:['shared']
    if(mode==='revoked')x.revoked=true
    if(mode==='veto')x.allow=[]
    if(mode==='complements')x[i%2?'needs':'offers']=['skill']
    if(mode==='negation')x.interests=[i?'no political debate':'political debate']
  }
  const t=performance.now()
  const m=draft(p,'connection')
  if(['empty','revoked','veto','negation'].includes(mode))assert.equal(m.pairs.length,0)
  assert.equal(new Set(m.pairs.flatMap(x=>x.ids)).size,2*m.pairs.length)
  console.log(JSON.stringify({mode,n,pairs:m.pairs.length,ms:performance.now()-t,peakKiB:process.resourceUsage().maxRSS}))
}
