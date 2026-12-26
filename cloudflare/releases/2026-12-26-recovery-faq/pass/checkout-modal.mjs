// Trusted static checkout enhancement; native public link remains functional without JS.
export const checkoutModalMarkup = `<dialog id="ed-checkout-dialog" class="ed-checkout-dialog" aria-labelledby="ed-checkout-title">
 <div class="ed-checkout-head"><span>OFFSCRIPT / TEST ONLY</span><button type="button" data-ed-close aria-label="Close test checkout">×</button></div>
 <div class="ed-checkout-body"><h2 id="ed-checkout-title">Choose your test tickets.</h2>
 <p class="ed-checkout-note">Use test payment details only. No real money, booking or admission.</p>
 <p data-ed-status role="status" aria-live="polite">Checking available tickets…</p>
 <form data-ed-form hidden><fieldset><legend>Ticket type</legend><div data-ed-tiers></div></fieldset>
 <label class="ed-checkout-quantity"><span>Quantity</span><select data-ed-qty aria-label="Quantity"></select></label>
 <section class="ed-who"><div data-names></div>
 <p>How can we reach you? <strong>One is enough.</strong></p>
 <div class="ed-contacts"><label>Email<input data-mail type="email" autocomplete="email" placeholder="you@example.com" maxlength="160"></label>
 <label>WhatsApp<input data-wa type="tel" autocomplete="tel" placeholder="024 000 0000" maxlength="26"></label></div>
 <small>Use a WhatsApp number you own. Offscript saves your contact for this booking. Test only. No messages will be sent.</small>
 <p data-contact-error role="alert" hidden></p></section>
 <div data-off-offers></div><div class="off-savings" data-off-savings hidden></div>
 <div class="ed-checkout-total"><span>Test total</span><strong data-ed-total aria-live="polite">GH₵0.00</strong></div>
 <button type="submit" class="ed-checkout-submit">Continue to Paystack <span aria-hidden="true">→</span></button>
 <p class="ed-checkout-foot">Stay in this tab to recover your test pass.</p></form>
 <button type="button" data-ed-retry hidden>Try again</button>
 <a class="ed-checkout-fallback" data-ed-fallback href="/pass/pilot/" hidden>Open test checkout page →</a></div></dialog>`;

export const checkoutModalCss = `
#ed-checkout-dialog .ed-who{display:grid;gap:10px;margin:12px 0;text-align:left}#ed-checkout-dialog .ed-who label{display:grid;gap:4px;min-width:0;font:600 14px/1.35 system-ui;color:#161616;text-transform:none}#ed-checkout-dialog .ed-who input{display:block;box-sizing:border-box;width:100%;min-width:0;height:44px;background:#fff;color:#161616;border:1px solid #78736b;border-radius:7px;padding:9px;font:400 16px system-ui}#ed-checkout-dialog .ed-who input:focus{outline:3px solid #f5bb24;outline-offset:1px}#ed-checkout-dialog .ed-who p{font:400 14px/1.3 system-ui;margin:0}#ed-checkout-dialog .ed-who small{font:400 12px/1.4 system-ui;color:#49443b}.ed-contacts,[data-names]{display:grid;gap:9px}.ed-contacts{grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr))}[data-contact-error]{color:#a92c20}
.ed-checkout-dialog{box-sizing:border-box;border:2px solid #141414;background:#fffdf5;color:#141414;padding:0;width:min(490px,calc(100% - 24px));max-width:100%;max-height:calc(100dvh - 24px);overflow:auto;box-shadow:5px 5px #141414;font:400 1rem/1.4 var(--body,system-ui);margin:auto}
.ed-checkout-dialog::backdrop{background:rgba(20,20,20,.68)}
.ed-checkout-dialog [hidden]{display:none!important}.ed-checkout-dialog *{box-sizing:border-box;min-width:0}.ed-checkout-head{display:flex;justify-content:space-between;gap:8px;align-items:center;background:#ffd63b;border-bottom:2px solid #141414;padding:6px 12px;font-weight:700;font-size:.75rem;letter-spacing:.09em}.ed-checkout-head button{font:400 1.7rem/1 system-ui;background:transparent;border:1px solid #141414;color:#141414;min-height:44px;min-width:44px;cursor:pointer}.ed-checkout-body{padding:clamp(14px,4vw,24px);overflow-wrap:anywhere}.ed-checkout-body h2{font:400 clamp(1.85rem,5vw,2.4rem)/1.12 var(--display,system-ui);text-transform:uppercase;margin:0 0 10px}.ed-checkout-note{font-size:.9rem;color:#413d37;margin:0 0 14px}.ed-checkout-body [data-ed-status]{margin:0 0 10px;font-size:.91rem}.ed-checkout-body [data-ed-status]:empty{display:none}.ed-checkout-body fieldset{border:0;padding:0;margin:0;min-inline-size:0}.ed-checkout-body legend{padding:0;margin:0 0 6px;font-size:.85rem;font-weight:700}.ed-checkout-tier{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:center;min-height:48px;padding:9px;border:1px solid #a9a398;margin:0 0 6px;cursor:pointer}.ed-checkout-tier:has(input:checked){border-color:#1036af;box-shadow:inset 0 0 0 1px #1036af;background:#f1f4ff}.ed-checkout-tier:has(input:disabled){opacity:.62;cursor:default}.ed-checkout-tier input{accent-color:#1036af;width:18px;height:18px}.ed-checkout-tier b{font-size:.92rem;overflow-wrap:anywhere}.ed-checkout-tier small{display:block;font-size:.72rem;color:#54504a}.ed-checkout-quantity{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:12px 0;font-weight:650}.ed-checkout-quantity select{font:inherit;background:#fffdf5;color:#141414;border:1px solid #141414;padding:8px;min-height:44px;min-width:72px}.ed-checkout-total{border-top:2px solid #141414;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 0;font-weight:650}.ed-checkout-total strong{font-size:1.2rem}.ed-checkout-submit{background:#141414;color:#fffdf5;border:2px solid #141414;font:700 1rem/1.25 var(--body,system-ui);padding:10px 12px;min-height:48px;display:flex;justify-content:space-between;align-items:center;width:100%;cursor:pointer}.ed-checkout-submit:hover{background:#1036af}[data-ed-return][hidden]{display:none!important}.ed-checkout-submit:disabled{opacity:.6;cursor:default}.ed-checkout-foot{margin:8px 0 0;font-size:.76rem;color:#54504a}.ed-checkout-fallback{display:inline-block;min-height:44px;color:#1036af;padding:8px 0;font-weight:700}.ed-checkout-dialog :is(button,select,input,a):focus-visible{outline:3px solid #1036af;outline-offset:3px}

.off-offers{margin:.5rem 0;font-size:.9rem;overflow-wrap:anywhere}.off-offers p{margin:.35rem 0}.off-offers p:empty{display:none}.off-offers summary{cursor:pointer;min-height:44px;padding:.7rem 0;color:inherit;font-weight:650}.off-offer-entry{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center}.off-offer-entry input{flex:1 1 7rem;min-width:0;max-width:100%;font:inherit;padding:.55rem;background:white;color:#141414;border:1px solid #777;min-height:44px}.off-offers button{font:inherit;padding:.45rem .7rem;color:inherit;background:transparent;border:1px solid currentColor;min-height:44px;cursor:pointer}.off-savings:not([hidden]){display:flex;justify-content:space-between;gap:7px;align-items:center;font-size:.9rem;font-weight:600;margin:.4rem 0}.off-offers [hidden],.off-offers[hidden],.off-savings[hidden]{display:none!important}

@media(max-width:355px){.ed-checkout-body{padding:12px}.ed-checkout-tier{grid-template-columns:18px minmax(0,1fr) minmax(0,auto);gap:5px;padding:7px}.ed-checkout-tier b{font-size:.86rem}}
`;

function checkoutModal() {
// Mounted once per checkout screen; the server quotes all configured offers.
// Never keep a promo in an address, public event data, or localStorage.
function attachBuyerOffers({host,event,loadQuote,paint,allowsOrder,draft}) {
  const rules=event.discounts||{},g=rules.group;
  const group=g&&Number.isInteger(g.minQuantity)&&g.minQuantity>=2&&Number.isInteger(g.percentOff)&&g.percentOff>0?g:null;
  const promo=rules.promoEnabled===true;
  let remembered=draft?.confirmed||null,obsolete=!promo&&!!(draft?.applied||draft?.value||draft?.obsolete),needsReview=false;
  // A previously displayed offer may disappear while the dialog is closed. Keep
  // the old price as a consent boundary, not an entitlement or cached quote.
  const enabled=!!group||promo||!!remembered?.discounted||obsolete;
  let seq=0,selected=null,quote=null,applied=promo?(draft?.applied||''):'',locked=false,disposed=false,key=null,state='empty';
  const make=(tag,value)=>{const el=document.createElement(tag);if(value!=null)el.textContent=value;return el};
  const c=make('div');c.className='off-offers';host.replaceChildren(c);
  const hint=make('p'),panel=make('details'),label=make('summary','Have a promo code?'),field=make('input'),apply=make('button','Apply'),clear=make('button','Continue without code'),msg=make('p'),again=make('button','Check total again'),review=make('button','Review updated total');
  const actionRow=make('div');actionRow.className='off-offer-entry';
  field.type='text';field.maxLength=24;field.autocomplete='off';field.spellcheck=false;field.setAttribute('aria-label','Promo code');
  apply.type=clear.type=again.type=review.type='button';clear.hidden=true;again.hidden=true;review.hidden=true;msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
  if(group){hint.textContent='Book '+group.minQuantity+' or more tickets together and save '+group.percentOff+'%.';c.append(hint)}
  if(promo){actionRow.append(field,apply,clear);panel.append(label,actionRow);c.append(panel)}
  c.append(msg,again,review);c.hidden=!enabled;
  if(promo&&draft){field.value=draft.value||'';panel.open=draft.open===true;clear.hidden=!field.value}
  const normalize=x=>String(x||'').trim().toUpperCase();
  function dirty(){return promo&&normalize(field.value)!==applied}
  function consent(){return !!selected&&(!enabled||!!quote)&&!needsReview&&!obsolete&&!dirty()&&!locked&&!disposed}
  function show(){if(disposed)return;const subtotal=selected?selected.amount*selected.quantity:0;
    paint({state:!selected?'empty':state,ready:consent()&&allowsOrder(),total:!selected?null:enabled?quote?.total:subtotal,subtotal,discountAmount:quote?.discountAmount||0,kind:quote?.kind});}
  const sameSelection=()=>selected&&remembered&&remembered.id===selected.id&&remembered.amount===selected.amount&&remembered.quantity===selected.quantity;
  function remember(q){remembered=selected?{...selected,total:q.total,discounted:q.discountAmount>0}:null}
  function valid(p,s){return p&&p.unitAmount===s.amount&&p.quantity===s.quantity&&p.subtotal===s.amount*s.quantity&&Number.isSafeInteger(p.discountAmount)&&p.discountAmount>=0&&Number.isSafeInteger(p.total)&&p.total>0&&p.subtotal-p.discountAmount===p.total&&['group','promo','none'].includes(p.kind)&&((p.kind==='none')===(p.discountAmount===0))&&Number.isSafeInteger(p.revision)&&p.revision>=0}
  async function refresh(){
    const n=++seq;quote=null;key=null;again.hidden=true;review.hidden=true;needsReview=false;apply.disabled=locked;clear.disabled=locked;field.disabled=locked;review.disabled=locked;
    if(!enabled||!selected){state='empty';msg.textContent='';show();return}
    if(obsolete){needsReview=true;review.hidden=false;review.textContent='Continue without code';state='declined';msg.textContent='This code can’t be applied. Review a new total without it.';show();return}
    if(dirty()){state='unapplied';msg.textContent='Apply or remove your code to see the total.';clear.hidden=false;show();return}
    const s={...selected},code=applied;const k=JSON.stringify([s.id,s.quantity,s.amount,code]);
    state='checking';msg.textContent='Checking the total…';show();
    try{const out=await loadQuote({tierId:s.id,quantity:s.quantity,...(code?{promoCode:code}:{})});
      if(disposed||n!==seq)return;if(!valid(out?.pricing,s))throw Error('Quote changed');
      if(code&&out.pricing.kind==='none')throw Object.assign(Error('Code cannot be applied'),{code:'PROMO_UNAVAILABLE'});
      quote=out.pricing;key=k;state='ready';msg.textContent=code&&quote.kind==='group'?'Your group offer is the better price. Discounts do not stack.':code&&quote.kind==='promo'?'Promo code applied.':'';
      if(sameSelection()&&quote.total>remembered.total){needsReview=true;msg.textContent='Your previous offer changed. Review and accept this new total before paying.';review.textContent='Accept updated total';review.hidden=false}
      else remember(quote)
    }catch(e){if(disposed||n!==seq)return;state=e?.code==='PROMO_UNAVAILABLE'?'declined':'unconfirmed';msg.textContent=e?.code==='PROMO_UNAVAILABLE'?'This code can’t be applied. Try a different code or continue without it.':e?.code==='ORDER_LIMIT'?'Too many checks. Wait ten minutes before trying again.':e?.code==='TICKET_UNAVAILABLE'?'Those tickets are no longer available. Choose another quantity or reopen checkout.':'Could not confirm this total. Try again or reopen checkout for updated tickets.';again.hidden=e?.code==='PROMO_UNAVAILABLE';}
    show()
  }
  function choose(t,q,available){const next=t&&available?{id:t.id,quantity:q,amount:t.amount}:null;
    if(selected&&next&&JSON.stringify(selected)===JSON.stringify(next)){show();return}
    selected=next;refresh()}
  field.addEventListener('input',()=>{if(locked)return;if(!normalize(field.value)){applied='';remembered=null;clear.hidden=true;refresh();return}++seq;quote=null;key=null;needsReview=false;review.hidden=true;state='unapplied';clear.hidden=false;msg.textContent='Apply the code to check it.';again.hidden=true;show()});
  function submitCode(){if(!locked){applied=normalize(field.value);remembered=null;field.value=applied;clear.hidden=!applied;refresh()}}
  apply.addEventListener('click',submitCode);field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submitCode()}});
  clear.addEventListener('click',()=>{if(locked)return;field.value='';applied='';remembered=null;clear.hidden=true;refresh()});review.addEventListener('click',()=>{if(locked||!needsReview)return;if(obsolete){obsolete=false;remembered=null;applied=''}else if(quote)remember(quote);refresh()});again.addEventListener('click',()=>{if(!locked)refresh()});
  function payload(){if(!consent())return null;if(!enabled)return {};if(key!==JSON.stringify([selected.id,selected.quantity,selected.amount,applied]))return null;return {expectedTotal:quote.total,expectedPricingRevision:quote.revision,...(applied?{promoCode:applied}:{})}}
  return {choose,payload,draft(){return {value:field.value,open:panel.open,applied,confirmed:remembered,obsolete}},unlock(){locked=false;again.disabled=false;refresh()},lock(){locked=true;++seq;apply.disabled=clear.disabled=field.disabled=again.disabled=review.disabled=true},dispose(){disposed=true;++seq}};
}

 const d=document.querySelector('#ed-checkout-dialog'),cta=document.querySelector('.test-cta');
 if(!d||!cta||typeof d.showModal!=='function'||!window.crypto?.getRandomValues)return;
 const fallback=new URL(cta.href,location.origin), params=new URLSearchParams(fallback.hash.slice(1)), native=params.get('public');
 if(fallback.origin!==location.origin||fallback.pathname!=='/pass/pilot/'||!native||!/^([a-z0-9][a-z0-9-]{0,39})$/.test(native)||params.getAll('public').length!==1)return;
 const root='/api/pass/pilot/',route=root+'native-events/'+encodeURIComponent(native)+'/public-rehearsal/', key='offscript-pilot-session-v1';
 const form=d.querySelector('[data-ed-form]'),tiers=d.querySelector('[data-ed-tiers]'),qty=d.querySelector('[data-ed-qty]'),total=d.querySelector('[data-ed-total]'),status=d.querySelector('[data-ed-status]'),link=d.querySelector('[data-ed-fallback]'),submit=form.querySelector('button[type=submit]');
 const retry=d.querySelector('[data-ed-retry]');
 const refOK=s=>typeof s==='string'&&/^[-_A-Za-z0-9.]{6,120}$/.test(s),safeSlug=s=>typeof s==='string'&&/^pilot-[a-z0-9-]{1,90}$/.test(s),secret=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
 const existing=o=>o&&safeSlug(o.slug)&&secret(o.token)&&typeof o.tierId==='string'&&Number.isInteger(o.quantity)&&o.quantity>=1&&o.quantity<=12;
 const money=n=>'GH₵'+(n/100).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2});
 const save=x=>sessionStorage.setItem(key,JSON.stringify(x));
 function read(){const raw=sessionStorage.getItem(key);if(raw===null)return {};let x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid saved order');return x}
 function known(x,e){return Object.values(x).find(v=>existing(v)&&v.mode==='public'&&v.nativeSlug===native)||(e&&existing(x[e.slug])?x[e.slug]:null);}
 function recover(x,o){x.active=o.slug;if(refOK(o.reference))x.activeRef=o.reference;else delete x.activeRef;save(x);const u=new URL('/pass/checkout/',location.origin);if(refOK(o.reference))u.hash=new URLSearchParams({reference:o.reference});return u.href}
 function revealFallback(message,url=fallback.href){retry.hidden=true;status.textContent=message;form.hidden=true;link.href=url;link.hidden=false;}
 function available(t){return t.available===true&&Number.isSafeInteger(t.amount)&&t.amount>0&&Number.isInteger(t.capacity)&&Number.isInteger(t.sold)&&Number.isInteger(t.held)?Math.max(0,Math.min(12,t.capacity-t.sold-t.held)):0}
 async function request(action,body,token){const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),action==='order'?30000:12000);try{const r=await fetch(route+action,{signal:ctrl.signal,method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',headers:body?{'Content-Type':'application/json',...(token?{'X-Pilot-Order-Token':token}:{})}:{},body:body?JSON.stringify(body):undefined});if(!r.ok){let d;try{d=await r.json()}catch{}throw Object.assign(Error('Checkout unavailable'),{noOrder:d?.orderCreated===false&&((r.status===409&&['CONTACT_REQUIRED','PRICE_CHANGED','PROMO_UNAVAILABLE','TICKET_UNAVAILABLE'].includes(d?.code))||(r.status===429&&d?.code==='ORDER_LIMIT')),code:d?.code})}return await r.json()}finally{clearTimeout(timer)}}
 // A browser back navigation can skip the provider's cancel return. Offer the existing
 // order for this event/tab without treating back as a decline or starting another payment.
 const resumeLink=document.createElement('a');resumeLink.setAttribute('data-ed-return','');resumeLink.textContent='Check your existing order';resumeLink.href='/pass/checkout/';resumeLink.className='ed-checkout-fallback';resumeLink.hidden=true;cta.after(resumeLink);
 function findPending(){try{return known(read())}catch{return null}}
 const priorLink=document.createElement('a');priorLink.setAttribute('data-ed-return','');priorLink.textContent='View previous receipt';priorLink.className='ed-checkout-fallback';priorLink.hidden=true;resumeLink.after(priorLink);
 function previousIssued(){try{return Object.values(read().archive||{}).reverse().find(o=>existing(o)&&o.state==='issued'&&o.mode==='public'&&o.nativeSlug===native&&refOK(o.reference))}catch{return null}}
 function showPending(){resumeLink.hidden=!findPending();const o=previousIssued();priorLink.hidden=!o;if(o)priorLink.href='/pass/checkout/#'+new URLSearchParams({reference:o.reference});else priorLink.removeAttribute('href')}
 resumeLink.addEventListener('click',e=>{e.preventDefault();try{const x=read(),o=known(x);if(o){location.assign(recover(x,o));return}}catch{}showPending()});
 window.addEventListener('pageshow',showPending);showPending();
 function checkout(raw){try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname==='checkout.paystack.com'&&!u.username&&!u.password&&!u.port?u.href:null}catch{return null}}
 let event,chosen=null,busy=false,epoch=0,offers,draftQuantity=1;
 const host=d.querySelector('[data-off-offers]'),savings=d.querySelector('[data-off-savings]');
 function showPrice(x){total.textContent=x.total!=null?money(x.total):({checking:'Checking…',declined:'Code not applied',unapplied:'Code not applied',unconfirmed:'Not confirmed',empty:'Select tickets'}[x.state]||'Not confirmed');savings.hidden=!(x.discountAmount||(x.total==null&&x.subtotal>0&&x.state!=='checking'));
   if(!savings.hidden&&!x.discountAmount)savings.textContent='Listed subtotal '+money(x.subtotal)+' before any offers.';
   if(x.discountAmount)savings.textContent='Subtotal '+money(x.subtotal)+' · '+(x.kind==='group'?'Group offer':'Promo code')+' −'+money(x.discountAmount);
   submit.disabled=!x.ready||busy;}
 // Reuse only the first fresh, sanitized, public quote already fetched by the
 // event page. Every order still validates current price/stock/access server side.
 let pageQuote=null;try{const q=JSON.parse(d.dataset.edQuote||'null');if(q&&safeSlug(q.slug)&&Number.isSafeInteger(q.generatedAt)&&Array.isArray(q.tiers)&&q.tiers.length>0&&q.tiers.length<=8&&q.tiers.every(t=>t&&typeof t.id==='string'&&typeof t.name==='string'&&Number.isSafeInteger(t.amount)))pageQuote=q;}catch{}
 function takeQuote(){const q=pageQuote;pageQuote=null;if(!q)return null;const age=Date.now()-q.generatedAt;return age>=0&&age<=15000?q:null;}
 const fields=d.querySelector('[data-names]'),mail=d.querySelector('[data-mail]'),wa=d.querySelector('[data-wa]'),note=d.querySelector('[data-contact-error]');
 function rows(count){
  while(fields.children.length>count)fields.lastChild.remove();
  while(fields.children.length<count){
   const i=fields.children.length,label=document.createElement('label'),input=document.createElement('input');
   label.textContent=i?'Guest '+(i+1)+' · full name':'Full name on your pass';
   input.required=true;input.autocomplete=i?'off':'name';input.maxLength=80;input.placeholder='First and last name';
   label.append(input);fields.append(label)
  }
 }
 function buyer(){
  const inputs=[...fields.querySelectorAll('input')],names=inputs.map(n=>n.value.trim().replace(/\s+/g,' ')),email=mail.value.trim();
  function invalid(el,why){note.textContent=why;note.hidden=false;el.focus();return null}
  const i=names.findIndex(x=>!/^\p{L}[\p{L}\p{M} .’'\-]{0,79}$/u.test(x));
  if(i>=0)return invalid(inputs[i],'Enter the name you want on this pass.');
  let whatsapp=wa.value.replace(/[\s().-]/g,'').replace(/^0(\d{9})$/,'+233$1').replace(/^233(\d{9})$/,'+233$1');
  if(!email&&!whatsapp)return invalid(mail,'Add an email or WhatsApp number to continue.');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return invalid(mail,'Check the email address.');
  if(whatsapp&&!/^\+(?:233[25]\d{8}|(?!233)[1-9]\d{7,14})$/.test(whatsapp))return invalid(wa,'Use a Ghana mobile number or include your country code, starting with +.');
  note.hidden=true;return {names,email,whatsapp}
 }
 function update(){const t=event?.tiers.find(t=>t.id===chosen),cap=t?available(t):0;qty.replaceChildren();for(let i=1;i<=cap;i++){const o=document.createElement('option');o.value=String(i);o.textContent=String(i);qty.append(o)}qty.disabled=!cap;
   // Without a valid selection, preserve names until the buyer chooses again.
   if(cap){draftQuantity=Math.min(draftQuantity,cap);qty.value=String(draftQuantity);rows(draftQuantity)}
   offers.choose(t,draftQuantity,cap>0)}
 function render(ev){
   const prior=event,old=prior?.tiers.find(t=>t.id===chosen),draft=offers?.draft(),same=ev.tiers.find(t=>t.id===chosen);
   offers?.dispose();event=ev;
   offers=attachBuyerOffers({host,event:ev,draft,loadQuote:b=>request('quote',b),paint:showPrice,allowsOrder:()=>!busy&&d.open});
   const saleable=ev.tiers.filter(t=>available(t)>0);
   if(!saleable.length){chosen=null;revealFallback('No test tickets are currently available.');return}
   let warning='';
   if(!prior){chosen=saleable[0].id}
   else if(!old||!same||available(same)<draftQuantity||same.amount!==old.amount){
     chosen=null;warning=!old?'Choose a ticket type to see your total.':!same||!available(same)?'Your previous ticket type is no longer available. Choose a ticket type.':same.amount!==old.amount?'The price changed. Check the new price and choose your ticket type again.':'Fewer tickets are available. Choose a ticket type and review the quantity.';
   }
   tiers.replaceChildren();for(const t of ev.tiers){
     const label=document.createElement('label');label.className='ed-checkout-tier';const radio=document.createElement('input');radio.type='radio';radio.name='ed-ticket-type';radio.value=t.id;radio.disabled=!available(t);radio.checked=t.id===chosen;
     radio.addEventListener('change',()=>{chosen=t.id;status.textContent='';update()});
     const desc=document.createElement('span'),name=document.createElement('strong'),small=document.createElement('small'),price=document.createElement('b');name.textContent=String(t.name);small.textContent=available(t)?'Available':'Not available';desc.append(name,small);price.textContent=money(t.amount);label.append(radio,desc,price);tiers.append(label)}
   status.textContent=warning;link.hidden=true;form.hidden=false;update()
 }
 async function loadCheckout(){
   const seq=++epoch;offers?.dispose();retry.hidden=true;status.textContent='Checking available tickets…';form.hidden=true;link.hidden=true;link.textContent='Open test checkout page →';if(!d.open)d.showModal();
   try{const x=read(),old=known(x);if(old){location.assign(recover(x,old));return}
     const fresh=takeQuote();const result=fresh?{event:fresh}:await request('preview');if(seq!==epoch||!d.open)return;const ev=result.event;
     if(!ev||!safeSlug(ev.slug)||!Array.isArray(ev.tiers)||ev.tiers.length>8||!ev.tiers.every(t=>t&&typeof t.id==='string'&&typeof t.name==='string'&&Number.isSafeInteger(t.amount)))throw Error('Invalid preview');
     const now=read(),already=known(now,ev);if(already){location.assign(recover(now,already));return}render(ev)
   }catch{if(seq===epoch&&d.open){revealFallback('Could not check ticket availability. Try again or open the checkout page.');retry.hidden=false}}
 }
 cta.addEventListener('click',e=>{if(e.button!==0||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;e.preventDefault();if(!d.open)loadCheckout()});
 retry.addEventListener('click',()=>{if(d.open&&!retry.hidden&&!busy)loadCheckout()});
 function dismiss(){++epoch;offers?.dispose();d.close();cta.focus({preventScroll:true})}
 d.querySelector('[data-ed-close]').addEventListener('click',dismiss);
 d.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
 // Native close events are queued. Do not invalidate a newer opening.
 d.addEventListener('close',()=>{if(!d.open){epoch++;offers?.dispose();cta.focus({preventScroll:true})}});
 qty.addEventListener('change',()=>{draftQuantity=Number(qty.value)||1;update()});
 form.addEventListener('submit',async e=>{
   e.preventDefault();if(busy||!event||!d.open)return;const t=event.tiers.find(t=>t.id===chosen),q=Number(qty.value);if(!t||!Number.isInteger(q)||q<1||q>available(t))return;
   const contact=buyer();if(!contact)return;const priceConsent=offers?.payload();if(!priceConsent)return;const payable=priceConsent.expectedTotal??t.amount*q;offers.lock();
   const seq=epoch,editable=[...form.querySelectorAll('[data-ed-tiers] input:not(:disabled),[data-ed-qty]:not(:disabled),[data-names] input,[data-mail],[data-wa]')];for(const el of editable)el.disabled=true;busy=true;submit.disabled=true;status.textContent='Preparing your test checkout…';let entry,x;
   try{x=read();const old=known(x,event);if(old){location.assign(recover(x,old));return}
     entry={slug:event.slug,nativeSlug:native,mode:'public',...priceConsent,expectedUnitAmount:t.amount,token:Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join(''),tierId:t.id,quantity:q};x[entry.slug]=entry;x.active=entry.slug;delete x.activeRef;save(x);
     const data=await request('order',{contact,tierId:entry.tierId,quantity:entry.quantity,expectedUnitAmount:entry.expectedUnitAmount,...priceConsent},entry.token),o=data.order||data;
     if(!refOK(o.reference))throw Error('No reference');
     // Read latest storage, preserving entries for other events. Persist against the same token.
     const current=read(),currentEntry=current[entry.slug];
     if(!currentEntry||currentEntry.token!==entry.token)throw Error('Order session changed');
     currentEntry.reference=o.reference;delete currentEntry.promoCode;currentEntry.state=o.state;entry=currentEntry;x=current;const target=recover(current,entry);
     if(seq!==epoch||!d.open)return;const url=checkout(o.checkout);
     location.assign(url&&o.amount===payable&&o.quantity===q&&['pending','initializing'].includes(o.state)?url:target);
   }catch(err){
     if(err?.noOrder&&entry){
       for(const el of editable.splice(0))if(el.isConnected)el.disabled=false;
       // This specific response guarantees the server did not reserve or start payment.
       try{const y=read(),saved=y[entry.slug];if(saved?.token===entry.token&&!saved.reference){delete y[entry.slug];if(y.active===entry.slug){delete y.active;delete y.activeRef}save(y)}}catch{}
       if(seq!==epoch||!d.open)return;
       if(err.code==='CONTACT_REQUIRED'){status.textContent='Check the name and contact details, then try again.';busy=false;offers.unlock();return}if(err.code==='ORDER_LIMIT'){status.textContent='Too many test orders. No order was placed. Close checkout and reopen it in ten minutes.';busy=false;submit.disabled=true;return;}
       try{
         const refreshed=(await request('preview')).event;
         if(seq!==epoch||!d.open)return;
         if(!refreshed||refreshed.slug!==entry.slug||!Array.isArray(refreshed.tiers))throw Error('Cannot refresh');
         busy=false;render(refreshed);if(!form.hidden){
           const why=err.code==='PROMO_UNAVAILABLE'?'Your promo is no longer available. Remove it or try another code.':err.code==='PRICE_CHANGED'?'The ticket price or offer changed. Review the new total and confirm again.':'Availability changed. Review your selection and confirm again.';
           status.textContent=[why,'No order was placed.',status.textContent].filter(Boolean).join(' ');(tiers.querySelector('input:checked')||tiers.querySelector('input:not(:disabled)'))?.focus();
         }
       }catch{if(seq===epoch&&d.open)revealFallback('No order was placed. Reopen checkout to see the latest prices and availability.')}
       return;
     }
     if(seq===epoch&&d.open){
       if(entry&&x){let href=fallback.href;try{const y=read(),saved=y[entry.slug];if(existing(saved)&&saved.token===entry.token)href=recover(y,saved)}catch{}revealFallback('Your order may have started. Open the original checkout to check it; do not pay again.',href);link.textContent='Check original order →'}
       else revealFallback('This browser cannot safely save a test order. Open the checkout page to try again.');
     }
   }finally{for(const el of editable)if(el.isConnected)el.disabled=false;if(busy){busy=false;submit.disabled=true}}
 });
}
export const checkoutModalJs='('+checkoutModal.toString()+')();';
