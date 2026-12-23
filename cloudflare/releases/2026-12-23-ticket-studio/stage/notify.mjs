export async function notifyIssued(e,o){
 if(!o||o.state!=='issued'||!o.transaction_id||!o.receipt||!e.RECEIPT_LAB||!e.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')||e.DATABASE_URL)return o;
 try{
  const d=JSON.parse(o.details);
  if(d.receiptLab!=='pending'||d.contact?.email!=='delivered@resend.dev'||JSON.parse(o.receipt).passes?.length!==o.quantity||Date.now()-o.created>3600000)return o;
  const payload={event:d.nativeSlug,reference:o.reference,amount:o.amount,quantity:o.quantity};
  for(let i=0;i<2;i++){
    try{
     const r=await e.RECEIPT_LAB.fetch('https://receipt.internal/',{method:'POST',body:JSON.stringify(payload)});
     if(r.ok){
      await e.PASS_DB.prepare("UPDATE pilot_orders SET details=json_set(details,'$.receiptLab','accepted') WHERE reference=? AND state='issued' AND json_extract(details,'$.receiptLab')='pending'").bind(o.reference).run();
      return o
     }
    }catch{}
  }
 }catch{}
 return o
}
