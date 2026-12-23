import {notifyIssued} from './stage/notify.mjs'
import assert from 'node:assert/strict'
const d={receiptLab:'pending',contact:{email:'delivered@resend.dev'},nativeSlug:'demo-001'}
const o={state:'issued',amount:5000,quantity:1,transaction_id:'123',created:Date.now(),details:JSON.stringify(d),receipt:JSON.stringify({passes:[{claim:'private'}]}),reference:'OS-T-'+'A'.repeat(32)}
let count=0,accepted=0
const env={PAYSTACK_SECRET_KEY:'sk_test_fixture',RECEIPT_LAB:{async fetch(url,{body}){assert(!body.includes('private'));return {ok:++count===2}}},PASS_DB:{prepare(){return {bind(){return {run(){accepted++}}}}}}}
for(const change of [{state:'pending'},{state:'failed'},{receipt:null},{transaction_id:null},{created:0},{details:JSON.stringify({...d,contact:{email:'test@example.org'}})},{details:JSON.stringify({...d,receiptLab:'accepted'})}])await notifyIssued(env,{...o,...change})
assert.equal(count,0)
await notifyIssued(env,o)
assert.equal(count,2);assert.equal(accepted,1)
console.log("Receipt eligibility, isolation and retry passed")