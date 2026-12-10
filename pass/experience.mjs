// OffScript Pass V2 experience layer.
// client.mjs owns data, sessions and server calls. This file owns presentation only: stickers, the
// personal ticket, door mode, toasts' companions, countdowns, filters, check-in feedback and shortcuts.
// It listens to `pass:*` events that client.mjs dispatches and never calls the API itself, so it cannot
// change what a guest or staff member is allowed to do. Everything here degrades to the plain page.
const $=id=>document.getElementById(id);
const q=(sel,root=document)=>root.querySelector(sel);
const qa=(sel,root=document)=>[...root.querySelectorAll(sel)];
const team=document.body.dataset.page==='pass-team';
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const on=(name,fn)=>document.addEventListener('pass:'+name,e=>{try{fn(e.detail)}catch(err){console.warn('Pass experience',name,err)}});
const store={get(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const typing=()=>{const a=document.activeElement;return a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))};
const svgNS='http://www.w3.org/2000/svg';

// A sticker by number. With slots it is cloned (so text can change); otherwise a cheap <use>.
function sticker(n,slots){
  const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('class','stk');svg.setAttribute('viewBox','0 0 480 480');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  const sym=$('stk-'+n);
  if(slots&&sym){for(const c of sym.childNodes)svg.append(c.cloneNode(true));for(const [k,v] of Object.entries(slots)){const t=svg.querySelector('[data-slot="'+k+'"]');if(t)t.textContent=v}}
  else{const use=document.createElementNS(svgNS,'use');use.setAttribute('href','#stk-'+n);svg.append(use)}
  return svg;
}
const label=n=>$('stk-'+n)?.dataset.label?.replace(/ sticker$/,'').replace(/ (stamp|tape|ribbon|badge|passport stamp)$/,'')||'Sticker '+n;
function hash(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0}
const pad=n=>String(n).padStart(2,'0');

// ---------- Guest ----------
const GUEST_SET=[1,2,4,6,7,8,10,12,13,14,18,20,3,11,9];
// Picks exclude stickers that could read as a promise (+1, seat saved, round two).
const PICKS=[6,4,7,14,18,20,1,2,10,12];
const TONES=[['yellow','Yellow'],['blue','Blue'],['red','Red'],['mint','Mint'],['ink','Ink'],['paper','Paper']];

function bindReel(){
  const reel=q('[data-reel]'),btn=q('[data-reel-pause]');if(!reel)return;
  const cols=qa('[data-reel-col]',reel),half=[GUEST_SET.filter((_,i)=>i%2===0),GUEST_SET.filter((_,i)=>i%2===1)],mobile=matchMedia('(max-width:899px)'),saveData=!!navigator.connection?.saveData;
  let expanded=false,paused=mobile.matches||calm.matches||saveData;
  const populate=full=>{cols.forEach((col,c)=>{col.replaceChildren();const items=full?half[c]:half[c].slice(0,4);for(let pass=0;pass<(full?2:1);pass++)for(const n of items)col.append(sticker(n))});expanded=full};
  const paint=()=>{reel.classList.toggle('is-paused',paused||document.hidden||document.body.classList.contains('ps-claimed'));if(btn){btn.setAttribute('aria-pressed',String(paused));btn.querySelector('span').textContent=paused?'Play stickers':'Pause stickers';btn.querySelector('use')?.setAttribute('href',paused?'#i-play':'#i-pause')}};
  populate(!paused);paint();if(calm.matches&&btn)btn.hidden=true;
  btn?.addEventListener('click',()=>{paused=!paused;if(!paused&&!expanded)populate(true);paint()});
  document.addEventListener('visibilitychange',paint);on('guest',paint);
  mobile.addEventListener?.('change',e=>{if(e.matches){paused=true;populate(false)}else if(!calm.matches&&!saveData){paused=false;populate(true)}paint()});

}

function bindCodeField(){
  const input=$('private-code'),form=$('key-form');if(!input||!form)return;
  const isLink=v=>/^https?:|\/|#|\./i.test(v.trim());
  const shape=()=>{const v=input.value;if(isLink(v)){input.dataset.kind='link';return}delete input.dataset.kind;
    if(input.selectionStart!==v.length)return;const raw=v.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,16);const out=raw.replace(/(.{4})(?=.)/g,'$1-');if(out!==v)input.value=out};
  input.addEventListener('input',shape);
  // One field for both: a pasted booking link opens straight away, no second form to find.
  const viaLink=()=>{if(!isLink(input.value))return false;$('claim-link').value=input.value.trim();input.value='';delete input.dataset.kind;$('claim-form').requestSubmit();return true};
  form.addEventListener('submit',e=>{if(isLink(input.value)){e.preventDefault();e.stopImmediatePropagation();viaLink()}},true);
  input.addEventListener('paste',()=>setTimeout(()=>{if(isLink(input.value)&&/^https?:/i.test(input.value.trim()))viaLink()},0));
}

let guest=null,lookKey=null,countdownTimer=null;
function look(){return store.get(lookKey)||{}}
function applyLook(){
  if(!guest)return;const l=look(),ticket=q('[data-ticket]');
  const tone=l.tone||'yellow';ticket.dataset.tone=tone;
  q('.px-style-swatch')?.style.setProperty('background','var(--'+(tone==='paper'?'chalk':tone)+')');
  const pick=l.sticker===0?0:l.sticker||PICKS[hash(guest.ticket.code)%PICKS.length];
  const slot=q('[data-my-sticker]');const want=pick+'|'+(guest.ticket.checkedIn?1:0);
  if(slot.dataset.v!==want){slot.dataset.v=want;slot.replaceChildren();if(pick)slot.append(sticker(pick))}
  let stamp=q('.px-ticket-stamp');
  if(guest.ticket.checkedIn&&!stamp){stamp=document.createElement('div');stamp.className='px-ticket-stamp';stamp.setAttribute('aria-hidden','true');stamp.append(sticker(5));q('.px-ticket-stub',ticket).append(stamp)}
  else if(!guest.ticket.checkedIn&&stamp)stamp.remove();
  qa('[data-swatches] button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tone===tone)));
  qa('[data-sticker-picks] button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.sticker)===pick)));
}
function bindStyle(){
  const toggle=q('[data-style-toggle]'),panel=$('ticket-style');if(!toggle)return;
  let built=false;toggle.addEventListener('click',()=>{const open=panel.hidden;if(open&&!built){build();built=true;applyLook()}panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open))});
  function build(){const sw=q('[data-swatches]');for(const [tone,name] of TONES){const b=document.createElement('button');b.type='button';b.className='ui-plain';b.dataset.tone=tone;b.style.setProperty('--sw','var(--'+(tone==='paper'?'chalk':tone)+')');b.setAttribute('aria-label',name+' ticket');b.addEventListener('click',()=>{store.set(lookKey,{...look(),tone});applyLook()});sw.append(b)}
  const picks=q('[data-sticker-picks]');const none=document.createElement('button');none.type='button';none.className='ui-plain';none.dataset.sticker='0';none.innerHTML='<span class="px-pick-none">No sticker</span>';picks.append(none);
  for(const n of PICKS){const b=document.createElement('button');b.type='button';b.className='ui-plain';b.dataset.sticker=String(n);b.setAttribute('aria-label',label(n));b.append(sticker(n));picks.append(b)}
  picks.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;store.set(lookKey,{...look(),sticker:Number(b.dataset.sticker)});applyLook()});}
}

function timeLeft(ms){const s=Math.max(0,Math.round(ms/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);return d?d+'d '+pad(h)+'h':h?h+'h '+pad(m)+'m':m+'m '+pad(s%60)+'s'}
function countdown(){
  const box=q('[data-countdown]');if(!box||!guest)return;const e=guest.event,skew=(guest.serverTime||Date.now())-Date.now();
  const start=e.opensAt?new Date(e.opensAt).getTime():e.eventDate?Date.parse(e.eventDate+'T00:00:00Z'):null;
  clearTimeout(countdownTimer);
  if(e.phase==='completed'||e.completedAt){box.hidden=true;return}
  if(e.phase==='open'){if(!e.eventDate&&!e.opensAt){box.hidden=true;return}box.hidden=false;box.replaceChildren(Object.assign(document.createElement('strong'),{textContent:'Happening now'}));return}
  if(!start){box.hidden=true;return}
  const left=start-(Date.now()+skew);if(left<=0){box.hidden=true;return}
  box.hidden=false;const strong=document.createElement('strong');strong.textContent=timeLeft(left);box.replaceChildren(document.createTextNode(e.opensAt?'Doors open in':'The night is in'),strong);
  countdownTimer=setTimeout(countdown,left>86400000?60000:1000);
}
function icsDate(ms){return new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}
function bindNight(){
  q('[data-calendar]')?.addEventListener('click',()=>{
    if(!guest)return;const e=guest.event,esc=s=>String(s||'').replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OffScript//Pass//EN','BEGIN:VEVENT','UID:'+hash(e.title+e.eventDate+guest.ticket.code)+'@offscriptgh.com','DTSTAMP:'+icsDate(Date.now())];
    if(e.opensAt){const s=new Date(e.opensAt).getTime();lines.push('DTSTART:'+icsDate(s),'DTEND:'+icsDate(e.endsAt?new Date(e.endsAt).getTime():s+3*3600000))}
    else{const d=e.eventDate.replace(/-/g,'');const next=new Date(Date.parse(e.eventDate+'T00:00:00Z')+86400000).toISOString().slice(0,10).replace(/-/g,'');lines.push('DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+next)}
    lines.push('SUMMARY:'+esc('OffScript: '+e.title+' (Edition '+e.edition+')'));if(e.venue)lines.push('LOCATION:'+esc(e.venue));
    lines.push('DESCRIPTION:'+esc('Your pass: '+location.origin+'/pass/'),'END:VEVENT','END:VCALENDAR');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar'}));a.download='offscript-'+(e.edition||'event')+'.ics';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
  });
}

let wakeLock=null;
function bindDoor(){
  const dlg=$('door-mode');if(!dlg)return;
  q('[data-door-open]')?.addEventListener('click',async()=>{
    if(!guest)return;const qr=$('admission-qr').querySelector('svg');q('[data-door-qr]',dlg).replaceChildren(qr?qr.cloneNode(true):document.createTextNode('Use your pass code.'));
    q('[data-door-name]',dlg).textContent=guest.ticket.name;q('[data-door-code]',dlg).textContent=guest.ticket.code;q('[data-door-event]',dlg).textContent=guest.event.title+' / Edition '+guest.event.edition;
    q('[data-door-seat]',dlg).textContent=guest.seat?'Seat '+guest.seat.label:'';
    dlg.showModal();try{wakeLock=await navigator.wakeLock?.request('screen')}catch{}
  });
  q('[data-door-close]',dlg)?.addEventListener('click',()=>dlg.close());
  dlg.addEventListener('close',()=>{try{wakeLock?.release()}catch{}wakeLock=null;q('[data-door-open]')?.focus()});
  dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
}

function decoratePassport(){
  const list=$('passport-list');if(!list)return;
  const run=()=>{for(const item of qa('.ps-list-item',list)){if(item.querySelector('.px-stamp'))continue;const t=item.querySelector('strong')?.textContent||'';const ed=(t.match(/(?:edition|ed\.?)\s*([0-9a-z-]+)/i)||t.match(/\/\s*([0-9]{3})\b/)||[])[1];const s=document.createElement('span');s.className='px-stamp';s.setAttribute('aria-hidden','true');s.append(sticker(19,{edition:ed?'EDITION '+ed.toUpperCase():'OFFSCRIPT'}));item.prepend(s)}};
  new MutationObserver(run).observe(list,{childList:true});run();
}

function renderAskMe(){
  const box=q('[data-ask-me]');if(!box||!guest)return;const p=guest.profile;const first=p.consent&&p.interests?.[0];
  const want=first||'';if(box.dataset.v===want)return;box.dataset.v=want;box.replaceChildren();
  if(first)box.append(sticker(11,{interest:String(first).toUpperCase().slice(0,14)+'.'}));
}

function bindGuest(){
  bindReel();bindCodeField();bindStyle();bindNight();bindDoor();decoratePassport();
  const live=$('refresh-event'),liveText=q('[data-updated]');
  const net=()=>{if(!liveText)return;liveText.textContent=navigator.onLine?'Live':'Offline';live.classList.toggle('is-offline',!navigator.onLine)};
  addEventListener('online',net);addEventListener('offline',net);net();
  q('[data-phones-min]')?.addEventListener('click',()=>document.body.classList.add('px-phones-hidden'));
  on('guest',d=>{
    const first=!guest;guest=d;lookKey='offscript-pass-look:'+(new URL(location.href).searchParams.get('event')||'')+':'+d.ticket.code;
    applyLook();countdown();renderAskMe();

    const cal=q('[data-calendar]');if(cal)cal.hidden=!(d.event.opensAt||d.event.eventDate)||d.event.phase==='completed';
    const dir=q('[data-directions]');if(dir){dir.hidden=!d.event.venue;if(d.event.venue)dir.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(d.event.venue)}
    if(!d.activity)document.body.classList.remove('px-phones-hidden');
    if(live){live.classList.add('is-syncing');setTimeout(()=>live.classList.remove('is-syncing'),600)}
    if(first)document.documentElement.scrollTop=0;
  });
  on('guest-pane',()=>{const app=$('guest-dashboard');if(!app||app.hidden)return;const top=app.getBoundingClientRect().top+scrollY-8;if(scrollY>top)scrollTo({top,behavior:calm.matches?'auto':'smooth'})});
}

// ---------- Team ----------
let ws=null,filter='all',onairTimer=null,welcomeTimer=null;const recent=[];
function arrivals(d){
  const box=q('[data-arrivals]');if(!box)return;box.hidden=!d.booked;
  q('[data-arr-in]').textContent=d.checkedIn;q('[data-arr-total]').textContent=d.booked;
  q('[data-arr-bar]').style.width=(d.booked?Math.round(100*d.checkedIn/d.booked):0)+'%';
  $('event-phase').dataset.phase=d.event.phase||'';
  const me=q('[data-me]'),name=$('staff-account-name')?.textContent||'';if(me)me.textContent=(name.match(/\b\w/g)||['·']).slice(0,2).join('').toUpperCase();
}
function filters(records){
  const box=q('[data-filters]');if(!box)return;
  const counts={all:records.length,waiting:records.filter(t=>!t.revoked&&!t.checkedIn).length,in:records.filter(t=>t.checkedIn&&!t.revoked).length,revoked:records.filter(t=>t.revoked).length};
  if(!records.length){box.replaceChildren();return}
  box.replaceChildren(...[['all','All'],['waiting','Waiting'],['in','Arrived'],['revoked','Revoked']].filter(([k])=>k!=='revoked'||counts.revoked).map(([k,name])=>{const b=document.createElement('button');b.type='button';b.dataset.filter=k;b.setAttribute('aria-pressed',String(filter===k));b.append(name);const n=document.createElement('b');n.textContent=counts[k];b.append(n);b.addEventListener('click',()=>{filter=k;filters(records)});return b}));
  for(const row of qa('#record-list .ps-list-item'))row.classList.toggle('is-filtered',filter!=='all'&&row.dataset.status!==filter);
}
function welcome(r){
  const w=q('[data-welcome]');if(!w)return;q('[data-welcome-name]',w).textContent=r.ticket.name;q('[data-welcome-seat]',w).textContent=r.seat?'Seat '+r.seat.label:'';
  w.hidden=false;clearTimeout(welcomeTimer);welcomeTimer=setTimeout(()=>{w.hidden=true},1000);
  try{navigator.vibrate?.(30)}catch{}
  recent.unshift({name:r.ticket.name,code:r.ticket.code,at:new Date()});recent.length=Math.min(recent.length,8);
  const list=q('[data-recent]');list.replaceChildren(...recent.map(x=>{const li=document.createElement('li');const i=document.createElement('i');const s=document.createElement('span');s.textContent=x.name+' · '+x.code;const t=document.createElement('time');t.dateTime=x.at.toISOString();t.textContent=x.at.toLocaleTimeString('en-GH',{hour:'numeric',minute:'2-digit'});li.append(i,s,t);return li}));
  $('scan-code')?.focus();
}
function onair(h){
  const bar=q('[data-onair]');if(!bar)return;clearInterval(onairTimer);
  const skew=(h.serverTime||Date.now())-Date.now(),total=h.plan?.schedule?.length||0;
  const act=h.activity&&h.activity.endsAt>Date.now()+skew?h.activity:null;
  const round=h.round&&!h.paused&&h.roundEndsAt>Date.now()+skew;
  if(!act&&!round){bar.hidden=true;return}
  bar.hidden=false;q('[data-onair-title]',bar).textContent=act?'Phones down':'Round '+h.round+(total?' of '+total:'')+' live';
  const end=act?act.endsAt:h.roundEndsAt;const tick=()=>{const left=end-(Date.now()+skew);if(left<=0){bar.hidden=true;clearInterval(onairTimer);return}const s=Math.ceil(left/1000);q('[data-onair-time]',bar).textContent=Math.floor(s/60)+':'+pad(s%60)};tick();onairTimer=setInterval(tick,1000);
}
const POLLS=[['Vibe check','How is the night so far?','Loving it\nGood so far\nNeeds more energy'],['Group size','Bigger or smaller groups next round?','Bigger\nSame size\nSmaller'],['Next topic','What should we talk about next?','Music\nBusiness\nTech\nSurprise me'],['Pitch pick','Which pitch made the best case?','Pitch one\nPitch two\nPitch three']];
function bindTeamExtras(){
  // Quick amounts: the last amounts this device used, plus complimentary. Staff still confirm.
  const amounts=q('[data-amounts]');const drawAmounts=()=>{if(!amounts)return;const used=store.get('offscript-team-amounts')||['70'];amounts.replaceChildren(...['0',...used.filter(a=>a!=='0')].slice(0,5).map(a=>{const b=document.createElement('button');b.type='button';b.textContent=a==='0'?'Complimentary':'GH₵ '+a;b.addEventListener('click',()=>{$('payment-amount').value=a;$('payment-amount').dispatchEvent(new Event('input',{bubbles:true}));$('verified').focus()});return b}))};drawAmounts();
  on('issued',()=>{const a=$('payment-amount').value||'';if(a&&a!=='0'){const used=(store.get('offscript-team-amounts')||[]).filter(x=>x!==a);used.unshift(a);store.set('offscript-team-amounts',used.slice(0,4))}drawAmounts();setTimeout(()=>q('#issued .btn')?.focus(),80)});
  // Poll templates fill the form; publishing stays a deliberate click.
  const quick=q('[data-poll-quick]');if(quick)for(const [name,question,options] of POLLS){const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',()=>{$('poll-question').value=question;$('poll-options').value=options;$('poll-question').focus()});quick.append(b)}
  // Pass codes: uppercase, hyphen after four. QR links pass through untouched.
  const code=$('scan-code');code?.addEventListener('input',()=>{const v=code.value;if(/[:/#.]/.test(v)||code.selectionStart!==v.length)return;const raw=v.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);const out=raw.length>4?raw.slice(0,4)+'-'+raw.slice(4):raw;if(out!==v)code.value=out});
  const cancel=q('[data-scan-cancel]');cancel?.addEventListener('click',()=>{document.dispatchEvent(new CustomEvent('pass:scan-cancel'));code.value='';code.focus()});
  on('scan-preview',()=>{$('scan-form').classList.add('is-confirming');if(cancel)cancel.hidden=false;$('scan-submit').focus()});
  on('scan-clear',()=>{$('scan-form').classList.remove('is-confirming');if(cancel)cancel.hidden=true});
  on('checkin',welcome);
  on('workspace',d=>{ws=d;arrivals(d);const k=q('[data-keys]');if(k)k.hidden=false});
  on('records',filters);
  on('host',onair);
  on('pane',()=>{const k=q('[data-keys]');if(k)k.hidden=$('workspace').hidden});
  // Keyboard: 1-5 views, / find a guest, N new pass. Never while typing.
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||typing()||$('workspace')?.hidden||document.body.classList.contains('ops-sheet-open'))return;
    const nav=b=>{if(b&&!b.hidden){e.preventDefault();b.click();return true}};
    if(/^[1-5]$/.test(e.key))nav(q('.ox-nav [data-key="'+e.key+'"]'));
    else if(e.key==='/'){if(nav(q('.ox-nav [data-pane=records]')))setTimeout(()=>$('record-search')?.focus(),120)}
    else if(e.key==='n'||e.key==='N'){if(nav(q('.ox-nav [data-pane=issue]')))setTimeout(()=>$('guest-name')?.focus(),120)}
  });
}

if(team)bindTeamExtras();else bindGuest();
