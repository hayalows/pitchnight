// Server-only adapter. No live-mode keys, no client-supplied prices.
const enc = new TextEncoder();
export const safeReference = x => typeof x === 'string' && /^OS-T-[A-F0-9]{32}$/.test(x);
const normalized = x => typeof x === 'string' ? x.trim().toLowerCase() : '';
export function testProvider({secret, signingSecret, callbackOrigin, fetcher=fetch}) {
  if (!/^sk_test_[a-zA-Z0-9_-]+$/.test(secret || '')) throw Error('A Paystack test key is required');
  if (!/^whsec_[a-zA-Z0-9_-]+$/.test(signingSecret || '')) throw Error('A webhook signing secret is required');
  const origin=new URL(callbackOrigin);
  if(origin.protocol!=='https:' || origin.username || origin.password || origin.pathname!=='/' || origin.search || origin.hash || origin.hostname==='offscriptgh.com' || origin.hostname.endsWith('.offscriptgh.com')) throw Error('Use an isolated HTTPS origin');
  async function request(path,body) {
    const r=await fetcher('https://api.paystack.co'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},redirect:'manual',signal:AbortSignal.timeout(12000),...(body?{body:JSON.stringify(body)}:{})});
    if(!r.ok){let message='';try{message=String((await r.json()).message||'')}catch{}if(path.startsWith('/transaction/verify/')&&[400,404].includes(r.status)&&/reference (?:was )?not found|transaction (?:was )?not found|invalid (?:transaction )?reference/i.test(message))throw Error('Paystack reference not found');throw Error('Paystack HTTP '+r.status)};
    const j=await r.json(); if(j.status!==true || !j.data) throw Error('Invalid Paystack response');
    return j.data;
  }
  return {
    async initialize(order) {
      if(!safeReference(order.reference)||!Number.isSafeInteger(order.amount)||order.amount<=0||order.currency!=='GHS'||!normalized(order.email)||!order.event||!order.id)throw Error('Invalid stored order');
      const d=await request('/transaction/initialize',{reference:order.reference,amount:order.amount,currency:'GHS',email:order.email,callback_url:origin.origin+'/pilot/paystack/return',metadata:{orderId:order.id,event:order.event,cancel_action:origin.origin+'/pilot/paystack/return?reference='+encodeURIComponent(order.reference)},channels:['card','mobile_money']});
      const u=new URL(d.authorization_url);
      if(d.reference!==order.reference||u.protocol!=='https:'||u.hostname!=='checkout.paystack.com'||u.port||u.username||u.password)throw Error('Invalid checkout URL or reference');
      return {url:u.href,reference:d.reference};
    },
    async verify(order) {
      if(!safeReference(order.reference))throw Error('Invalid reference');
      const d=await request('/transaction/verify/'+encodeURIComponent(order.reference));
      if(d.reference!==order.reference || d.domain!=='test' || d.currency!=='GHS' || d.amount!==order.amount || normalized(d.customer?.email)!==normalized(order.email) || d.metadata?.orderId!==order.id || d.metadata?.event!==order.event)return {state:'review',reason:'Provider fields disagree with stored order'};
      if(d.status==='success' && (typeof d.id==='number'||typeof d.id==='string') && String(d.id).length>0)return {state:'verified',transactionId:String(d.id)};
      if(['failed','abandoned'].includes(d.status))return {state:'failed'};
      if(d.status==='reversed')return {state:'review',reason:'Provider reports a reversal'};
      return {state:'pending'};
    },
    async authenticate(raw,headers,now=Math.floor(Date.now()/1000)) {
      if(!(raw instanceof Uint8Array)||raw.length>131072)return false;
      const header=headers.get('paystack-signature');if(!header||header.length>4096)return false;
      const fields=header.split(',').map(v=>v.trim()),times=fields.filter(v=>v.startsWith('t=')).map(v=>v.slice(2));
      if(times.length!==1||!/^\d{1,12}$/.test(times[0])||Math.abs(now-Number(times[0]))>300)return false;
      const prefix=enc.encode(times[0]+'.'),input=new Uint8Array(prefix.length+raw.length);input.set(prefix);input.set(raw,prefix.length);
      const key=await crypto.subtle.importKey('raw',enc.encode(signingSecret),{name:'HMAC',hash:'SHA-512'},false,['verify']);
      for(const field of fields.filter(v=>v.startsWith('v1='))){
        const m=field.match(/^v1=whk_[a-zA-Z0-9_-]+:([a-f0-9]{128})$/);
        if(m&&await crypto.subtle.verify('HMAC',key,Uint8Array.from(m[1].match(/../g),h=>parseInt(h,16)),input))return true;
      } return false;
    }
  };
}
