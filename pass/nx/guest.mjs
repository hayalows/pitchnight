// OffScript Pass guest app ("the night"). Talks only to the existing /api/pass endpoints.
import {$,esc,cleanSlug,TAGS,HELP,GOALS,PREFS,cap,first,syncClock,now,mmss,fmtDate,fmtShortDate,fmtTime,call,ApiError,toast,busy,overlay,qrSVG,logo,sticker,icon} from './nx-common.mjs';

const SAVED='offscript-last-private-pass';
const app=$('app'),tabs=$('tabs');
const st={event:null,d:null,tag:null,tab:'tonight',tune:null,timer:null,poller:null,phonesHidden:null,door:null,loading:false};
const remember=slug=>{try{localStorage.setItem(SAVED,slug)}catch{}};
const forget=()=>{try{localStorage.removeItem(SAVED)}catch{}};
const saved=()=>{try{return cleanSlug(localStorage.getItem(SAVED)||'')}catch{return null}};
const api=(action,body,opts)=>call('/api/pass/'+st.event+'/'+action,body,opts);
const setUrl=()=>history.replaceState(null,'',location.pathname+'?event='+st.event+(st.tab!=='tonight'?'&tab='+st.tab:''));

// ---------- Boot ----------
async function boot(){
 const u=new URL(location.href),hash=new URLSearchParams(u.hash.slice(1));
 st.event=cleanSlug(u.searchParams.get('event')||'')||saved();
 const t=u.searchParams.get('tab');if(['tonight','room','people','passport'].includes(t))st.tab=t;
 if(hash.get('code')&&hash.get('claim')&&st.event){
  history.replaceState(null,'',location.pathname+'?event='+st.event);
  loading();
  try{await claim(st.event,hash.get('code'),hash.get('claim'))}catch(e){entry(e.message);return}
 }
 if(!st.event)return entry();
 loading();
 try{await refresh(true)}catch(e){
  if(e.status===401||e.status===404){const explicit=u.searchParams.get('event');forget();entry(explicit?'Open the private link from your WhatsApp message to see this pass.':'');}
  else entry(e.message);
 }
}
function loading(){delete app.dataset.tab;tabs.hidden=true;app.innerHTML=`<header class="nx-top">${logo}</header><div class="nx-wait" role="status"><div class="nx-spin"></div><span class="nx-label">Opening your pass</span></div>`}
async function claim(slug,code,token){
 if(!/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/i.test(code)||!/^[a-f0-9]{48}$/.test(token))throw new ApiError('This link is incomplete. Copy the full link or ask the team for a new one.',400);
 st.event=slug;await api('claim',{code:code.toUpperCase(),token});remember(slug);
}

// ---------- Entry ----------
function entry(msg=''){
 stopLoops();delete app.dataset.tab;tabs.hidden=true;
 app.innerHTML=`<header class="nx-top">${logo}<div class="nx-evt"><b>My pass</b><span class="nx-label nx-muted">OffScript</span></div></header>
 <section class="nx-hello nx-entry"><p class="ui-kicker">Your night, one tap</p><h1 class="nx-h1" style="margin-top:12px">Open your <span class="blue">pass.</span></h1></section>
 <form class="nx-card nx-card--blue nx-entry" id="open-form" novalidate style="margin-top:22px">
  <label class="nx-label" for="open-input">Paste your pass link or private code</label>
  <div class="nx-codefield" style="margin-top:10px;box-shadow:none"><input id="open-input" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Link or XXXX-XXXX-XXXX-XXXX" aria-describedby="open-help open-err"><button type="submit">Open</button></div>
  <p id="open-help" class="ui-fine">Both are in the WhatsApp message from the OffScript team.</p>
  <p class="nx-err" id="open-err" role="alert">${esc(msg)}</p>
  <div class="nx-or"><span></span><b class="nx-label nx-muted">or</b><span></span></div>
  <a class="btn btn--ghost" style="width:100%" href="/pass/classic/${st.event?'?event='+esc(st.event):''}">${icon('i-lock').replace('<svg','<svg class="icon"')}Use a passkey or recover a lost code</a>
 </form>
 <p class="nx-muted nx-entry" style="font-size:.95rem;margin-top:26px">No pass yet? Message the OffScript team on WhatsApp.</p>`;
 const form=$('open-form'),input=$('open-input'),err=$('open-err');
 form.addEventListener('submit',e=>{e.preventDefault();busy(form.querySelector('button'),async()=>{
  err.textContent='';const v=input.value.trim();
  try{
   if(!v)throw new ApiError('Paste your link or code first.',400);
   if(/^https?:\/\//i.test(v)||v.includes('#code=')){
    let u;try{u=new URL(v,location.origin)}catch{throw new ApiError('That link looks broken. Copy the whole link.',400)}
    if(u.origin!==location.origin||!['/pass','/pass/'].includes(u.pathname))throw new ApiError('Use the private link from this OffScript website.',400);
    const slug=cleanSlug(u.searchParams.get('event')||''),h=new URLSearchParams(u.hash.slice(1));
    if(!slug||!h.get('code')||!h.get('claim'))throw new ApiError('This link is incomplete. Copy the full link or ask the team for a new one.',400);
    loading();await claim(slug,h.get('code'),h.get('claim'));
   }else{
    const key=v.replace(/[\s-]/g,'').toUpperCase();
    if(/^[0-9A-Z]{8}$/.test(key))throw new ApiError('That is your 8-character door code. Paste the 16-character private code or the full link instead.',400);
    const r=await call('/api/pass/access/open',{key:v,includeDashboard:true});
    const slug=cleanSlug(r.data.event||'');if(!r.data.opened||!slug)throw new ApiError('We could not open that pass.',400);
    st.event=slug;remember(slug);
   }
   loading();await refresh(true);
  }catch(e){if(!$('open-form'))entry(e.message);else{err.textContent=e.message;input.setAttribute('aria-invalid','true');input.focus()}}
 })});
 input.focus();
}

// ---------- Data ----------
async function refresh(first=false){
 const r=await api('dashboard',undefined,{validator:first?null:st.tag});
 if(r.unchanged)return;
 st.d=r.data;st.tag=r.tag;syncClock(r.data.serverTime);remember(st.event);
 if(first){startLoops();if(!st.d.profile?.saved&&!st.d.ticket.checkedIn&&new URL(location.href).searchParams.get('tune')==='1')st.tune=newDraft()}
 render();
}
function startLoops(){stopLoops();st.poller=setInterval(()=>{if(!document.hidden&&!st.tune&&!document.querySelector('[aria-busy=true],.nx-over'))refresh().catch(()=>{})},8000);st.timer=setInterval(tick,1000)}
function stopLoops(){clearInterval(st.poller);clearInterval(st.timer)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.d&&!st.tune&&!document.querySelector('[aria-busy=true],.nx-over'))refresh().catch(()=>{})});
window.addEventListener('online',()=>{if(st.d)refresh().catch(()=>{})});
function tick(){document.querySelectorAll('[data-until]').forEach(n=>{n.textContent=mmss(Number(n.dataset.until)-now())});
 const d=st.d;if(!d)return;if(d.activity&&d.activity.endsAt<now()){d.activity=null;render()}}

// ---------- Layout ----------
const FX=()=>st.d?.event?.features||{groups:true,seating:true,questions:true,phones:true,bonus:true,label:'Round',prompts:[]};
const L=()=>FX().label||'Round';
function nowIdx(e){const l=e.lineup||[];if(!l.length)return -1;if(Number.isInteger(e.nowIndex))return e.nowIndex;const d=new Date(now());if(e.eventDate&&d.toISOString().slice(0,10)!==e.eventDate)return -1;const hm=d.toISOString().slice(11,16);let k=-1;l.forEach((i,j)=>{if(i.at<=hm)k=j});return k}
const announce=()=>{const a=st.d.event.announcement;return a?`<div class="nx-banner" role="status" style="margin-top:16px"><p><span class="nx-label" style="display:block;margin-bottom:4px">From the team · ${esc(fmtTime(a.at))}</span>${esc(a.text)}</p></div>`:''};
const NAV=[['tonight','Tonight','i-ticket'],['room','Room','i-room'],['people','People','i-people'],['passport','Passport','i-book']];
function header(){const e=st.d.event,live=e.phase==='open'&&st.d.ticket.checkedIn;return `<header class="nx-top">${logo}<div class="nx-evt"><b>${esc(e.title)} ${esc(e.edition)}</b>${live?'<span class="nx-live">Live now</span>':`<span class="nx-label nx-muted">${esc(e.phase==='completed'?'Finished':fmtShortDate(e.eventDate))}</span>`}</div></header>`}
function drawTabs(){
 const d=st.d,liveDot=(d.polls||[]).some(p=>!p.closed&&p.myVote==null)||!!d.activity;
 tabs.hidden=!!st.tune;
 tabs.innerHTML=NAV.map(([k,l,i])=>`<a href="?event=${esc(st.event)}&tab=${k}" data-tab="${k}" ${k===st.tab?'aria-current="page"':''} class="${k==='room'&&liveDot&&st.tab!=='room'?'dot':''}">${icon(i)}${l}${k==='room'&&liveDot?'<span class="visually-hidden"> (something new)</span>':''}</a>`).join('');
 tabs.querySelectorAll('a').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();st.tab=a.dataset.tab;setUrl();render();window.scrollTo(0,0)}));
}
function line(){
 const d=st.d,steps=[['Pass',true],['Tune',!!d.profile?.saved],['Door',!!d.ticket.checkedIn],...(FX().seating?[['Seat',!!d.seat||!!d.ticket.checkedIn]]:[]),...(FX().groups?[[L()+'s',d.round>0||d.roundFinished]]:[['Night',d.event.phase==='completed']])];
 const nowIdx=steps.findIndex(s=>!s[1]);
 return `<ol class="nx-line" style="grid-template-columns:repeat(${steps.length},1fr)" aria-label="Your night">${steps.map(([s,done],i)=>`<li class="nx-stop ${done?'done':i===nowIdx?'now':''}"><i>${done?'✓':i+1}</i>${s}<span class="visually-hidden">${done?' done':i===nowIdx?' next':''}</span></li>`).join('')}</ol>`;
}
function render(){
 if(!st.d)return;
 if(st.tune){app.dataset.tab='tune';app.innerHTML=tuneView();bindTune();tabs.hidden=true;return}
 drawTabs();
 const view={tonight,room,people,passport}[st.tab]||tonight;
 app.dataset.tab=st.tab;app.innerHTML=header()+(st.d.event.pilot?'<div class="nx-pilot-note">PILOT MODE · Test attendance only</div>':'')+view();
 bind();if(st.tab==='passport')bindPassport();phonesDown();
}

// ---------- Tonight ----------
const aliasSub=a=>{const s=String(a||'').replace(/^You\s*\(|\)$/g,'');return s.includes('/')?s.split('/')[0].trim():'No name shared'};
function nightCard(){
 const e=st.d.event,prog=String(e.programme||'').split(/(?<=\.)\s+/).filter(Boolean),l=e.lineup||[],k=nowIdx(e);
 return `<div class="nx-section"><span class="ui-kicker">The night</span><button class="nx-link" id="ics">Add to calendar</button></div>
 <div class="nx-card">
  ${l.length?`<ol class="nx-tl">${l.map((i,j)=>`<li class="${j===k?'on':''}"><b class="nx-num">${esc(i.at)}</b><span>${j===k?'<b class="nx-label" style="color:var(--red-text)">Now · </b>':''}${esc(i.title)}</span></li>`).join('')}</ol>`:prog.length?`<ol class="nx-tl">${prog.map(p=>{const m=p.match(/^([^0-9]*?)\s*(\d{1,2}[:.]\d{2})\.?$/);return m?`<li><b class="nx-num">${esc(m[2].replace('.',':'))}</b><span>${esc(m[1].replace(/\.$/,''))}</span></li>`:`<li><b>·</b><span>${esc(p)}</span></li>`}).join('')}</ol>`:''}
  <div class="nx-meta"><div><span class="nx-label nx-muted">Date</span><strong>${esc(fmtDate(e.eventDate))}${e.opensAt?`<br>Doors ${esc(fmtTime(e.opensAt))}`:''}</strong></div><div><span class="nx-label nx-muted">Where</span><strong>${esc(e.venue||'Venue soon')}</strong></div></div>
  ${e.venue?`<div class="nx-actions"><a class="btn btn--ghost btn--sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.venue)}">Directions</a></div>`:''}
 </div>`;
}
function ticketCard(){
 const d=st.d,t=d.ticket,e=d.event;
 return `<div class="nx-ticket">
  <div class="nx-ticket-main"><div style="min-width:0"><p class="nx-label">Edition ${esc(e.edition)}</p><h2 class="nx-h2" style="overflow-wrap:anywhere">${esc(e.title)}</h2>
  <dl><dt>Guest</dt><dt>Seat</dt><dd style="overflow-wrap:anywhere">${esc(t.name)}</dd><dd>${d.seat?esc('Row '+d.seat.row+' · '+d.seat.seat):'At the door'}</dd></dl></div>
  ${t.checkedIn?'':`<button class="nx-qr" id="door-open" aria-label="Show my pass full screen for the door">${qrSVG(d.admission)}</button>`}</div>
  <div class="nx-perf"></div>
  <div class="nx-stub"><span class="code nx-num">${esc(t.code)}</span><span class="nx-label">${t.checkedIn?'Checked in ✓':'Tap the QR at the door'}</span></div>
  ${t.checkedIn?'<span class="nx-stamp">In</span>':''}
 </div>`;
}
function groupCard(){
 const d=st.d;if(!d.group?.length)return '';
 return `<div class="nx-card nx-card--red">
  <div class="nx-row" style="align-items:flex-start"><div><p class="nx-label">${esc(L())} ${d.round}${d.roundTotal?' of '+d.roundTotal:''} · your table</p><h2 class="nx-h2" style="margin-top:8px">Find table ${d.groupNumber}.</h2><p class="nx-muted" style="margin-top:6px">Say hi first.</p></div><div class="nx-table"><div><small>Table</small><br><b>${d.groupNumber}</b></div></div></div>
  <div class="nx-group">${d.group.map((p,i)=>{const me=p.id===d.ticket.id;return `<div class="nx-person ${me?'me':''}"><span class="nx-av c${(i+1)%5}" aria-hidden="true">${esc(first(p.alias)[0])}</span><div style="min-width:0"><b>${me?'You':esc(first(p.alias))}</b><small>${esc(aliasSub(p.alias))}</small></div></div>`}).join('')}</div>
  ${FX().prompts?.length?`<p class="nx-privacy" style="border-left-color:var(--red)"><span><b class="nx-label" style="display:block;margin-bottom:4px">Table talk</b>${esc(FX().prompts[(d.round-1)%FX().prompts.length])}</span></p>`:''}
  <p class="ui-fine">The next ${esc(L().toLowerCase())} moves you to a new table. This page updates by itself.</p></div>`;
}
function pollCard(p,compact){
 const voted=p.myVote!=null;
 return `<div class="nx-card nx-card--yellow" data-poll="${esc(p.id)}">
  <div class="nx-row"><p class="nx-label">${p.closed?'Closed':'Live question'}${!p.closed&&p.closesAt?` · <span data-until="${p.closesAt}">${mmss(p.closesAt-now())}</span> left`:''}</p>${compact?'<a class="nx-link" data-go="room" href="#">Room</a>':'<span class="ui-tag">Anonymous</span>'}</div>
  <h2 class="nx-h3" style="margin-top:8px;overflow-wrap:anywhere">${esc(p.question)}</h2>
  <div class="nx-poll">${p.options.map((o,i)=>`<button class="nx-opt" data-vote="${i}" aria-pressed="${p.myVote===i}" ${p.closed?'disabled':''}>${esc(o)}<span>${p.myVote===i?'Your vote':p.closed?'':'Vote'}</span></button>`).join('')}</div>
  ${!p.closed&&voted?'<p class="ui-fine" style="color:var(--ink)">You can change your vote until it closes.</p>':''}
 </div>`;
}
function tuneCta(){
 const d=st.d;if(d.profile?.saved)return '';
 return `<div class="nx-card nx-card--ink" style="margin-top:20px">
  <p class="nx-label" style="color:var(--yellow)">Next step · 1 minute</p>
  <h2 class="nx-h2" style="margin-top:8px">Tune your night.</h2>
  <p>A few taps help us seat you near people you will enjoy. Skip any of them.</p>
  <div class="nx-actions"><button class="btn" id="tune-start">Start ${icon('i-arrow').replace('<svg','<svg class="icon"')}</button><button class="nx-link" style="color:var(--paper)" id="tune-skip">Keep it private</button></div>
 </div>`;
}
function tonight(){
 const d=st.d,t=d.ticket,e=d.event,name=first(d.profile?.nickname||t.name.split(' ')[0]);
 if(e.phase==='completed')return `<section class="nx-hello"><p class="ui-kicker">${esc(e.title)} ${esc(e.edition)}</p><h1 class="nx-h1" style="margin-top:12px">Thank you, <span class="blue">${esc(name)}.</span></h1><p class="nx-sub">${t.checkedIn?(e.pilot?'Pilot finished. No genuine stamp will be issued.':'Your Passport stamp for this night is ready.'):'We missed you this time.'}</p></section>
  ${t.checkedIn?`<div class="nx-card nx-card--ink" style="margin-top:20px"><h2 class="nx-h2">Open your Passport.</h2><div class="nx-actions"><button class="btn" data-go="passport">Open Passport</button></div></div>`:''}${ticketCard()}`;
 let air='';
 if(d.round&&d.roundEndsAt&&!d.paused&&d.group?.length)air=`<div class="nx-air" role="timer"><p class="nx-label">${esc(L())} ${d.round}${d.roundTotal?' of '+d.roundTotal:''} · on now</p><b class="nx-num" data-until="${d.roundEndsAt}">${mmss(d.roundEndsAt-now())}</b></div>`;
 const open=(d.polls||[]).filter(p=>!p.closed);
 if(!t.checkedIn){
  return `<section class="nx-hello"><p class="ui-kicker">${e.phase==='open'?'Doors are open':'You are on the list'}</p><h1 class="nx-h1" style="margin-top:12px">Hi, <span class="blue">${esc(name)}.</span></h1><p class="nx-sub">${esc(fmtDate(e.eventDate))}${e.opensAt?' · Doors '+esc(fmtTime(e.opensAt)):''}</p></section>
  ${announce()}${line()}${tuneCta()}${ticketCard()}${d.profile?.saved?`<p class="nx-muted" style="margin:-8px 0 18px;font-size:.92rem">Preferences saved. <button class="nx-link" id="tune-edit" style="padding:0 6px">Edit</button></p>`:''}${nightCard()}`;
 }
 let status='';
 if(d.activity?.group?.length)status=`<div class="nx-card nx-card--blue"><p class="nx-label">Bonus chat · <span data-until="${d.activity.endsAt}">${mmss(d.activity.endsAt-now())}</span></p><h2 class="nx-h3" style="margin-top:8px">Join this little group.</h2><div class="nx-group">${d.activity.group.map((p,i)=>`<div class="nx-person ${p.id===t.id?'me':''}"><span class="nx-av c${(i+1)%5}" aria-hidden="true">${esc(first(p.alias)[0])}</span><div><b>${p.id===t.id?'You':esc(first(p.alias))}</b></div></div>`).join('')}</div></div>`;
 else if(d.waitingForGroup)status=`<div class="nx-card nx-card--blue"><p class="nx-label">Groups</p><h2 class="nx-h3" style="margin-top:8px">You join the next ${esc(L().toLowerCase())}.</h2><p>This one started before you arrived. Grab a drink; your table appears here when the host starts the next one.</p></div>`;
 else if(d.round&&d.paused&&!d.group?.length)status=`<div class="nx-card"><p class="nx-label">Groups</p><h2 class="nx-h3" style="margin-top:8px">Next ${esc(L().toLowerCase())} soon.</h2><p class="nx-muted">The host is setting up the next tables.</p></div>`;
 return `${air}<section class="nx-hello"><h1 class="nx-h1">You're in, <span class="blue">${esc(name)}.</span></h1></section>${announce()}${line()}
  ${groupCard()}${status}${open.slice(0,1).map(p=>pollCard(p,true)).join('')}
  ${FX().seating?'':'<template>'}<div class="nx-card nx-card--blue"><div class="nx-row"><div><p class="nx-label">Your seat</p><h2 class="nx-h2" style="margin-top:6px">${d.seat?esc('Row '+d.seat.row+' · Seat '+d.seat.seat):'Sit anywhere'}</h2></div><span class="ui-tag ui-tag--ink">Checked in ✓</span></div>${d.seat?'':'<p class="nx-muted">No seat is assigned to you yet. Sit anywhere unless the team says otherwise.</p>'}</div>${FX().seating?'':'</template>'}
  ${!d.profile?.saved?tuneCta():''}${nightCard()}`;
}

// ---------- Room ----------
function room(){
 const d=st.d,polls=d.polls||[];
 if(!d.ticket.checkedIn)return `<section class="nx-hello"><p class="ui-kicker">In the room</p><h1 class="nx-h1" style="margin-top:12px">Opens at the door.</h1><p class="nx-sub">Live questions, bonus chats and phones-down moments show here after you check in.</p></section>${sticker(2,110,'right:10px;top:150px;transform:rotate(8deg)')}`;
 return `<section class="nx-hello"><p class="ui-kicker">In the room</p><h1 class="nx-h1" style="margin-top:12px">What's live.</h1></section>${announce()}
 ${!FX().questions?'':polls.length?polls.map(p=>pollCard(p,false)).join(''):'<div class="nx-empty" style="margin-top:18px">No questions yet. The host will post them here.</div>'}
 ${FX().bonus?'':'<template>'}<div class="nx-card" style="margin-top:22px"><div class="nx-row"><div><p class="nx-label">Bonus chats · 3 min</p><h2 class="nx-h3" style="margin-top:8px">${d.activity?.group?.length?'On now.':'Not running.'}</h2></div><span class="ui-tag">${d.profile?.playConsent?'You opted in':'Off for you'}</span></div><p class="nx-muted">${d.profile?.playConsent?'You may be invited into short extra chats.':'Turn it on in Tune your night if you want short extra chats.'}</p></div>${FX().bonus?'':'</template>'}
 ${FX().phones?'':'<template>'}<div class="nx-card nx-card--ink"><p class="nx-label" style="color:var(--yellow)">Phones down</p><h2 class="nx-h3" style="margin-top:8px;color:var(--paper)">${d.activity&&!d.activity.group?.length?'On now.':'Not called yet.'}</h2><p>When the host calls it, this screen goes dark with a timer. Put your phone face down and talk.</p></div>${FX().phones?'':'</template>'}`;
}

// ---------- People ----------
function people(){
 const d=st.d,recs=d.recommendations||[],matches=d.matches||[],p=d.profile||{};
 const me=`<div class="nx-card nx-card--blue" style="margin-top:18px;padding:14px 16px"><p class="nx-label">How others see you</p><div class="nx-row" style="margin-top:8px"><div class="nx-person me" style="flex:1"><span class="nx-av" aria-hidden="true">${esc(first(d.connectionAlias)[0])}</span><div style="min-width:0"><b>${esc(d.connectionAlias||'Guest')}</b><small>No surname, no number</small></div></div><button class="nx-link" id="tune-edit">Edit</button></div></div>`;
 if(!d.ticket.checkedIn||!p.consent)return `<section class="nx-hello"><p class="ui-kicker">People</p><h1 class="nx-h1" style="margin-top:12px">Who to meet.</h1></section>${me}<div class="nx-empty" style="margin-top:12px">${!p.consent?'Share a few interests to get suggestions. It is optional.':'Suggestions appear after you check in.'}</div>${!p.consent?'<div class="nx-actions"><button class="btn" id="tune-start">Share interests</button></div>':''}`;
 return `<section class="nx-hello"><p class="ui-kicker">People</p><h1 class="nx-h1" style="margin-top:12px">Who to meet.</h1></section>${me}
 ${matches.length?`<div class="nx-section"><span class="ui-kicker">Mutual</span><span class="nx-label nx-muted">${matches.length}</span></div><div class="nx-people">${matches.map((m,i)=>`<div class="nx-meet"><span class="nx-av c${(i+2)%5}" aria-hidden="true">${esc(first(m.alias)[0])}</span><div><b>${esc(first(m.alias))}</b><div class="nx-why"><span class="hot">You both said hi</span></div></div><span class="nx-pill in">Mutual</span></div>`).join('')}</div>`:''}
 <div class="nx-section"><span class="ui-kicker">Suggested tonight</span><span class="nx-label nx-muted">${recs.length}</span></div>
 <p class="nx-muted" style="margin:0 0 4px;font-size:.95rem">Tap Say hi. You connect only if they say hi back.</p>
 ${recs.length?`<div class="nx-people">${recs.map((r,i)=>`<div class="nx-meet"><span class="nx-av c${(i+1)%5}" aria-hidden="true">${esc(first(r.alias)[0])}</span><div style="min-width:0"><b>${esc(first(r.alias))}</b> ${String(r.alias).includes('/')?`<span class="nx-muted" style="font-size:.82rem">${esc(String(r.alias).split('/')[0].trim())}</span>`:''}<div class="nx-why">${(r.shared||[]).length?r.shared.map(s=>`<span class="hot">Both: ${esc(String(s).replace(' interests',''))}</span>`).join(''):`<span>${esc(String(r.reason||'Suggested').replace('Similar','Same'))}</span>`}</div><button class="nx-link" data-block="${esc(r.id)}" style="min-height:32px;padding:4px 0;font-size:.66rem">Not for me</button></div><button class="btn btn--sm ${r.requested?'':'btn--ghost'}" data-hi="${esc(r.id)}" aria-pressed="${!!r.requested}">${r.requested?'Sent ✓':'Say hi'}</button></div>`).join('')}</div>`:'<div class="nx-empty">No suggestions right now. Check again after the next round.</div>'}
 <p class="ui-fine">Not for me hides someone from your suggestions and keeps you apart in groups.</p>`;
}

// ---------- Passport ----------
const pad=n=>String(n).padStart(2,'0');
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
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

function passport(){
 const d=st.d,e=d.event,t=d.ticket;
 return `<section class="nx-hello"><p class="ui-kicker">Passport</p><h1 class="nx-h1" style="margin-top:12px">Your stamps.</h1><p class="nx-sub">Tap the cover to open your book.</p></section>
 <section class="nx-passport-room" aria-label="Passport book"><div id="passport-book" class="pp" aria-label="Offscript passport"></div><div id="pp-feedback" role="status" class="nx-muted"></div><div id="pp-follow"></div></section>
 <div class="nx-card nx-card--yellow" style="margin-top:18px"><p class="nx-label">${esc(e.title)} ${esc(e.edition)}</p><h2 class="nx-h2" style="margin-top:8px">${e.pilot?'Pilot attendance only.':e.phase==='completed'&&t.checkedIn?'Stamp after verification.':t.checkedIn?'Stamp after the night.':'Check in to earn it.'}</h2><p>${e.pilot?'You can explore the book, but test attendance cannot create real stamps.':'Every verified Offscript night can add a stamp to your book on this device.'}</p><div class="nx-actions"><button class="btn btn--ink" id="pp-save" hidden>Save attendance stamp</button></div></div>
 <div class="nx-card"><h2 class="nx-h3">Your device</h2><p>Stamps stay on this browser until you remove them. Passkeys and private-code recovery are available under account tools.</p><div class="nx-actions"><a class="btn btn--ghost" href="/pass/classic/?event=${esc(st.event)}">Account tools (classic)</a><button class="btn btn--ghost" id="pp-delete" hidden>Delete my Passport</button><button class="nx-link" id="logout">Sign out</button></div></div>`;
}
let ppPage=0,ppData=null,ppEvent=null;
function bindPassport(){
 const host=$('passport-book');if(!host)return;
 const slug=st.event;
 if(ppEvent!==slug){ppEvent=slug;ppPage=0;ppData=null}
 if(!ppData)host.innerHTML='<div class="nx-wait" role="status">Opening your book…</div>';
 else drawPassport(host,ppData);
 api('passport').then(r=>{if(st.tab!=='passport'||st.event!==slug||!host.isConnected)return;const d=r.data;const same=JSON.stringify(ppData)===JSON.stringify(d);ppData=d;if(!same||!host.querySelector('.pp-book'))drawPassport(host,d);else passportActions(d)}).catch(x=>{if(host.isConnected)$('pp-feedback').textContent=x.message});
}
function passportActions(d){
 const save=$('pp-save'),del=$('pp-delete');
 if(save)save.hidden=!(d.eligible&&!d.saved&&!d.pilot);
 if(del)del.hidden=!(d.stamps?.length&&!d.pilot);
 const f=$('pp-follow');if(f)f.innerHTML=d.followUps?.length?`<div class="nx-card"><h2 class="nx-h3">Mutual follow-ups</h2><p>People you both chose to connect with:</p><p>${d.followUps.map(x=>esc(x.alias)).join(' · ')}</p></div>`:'';
 if(save)save.onclick=()=>savePassport(save);
 if(del)del.onclick=()=>busy(del,async()=>{if(!confirm('Delete the Passport history stored for this browser?'))return;await api('passport-delete',{confirmed:true});ppData=null;ppPage=0;bindPassport();toast('Passport removed.')});
}
async function savePassport(btn){return busy(btn,async()=>{if(!confirm('Save this verified attendance stamp on this browser?'))return;await api('passport-stamp',{consent:true});ppData=null;ppPage=2;bindPassport();toast('Attendance stamp saved.')})}
function drawPassport(host,d){
 const stamps=d.stamps||[],name=st.d.ticket.name,ready=!!(d.eligible&&!d.saved&&!d.pilot),guil='<div class="pp-guil" aria-hidden="true"></div>';
 const cover=`<div class="pp-cover"><span class="pp-cover-k">OFFSCRIPT · GHANA</span><div class="pp-emblem"><svg viewBox="0 0 202.2 185.4" aria-hidden="true"><use href="#os-logo"/></svg></div><b class="pp-cover-t">PASSPORT</b><i class="pp-cover-s">Beyond the usual.</i><span class="pp-strap" aria-hidden="true"></span>${ready?'<span class="pp-cover-ready">1 stamp ready.</span>':''}</div>`;
 const inside=`<div class="pp-page pp-inside">${guil}<p class="pp-inside-t">This passport belongs to someone who went off script.</p><p class="pp-inside-s">If found, please return them to good company.</p><span class="pp-fine">Issued by Offscript Ghana</span></div>`;
 const blank=i=>`<div class="pp-page pp-blank">${guil}<div class="pp-wm"><svg viewBox="0 0 202.2 185.4" aria-hidden="true"><use href="#os-logo"/></svg></div><p class="pp-blank-t">Keep this page for the next good story.</p><span class="pp-pno">${pad(i)}</span></div>`;
 const no='OS-'+String(hash(st.d.ticket.code+'pp')%1e6).padStart(6,'0'),since=stamps.length?ppDate(Math.min(...stamps.map(s=>s.at))):'Your first night';
 const leaves=[{front:cover,back:inside},{front:`<div class="pp-page pp-id">${guil}<header class="pp-ph"><span>Offscript Passport</span><span>${esc(no)}</span></header><div class="pp-id-grid"><div class="pp-photo">${sticker(19,88)}</div><dl><dt>Holder</dt><dd class="pp-name">${esc(name)}</dd><dt>Member since</dt><dd>${esc(since)}</dd><dt>Stamps</dt><dd>${stamps.length}</dd><dt>Home</dt><dd>Good company</dd></dl></div><div class="pp-sign"><span>Signature</span><i>${esc(name.split(/\s+/)[0])}</i></div></div>`,back:blank(1)}];
 const count=Math.max(2,Math.ceil((stamps.length+1)/4));
 for(let pg=0;pg<count;pg++){let cells='';for(let k=0;k<4;k++){const i=pg*4+k,s=stamps[i];cells+=s?`<div class="pp-slot is-full" aria-label="${esc(s.title+' '+s.edition)}"><div class="pp-stamp-wrap">${stampSVG(s,'nx-pp-'+i)}</div><span class="pp-cap">${esc(s.title)} · ${esc(s.edition)}</span></div>`:i===stamps.length&&ready?'<button type="button" class="pp-slot is-ready" data-pp-stamp><span class="pp-press"></span><b>Stamp it.</b><span>Save verified attendance.</span></button>':`<div class="pp-slot is-empty"><span>№ ${pad(i+1)}</span></div>`};leaves.push({front:`<div class="pp-page pp-visa">${guil}<header class="pp-ph"><span>Stamps</span><span>Page ${pg+1}</span></header><div class="pp-grid">${cells}</div></div>`,back:blank(pg+2)})}
 leaves.push({front:`<div class="pp-page pp-rules">${guil}<header class="pp-ph"><span>House rules</span><span>Read me</span></header><ol><li>Show up.</li><li>Say hi first.</li><li>Phones down when asked.</li><li>Leave with one new name.</li></ol><p class="pp-rules-s">See you at the next edition.</p></div>`,back:blank(count+2)});
 host.innerHTML=`<div class="pp-stage"><div class="pp-book">${leaves.map((l,i)=>`<section class="pp-leaf" data-leaf="${i}"><div class="pp-face pp-front">${l.front}</div><div class="pp-face pp-back">${l.back}</div></section>`).join('')}</div></div><div class="pp-ctl"><button data-pp-prev aria-label="Previous page">Back</button><span class="pp-where" data-pp-where role="status"></span><button data-pp-next aria-label="Next page">Next</button><button data-pp-close>Close</button></div>`;
 const sync=()=>{ppPage=Math.max(0,Math.min(leaves.length-1,ppPage));const wide=matchMedia('(min-width:900px)').matches;host.classList.toggle('is-wide',wide);host.classList.toggle('is-open',ppPage>0);host.querySelectorAll('.pp-leaf').forEach((l,i)=>{const turned=i<ppPage;l.classList.toggle('is-turned',turned);l.style.zIndex=turned?i+1:leaves.length-i+1;l.querySelector('.pp-front').inert=i!==ppPage;l.querySelector('.pp-back').inert=true;l.setAttribute('aria-hidden',String(i!==ppPage&&!(wide&&i===ppPage-1)))});const cover=host.querySelector('[data-leaf="0"] .pp-front');cover.setAttribute('role','button');cover.tabIndex=ppPage===0?0:-1;cover.setAttribute('aria-label','Open your Offscript Passport');host.querySelector('[data-pp-where]').textContent=ppPage===0?'Closed':ppPage===1?'Your details':ppPage===leaves.length-1?'House rules':'Stamps · page '+(ppPage-1);host.querySelector('[data-pp-prev]').disabled=ppPage===0;host.querySelector('[data-pp-next]').disabled=ppPage===leaves.length-1;host.querySelector('[data-pp-close]').hidden=ppPage===0};
 const go=n=>{ppPage=n;sync();if(ppPage>0)host.querySelector('[data-pp-next]').focus({preventScroll:true})};
 host.onclick=e=>{const b=e.target.closest('button,[data-leaf="0"] .pp-front');if(!b)return;if(b.matches('[data-pp-stamp]'))savePassport(b);else if(b.matches('[data-pp-next]'))go(ppPage+1);else if(b.matches('[data-pp-prev]'))go(ppPage-1);else if(b.matches('[data-pp-close]'))go(0);else if(ppPage===0)go(1)};
 host.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(ppPage+(e.key==='ArrowRight'?1:-1))}else if(ppPage===0&&(e.key==='Enter'||e.key===' ')&&e.target.closest('.pp-front')){e.preventDefault();go(1)}};
 let x=null;host.onpointerdown=e=>{if(e.target.closest('.pp-stage'))x=e.clientX};host.onpointerup=e=>{if(x===null)return;const dx=e.clientX-x;x=null;if(Math.abs(dx)>50&&ppPage>0)go(ppPage+(dx<0?1:-1))};host.onpointercancel=()=>x=null;
 sync();passportActions(d);
}

// ---------- Tune your night ----------
const newDraft=()=>{const p=st.d.profile||{};return {step:p.consent===false&&p.saved?1:1,consent:p.saved?p.consent===true:null,nickname:p.nickname||'',interests:[...(p.interests||[])].filter(x=>TAGS.includes(x)),customInterests:[...(p.interests||[])].filter(x=>!TAGS.includes(x)).slice(0,3),goal:p.goal||'',participation:p.participation||'',helpNeed:p.helpNeed||'',helpOffer:p.helpOffer||'',playConsent:!!p.playConsent,followUpConsent:!!p.followUpConsent}};
const STEPS=5;
function tuneView(){
 const s=st.tune,bar=`<div class="nx-progress" aria-label="Step ${s.step} of ${STEPS}">${Array.from({length:STEPS},(_,i)=>`<span class="${i+1<s.step?'on':i+1===s.step?'now':''}"></span>`).join('')}</div>`;
 const chips=(list,sel,attr,cls='')=>`<ul class="nx-chips">${list.map(([v,l])=>`<li><button type="button" class="nx-chip ${cls}" data-${attr}="${esc(v)}" aria-pressed="${sel(v)}">${esc(l)}</button></li>`).join('')}</ul>`;
 const live=st.d.round>0?'<p class="nx-privacy" style="border-left-color:var(--yellow)">Changes count from the next group plan, not the round on now.</p>':'';
 const lock=t=>`<p class="nx-privacy">${icon('i-lock')}<span>${t}</span></p>`;
 let body='';
 if(s.step===1)body=`<p class="nx-label nx-muted">1 of 5 · Your choice</p><h1 class="nx-q">Share a little?</h1><p class="nx-muted">We use a few taps to seat you near good company. Your pass works either way.</p>
  ${chips([['yes','Yes, tune my night'],['no','No thanks, keep it private']],v=>s.consent!==null&&(v==='yes')===s.consent,'consent')}
  <label class="ui-field" style="margin-top:22px">Name others see (optional)<input id="nick" maxlength="40" value="${esc(s.nickname)}" placeholder="${esc(st.d.ticket.name.split(' ')[0])}" ${s.consent?'':'disabled'}></label>
  ${lock('Others only see a guest number and this name. Never your phone or surname.')}`;
 if(s.step===2)body=`<p class="nx-label nx-muted">2 of 5 · Interests</p><h1 class="nx-q">What are you into?</h1><p class="nx-muted">Pick a few. People who share one may sit near you.</p>${chips(TAGS.map(t=>[t,cap(t)]),v=>s.interests.includes(v),'tag')}${s.customInterests.length?`<h2 class="nx-label" style="margin-top:20px">Your saved custom interests</h2>${chips(s.customInterests.map(t=>[t,t+' ×']),()=>true,'custom')}`:''}${lock('Only the planner sees your picks. The team sees totals, never names.')}`;
 if(s.step===3)body=`<p class="nx-label nx-muted">3 of 5 · Your night</p><h1 class="nx-q">Why are you coming?</h1>${chips(GOALS,v=>s.goal===v,'goal','nx-chip--y')}<h2 class="nx-label" style="margin:26px 0 0">I enjoy</h2>${chips(PREFS,v=>s.participation===v,'part','nx-chip--b')}`;
 if(s.step===4)body=`<p class="nx-label nx-muted">4 of 5 · Skill swap · optional</p><h1 class="nx-q">Trade a skill.</h1><p class="nx-muted">Pick one of each, or skip. We try to put you at a table with a match.</p>
  <div class="nx-swap"><div><h3>I could use help with</h3>${chips(HELP.map(t=>[t,cap(t)]),v=>s.helpNeed===v,'need','nx-chip--y')}</div><div><h3>I can help with</h3>${chips(HELP.map(t=>[t,cap(t)]),v=>s.helpOffer===v,'offer','nx-chip--b')}</div></div>${lock('Used only to plan groups. Helping is a chat, not a promise of work.')}`;
 if(s.step===5)body=`<p class="nx-label nx-muted">5 of 5 · Extras</p><h1 class="nx-q">Two more yeses?</h1>
  ${FX().bonus?'':'<template>'}<label class="ui-check nx-card" style="margin-top:18px"><input type="checkbox" id="play" ${s.playConsent?'checked':''}><span><b>Bonus chats.</b> Invite me into short 3-minute conversation groups during the night.</span></label>${FX().bonus?'':'</template>'}
  <label class="ui-check nx-card"><input type="checkbox" id="follow" ${s.followUpConsent?'checked':''}><span><b>Follow-up.</b> After the night, suggest a follow-up only when we both chose it and already said hi.</span></label>
  ${lock('No contact details are ever shared.')}`;
 return `<header class="nx-top">${logo}<div class="nx-evt"><b>Tune your night</b><button class="nx-link" id="tune-close" style="min-height:32px;padding:0">Close</button></div></header>${bar}${live}<form id="tune-form" novalidate>${body}</form><div style="height:40px"></div>
 <div class="nx-stepbar"><button class="btn btn--ghost" id="tune-back" type="button">${s.step===1?'Cancel':'Back'}</button><button class="btn" id="tune-next" type="button">${s.step===STEPS||(s.step===1&&s.consent===false)?'Save':'Next'}</button></div>`;
}
function bindTune(){
 const s=st.tune;window.scrollTo(0,0);
 const toggle=(attr,fn)=>app.querySelectorAll(`[data-${attr}]`).forEach(b=>b.addEventListener('click',()=>{const value=b.dataset[attr];syncNick();fn(value);const y=window.scrollY;app.innerHTML=tuneView();bindTune();window.scrollTo(0,y);[...app.querySelectorAll(`[data-${attr}]`)].find(x=>x.dataset[attr]===value)?.focus({preventScroll:true})}));
 const syncNick=()=>{const n=$('nick');if(n)s.nickname=n.value};
 toggle('consent',v=>s.consent=v==='yes');toggle('tag',v=>{s.interests=s.interests.includes(v)?s.interests.filter(x=>x!==v):[...s.interests,v]});
 toggle('custom',v=>s.customInterests=s.customInterests.filter(x=>x!==v));
 toggle('goal',v=>s.goal=s.goal===v?'':v);toggle('part',v=>s.participation=s.participation===v?'':v);
 toggle('need',v=>s.helpNeed=s.helpNeed===v?'':v);toggle('offer',v=>s.helpOffer=s.helpOffer===v?'':v);
 $('nick')?.addEventListener('input',syncNick);
 $('play')?.addEventListener('change',e=>s.playConsent=e.target.checked);$('follow')?.addEventListener('change',e=>s.followUpConsent=e.target.checked);
 $('tune-close').addEventListener('click',()=>{st.tune=null;render()});
 $('tune-back').addEventListener('click',()=>{syncNick();if(s.step===1){st.tune=null;render()}else{s.step--;app.innerHTML=tuneView();bindTune()}});
 $('tune-next').addEventListener('click',e=>{syncNick();if(s.step===1&&s.consent===null){toast('Choose whether to share your preferences. Your pass works either way.',true);return}if(s.step<STEPS&&!(s.step===1&&!s.consent)){s.step++;app.innerHTML=tuneView();bindTune();return}busy(e.currentTarget,()=>saveProfile(s.consent?{consent:true,nickname:s.nickname.trim(),interests:s.interests,customInterests:s.customInterests,goal:s.goal,participation:s.participation,helpConsent:!!(s.helpNeed||s.helpOffer),helpNeed:s.helpNeed,helpOffer:s.helpOffer,playConsent:s.playConsent,followUpConsent:s.followUpConsent}:{consent:false}))});
}
async function saveProfile(body){await api('profile',body);st.tune=null;st.tag=null;await refresh();toast(body.consent?'Saved. Your night is tuned.':'Saved. Your preferences stay private.')}

// ---------- Actions ----------
function bind(){
 app.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();st.tab=b.dataset.go;setUrl();render();window.scrollTo(0,0)}));
 $('tune-start')?.addEventListener('click',()=>{st.tune=newDraft();render()});
 $('tune-edit')?.addEventListener('click',()=>{st.tune=newDraft();render()});
 $('tune-skip')?.addEventListener('click',e=>busy(e.currentTarget,()=>saveProfile({consent:false})));
 $('door-open')?.addEventListener('click',doorMode);
 $('ics')?.addEventListener('click',ics);
 $('logout')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!confirm('Sign out of your pass on this phone?'))return;await api('logout',{});forget();st.d=null;entry()}));
 app.querySelectorAll('[data-poll]').forEach(card=>card.querySelectorAll('[data-vote]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{await api('vote',{pollId:card.dataset.poll,option:Number(b.dataset.vote)});st.tag=null;await refresh();toast('Vote saved.')}))));
 app.querySelectorAll('[data-hi]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{const on=b.getAttribute('aria-pressed')!=='true';await api('interest',{target:b.dataset.hi,on});st.tag=null;await refresh();toast(on?'Hi sent. If they say hi back, you will both see it here.':'Hi withdrawn.')})));
 app.querySelectorAll('[data-block]').forEach(b=>b.addEventListener('click',()=>{const o=overlay(`<div class="in"><h2 class="nx-h2">Hide this person?</h2><p>They will not be suggested to you, and the planner keeps you at different tables. They are not told.</p><div class="nx-actions" style="width:100%"><button class="btn btn--ghost" data-close>Cancel</button><button class="btn" id="block-yes">Hide them</button></div></div>`);$('block-yes').addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('block',{target:b.dataset.block});o.close();st.tag=null;await refresh();toast('Done. You will not be grouped together.')}))}));
}
async function doorMode(){
 const d=st.d;let lock=null;try{lock=await navigator.wakeLock?.request('screen')}catch{}
 const o=overlay(`<button class="btn btn--ghost btn--sm nx-close" data-close>Close</button><div class="in"><p class="nx-label">Show this at the door</p><div class="qrbig">${qrSVG(d.admission)}</div><p class="code nx-num">${esc(d.ticket.code)}</p><p style="font:600 1.1rem/1.3 var(--body);margin:0">${esc(d.ticket.name)}</p><p class="ui-fine">Turn your brightness up. The team scans it and you are in.</p></div>`,'',()=>{lock?.release?.().catch(()=>{});st.door=null});
 st.door=o;
}
function phonesDown(){
 const a=st.d.activity;const id='phones-'+(a?.startedAt||'');
 if(!a||a.group?.length||!st.d.ticket.checkedIn||st.phonesHidden===id){$('phones-over')?.remove();return}
 if($('phones-over'))return;
 const o=overlay(`<div class="in"><p class="nx-label" style="color:var(--yellow)">Phones down</p><p class="big" data-until="${a.endsAt}">${mmss(a.endsAt-now())}</p><h2 class="nx-h2" style="color:var(--paper)">Face down. Talk.</h2><p>This screen stays here until the timer ends.</p><button class="btn" data-close>Hide for now</button></div>`,'ink',()=>{st.phonesHidden=id});
 o.el.id='phones-over';
}
function ics(){
 const e=st.d.event;if(!e.eventDate){toast('The date is not set yet.',true);return}
 const start=e.opensAt?new Date(e.opensAt):new Date(e.eventDate+'T18:00:00Z'),end=e.endsAt?new Date(e.endsAt):new Date(start.getTime()+4*3600000);
 const f=x=>x.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OffScript//Pass//EN','BEGIN:VEVENT','UID:'+st.event+'@offscriptgh.com','DTSTAMP:'+f(new Date()),'DTSTART:'+f(start),'DTEND:'+f(end),'SUMMARY:'+(e.title+' '+e.edition).replace(/[,;\\]/g,' '),'LOCATION:'+String(e.venue||'').replace(/[,;\\]/g,' '),'DESCRIPTION:Open your OffScript pass at offscriptgh.com/pass/','END:VEVENT','END:VCALENDAR'].join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/calendar'}));a.download='offscript-'+st.event+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
boot();
