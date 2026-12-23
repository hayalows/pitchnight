// Only loaded by the isolated test-payment service. All currency values are integer GHS pesewas.
const q=(e,s,...v)=>e.PASS_DB.prepare(s).bind(...v);
const cleanCode=x=>typeof x==='string'&&x.length<=48?x.trim().toUpperCase():'';
const codeOK=x=>/^[A-Z0-9][A-Z0-9-]{3,23}$/.test(x);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const obj=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const failure=(status,msg,code)=>Object.assign(Error(msg),{status,discountCode:code});
const check=(yes,msg)=>{if(!yes)throw failure(400,msg)};
export const unavailable=()=>failure(409,'That promo code is not available. Check the code or continue without it.','PROMO_UNAVAILABLE');
export const changed=()=>failure(409,'The ticket total changed. Review the new total before continuing.','PRICE_CHANGED');
const defaultSpec=()=>({group:null,promos:[]});
export function settingsInput(b){
 check(obj(b,['expectedRevision','group','promos'])&&int(b.expectedRevision,0,2147483646),'Invalid discount settings revision.');
 const group=b.group===null?null:(()=>{
   check(obj(b.group,['minQuantity','percentOff'])&&int(b.group.minQuantity,2,12)&&int(b.group.percentOff,1,50),'Group offers require 2–12 tickets and 1–50% off.');
   return {minQuantity:b.group.minQuantity,percentOff:b.group.percentOff};
 })();
 check(Array.isArray(b.promos)&&b.promos.length<=8,'Use at most eight promo codes.');
 const seen=new Set(),promos=b.promos.map(p=>{
   check(obj(p,['code','percentOff','maxUses','expiresAt','enabled']),'Invalid promo settings.');
   const code=cleanCode(p.code);check(typeof p.code==='string'&&/^[a-z\d-]+$/i.test(p.code.trim())&&codeOK(code)&&!seen.has(code),'Codes must be distinct and use 4–24 letters, digits or hyphens.');seen.add(code);
   check(int(p.percentOff,1,50)&&(p.maxUses===null||int(p.maxUses,1,200))&&typeof p.enabled==='boolean','Invalid promo percentage or order limit.');
   const end=p.expiresAt===null?null:Date.parse(p.expiresAt);
   check(p.expiresAt===null||typeof p.expiresAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(p.expiresAt)&&Number.isFinite(end)&&new Date(end).toISOString()===p.expiresAt.replace(/(\d)Z$/,(m,x)=>p.expiresAt.includes('.')?m:x+'.000Z'),'Use an exact UTC expiry or leave it empty.');
   return {code,percentOff:p.percentOff,maxUses:p.maxUses,expiresAt:end===null?null:new Date(end).toISOString(),enabled:p.enabled};
 });
 return {group,promos};
}
export async function rules(e,slug){
 const row=await q(e,'SELECT revision,spec FROM pilot_discount_rules WHERE event_slug=?',slug).first();
 return row?{revision:row.revision,...JSON.parse(row.spec)}:{revision:0,...defaultSpec()};
}
export async function staffView(e,native){
 const ev=await q(e,'SELECT ev.slug,ev.enabled FROM pilot_native_links l JOIN pilot_events ev ON ev.slug=l.pilot_slug WHERE l.native_slug=?',native).first();
 return ev?{linked:true,editable:ev.enabled===0,...await rules(e,ev.slug)}:{linked:false,editable:false,revision:0,...defaultSpec()};
}
function sandboxOnly(e){if(e.DATABASE_URL||e.PAYSTACK_SECRET_KEY&&!/^sk_test_[a-z0-9_-]+$/i.test(e.PAYSTACK_SECRET_KEY))throw failure(503,'Test checkout is unavailable. No new order was placed.','TEST_MODE_REQUIRED');}
export async function saveRules(e,native,b,actor,now){
 sandboxOnly(e);
 const spec=settingsInput(b),mutation=crypto.randomUUID();
 // A single compare-and-swap, including first creation. Disabling checkout and editing cannot race.
 const cas=q(e,`INSERT INTO pilot_discount_rules(event_slug,revision,spec,last_change,changed_at)
 SELECT ev.slug,?+1,?,?,? FROM pilot_native_links l JOIN pilot_events ev ON ev.slug=l.pilot_slug
 WHERE l.native_slug=? AND ev.enabled=0 AND COALESCE((SELECT revision FROM pilot_discount_rules d WHERE d.event_slug=ev.slug),0)=?
 ON CONFLICT(event_slug) DO UPDATE SET revision=excluded.revision,spec=excluded.spec,last_change=excluded.last_change,changed_at=excluded.changed_at`,b.expectedRevision,JSON.stringify(spec),mutation,now,native,b.expectedRevision);
 const [r]=await e.PASS_DB.batch([cas,q(e,`INSERT INTO pilot_audit(actor,event_slug,action,at)
 SELECT ?,l.pilot_slug,'discount-settings',? FROM pilot_native_links l JOIN pilot_discount_rules d ON d.event_slug=l.pilot_slug WHERE l.native_slug=? AND d.last_change=?`,actor,now,native,mutation)]);
 if(!r.meta?.changes)throw failure(409,'Discounts were not saved. Turn checkout off and reopen the latest settings.');
 return staffView(e,native);
}
const enabledNow=(p,t)=>p.enabled&&(p.expiresAt===null||Date.parse(p.expiresAt)>t);
export async function summary(e,slug,time){const r=await rules(e,slug);return {group:r.group,promoEnabled:r.promos.some(p=>enabledNow(p,time))};}
export async function promoAttempt(e,slug,actor,time){
 if(!/^[a-f0-9]{64}$/.test(actor||''))throw failure(403,'Private service request required.');
 const slot=Math.floor(time/600000);
 const [,r]=await e.PASS_DB.batch([q(e,'DELETE FROM pilot_promo_attempts WHERE bucket<?',slot-1),q(e,`INSERT INTO pilot_promo_attempts(event_slug,bucket,actor,n) VALUES(?,?,?,1)
 ON CONFLICT(event_slug,bucket,actor) DO UPDATE SET n=n+1 WHERE n<24`,slug,slot,actor)]);
 if(!r.meta?.changes)throw failure(429,'Too many code checks. Try again in ten minutes.','ORDER_LIMIT');
}
export const USED="SELECT COUNT(*) FROM pilot_orders p WHERE p.event_slug=? AND json_extract(p.details,'$.appliedPromo')=? AND p.reserved=1";
export async function calculate(e,slug,unit,quantity,entered,time){
 sandboxOnly(e);
 check(int(unit,1,10000000)&&int(quantity,1,12),'Select 1–12 valid tickets.');
 const {revision,group,promos}=await rules(e,slug),code=cleanCode(entered);
 const subtotal=unit*quantity;
 let pct=group&&quantity>=group.minQuantity?group.percentOff:0,kind=pct?'group':'none',chosen=null;
 if(entered!==undefined&&entered!==''){
   const p=typeof entered==='string'&&/^[a-z\d-]+$/i.test(entered.trim())&&codeOK(code)?promos.find(o=>o.code===code):null;
   if(!p||!enabledNow(p,time))throw unavailable();
   if(p.maxUses!==null&&(await q(e,USED,slug,code).first('COUNT(*)'))>=p.maxUses)throw unavailable();
   // Compare actual pesewa savings, not nominal percentages. Never burn a use on a tie.
   if(Math.floor(subtotal*p.percentOff/100)>Math.floor(subtotal*pct/100)){pct=p.percentOff;kind='promo';chosen=p;}
 }
 const discountAmount=Math.floor(subtotal*pct/100);if(discountAmount===0){pct=0;kind='none';chosen=null}
 const total=subtotal-discountAmount;check(total>=1&&total<=1e8,'Pilot order amount exceeds limit.');
 return {pricing:{unitAmount:unit,quantity,subtotal,discountAmount,total,kind,label:kind==='none'?'Standard price':(kind==='group'?'Group offer':'Promo code')+' · '+pct+'% off',revision},chosen};
}
const dbTime="CAST(ROUND((julianday('now')-2440587.5)*86400000) AS INTEGER)";
export const promoExpired=async(e,p,nowOverride)=>p?.expiresAt?(await q(e,"SELECT ?<=COALESCE(?,"+dbTime+") AS ended",Date.parse(p.expiresAt),nowOverride).first('ended'))===1:false;
export const reservationGuard="COALESCE((SELECT revision FROM pilot_discount_rules WHERE event_slug=ev.slug),0)=? AND (? IS NULL OR ? > COALESCE(?,"+dbTime+")) AND (? IS NULL OR ("+USED+") < ?)";
export const guardArgs=(calc,slug,now)=>{const p=calc.chosen,end=p?.expiresAt?Date.parse(p.expiresAt):null,cap=p?.maxUses??null;return [calc.pricing.revision,end,end,now,cap,slug,p?.code??null,cap]};
