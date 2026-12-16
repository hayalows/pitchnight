function bindCodeField(){
  const input=$('private-code'),form=$('key-form'),error=$('private-code-help');
  if(!input||!form||!error)return;
  const isLink=v=>/^https?:|\/|#|\./i.test(v);
  const codePattern=/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/i;
  const canonical=v=>v.toUpperCase().replace(/[\s-]/g,'');
  const clear=()=>{error.textContent='';input.removeAttribute('aria-invalid')};
  const say=msg=>{error.textContent=msg;input.setAttribute('aria-invalid','true');input.focus()};
  const link=v=>{
    try{
      const u=new URL(v),h=new URLSearchParams(u.hash.slice(1));
      if(u.origin===location.origin&&!u.username&&!u.password&&['/pass','/pass/','/pass/classic','/pass/classic/'].includes(u.pathname)&&
          /^[a-z0-9][a-z0-9-]{0,39}$/.test(u.searchParams.get('event')||'')&&codePattern.test(h.get('code')||'')&&/^[a-f0-9]{48}$/.test(h.get('claim')||''))return u.href;
    }catch{}
    return null;
  };
  input.addEventListener('input',()=>{
    clear();
    const v=input.value;if(isLink(v)){input.dataset.kind='link';return}
    delete input.dataset.kind;
    if(input.selectionStart!==v.length)return;
    const raw=v.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,16),out=raw.replace(/(.{4})(?=.)/g,'$1-');
    if(out!==v)input.value=out;
  });
  const openLink=url=>{
    const field=$('claim-link'),fallback=$('claim-form');if(!field||!fallback)return;
    field.value=url;
    if(typeof fallback.requestSubmit==='function')fallback.requestSubmit();
    else fallback.querySelector('[type=submit]')?.click(); // Keep native validation and the submit handler on older browsers.
  };
  form.addEventListener('submit',e=>{
    const v=input.value.trim(),key=canonical(v);
    const suppress=()=>{e.preventDefault();e.stopImmediatePropagation()};
    if(isLink(v)){
      suppress();const url=link(v);
      if(url)openLink(url);else say('Paste the complete private link from your OffScript booking message.');
      return;
    }
    if(key.length===8&&codePattern.test(key.slice(0,4)+'-'+key.slice(4))){
      suppress();const panel=$('recovery-panel'),field=$('recovery-code');
      if(panel&&field){clear();panel.open=true;field.value=key.slice(0,4)+'-'+key.slice(4);$('recovery-email')?.focus();return}
      say('That is your door code. Use the private link from your booking message.');return;
    }
    if(key.length!==16){suppress();say(v?'Enter the full 16-character private code, or paste your booking link.':'Paste your private code or booking link first.')}
  },true);
  input.addEventListener('paste',()=>setTimeout(()=>{const url=link(input.value.trim());if(url)openLink(url)},0));
}
