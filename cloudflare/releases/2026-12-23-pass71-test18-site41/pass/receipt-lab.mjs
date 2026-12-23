import {WorkerEntrypoint} from 'cloudflare:workers';
// Private service only. Hard limit to the provider simulator in rehearsal.
export class ReceiptLab extends WorkerEntrypoint {
 async fetch(request){
  const b=await request.json();
  if(!/^OS-T-[A-F0-9]{32}$/.test(b.reference)||!/^demo-00[12]$/.test(b.event)||!Number.isSafeInteger(b.amount)||b.amount<=0||!Number.isSafeInteger(b.quantity)||b.quantity<1)return new Response(null,{status:400});
  const text=['Offscript test booking confirmed','This is a rehearsal. No money was collected and this ticket does not admit anyone.',b.event+' · '+b.quantity+' ticket(s)','Test total GH₵'+(b.amount/100).toFixed(2),'Reference '+b.reference,'Open your pass on the device you used to book. Choose your preferences or keep them private to get your seat.'].join('\n\n');
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+this.env.PASS_RECOVERY_EMAIL_KEY,'Content-Type':'application/json','Idempotency-Key':'offscript-lab-'+b.reference},signal:AbortSignal.timeout(4000),body:JSON.stringify({from:'OffScript <hello@offscriptgh.com>',to:['delivered@resend.dev'],subject:'[TEST] Your Offscript booking is confirmed',text})});
  return new Response(null,{status:r.ok?204:502});
 }
}
