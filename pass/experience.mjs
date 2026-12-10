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

// ---------- Passport book (History tab) ----------
// A closed OffScript passport. Tap to open, flip pages, and every edition lands as its own ink stamp.
// Data: client.mjs emits `pass:passport` with {stamps,eligible,saved}. Saving a stamp still goes through the
// existing #passport-stamp button (consent prompt + server check). This layer only draws.
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PP_INK=['var(--red)','var(--blue)','var(--ink)'];
const MON=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const ppDate=t=>{const d=new Date(t);return isNaN(d)?'':pad(d.getUTCDate())+' '+MON[d.getUTCMonth()]+' '+d.getUTCFullYear()};
const PP_ICONS={
  mic:'<rect x="-9" y="-22" width="18" height="28" rx="9"/><path d="M-15 -2a15 15 0 0 0 30 0M0 13v9M-8 22h16" fill="none" stroke="currentColor" stroke-width="4"/>',
  card:'<rect x="-14" y="-20" width="28" height="40" transform="rotate(-10)" fill="none" stroke="currentColor" stroke-width="4"/><path d="M0 -9l7 9-7 9-7-9z" transform="rotate(-10)"/>',
  peak:'<path d="M-24 18L-6 -14L4 2L10 -6L24 18Z"/>',
  fork:'<path d="M-10 -22v14a5 5 0 0 0 10 0v-14M-5 -22v14M-5 -4v26M12 -22c-8 6-8 20 0 22v22" fill="none" stroke="currentColor" stroke-width="4"/>',
  note:'<path d="M-6 12V-18l20-5v28" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="-12" cy="13" r="7"/><circle cx="8" cy="8" r="7"/>',
  star:'<path d="M0 -22l6 14 15 1-11 10 4 15-14-8-14 8 4-15-11-10 15-1z"/>'
};
const ppIcon=title=>{const t=String(title).toLowerCase();return t.includes('pitch')?'mic':/wild|card|game/.test(t)?'card':/road|hike|walk/.test(t)?'peak':/menu|dinner|food/.test(t)?'fork':/beat|music|sing/.test(t)?'note':'star'};
function stampSVG(st,uid){
  const seed=hash((st.event||'')+'|'+(st.edition||'')),ink=/pitch/i.test(st.title)?PP_INK[0]:seed%5===0?PP_INK[2]:PP_INK[(seed>>1)%2],shape=(seed>>3)%4,rot=((seed>>6)%25)-12;
  const title=esc(String(st.title||'OffScript').toUpperCase().replace(/[.:]+$/,'').slice(0,16)),ed='ED. '+esc(String(st.edition||'').toUpperCase().slice(0,6)),date=esc(ppDate(st.at));
  const fsz=title.length>11?20:title.length>8?24:28,icon=`<g transform="translate(100 ${shape===1?66:72}) scale(.95)" fill="currentColor">${PP_ICONS[ppIcon(st.title)]}</g>`;
  const T=(x,y,size,txt,font='var(--display)',w=400,ls=0)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="currentColor" style="font:${w} ${size}px/1 ${font};letter-spacing:${ls}em">${txt}</text>`;
  let body='';
  if(shape===0){body=`<circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" stroke-width="6"/><circle cx="100" cy="100" r="68" fill="none" stroke="currentColor" stroke-width="2.5"/>
    <path id="${uid}-t" d="M24 100a76 76 0 0 1 152 0" fill="none"/><path id="${uid}-b" d="M18 100a82 82 0 0 0 164 0" fill="none"/>
    <text fill="currentColor" style="font:700 12px/1 var(--body);letter-spacing:.2em"><textPath href="#${uid}-t" startOffset="50%" text-anchor="middle">OFFSCRIPT · GHANA</textPath></text>
    <text fill="currentColor" style="font:700 12px/1 var(--body);letter-spacing:.2em"><textPath href="#${uid}-b" startOffset="50%" text-anchor="middle">ATTENDED · ${date}</textPath></text>
    ${icon}${T(100,124,fsz,title)}${T(100,145,12,ed,'var(--body)',700,.14)}`}
  else if(shape===1){body=`<path d="M22 22h156v40a10 10 0 0 0 0 20v96H22V82a10 10 0 0 0 0-20z" fill="none" stroke="currentColor" stroke-width="6"/><rect x="34" y="34" width="132" height="132" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4"/>
    ${T(100,52,11,'OFFSCRIPT · GHANA','var(--body)',700,.18)}${icon}${T(100,118,fsz,title)}${T(100,136,12,ed+' · '+date,'var(--body)',700,.06)}
    <rect x="40" y="144" width="120" height="20" fill="currentColor"/><text x="100" y="159" text-anchor="middle" style="font:700 12px/1 var(--body);letter-spacing:.24em;fill:var(--chalk)">ADMITTED</text>`}
  else if(shape===2){body=`<path d="M100 8l80 46v92l-80 46-80-46V54z" fill="none" stroke="currentColor" stroke-width="6"/><path d="M100 26l64 37v74l-64 37-64-37V63z" fill="none" stroke="currentColor" stroke-width="2"/>
    ${T(100,52,10,'OFFSCRIPT','var(--body)',700,.24)}${icon}${T(100,120,fsz,title)}${T(100,138,11,ed,'var(--body)',700,.14)}${T(100,152,10,date,'var(--body)',700,.1)}`}
  else{body=`<ellipse cx="100" cy="100" rx="94" ry="74" fill="none" stroke="currentColor" stroke-width="6"/><ellipse cx="100" cy="100" rx="80" ry="60" fill="none" stroke="currentColor" stroke-width="2"/>
    ${T(100,52,9,'ARRIVAL','var(--body)',700,.3)}<g transform="translate(0 -2) scale(.85)" style="transform-origin:100px 72px">${icon}</g>${T(100,112,fsz,title)}${T(100,130,10,ed+' · '+date,'var(--body)',700,.06)}`}
  return `<svg class="pp-stamp" viewBox="0 0 200 200" aria-hidden="true" focusable="false" style="color:${ink};--r:${rot}deg"><g filter="url(#pp-ink)">${body}</g>${st.verifiedDate?'':`<text x="100" y="108" text-anchor="middle" transform="rotate(-24 100 100)" style="font:400 44px/1 var(--display);fill:var(--smoke);opacity:.8">TEST</text>`}</svg>`;
}
const ppMrz=(name,no,n)=>{const nm=String(name||'GUEST').toUpperCase().normalize('NFD').replace(/[^A-Z ]/g,'').trim().replace(/\s+/g,'<');return [('P<OFS<'+nm+'<'.repeat(44)).slice(0,44),(no.replace('-','')+'<GHA<'+pad(n)+'<BEYOND<THE<USUAL'+'<'.repeat(44)).slice(0,44)]};
let pp={turned:0,data:null,keys:null,leaves:0,wide:false};
function passportBook(){
  const host=$('passport-book');if(!host)return;
  const wideQ=matchMedia('(min-width: 860px)');
  const render=(fresh)=>{
    const d=pp.data||{stamps:[]},stamps=d.stamps||[],ready=!!(d.eligible&&!d.saved);
    const name=guest?.ticket?.name||'OffScript guest',no='OS-'+String(hash((guest?.ticket?.code||name)+'pp')%1e6).padStart(6,'0');
    const since=stamps.length?ppDate(Math.min(...stamps.map(s=>s.at))):'Your first night';
    const slots=Math.max(8,Math.ceil((stamps.length+1)/4)*4),pages=slots/4;
    const look=store.get(lookKey)||{},pick=look.sticker===0?14:look.sticker||PICKS[hash(guest?.ticket?.code||'x')%PICKS.length];
    const mrz=ppMrz(name,no,stamps.length);
    const guil='<div class="pp-guil" aria-hidden="true"></div>',LINES=['Valid for good company.','Not valid for small talk.','Keep this page for the next good story.','Some nights deserve a souvenir.','Bring a friend next time.'],wm=`<div class="pp-wm" aria-hidden="true"><svg viewBox="20 40 218 200"><path d="${q('#pp-logo')?.getAttribute('d')||''}" fill="currentColor" fill-rule="evenodd"/></svg></div>`,blank=(n,i)=>`<div class="pp-page pp-blank">${guil}${wm}<p class="pp-blank-t">${LINES[i%LINES.length]}</p><span class="pp-pno">${pad(n)}</span></div>`;
    let L=[];
    L.push({front:`<div class="pp-cover"><span class="pp-cover-k">OFFSCRIPT · GHANA</span><div class="pp-emblem"><svg viewBox="20 40 218 200" aria-hidden="true"><path d="${q('#pp-logo')?.getAttribute('d')||''}" fill="currentColor" fill-rule="evenodd"/></svg></div><b class="pp-cover-t">PASSPORT</b><i class="pp-cover-s">Beyond the usual.</i><span class="pp-strap" aria-hidden="true"></span>${ready?'<span class="pp-cover-ready">1 stamp ready.</span>':''}</div>`,
      back:`<div class="pp-page pp-inside">${guil}<p class="pp-inside-t">This passport belongs to someone who went off script.</p><p class="pp-inside-s">If found, please return them to good company.</p><span class="pp-fine">Issued by OffScript Ghana</span></div>`});
    L.push({front:`<div class="pp-page pp-id">${guil}<header class="pp-ph"><span>OFFSCRIPT PASSPORT</span><span>${esc(no)}</span></header>
      <div class="pp-id-grid"><div class="pp-photo">${''}</div><dl>
      <dt>Holder</dt><dd class="pp-name">${esc(name)}</dd><dt>Member since</dt><dd>${esc(since)}</dd><dt>Stamps</dt><dd>${stamps.length}</dd><dt>Home</dt><dd>Good company</dd></dl></div>
      <div class="pp-sign"><span>Signature</span><i>${esc(name.split(/\s+/)[0])}</i></div><pre class="pp-mrz" aria-hidden="true">${esc(mrz[0])}\n${esc(mrz[1])}</pre></div>`,
      back:blank(1,0)});
    for(let pg=0;pg<pages;pg++){
      let cells='';
      for(let k=0;k<4;k++){const i=pg*4+k,st=stamps[i];
        if(st)cells+=`<div class="pp-slot is-full" data-key="${esc(st.event+'|'+st.edition)}"><div class="pp-stamp-wrap">${stampSVG(st,'pps'+i)}</div><span class="pp-cap">${esc(st.title)} · ${esc(st.edition)}</span></div>`;
        else if(i===stamps.length&&ready)cells+=`<button class="pp-slot is-ready" type="button" data-pp-stamp><span class="pp-press" aria-hidden="true"></span><b>Stamp it.</b><span>Your stamp for this edition is ready.</span></button>`;
        else cells+=`<div class="pp-slot is-empty"><span>№ ${pad(i+1)}</span></div>`}
      L.push({front:`<div class="pp-page pp-visa">${guil}<header class="pp-ph"><span>Stamps</span><span>Page ${pg+1}</span></header><div class="pp-grid">${cells}</div></div>`,
        back:blank(pg+2,pg+1)});
    }
    L.push({front:`<div class="pp-page pp-rules">${guil}<header class="pp-ph"><span>House rules</span><span>Read me</span></header><ol><li>Show up.</li><li>Say hi first.</li><li>Phones down when asked.</li><li>Leave with one new name.</li></ol><p class="pp-rules-s">See you at the next edition.</p></div>`,
      back:`<div class="pp-cover pp-backcover"><span class="pp-cover-k">offscriptgh.com</span></div>`});
    pp.leaves=L.length;pp.turned=Math.min(pp.turned,L.length);
    host.innerHTML=`<div class="pp-stage"><div class="pp-book" data-book>${L.map((l,i)=>`<section class="pp-leaf" data-leaf="${i}"><div class="pp-face pp-front">${l.front}</div><div class="pp-face pp-back">${l.back}</div></section>`).join('')}</div></div>
      <div class="pp-ctl"><button type="button" data-pp-prev aria-label="Previous page">Back</button><span class="pp-where" role="status" aria-live="polite" data-pp-where></span><button type="button" data-pp-next aria-label="Next page">Next</button><button type="button" class="pp-closebtn" data-pp-close>Close</button></div>`;
    if(pick){const ph=q('.pp-photo',host);if(ph)ph.append(sticker(pick))}
    host.querySelector('.pp-cover')?.closest('.pp-leaf')?.setAttribute('data-cover','');
    sync(false);
  };
  const sync=(anim=true)=>{
    pp.wide=wideQ.matches;host.classList.toggle('is-wide',pp.wide);host.classList.toggle('is-open',pp.turned>0);host.classList.toggle('pp-still',!anim||calm.matches);
    qa('.pp-leaf',host).forEach((leaf,i)=>{const t=i<pp.turned;leaf.classList.toggle('is-turned',t);leaf.style.zIndex=t?i+1:pp.leaves-i+1;
      const vis=i===pp.turned||(pp.wide&&i===pp.turned-1);leaf.querySelector('.pp-front').inert=!(i===pp.turned);leaf.querySelector('.pp-back').inert=true;leaf.setAttribute('aria-hidden',String(!vis))});
    const w=q('[data-pp-where]',host),cover=q('.pp-leaf[data-leaf="0"] .pp-front',host);
    if(w)w.textContent=pp.turned===0?'Closed':pp.turned>=pp.leaves?'Back cover':pp.turned===1?'Your details':pp.turned===pp.leaves-1?'House rules':'Stamps, page '+(pp.turned-1);
    q('[data-pp-prev]',host).disabled=pp.turned===0;q('[data-pp-next]',host).disabled=pp.turned>=pp.leaves-1;q('[data-pp-close]',host).hidden=pp.turned===0;
    if(cover){cover.setAttribute('role','button');cover.tabIndex=pp.turned===0?0:-1;cover.setAttribute('aria-label','Open your OffScript passport')}
  };
  const go=n=>{pp.turned=Math.max(0,Math.min(pp.leaves-1,n));sync()};
  host.addEventListener('click',e=>{const t=e.target.closest('button,[data-leaf="0"] .pp-front');if(!t)return;
    if(t.matches('[data-pp-next]'))go(pp.turned+1);else if(t.matches('[data-pp-prev]'))go(pp.turned-1);else if(t.matches('[data-pp-close]'))go(0);
    else if(t.matches('[data-pp-stamp]'))$('passport-stamp')?.click();else if(t.closest('[data-leaf="0"]')&&pp.turned===0)go(1)});
  host.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){go(pp.turned+1);e.preventDefault()}else if(e.key==='ArrowLeft'){go(pp.turned-1);e.preventDefault()}else if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-leaf="0"] .pp-front')&&pp.turned===0){go(1);e.preventDefault()}});
  let sx=null;host.addEventListener('pointerdown',e=>{if(e.target.closest('.pp-stage'))sx=e.clientX});host.addEventListener('pointerup',e=>{if(sx===null)return;const dx=e.clientX-sx;sx=null;if(Math.abs(dx)>45&&pp.turned>0)go(pp.turned+(dx<0?1:-1))});
  wideQ.addEventListener('change',()=>{if(host.children.length)sync(false)});
  on('guest',()=>{if(!pp.data)return;const n=q('.pp-name',host);if(!n||n.textContent!==guest.ticket.name)render()});
  on('passport-reset',()=>{pp={turned:0,data:null,keys:null,leaves:0,wide:false};host.replaceChildren()});
  on('passport',d=>{
    if(pp.data&&JSON.stringify(pp.data)===JSON.stringify(d)&&host.children.length)return;
    const keys=new Set((d.stamps||[]).map(s=>s.event+'|'+s.edition)),prev=pp.keys;pp.data=d;pp.keys=keys;render();
    const fresh=prev?[...keys].filter(k=>!prev.has(k)):[];
    if(fresh.length){const idx=(d.stamps||[]).findIndex(s=>s.event+'|'+s.edition===fresh[0]);pp.turned=2+Math.floor(idx/4);sync();
      const slot=qa('.pp-slot.is-full',host).find(x=>x.dataset.key===fresh[0]);if(slot&&!calm.matches){slot.classList.add('is-new');host.classList.add('is-thump');setTimeout(()=>host.classList.remove('is-thump'),900)}
      try{navigator.vibrate?.([20,40,30])}catch{}}
  });
}

const header=q('.site-header');
if(header){const size=()=>document.documentElement.style.setProperty('--pass-header-height',Math.ceil(header.getBoundingClientRect().height)+'px');size();if('ResizeObserver' in window)new ResizeObserver(size).observe(header);else addEventListener('resize',size)}
if(team)bindTeamExtras();else{bindGuest();passportBook()}
