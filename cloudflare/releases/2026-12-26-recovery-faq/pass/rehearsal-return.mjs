import {recoveryShell,recoveryMail} from './recovery-shell.mjs';
// No lookup by name, email, receipt or door code. Recovery uses the existing event-scoped, private-code service.
export function returnClient(){
 const el=x=>document.querySelector(x), meta=document.querySelector('meta[name="offscript-event"]'),slug=meta?.content||new URL(location.href).searchParams.get('event');
 if(!/^pilot-[a-f0-9]{24}$/.test(slug||''))return;
 const guide=el('[data-return-guide]'),form=el('[data-return-form]');if(!form)return;
 const clean=new URL(meta?.dataset.page||'/pass/',location.origin);if(!meta)clean.searchParams.set('event',slug);
 if(form.closest('[data-code-only]')){bind(form);return}
 if(!guide)return;
 // Guest sign-in stays native. This is an opt-in explanation, not automatic credential rotation.
 guide.open=true;
 const shortcut=el('[data-return-shortcut]');shortcut?.addEventListener('click',()=>{
   guide.open=true;guide.scrollIntoView({block:'center'});guide.querySelector('summary').focus({preventScroll:true});
 });
 // The native shell also tries a saved session on an explicitly bookmarked event.
 // On a new browser that is normal, not a lost ticket. Do not mask any other error.
 const toast=el('#guest-status'),absent='This saved pass is no longer available. Open your private link or contact the team.';
 const cleanup=()=>{if(toast?.textContent!==absent||!el('#guest-dashboard')?.hidden)return;
   toast.textContent='';toast.hidden=true;toast.classList.remove('ps-status-error');};
 if(toast){new MutationObserver(cleanup).observe(toast,{subtree:true,childList:true,characterData:true});cleanup()}
 guide.querySelector('[data-return-page]').addEventListener('click',async()=>{
   const field=guide.querySelector('[data-return-address]'),status=guide.querySelector('[data-return-status]');
   field.hidden=false;field.value=meta?.dataset.page?new URL('recover/',clean).href:clean.href;field.focus();field.select();status.textContent='Save or bookmark this page. It does not contain your private code.';
   try{await navigator.clipboard.writeText(field.value);status.textContent='Return page copied. Keep it with your private code.'}catch{}
 });
 guide.querySelector('[data-return-code]').addEventListener('click',()=>{
   const d=el('#key-settings');if(!d)return;
   // Use the existing native confirmation/replacement flow; never mint a code merely for viewing help.
   d.open=true;d.scrollIntoView({block:'center'});d.querySelector('summary')?.focus({preventScroll:true});
 });
 const change=guide.querySelector('[data-return-switch]');
 change?.addEventListener('click',()=>{
   let other=guide.querySelector('[data-return-other-form]');
   if(!other){
     other=form.cloneNode(true);other.removeAttribute('data-return-form');other.setAttribute('data-return-other-form','');
     const input=other.querySelector('input'),label=other.querySelector('label');input.id='test-switch-private-code';input.value='';label.htmlFor=input.id;label.textContent='Open a different guest pass';other.querySelector('[role="status"]').textContent='';
     guide.append(other);bind(other);
   }
   other.hidden=false;other.querySelector('input').focus();
 });
 function bind(form){form.addEventListener('submit',async e=>{
   e.preventDefault();const input=form.querySelector('input'),button=form.querySelector('button'),status=form.querySelector('[role="status"]');
   if(button.disabled)return;
   const key=input.value.trim().toUpperCase().replace(/[\s-]+/g,'');
   if(!/^[0-9A-HJKMNP-TV-Z]{16}$/.test(key)){status.textContent='Use the 16-character private code, not the shorter door code.';input.focus();return}
   button.disabled=true;status.textContent='Opening your pass…';
   try{
     const r=await fetch('/api/pass/'+slug+'/recover-private-code',{method:'POST',credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})}),v=await r.json();
     if(r.status===429){status.textContent='Too many attempts. Please wait before trying again.';return} if(r.status>=500)throw Error('unavailable');
     if(!r.ok||v.opened!==true||v.event!==slug){input.value='';status.textContent='That code could not open a Pass for this event. Check the event and your saved 16-character code.';input.focus();return}
     input.value='';location.replace(clean.href);
   }catch{status.textContent='Could not reach Offscript to check your code. Keep this page open and try again when connected.';input.focus()}
   finally{button.disabled=false}
 });}
 bind(form);
}
export const returnJs='('+returnClient.toString()+')();';
export const returnGuide='<details class="ui-more" data-return-guide style="margin:.75rem 0"><summary>Save this pass for later</summary><p>Before you close this Pass, save your 16-character private code. Your guest link is for the first opening. On a new device, you need the private code and the return page below. Your short entry code is only for the door. This test does not email or text a copy. If you already have a private code, keep it. Replacing it disables the old code, link and saved passkeys.</p><button class="btn btn--sm" type="button" data-return-page>Copy return page</button> <button class="btn btn--sm btn--ghost" type="button" data-return-code>Set up or manage my private code</button><label><input hidden data-return-address readonly aria-label="Return page address" style="width:100%;max-width:100%;margin-top:.5rem"></label><button type="button" data-return-switch class="btn btn--sm btn--ghost">Use a different guest code</button><p data-return-status class="ui-fine" role="status"></p></details>';
export const returnForm='<form class="px-key" data-return-form><label class="px-key-label" for="test-return-code">Find my rehearsal pass</label><p class="ui-fine">Enter your 16-character private code. Your short entry code is only for staff at the door. No code? On the original device, open your saved Pass and choose “Save this pass for later”. If you no longer have that device, ask the organizer. A used guest link cannot sign in a new device. Test bookings do not send email or WhatsApp.</p><div class="px-key-row"><input id="test-return-code" type="password" required maxlength="24" autocomplete="off" spellcheck="false" placeholder="Your 16-character private code" aria-label="Private recovery code" style="font:inherit;min-height:46px;padding:.6rem .75rem;border:1.5px solid currentColor;width:100%;border-radius:0;box-sizing:border-box"><button class="btn" type="submit">Open my pass</button></div><p class="ui-fine" role="status" aria-live="polite"></p></form>';

// This screen never initializes the native dashboard or resolves the last signed-in guest.
// A user with someone else's shared-device session sees only the form until entering their own code.
export function recoveryPage(slug,name){
 if(!/^pilot-[a-f0-9]{24}$/.test(slug)||!/^[a-z0-9][a-z0-9-]{0,39}$/.test(name)||/^pilot-[a-f0-9]{24}$/.test(name))throw Error('Invalid recovery event');
 const content='<main class="pf-main" id="recovery-content" tabindex="-1" data-code-only><a class="pf-back" href="/find-my-pass/"><span aria-hidden="true">←</span> Choose another event</a><header class="pf-heading"><p class="pf-kicker">Tickets &amp; passes · Test event</p><h1>Find my pass.</h1><p class="pf-intro">You selected <strong>'+name.toUpperCase()+'</strong>. Open your individual Pass with your private recovery code.</p></header><div class="pf-grid"><section class="pf-card" aria-labelledby="pf-code-heading"><h2 id="pf-code-heading">Open your Pass</h2><div class="pf-card-body"><form class="pf-form" data-return-form><label for="test-return-code">16-character private code</label><p class="pf-code-hint" id="pf-code-hint">The short entry code is for staff at the door.</p><input id="test-return-code" type="password" required maxlength="24" autocomplete="off" spellcheck="false" placeholder="Your 16-character private code" aria-label="Private recovery code" aria-describedby="pf-code-hint"><button class="btn" type="submit">Open my pass</button><p role="status" aria-live="polite"></p></form><p class="pf-note">Test bookings do not send email or WhatsApp.</p></div></section><aside class="pf-help" aria-labelledby="pf-code-help"><h2 id="pf-code-help">Need help?</h2><details name="recovery-faq"><summary>Opening a ticket for the first time?<span aria-hidden="true"></span></summary><p class="pf-answer">Use your individual guest link. A used guest link cannot sign in a new device.</p></details><details name="recovery-faq"><summary>Don’t have your private code?<span aria-hidden="true"></span></summary><p class="pf-answer">On the original device, open your saved Pass and choose “Save this pass for later”.</p></details><details name="recovery-faq"><summary>No access to the original device?<span aria-hidden="true"></span></summary><p class="pf-answer">Ask the organiser. Include the event name.</p></details><p class="pf-support"><a href="'+recoveryMail+'">Get ticket help</a><br>Never send private codes or card details.</p></aside></div></main>';
 return recoveryShell(content,{head:'<meta name="offscript-event" content="'+slug+'" data-page="/pass/e/'+name+'/">',script:'<script type="module" src="/pass/rehearsal-return.mjs"></script>'});
}
