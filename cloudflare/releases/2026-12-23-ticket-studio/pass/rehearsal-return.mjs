// No lookup by name, email, receipt or door code. Recovery uses the existing event-scoped, private-code service.
export function returnClient(){
 const el=x=>document.querySelector(x), meta=document.querySelector('meta[name="offscript-event"]'),slug=meta?.content||new URL(location.href).searchParams.get('event');
 if(!/^pilot-[a-f0-9]{24}$/.test(slug||''))return;
 const guide=el('[data-return-guide]'),form=el('[data-return-form]');if(!guide||!form)return;
 const shortcut=el('[data-return-shortcut]');shortcut?.addEventListener('click',()=>{
   guide.open=true;guide.scrollIntoView({block:'center'});guide.querySelector('summary').focus({preventScroll:true});
 });
 // The native shell also tries a saved session on an explicitly bookmarked event.
 // On a new browser that is normal, not a lost ticket. Do not mask any other error.
 const toast=el('#guest-status'),absent='This saved pass is no longer available. Open your private link or contact the team.';
 const cleanup=()=>{if(toast?.textContent!==absent||!el('#guest-dashboard')?.hidden)return;
   toast.textContent='';toast.hidden=true;toast.classList.remove('ps-status-error');};
 if(toast){new MutationObserver(cleanup).observe(toast,{subtree:true,childList:true,characterData:true});cleanup()}
 const clean=new URL(meta?.dataset.page||'/pass/',location.origin);if(!meta)clean.searchParams.set('event',slug);
 guide.querySelector('[data-return-page]').addEventListener('click',async()=>{
   const field=guide.querySelector('[data-return-address]'),status=guide.querySelector('[data-return-status]');
   field.hidden=false;field.value=clean.href;field.focus();field.select();status.textContent='Save or bookmark this page. It does not contain your private code.';
   try{await navigator.clipboard.writeText(clean.href);status.textContent='Return page copied. Keep it with your private code.'}catch{}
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
   const key=input.value.trim().toUpperCase().replace(/[- ]/g,'');
   if(!/^[0-9A-HJKMNP-TV-Z]{16}$/.test(key)){status.textContent='Use the 16-character private code, not the shorter door code.';input.focus();return}
   button.disabled=true;status.textContent='Opening your pass…';
   try{
     const r=await fetch('/api/pass/'+slug+'/recover-private-code',{method:'POST',credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})}),v=await r.json();
     if(!r.ok||v.opened!==true||v.event!==slug)throw Error();
     input.value='';location.replace(clean.href);
   }catch{input.value='';status.textContent='That code could not open a pass for this event. Check your saved event page and code, or ask the team for help.';input.focus()}
   finally{button.disabled=false}
 });}
 bind(form);
}
export const returnJs='('+returnClient.toString()+')();';
export const returnGuide='<details class="ui-more" data-return-guide style="margin:.75rem 0"><summary>Save this pass for later</summary><p>On this browser, bookmark your pass page. On a new phone or after clearing your browser, you will also need your own 16-character private code. On a shared browser, this page opens the last guest pass used. No email or WhatsApp message is sent in rehearsal.</p><button class="btn btn--sm" type="button" data-return-page>Copy return page</button> <button class="btn btn--sm btn--ghost" type="button" data-return-code>Manage my private code</button><label><input hidden data-return-address readonly aria-label="Return page address" style="width:100%;max-width:100%;margin-top:.5rem"></label><button type="button" data-return-switch class="btn btn--sm btn--ghost">Use a different guest code</button><p data-return-status class="ui-fine" role="status"></p></details>';
export const returnForm='<form class="px-key" data-return-form><label class="px-key-label" for="test-return-code">Find my rehearsal pass</label><p class="ui-fine">Use the 16-character private code saved from your pass. The short door code and receipt reference cannot sign you in. No email or WhatsApp is sent in rehearsal.</p><div class="px-key-row"><input id="test-return-code" type="password" required maxlength="24" autocomplete="off" spellcheck="false" placeholder="Your 16-character private code" aria-label="Private recovery code" style="font:inherit;min-height:46px;padding:.6rem .75rem;border:1.5px solid currentColor;width:100%;border-radius:0;box-sizing:border-box"><button class="btn" type="submit">Open my pass</button></div><p class="ui-fine" role="status" aria-live="polite"></p></form>';
