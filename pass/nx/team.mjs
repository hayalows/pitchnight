// OffScript Pass team console ("Run the night"). Uses the existing /api/pass staff endpoints only.
import {$,esc,cleanSlug,local,first,syncClock,now,mmss,fmtShortDate,fmtTime,call,ApiError,toast,busy,overlay,logo,sticker,icon,normalizePhone,waLink} from './nx-common.mjs';

const app=$('app'),tabs=$('tabs');
const st={signed:null,key:'',event:null,view:'run',w:null,h:null,rec:null,seat:null,timer:null,poller:null,issued:null,scan:{stream:null,loop:null,busy:false,pending:null,last:''},sel:null,filter:'all',q:'',lastAmounts:[]};
try{st.lastAmounts=JSON.parse(localStorage.getItem('offscript-amounts')||'[]').filter(Number.isSafeInteger).slice(0,3)}catch{}
const VIEWS=[['run','Run the night','i-home',null],['bookings','Bookings','i-plus','issuer'],['seats','Seating','i-seat','host'],['door','Check-in','i-scan','scanner'],['groups','Groups','i-groups','host'],['live','Live room','i-q','host'],['more','More tools','i-cedi',null]];
const can=x=>{const p=st.w?.permissions||[];return !x||p.includes('admin')||p.includes(x)};

// ---------- API ----------
async function api(action,body,retry=true){
 const headers={};if(st.signed)headers['X-OffScript-Staff']='1';else if(local&&st.key)headers.Authorization='Bearer '+st.key;else throw new ApiError('Sign in first.',401);
 try{return (await call('/api/pass/'+st.event+'/'+action,body,{headers})).data}
 catch(e){
  if(e.status===428&&retry&&st.signed){if(await stepUp())return api(action,body,false);throw new ApiError('Confirmation cancelled.',428)}
  if(e.status===401&&st.signed){const s=await auth('status').catch(()=>null);if(!s?.account){st.signed=null;signIn('Your session ended. Sign in again.');}}
  throw e;
 }
}
const auth=async(action,body)=>(await call('/api/pass/staff-auth/'+action,body)).data;
function stepUp(){return new Promise(res=>{const o=overlay(`<form class="in" id="su"><h2 class="nx-h2">Confirm it is you.</h2><p>This action needs your staff password again.</p><label class="ui-field" style="width:100%">Password<input type="password" id="su-pw" autocomplete="current-password" autofocus></label><p class="nx-err" id="su-err" role="alert"></p><div class="nx-actions" style="width:100%"><button type="button" class="btn btn--ghost" data-close>Cancel</button><button class="btn">Confirm</button></div></form>`,'',()=>res(false));
 $('su').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{await auth('staff-stepup',{password:$('su-pw').value});o.el.remove();res(true)}catch(x){$('su-err').textContent=x.message}})})})}

// ---------- Boot and sign-in ----------
async function boot(){
 const u=new URL(location.href);st.event=cleanSlug(u.searchParams.get('event')||'');const v=u.searchParams.get('view');if(VIEWS.some(x=>x[0]===v))st.view=v;
 app.innerHTML=`<div class="nx-wait" role="status"><div class="nx-spin"></div><span class="nx-label">Opening the team console</span></div>`;
 const s=await auth('status').catch(()=>({}));
 if(s.account){st.signed=s.account;if(st.event)return open();return pick()}
 signIn('',s.setup);
}
function signIn(msg='',setup=false){
 stop();tabs.innerHTML='';
 app.innerHTML=`<main class="nx-signin"><div style="display:flex;justify-content:center;margin-bottom:18px">${logo.replace('nx-logo','nx-logo" style="width:92px;height:84px')}</div>
 <p class="ui-kicker">OffScript team</p><h1 class="nx-h1" style="margin:12px 0 18px">Run the <span class="blue">night.</span></h1>
 ${setup?`<div class="nx-banner"><p>No team account exists yet.</p><a class="btn btn--sm btn--ink" href="/pass/team/classic/">Set up the owner</a></div>`:''}
 <form class="nx-card nx-card--blue nx-form" id="login" novalidate>
  <label class="ui-field">Username<input id="lu" autocomplete="username" required></label>
  <label class="ui-field">Password<input id="lp" type="password" autocomplete="current-password" required></label>
  <p class="nx-err" id="lerr" role="alert">${esc(msg)}</p>
  <button class="btn">Sign in</button>
  <a class="nx-link" href="/pass/team/classic/">Passkey sign-in, invites or account recovery</a>
 </form>
 ${local?`<form class="nx-card nx-form" id="keyform"><p class="nx-label">Local test only</p><div class="nx-2"><label class="ui-field">Test key<input id="lk" autocomplete="off"></label><label class="ui-field">Event code<input id="le" value="${esc(st.event||'')}" autocomplete="off"></label></div><button class="btn btn--ghost">Open with test key</button></form>`:''}
 </main>`;
 $('login').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{const d=await auth('login',{username:$('lu').value.trim(),password:$('lp').value});st.signed=d.account;st.event?await open():await pick()}catch(x){$('lerr').textContent=x.message;$('lp').value='';$('lp').focus()}})});
 $('keyform')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{st.key=$('lk').value.trim();st.event=cleanSlug($('le').value.trim());if(!st.event)throw new ApiError('Enter the event code.',400);await open()})});
 $('lu')?.focus();
}
async function pick(){
 stop();tabs.innerHTML='';const d=await auth('events').catch(e=>({events:[],error:e.message}));
 app.innerHTML=`<main class="nx-signin" style="max-width:640px"><p class="ui-kicker">Signed in as ${esc(st.signed?.name||'')}</p><h1 class="nx-h1" style="margin:12px 0 18px">Pick the <span class="blue">night.</span></h1>
 ${d.events.length?`<ul class="nx-list">${d.events.map(e=>`<li><span class="nx-av c1" aria-hidden="true">${esc(String(e.edition||'?')[0])}</span><div><b>${esc(e.title)} · ${esc(e.edition)}</b><small>${esc(e.slug)}</small></div><button class="btn btn--sm" data-ev="${esc(e.slug)}">Open</button></li>`).join('')}</ul>`:`<div class="nx-empty">${esc(d.error||'No events yet.')}</div>`}
 <div class="nx-actions"><a class="btn btn--ghost" href="/pass/team/classic/">Create an event</a><button class="btn btn--ghost" id="out">Sign out</button></div></main>`;
 app.querySelectorAll('[data-ev]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{st.event=b.dataset.ev;await open()})));
 $('out').addEventListener('click',signOut);
}
async function signOut(){stopCamera();try{await auth('logout',{})}catch{}st.signed=null;st.key='';st.event=null;history.replaceState(null,'',location.pathname);signIn()}
async function open(){
 st.w=await api('workspace');syncClock(st.w.director?.facts?.asOf);
 if(!can(VIEWS.find(v=>v[0]===st.view)?.[3]))st.view='run';
 await load();start();show();
}

// ---------- Data loops ----------
async function load(){
 const v=st.view,jobs=[api('workspace').then(w=>{st.w=w})];
 if(can('host'))jobs.push(api('host').then(h=>{st.h=h;syncClock(h.serverTime)}));
 if(can('issuer')&&['run','bookings','door','groups','seats'].includes(v))jobs.push(api('records').then(r=>{st.rec=r}));
 else if(can('host')&&['door','seats','groups'].includes(v))jobs.push(api('seating').then(s=>{st.seat=s;st.rec={tickets:s.guests.map(g=>({...g,revoked:false}))}}));
 if(can('host')&&v==='seats')jobs.push(api('seating').then(s=>{st.seat=s}));
 await Promise.all(jobs);
}
function start(){stop();st.poller=setInterval(()=>{if(document.hidden||busyUI())return;load().then(()=>{if(!busyUI())show(true)}).catch(()=>{})},7000);st.timer=setInterval(tick,1000)}
function stop(){clearInterval(st.poller);clearInterval(st.timer)}
const busyUI=()=>!!document.querySelector('.nx-over')||(document.activeElement&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName))||st.scan.pending;
function tick(){document.querySelectorAll('[data-until]').forEach(n=>{const left=Number(n.dataset.until)-now();n.textContent=mmss(left);if(left<=0&&n.dataset.done!=='1'){n.dataset.done='1';setTimeout(()=>load().then(()=>show(true)).catch(()=>{}),1200)}})}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.w)load().then(()=>show(true)).catch(()=>{})});
document.addEventListener('keydown',e=>{if(!st.w||e.target.closest?.('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('.nx-over'))return;const map={'1':'run','2':'door','3':'groups','4':'seats','5':'bookings','6':'live'};if(map[e.key]&&can(VIEWS.find(v=>v[0]===map[e.key])[3])){e.preventDefault();go(map[e.key])}if(e.key==='/'&&st.view==='door'){e.preventDefault();$('code')?.focus()}});

// ---------- Shell ----------
const F=()=>st.w.director.facts;
const nameOf=id=>{const t=st.rec?.tickets?.find(x=>x.id===id);if(t)return t.name;const g=st.h?.guests?.find(x=>x.id===id);return g?first(g.alias):'Guest'};
const numOf=id=>{const g=st.h?.guests?.find(x=>x.id===id);return g?String(g.alias).split('/')[0].replace('Guest','').trim():''};
function go(v){if(st.view==='door'&&v!=='door')stopCamera();st.view=v;history.replaceState(null,'',location.pathname+'?event='+st.event+(v==='run'?'':'&view='+v));show();window.scrollTo(0,0);load().then(()=>{if(!busyUI())show(true)}).catch(e=>toast(e.message,true))}
function bar(){
 const f=F(),e=st.w.event,pct=f.total?Math.round(f.checked/f.total*100):0;
 const phase=e.phase==='completed'?'Finished':e.phase==='upcoming'?'Before doors':st.h?.round&&st.h.roundEndsAt>now()&&!st.h.paused?'Live · Round '+st.h.round+(st.h.plan?' of '+st.h.plan.schedule.length:''):e.phase==='open'?'Doors open':esc(e.phase);
 return `<header class="nx-bar">${logo}<button class="nx-switch" id="switch" aria-label="Switch event"><b>${esc(e.title)} ${esc(e.edition)}</b><small>${esc(fmtShortDate(e.eventDate))}${e.venue?' · '+esc(e.venue):''}</small></button>
 <span class="nx-phase" style="${e.phase==='open'?'':'background:var(--ink)'}">${phase}</span>
 <div class="nx-meter"><div class="nx-row"><span class="nx-label">Arrived</span><b class="nx-num">${f.checked}<span class="nx-muted" style="font-size:1rem">/${f.total}</span></b></div><div class="nx-bar-track" role="progressbar" aria-label="Guests arrived" aria-valuenow="${f.checked}" aria-valuemin="0" aria-valuemax="${f.total}"><span style="width:${pct}%"></span></div></div>
 <span class="nx-who">${esc(st.signed?.name||'Local test')} · ${esc(st.signed?.owner?'Owner':(st.w.roleName||st.w.role||''))}</span></header>`;
}
function rail(){
 const f=F(),badge={bookings:String(f.total),door:f.waiting?f.waiting+' left':'All in',groups:st.h?.round&&st.h.roundEndsAt>now()&&!st.h.paused?'Live':'',live:f.openPolls?f.openPolls+' open':'',seats:f.seatingStatus==='published'?'Done':f.seatingStatus==='unset'?'':'Draft'};
 const group=[['Before',['bookings','seats']],['Doors',['door']],['Room',['groups','live']],['After',['more']]];
 return `<nav class="nx-rail" aria-label="Run of show"><a href="#" data-view="run" ${st.view==='run'?'aria-current="page"':''}><span>${icon('i-home')}Run the night</span></a>${group.map(([h,vs],i)=>{const items=vs.filter(v=>can(VIEWS.find(x=>x[0]===v)[3]));if(!items.length)return '';return `<h4><i>${i+1}</i>${h}</h4>${items.map(v=>{const [k,l,ic]=VIEWS.find(x=>x[0]===v);return `<a href="#" data-view="${k}" ${k===st.view?'aria-current="page"':''}><span>${icon(ic)}${l}</span>${badge[k]?`<em class="${badge[k]==='Live'?'live':''}">${esc(badge[k])}</em>`:''}</a>`}).join('')}`}).join('')}</nav>`;
}
function mtabs(){
 const list=[['run','Run','i-home'],['door','Door','i-scan','scanner'],['groups','Groups','i-groups','host'],['bookings','Book','i-plus','issuer'],['more','More','i-cedi']].filter(x=>can(x[3]));
 tabs.style.gridTemplateColumns=`repeat(${list.length},1fr)`;
 tabs.innerHTML=list.map(([k,l,i])=>`<a href="#" data-view="${k}" ${k===st.view||(k==='more'&&['seats','live','more'].includes(st.view))?'aria-current="page"':''}>${icon(i)}${l}</a>`).join('');
}
function show(soft=false){
 if(!st.w)return;
 if(soft&&st.view==='door'&&st.scan.stream){const m=$('door-count');if(m)m.innerHTML=counter();return}
 const y=window.scrollY;
 const v={run,door,groups,seats,bookings,live,more}[st.view]||run;
 app.innerHTML=bar()+`<div class="nx-shell">${rail()}<main class="nx-main" id="main" tabindex="-1">${v()}</main></div>`;
 mtabs();
 document.querySelectorAll('[data-view]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();go(a.dataset.view)}));
 $('switch').addEventListener('click',()=>{stopCamera();st.signed?pick():signIn()});
 ({door:bindDoor,groups:bindGroups,seats:bindSeats,bookings:bindBookings,live:bindLive,run:bindRun,more:bindMore}[st.view]||(()=>{}))();
 if(soft)window.scrollTo(0,y);
}
const head=(k,t,right='')=>`<div class="nx-pagehead"><div><p class="ui-kicker">${k}</p><h1>${t}</h1></div>${right}</div>`;

// ---------- Run the night ----------
function run(){
 const f=F(),a=st.w.director.action,h=st.h,e=st.w.event;
 const live=h?.round&&h.roundEndsAt>now()&&!h.paused;
 const clock=live?`<div class="nx-clock" role="timer"><span class="nx-label" style="color:var(--yellow)">Round ${h.round} ends in</span><b data-until="${h.roundEndsAt}">${mmss(h.roundEndsAt-now())}</b></div>`:h?.activity?`<div class="nx-clock" role="timer"><span class="nx-label" style="color:var(--yellow)">${h.activity.oagoGroups?'Bonus chats':'Phones down'}</span><b data-until="${h.activity.endsAt}">${mmss(h.activity.endsAt-now())}</b></div>`:'';
 const target={issue:'bookings',live:'groups',door:'door',seating:'seats'}[a.pane]||(a.pane==='overview'?'run':a.pane);
 const steps=[
  ['Passes issued',f.total>0,f.total+' guests','bookings'],
  ['Guests tuned their night',f.total>0&&f.preferencesSaved>=Math.ceil(f.total*.5),f.preferencesSaved+' of '+f.total+' saved preferences','bookings'],
  ['Seats published',f.seatingStatus==='published'&&!f.seatPending,{published:f.seatPending?f.seatPending+' without a seat. Add rows':'Every pass has a seat',draft:'Draft ready to review',refresh:'Draft needs a refresh',unset:'Not started'}[f.seatingStatus]||'','seats'],
  ['Doors open',e.phase!=='upcoming',e.opensAt?'Doors '+fmtTime(e.opensAt):'Opens on the event date','door'],
  ['Guests checked in',f.total>0&&f.checked>=f.total,f.checked+' of '+f.total+' in','door'],
  ['Groups running',!!(f.round&&f.round>=f.rounds&&f.rounds),f.rounds?'Round '+f.round+' of '+f.rounds:'No plan yet','groups'],
  ['Close the night',e.phase==='completed',e.endsAt?'Ends '+fmtTime(e.endsAt):'Set an end time','more']];
 const done=steps.filter(s=>s[1]).length;
 const waiting=(st.rec?.tickets||[]).filter(t=>!t.revoked&&!t.checkedIn);
 return head(esc(e.title)+' '+esc(e.edition)+' · Run of show','Run the night.')+
 `<div class="nx-card nx-card--ink nx-director" style="margin-bottom:24px"><div><p class="nx-label" style="color:var(--yellow)">Do this now</p><h2>${esc(a.title)}</h2><p style="max-width:620px">${esc(a.body)}</p>${a.label&&target!=='run'?`<div class="nx-actions" style="max-width:420px"><button class="btn" data-view="${esc(target)}">${esc(a.label)}</button></div>`:''}</div>${clock}</div>
 ${f.late&&a.code!=='running'?`<div class="nx-banner"><p>${f.late} checked-in guest${f.late>1?'s are':' is'} not in the group plan yet.</p><button class="btn btn--sm btn--ink" data-view="groups">Add them</button></div>`:''}
 <div class="nx-kpis" style="margin-bottom:24px">
  <div class="nx-kpi hot"><span>Arrived</span><b class="nx-num">${f.checked}<small>/${f.total}</small></b><p>${f.waiting?f.waiting+' still to come.':'Everyone is in.'}</p></div>
  <div class="nx-kpi"><span>Tuned their night</span><b class="nx-num">${f.preferencesSaved}<small>/${f.total}</small></b><p>Used by OAGO for seats and groups.</p></div>
  <div class="nx-kpi"><span>Seats</span><b class="nx-num">${f.total-f.seatPending}<small>/${f.total}</small></b><p>${f.seatingStatus==='published'?(f.seatPending?f.seatPending+' without a seat.':'Published.'):'Not published yet.'}</p></div>
  <div class="nx-kpi"><span>Live questions</span><b class="nx-num">${f.openPolls}</b><p>${f.openPolls?'Open now.':'None open.'}</p></div>
 </div>
 <div class="nx-grid nx-g-2"><div class="nx-card"><div class="nx-row"><h2 class="nx-h3">Tonight's checklist</h2><span class="nx-label nx-muted">${done} of ${steps.length} done</span></div>
 <ul class="nx-todo">${steps.map(([t,ok,sub,v],i)=>`<li class="${ok?'done':''}"><i>${ok?'✓':i+1}</i><div><b>${esc(t)}</b><small>${esc(sub)}</small></div>${ok?'<span></span>':`<button class="btn btn--sm btn--ghost" data-view="${v}">Open</button>`}</li>`).join('')}</ul></div>
 <div class="nx-card"><div class="nx-row"><h2 class="nx-h3">Not here yet</h2><span class="nx-label nx-muted">${waiting.length}</span></div>${waiting.length?`<ul class="nx-feed">${waiting.slice(0,12).map(t=>`<li><span>${esc(t.name)}</span>${t.phone?`<a class="nx-link" style="padding:0;min-height:0" target="_blank" rel="noopener" href="${esc(waLink(t.phone,'Hi '+t.name.split(' ')[0]+', we are starting soon at '+(e.venue||'the venue')+'. See you there!'))}">WhatsApp</a>`:''}</li>`).join('')}</ul>${waiting.length>12?`<p class="ui-fine">And ${waiting.length-12} more. <button class="nx-link" data-view="bookings" style="padding:0;min-height:0">See all</button></p>`:''}`:can('issuer')?'<p class="nx-muted">Everyone with a pass is in.</p>':'<p class="nx-muted">Guest names need booking access.</p>'}</div></div>`;
}
function bindRun(){}

// ---------- Door ----------
const counter=()=>{const f=F();return `<b class="nx-num" style="font:400 2.4rem/1 var(--display)">${f.checked}<span class="nx-muted" style="font-size:1.2rem">/${f.total}</span></b>`};
function door(){
 const e=st.w.event,closed=e.phase!=='open';
 const recent=(st.rec?.tickets||[]).filter(t=>!t.revoked&&!t.checkedIn);
 return `<div class="nx-door" style="max-width:640px">${head('Doors · Check-in','Door.',`<span id="door-count">${counter()}</span>`)}
 ${closed?`<div class="nx-banner red"><p>${e.phase==='upcoming'?'Check-in opens at doors'+(e.opensAt?' ('+esc(fmtTime(e.opensAt))+')':'')+'. You can test the camera now.':'This event is closed.'}</p></div>`:''}
 <div class="nx-scanwrap" id="scanwrap">${st.scan.stream?'<video class="nx-video" id="cam" playsinline muted></video><div class="frame"></div>':`<button class="nx-scan" id="cam-start" aria-label="Start the camera to scan passes" style="width:100%">${icon('i-scan')}<span class="nx-label" style="color:var(--yellow)">Tap to scan passes</span></button>`}</div>
 ${st.scan.stream?'<div class="nx-actions" style="margin:0 0 16px"><button class="btn btn--ghost btn--sm" id="cam-stop">Stop camera</button></div>':''}
 <div id="door-result" aria-live="polite"></div>
 <form id="code-form" novalidate><label class="nx-label" for="code">Or type the code on their pass</label>
 <div class="nx-codefield" style="margin-top:8px"><input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" maxlength="120"><button>Find</button></div></form>
 ${can('issuer')?`<div class="nx-section"><span class="ui-kicker">No phone? Find by name</span><button class="btn btn--sm btn--ghost" id="walkin">Walk-in: sell a pass</button></div>
 <input class="nx-search" id="door-q" placeholder="Type a name" aria-label="Find a guest by name" value="${esc(st.q)}"><ul class="nx-list" id="door-list">${doorList(recent)}</ul>`:''}</div>`;
}
const doorList=list=>{const q=st.q.trim().toLowerCase();const m=q?list.filter(t=>t.name.toLowerCase().includes(q)||t.code.toLowerCase().includes(q)||(t.phone||'').includes(q)):[];return q?(m.length?m.slice(0,8).map(t=>`<li><span class="nx-av c3" aria-hidden="true">${esc(t.name[0])}</span><div><b>${esc(t.name)}</b><small>${esc(t.code)}${t.phone?' · '+esc(t.phone.slice(-4).padStart(8,'•')):''}</small></div><button class="btn btn--sm" data-find="${esc(t.code)}">Check</button></li>`).join(''):'<li><span></span><div><b>No guest waiting with that name.</b><small>Already in, or not booked.</small></div><span></span></li>'):''};
function bindDoor(){
 $('cam-start')?.addEventListener('click',startCamera);$('cam-stop')?.addEventListener('click',()=>{stopCamera();show()});
 if(st.scan.stream){const v=$('cam');v.srcObject=st.scan.stream;v.play().catch(()=>{})}
 $('code-form').addEventListener('submit',e=>{e.preventDefault();const v=$('code').value.trim();if(v)preview(v)});
 $('door-q')?.addEventListener('input',e=>{st.q=e.target.value;$('door-list').innerHTML=doorList((st.rec?.tickets||[]).filter(t=>!t.revoked&&!t.checkedIn));bindFind()});bindFind();
 $('walkin')?.addEventListener('click',walkIn);
 if(st.scan.pending)renderPending();
}
const bindFind=()=>document.querySelectorAll('[data-find]').forEach(b=>b.addEventListener('click',()=>preview(b.dataset.find)));
const fmtCode=v=>{const c=v.replace(/[^0-9a-z]/gi,'').toUpperCase();return c.length===8?c.slice(0,4)+'-'+c.slice(4):v.trim()};
async function preview(raw){
 const admission=raw.includes('.')?raw.trim():fmtCode(raw);
 if(st.scan.busy)return;st.scan.busy=true;
 try{const d=await api('scan-preview',{admission});st.scan.pending={admission,ticket:d.ticket,seat:d.seat};renderPending();if(navigator.vibrate)navigator.vibrate(40)}
 catch(e){const t=admission.includes('.')?(st.rec?.tickets||[]).find(x=>x.id===admission.split('.')[0]):(st.rec?.tickets||[]).find(x=>x.code===admission);
  result(e.status===409&&/Already/i.test(e.message)?`<div class="nx-result bad" role="alert"><p class="nx-label">Already checked in</p><h2 class="nx-h3" style="margin-top:6px">${esc(t?.name||'This pass')} is already inside.</h2><p class="nx-muted">If someone else is holding this pass, ask the team lead before letting them in.</p></div>`:`<div class="nx-result bad" role="alert"><p class="nx-label">Not admitted</p><h2 class="nx-h3" style="margin-top:6px">${esc(e.status===404?'Not a pass for this event.':e.message)}</h2>${e.status===404?'<p class="nx-muted">Check the event and the code. Revoked or replaced passes stop working.</p>':''}</div>`);if(navigator.vibrate)navigator.vibrate([60,60,60])}
 finally{st.scan.busy=false}
}
function result(html){const r=$('door-result');if(r)r.innerHTML=html;clearTimeout(st.scan.clear);st.scan.clear=setTimeout(()=>{if($('door-result')&&!st.scan.pending)$('door-result').innerHTML=''},9000)}
function renderPending(){
 const p=st.scan.pending,t=p.ticket,r=$('door-result');if(!r)return;
 r.innerHTML=`<div class="nx-confirm" role="region" aria-label="Confirm guest"><header><span class="nx-label">Is this them?</span><span class="ui-tag">${t.type==='complimentary'?'Free pass':'Paid'}</span></header>
 <div class="who"><span class="nx-av c2" aria-hidden="true">${esc(t.name[0])}</span><div style="min-width:0"><b style="overflow-wrap:anywhere">${esc(t.name)}</b><p class="nx-muted" style="margin:4px 0 0">Ask their name before you admit.</p></div></div>
 <div class="nx-facts"><div><span class="nx-label nx-muted">Pass</span><strong class="nx-num">${esc(t.code)}</strong></div><div><span class="nx-label nx-muted">Seat</span><strong>${p.seat?esc(p.seat.label):'Any'}</strong></div><div><span class="nx-label nx-muted">Status</span><strong>Not in yet</strong></div></div>
 <div class="nx-actions"><button class="btn btn--ghost" id="not-them">Not them</button><button class="btn" id="admit" autofocus>Admit</button></div></div>`;
 $('not-them').addEventListener('click',()=>{st.scan.pending=null;r.innerHTML='<div class="nx-result bad"><p>Not admitted. Ask for ID or call the team lead.</p></div>';resume()});
 $('admit').addEventListener('click',e=>busy(e.currentTarget,admit));$('admit').focus();
}
async function admit(){
 const p=st.scan.pending;if(!p)return;
 try{const d=await api('scan',{admission:p.admission,confirmed:true});st.scan.pending=null;st.w.director.facts.checked++;st.w.director.facts.waiting=Math.max(0,st.w.director.facts.waiting-1);
  const t=(st.rec?.tickets||[]).find(x=>x.id===d.ticket.id);if(t)t.checkedIn=true;
  result(`<div class="nx-result ok" role="status"><p class="nx-label">Welcome in</p><h2 class="nx-h2" style="margin-top:6px;overflow-wrap:anywhere">${esc(d.ticket.name)}</h2><p style="margin:6px 0 0;font:600 1.05rem/1.3 var(--body)">${d.seat?'Seat '+esc(d.seat.label):'No assigned seat. Sit anywhere.'}</p></div>`);
  bump();st.scan.justIn={raw:p.admission,until:Date.now()+8000};if($('code'))$('code').value='';if(st.q&&$('door-list')){st.q='';$('door-q').value='';$('door-list').innerHTML=''}
  if(navigator.vibrate)navigator.vibrate([30,40,30]);resume();
 }catch(e){st.scan.pending=null;result(`<div class="nx-result bad" role="alert"><p class="nx-label">Not admitted</p><h2 class="nx-h3" style="margin-top:6px">${esc(e.message)}</h2></div>`);resume()}
}
const resume=()=>{st.scan.last='';st.scan.lastAt=0};
const bump=()=>{const f=F();if($('door-count'))$('door-count').innerHTML=counter();const m=document.querySelector('.nx-meter');if(m){m.querySelector('b').innerHTML=f.checked+'<span class="nx-muted" style="font-size:1rem">/'+f.total+'</span>';m.querySelector('.nx-bar-track span').style.width=(f.total?Math.round(f.checked/f.total*100):0)+'%'}};
async function startCamera(){
 if(!navigator.mediaDevices?.getUserMedia){toast('This browser cannot use the camera. Type the code instead.',true);return}
 try{st.scan.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})}catch(e){toast(e.name==='NotAllowedError'?'Camera blocked. Allow camera access in the browser settings, or type the code.':'No camera found. Type the code instead.',true);return}
 show();
 let detect;
 if('BarcodeDetector' in window){try{const bd=new window.BarcodeDetector({formats:['qr_code']});detect=async v=>(await bd.detect(v))[0]?.rawValue}catch{}}
 if(!detect){const {default:jsQR}=await import('/pass/nx-jsqr.mjs');const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});detect=async v=>{const w=v.videoWidth,h=v.videoHeight;if(!w)return null;const s=Math.min(1,640/w);c.width=w*s|0;c.height=h*s|0;x.drawImage(v,0,0,c.width,c.height);return jsQR(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,{inversionAttempts:'dontInvert'})?.data}}
 const loop=async()=>{if(!st.scan.stream)return;const v=$('cam');if(v&&v.readyState>=2&&!st.scan.pending&&!st.scan.busy){try{const raw=await detect(v);if(raw&&!(st.scan.justIn&&st.scan.justIn.raw===raw&&Date.now()<st.scan.justIn.until)&&(raw!==st.scan.last||Date.now()-st.scan.lastAt>4000)){st.scan.last=raw;st.scan.lastAt=Date.now();await preview(raw)}}catch{}}st.scan.loop=setTimeout(loop,220)};loop();
}
function stopCamera(){clearTimeout(st.scan.loop);st.scan.stream?.getTracks().forEach(t=>t.stop());st.scan.stream=null}
function walkIn(){
 const o=overlay(`<form class="in" id="wf" style="text-align:left;justify-items:stretch"><h2 class="nx-h2">Walk-in pass.</h2><p class="nx-muted" style="margin:0">Take payment first. Then issue and admit in one go.</p>
 <label class="ui-field">Name<input id="wn" required autofocus autocomplete="off"></label><label class="ui-field">WhatsApp number<input id="wp" inputmode="tel" required></label>
 <div class="nx-2"><label class="ui-field">Amount (GH₵)<input id="wa" inputmode="numeric" value="${st.lastAmounts[0]??''}"></label><label class="ui-field">MoMo or cash reference<input id="wr" autocomplete="off" placeholder="CASH-${Date.now().toString().slice(-5)}"></label></div>
 <label class="ui-check"><input type="checkbox" id="wv"> I received this payment.</label><p class="nx-err" id="werr" role="alert"></p>
 <div class="nx-actions"><button type="button" class="btn btn--ghost" data-close>Cancel</button><button class="btn">Issue and admit</button></div></form>`);
 $('wf').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{
  const amount=Number($('wa').value||0);if(!Number.isSafeInteger(amount)||amount<0)throw new ApiError('Enter the amount in whole cedis.',400);if(!$('wv').checked)throw new ApiError('Confirm you received the payment.',400);
  const d=await api('issue',{reference:($('wr').value.trim()||$('wr').placeholder),amount,verified:true,guests:[{name:$('wn').value.trim(),phone:normalizePhone($('wp').value)}]});
  const p=d.passes[0];remember(amount);o.close();st.issued={passes:d.passes,at:Date.now()};
  await api('scan',{admission:p.code,confirmed:true});await load();show();
  result(`<div class="nx-result ok"><p class="nx-label">Walk-in admitted</p><h2 class="nx-h2" style="margin-top:6px">${esc(p.name)}</h2><div class="nx-actions"><a class="btn btn--sm" target="_blank" rel="noopener" href="${esc(waLink(p.phone,message(p)))}">Send their pass on WhatsApp</a></div></div>`);
 }catch(x){$('werr').textContent=x.message}})});
}

// ---------- Groups ----------
function metrics(m,checked){if(!m)return '';return `<h2 class="nx-h3" style="margin:0 0 10px">Why this plan</h2><div class="nx-why-plan">
 <div class="ok"><b class="nx-num">${m.minContacts===m.maxContacts?m.minContacts:m.minContacts+'–'+m.maxContacts}</b><span>new people each guest meets</span></div>
 <div><b class="nx-num">${m.uniquePairs}<small style="font-size:1rem">/${m.totalPairSlots}</small></b><span>table pairings are first meetings</span></div>
 <div><b class="nx-num">${m.guestsWithAnchor}/${checked}</b><span>share an interest at a table at least once</span></div>
 <div><b class="nx-num">${m.guestsHelped??0}</b><span>${(m.guestsHelped??0)===1?'guest':'guests'} seated with a skill they asked for</span></div>
 <div class="${m.violations?'':'ok'}"><b class="nx-num">${m.violations}</b><span>blocks broken. Nobody sits with someone they blocked</span></div></div>`}
function groups(){
 const h=st.h;if(!h)return head('Room · Groups','Groups.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 const f=F(),d=h.groupDefaults||{},p=h.plan,running=h.round&&h.roundEndsAt>now()&&!h.paused,total=p?.schedule?.length||0,next=h.round+1;
 const mode=st.mode||(p?.mode)||(st.w.event.phase==='open'&&f.checked>=2?'checked-in':'booked');
 const size=st.size||d.size||4,rounds=st.rounds||d.rounds||3,minutes=st.minutes||d.minutes||8,engine=st.engine||'oago9';
 const stepper=(id,label,val,min,max)=>`<label>${label}<span class="nx-stepper"><button type="button" data-step="${id}" data-d="-1" aria-label="Fewer ${label}" ${val<=min?'disabled':''}>−</button><output id="${id}">${val}</output><button type="button" data-step="${id}" data-d="1" aria-label="More ${label}" ${val>=max?'disabled':''}>+</button></span></label>`;
 const controls=`<div class="nx-controls" role="group" aria-label="Plan settings">${stepper('size','People per table',size,2,12)}${stepper('rounds',h.round?'More rounds':'Rounds',rounds,1,12-(h.round||0))}${stepper('minutes','Minutes each',minutes,1,60)}
  ${h.round?'':`<label>Who<span class="nx-seg"><button type="button" data-mode="checked-in" aria-pressed="${mode==='checked-in'}">Checked in · ${f.checked}</button><button type="button" data-mode="booked" aria-pressed="${mode==='booked'}">Everyone booked · ${f.total}</button></span></label>`}
  <label>Planner<span class="nx-seg"><button type="button" data-engine="oago9" aria-pressed="${engine==='oago9'}">OAGO 9</button><button type="button" data-engine="legacy" aria-pressed="${engine==='legacy'}">Previous</button></span></label></div>`;
 let banner='',actions='';
 if(!p&&!h.round)actions=`<button class="btn" id="g-plan">Plan groups</button>`;
 else if(!p&&h.round)banner=`<div class="nx-banner red"><p>The next rounds were cleared because guests changed or arrived. Round ${h.round} history is kept.</p><button class="btn btn--sm" id="g-repair">Plan the next rounds</button></div>`;
 else{
  if(p.mode==='booked'&&st.w.event.phase==='open')banner=`<div class="nx-banner"><p>This draft uses everyone booked. Plan with the guests checked in before you start.</p><button class="btn btn--sm btn--ink" id="g-plan">Re-plan with checked-in guests</button></div>`;
  if(h.pendingLate)banner+=`<div class="nx-banner"><p>${h.pendingLate} guest${h.pendingLate>1?'s':''} arrived after this plan. Add them to the next rounds.</p><button class="btn btn--sm btn--ink" id="g-repair">${running?'Add them (ends this round)':'Add them'}</button></div>`;
  if(h.round&&next>total&&!h.pendingLate)banner+=`<div class="nx-banner"><p>${p.trimmed?'A guest withdrew their preferences, so the unplayed rounds were cleared. The round on now keeps going.':'All planned rounds are used.'}</p><button class="btn btn--sm btn--ink" id="g-repair">${running?'Plan more (ends this round)':'Plan more rounds'}</button></div>`;
  actions=next<=total&&p.mode==='checked-in'?`<button class="btn" id="g-publish">${running?'End round '+h.round+' and start round '+next:h.round?'Start round '+next:'Start round 1'}</button>`:'';
  if(!h.round)actions=`<button class="btn btn--ghost" id="g-plan">Re-plan</button>`+actions;
 }
 const cols=p?p.schedule.map((r,ri)=>{const n=ri+1,isLive=n===h.round&&running,done=n<h.round||(n===h.round&&!running),isNext=n===next;return `<section class="nx-round ${isLive?'live':isNext&&!done?'next':''}" aria-label="Round ${n}"><header><b>Round ${n}</b><span class="nx-label">${isLive?`Live · <span data-until="${h.roundEndsAt}">${mmss(h.roundEndsAt-now())}</span>`:done?'Done':isNext?'Up next':'Planned'}</span></header><div class="body">${r.map((t,ti)=>`<div class="nx-tbl"><h5><span>Table ${ti+1}</span><span>${t.length}</span></h5><ul>${t.map(id=>`<li><i>#${esc(numOf(id))}</i>${esc(nameOf(id).split(' ')[0])}</li>`).join('')}</ul></div>`).join('')}</div></section>`}).join(''):'';
 return head('Room · Groups','Groups.',`<div class="nx-actions" style="margin:0">${actions}</div>`)+banner+
 (st.w.event.phase==='upcoming'&&mode==='checked-in'?'<div class="nx-banner red"><p>Groups with checked-in guests open at doors. You can draft with everyone booked now.</p></div>':'')+
 controls+(p?metrics(p.metrics,new Set(p.schedule.flat(2)).size)+`<div class="nx-rounds">${cols}</div><p class="nx-legend">Guests see only their own table. Interest and skill picks stay private; you see totals. Planner: ${esc(p.algorithm||p.engine||'')}.</p>`:`<div class="nx-empty">No plan yet. Choose table size and rounds, then plan.${f.checked<2&&mode==='checked-in'?' At least two checked-in guests are needed.':''}</div>`);
}
function bindGroups(){
 const lim={size:[2,12],rounds:[1,12],minutes:[1,60]};
 document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.step,v=Number($(id).textContent)+Number(b.dataset.d);st[id]=Math.min(lim[id][1],Math.max(lim[id][0],v));show(true)}));
 document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{st.mode=b.dataset.mode;show(true)}));
 document.querySelectorAll('[data-engine]').forEach(b=>b.addEventListener('click',()=>{st.engine=b.dataset.engine;show(true)}));
 const val=id=>Number($(id).textContent),mode=()=>document.querySelector('[data-mode][aria-pressed="true"]')?.dataset.mode||'checked-in',engine=()=>document.querySelector('[data-engine][aria-pressed="true"]')?.dataset.engine||'oago9';
 $('g-plan')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('plan',{mode:e.currentTarget.id==='g-plan'&&e.currentTarget.textContent.includes('checked-in')?'checked-in':mode(),size:val('size'),rounds:val('rounds'),engine:engine()});st.mode=null;await load();show();toast('Plan ready. Review the tables, then start round 1.')}));
 $('g-repair')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(st.h.roundEndsAt>now()&&!st.h.paused&&!confirm('This ends the round on now and plans new tables for the rest of the night. Continue?'))return;await api('repair-plan',{size:val('size'),rounds:val('rounds'),engine:engine()});await load();show();toast('Next rounds re-planned with everyone checked in.')}));
 $('g-publish')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{const h=st.h,running=h.round&&h.roundEndsAt>now()&&!h.paused;if(running&&!confirm('End round '+h.round+' early and move everyone now?'))return;
  try{const r=await api('publish',{round:h.round+1,expectedRevision:h.plan?.revision??0,minutes:val('minutes')});await load();show();toast('Round '+r.round+' is live. Guests see their table now.')}catch(x){if(x.status===409){await load();show();toast('The plan changed. Review the new tables, then start the round.',true);return}throw x}}));
}

// ---------- Seating ----------
const short=n=>{const p=String(n).trim().split(/\s+/);return p.length>1?p[0]+' '+p.at(-1)[0]+'.':p[0]};
function seats(){
 const s=st.seat?.seating,f=F();if(!st.seat)return head('Before · Seating','Seating.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 const guests=new Map((st.seat.guests||[]).map(g=>[g.id,g]));
 const sugPer=6,sugRows=Math.max(1,Math.ceil(Math.max(f.total,1)*1.1/sugPer));
 const form=`<form class="nx-controls" id="sf"><label>Rows<input class="nx-search" style="margin:0;width:100px" id="sr" inputmode="numeric" value="${s?.rows||sugRows}"></label><label>Seats per row<input class="nx-search" style="margin:0;width:100px" id="sp" inputmode="numeric" value="${s?.perRow||sugPer}"></label><button class="btn btn--ghost" ${s?.published?'disabled title="Published layouts are locked"':''}>${s?'Re-draft seats':'Draft seats'}</button><span class="ui-fine" style="margin:0">${f.total} passes. Leave a few spare seats.</span></form>`;
 if(!s)return head('Before · Seating','Seating.')+form+'<div class="nx-empty">No seating yet. Enter the real rows and seats in the room, then draft.</div>';
 let rows='';for(let r=0;r<s.rows;r++){rows+=`<div class="nx-srow" style="grid-template-columns:44px repeat(${s.perRow},minmax(0,1fr))"><span>R${r+1}</span>`;for(let c=0;c<s.perRow;c++){const id=s.slots[r*s.perRow+c],g=guests.get(id),lbl='R'+(r+1)+'-'+String(c+1).padStart(2,'0');rows+=g?`<button class="nx-seat ${g.checkedIn?'in':''} ${st.sel===g.code?'sel':''}" data-seat-guest="${esc(g.code)}" aria-pressed="${st.sel===g.code}"><small>${lbl}</small><b title="${esc(g.name)}">${esc(short(g.name))}</b></button>`:`<button class="nx-seat empty" data-seat-empty="${r+1},${c+1}" ${st.sel?'':'tabindex="-1"'} aria-label="Empty seat ${lbl}"><small>${lbl}</small><b class="nx-muted">${st.sel?'Move here':'Open'}</b></button>`}rows+='</div>'}
 const m=s.metrics;
 return head('Before · Seating','Seating.',`<div class="nx-actions" style="margin:0">${s.published?'<span class="ui-tag ui-tag--ink">Published</span>':`<button class="btn" id="s-pub" ${s.dirty||s.waiting?'disabled':''}>Publish seats</button>`}${s.dirty?'<button class="btn btn--ghost" id="s-ref">Refresh draft</button>':''}<button class="btn btn--ghost" id="s-csv">Export for ushers</button></div>`)+
 (s.dirty?'<div class="nx-banner"><p>Bookings or preferences changed since this draft. Refresh it before publishing.</p></div>':'')+(s.waiting?`<div class="nx-banner red"><p>${s.waiting} pass${s.waiting>1?'es have':' has'} no seat. ${s.published?'Set out extra chairs, then add rows below.':'Add rows or seats, then re-draft.'}</p></div>`:'')+(s.published?(s.waiting?`<form class="nx-controls" id="sg"><label>Rows<input class="nx-search" style="margin:0;width:100px" id="sgr" inputmode="numeric" value="${s.rows+Math.ceil(s.waiting/s.perRow)}"></label><button class="btn">Add rows for walk-ins</button><span class="ui-fine" style="margin:0">Seated guests keep their seats. New rows go at the back, ${s.perRow} seats each.</span></form>`:''):form)+
 `<div class="nx-grid" style="grid-template-columns:minmax(0,1fr) 300px;align-items:start" id="seatgrid"><div class="nx-room" style="overflow-x:auto"><div class="nx-stage">Stage</div>${rows}</div>
 <div class="nx-grid" style="align-content:start">${st.sel?`<div class="nx-card nx-card--yellow"><p class="nx-label">Moving</p><h2 class="nx-h3" style="margin-top:8px">${esc([...guests.values()].find(g=>g.code===st.sel)?.name||'')}</h2><p>Tap an open seat to move them.</p><div class="nx-actions"><button class="btn btn--sm btn--ink" id="s-cancel">Cancel</button></div></div>`:'<div class="nx-card"><p class="nx-label">Move someone</p><p>Tap a guest, then an open seat. Use it for access needs or friends.</p></div>'}
 <div class="nx-card"><h2 class="nx-h3">How it was placed</h2><ul class="nx-todo">${m?`<li class="ok"><i>✓</i><div><b>${m.anchors} of ${m.eligible}</b><small>have a shared interest nearby</small></div><span></span></li>`:''}<li class="${s.waiting?'':'ok'}"><i>${s.waiting?'!':'✓'}</i><div><b>${s.waiting} waiting</b><small>${s.waiting?'need a seat':'every pass has a seat'}</small></div><span></span></li><li class="ok"><i>✓</i><div><b>Blocks respected</b><small>checked on the server before every change</small></div><span></span></li></ul><p class="ui-fine">${s.rows} rows × ${s.perRow} seats. ${s.published?'New passes get a safe open seat when one exists.':'Publish when it looks right.'}</p></div></div></div>
 <style>@media(max-width:900px){#seatgrid{grid-template-columns:1fr!important}}</style>`;
}
function bindSeats(){
 $('sg')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{const rows=Number($('sgr').value);await api('seat-plan',{rows,perRow:st.seat.seating.perRow});await load();show();toast('Rows added. Walk-ins have seats now.')})});
 $('sf')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{const rows=Number($('sr').value),perRow=Number($('sp').value);if(!Number.isInteger(rows)||!Number.isInteger(perRow))throw new ApiError('Use whole numbers.',400);await api('seat-plan',{rows,perRow});await load();show();toast('Draft ready. Check it, then publish.')})});
 $('s-pub')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!confirm('Publish seats? Guests see their seat right away.'))return;try{await api('seat-publish',{expectedRevision:st.seat.seating.revision});await load();show();toast('Seats published.')}catch(x){if(x.status===409){await load();show();toast('Seating changed. Review the new draft, then publish.',true);return}throw x}}));
 $('s-ref')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('seat-refresh',{});await load();show();toast('Draft refreshed.')}));
 $('s-cancel')?.addEventListener('click',()=>{st.sel=null;show(true)});
 document.querySelectorAll('[data-seat-guest]').forEach(b=>b.addEventListener('click',()=>{st.sel=st.sel===b.dataset.seatGuest?null:b.dataset.seatGuest;show(true)}));
 document.querySelectorAll('[data-seat-empty]').forEach(b=>b.addEventListener('click',()=>{if(!st.sel)return;const [row,seat]=b.dataset.seatEmpty.split(',').map(Number);busy(b,async()=>{await api('seat-move',{code:st.sel,row,seat});st.sel=null;await load();show(true);toast('Moved.')})}));
 $('s-csv')?.addEventListener('click',()=>{const s=st.seat.seating,g=new Map(st.seat.guests.map(x=>[x.id,x]));const lines=['Seat,Name,Code,Checked in'];s.slots.forEach((id,i)=>{if(!id)return;const x=g.get(id);lines.push(['R'+(Math.floor(i/s.perRow)+1)+'-'+String(i%s.perRow+1).padStart(2,'0'),'"'+x.name.replace(/"/g,'""')+'"',x.code,x.checkedIn?'yes':'no'].join(','))});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));a.download='offscript-'+st.event+'-seats.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)});
}

// ---------- Bookings ----------
const remember=a=>{st.lastAmounts=[a,...st.lastAmounts.filter(x=>x!==a)].slice(0,3);try{localStorage.setItem('offscript-amounts',JSON.stringify(st.lastAmounts))}catch{}};
const link=p=>location.origin+'/pass/?event='+st.event+'#code='+p.code+'&claim='+p.claim;
const message=p=>`Hi ${p.name.split(' ')[0]}, your OffScript pass for ${st.w.event.title} ${st.w.event.edition} is ready. Open it here (keep it private): ${link(p)}${p.key?'\n\nBackup private code: '+p.key:''}`;
function bookings(){
 const t=(st.rec?.tickets||[]),q=st.q.trim().toLowerCase(),fl=st.filter;
 const counts={all:t.filter(x=>!x.revoked).length,in:t.filter(x=>!x.revoked&&x.checkedIn).length,wait:t.filter(x=>!x.revoked&&!x.checkedIn).length,off:t.filter(x=>x.revoked).length};
 const list=t.filter(x=>(fl==='all'?!x.revoked:fl==='in'?!x.revoked&&x.checkedIn:fl==='wait'?!x.revoked&&!x.checkedIn:x.revoked)&&(!q||x.name.toLowerCase().includes(q)||x.code.toLowerCase().includes(q)||(x.phone||'').includes(q)||(x.reference||'').toLowerCase().includes(q)));
 const amounts=[0,...st.lastAmounts.filter(a=>a>0)].slice(0,4);
 const issued=st.issued&&Date.now()-st.issued.at<15*60000?`<div class="nx-card nx-card--yellow" id="issued"><p class="nx-label">Pass ready</p>${st.issued.passes.map(p=>`<div class="nx-row" style="flex-wrap:wrap;margin-top:10px"><div><h2 class="nx-h3">${esc(p.name)}</h2><p style="margin:4px 0 0">Code ${esc(p.code)}</p></div><div class="nx-actions" style="margin:0"><a class="btn btn--sm btn--ink" target="_blank" rel="noopener" href="${esc(waLink(p.phone,message(p)))}">Send on WhatsApp</a><button class="btn btn--sm btn--ghost" data-copy="${esc(p.id)}">Copy message</button></div></div>`).join('')}<p class="ui-fine" style="color:var(--ink)">Send it only to them. The link opens their pass.</p></div>`:'';
 return head('Before · Bookings','Bookings.')+`<div class="nx-grid nx-g-2" style="grid-template-columns:minmax(0,560px) minmax(0,1fr);align-items:start" id="bkgrid">
 <form class="nx-card nx-form" id="issue" novalidate><h2 class="nx-h3">New pass</h2>
  <div id="gl"><div class="nx-2" data-guest><label class="ui-field">Guest name<input name="n" required autocomplete="off"></label><label class="ui-field">WhatsApp number<input name="p" inputmode="tel" required autocomplete="off" placeholder="024 000 0000"></label></div></div>
  <button type="button" class="nx-link" id="addg" style="justify-self:start">+ Another guest on this payment</button>
  <div><p class="nx-label" style="margin:0 0 8px">Amount (GH₵, total)</p><div class="nx-seg" style="display:inline-flex;flex-wrap:wrap">${amounts.map(a=>`<button type="button" data-amt="${a}" aria-pressed="false">${a?a:'Free'}</button>`).join('')}</div><input id="amt" class="nx-search" style="margin:8px 0 0;max-width:200px" inputmode="numeric" placeholder="Other amount" aria-label="Amount in cedis"></div>
  <label class="ui-field">MoMo or payment reference<input id="ref" required autocomplete="off" placeholder="e.g. MOMO 0123456789"></label>
  <label class="ui-check"><input type="checkbox" id="ver"> I checked this payment in the MoMo or bank record.</label>
  <p class="nx-err" id="ierr" role="alert"></p><button class="btn">Issue pass</button></form>
 <div>${issued}<div class="nx-filters" role="group" aria-label="Filter guests">${[['all','All'],['in','In'],['wait','Not in'],['off','Revoked']].map(([k,l])=>`<button type="button" data-f="${k}" aria-pressed="${fl===k}">${l} · ${counts[k]}</button>`).join('')}</div>
 <input class="nx-search" id="bq" placeholder="Search name, code, phone or reference" aria-label="Search guests" value="${esc(st.q)}">
 <ul class="nx-list" id="blist">${list.length?list.slice().reverse().slice(0,200).map(x=>`<li><span class="nx-av c${x.type==='paid'?1:3}" aria-hidden="true">${esc(x.name[0])}</span><div style="min-width:0"><b>${esc(x.name)}</b><small>${esc(x.code)} · ${esc(x.reference||'')} · ${x.type==='paid'?'Paid':'Free'}</small></div><span class="nx-pill ${x.revoked?'off':x.checkedIn?'in':''}">${x.revoked?'Revoked':x.checkedIn?'In':'Not in'}</span></li>`).join(''):'<li><span></span><div><b>No guests match.</b></div><span></span></li>'}</ul>
 <p class="ui-fine">To revoke, replace or recover a pass, use <a href="/pass/team/classic/?event=${esc(st.event)}">More tools</a>.</p></div></div>
 <style>@media(max-width:1100px){#bkgrid{grid-template-columns:1fr!important}}</style>`;
}
function bindBookings(){
 document.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>{st.filter=b.dataset.f;show(true)}));
 $('bq').addEventListener('input',e=>{st.q=e.target.value;const pos=e.target.selectionStart;show(true);$('bq').focus();$('bq').setSelectionRange(pos,pos)});
 $('addg').addEventListener('click',()=>{const n=document.querySelectorAll('[data-guest]').length;if(n>=12)return toast('Up to 12 guests per payment.',true);$('gl').insertAdjacentHTML('beforeend',`<div class="nx-2" data-guest style="margin-top:12px"><label class="ui-field">Guest ${n+1} name<input name="n" autocomplete="off"></label><label class="ui-field">WhatsApp number<input name="p" inputmode="tel" autocomplete="off"></label></div>`)});
 document.querySelectorAll('[data-amt]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-amt]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('amt').value=b.dataset.amt}));
 document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{const p=st.issued.passes.find(x=>x.id===b.dataset.copy);try{await navigator.clipboard.writeText(message(p));toast('Copied. Paste it in a private chat with them.')}catch{toast('Copy failed. Use Send on WhatsApp.',true)}}));
 $('issue').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{
  const guests=[...document.querySelectorAll('[data-guest]')].map(r=>({name:r.querySelector('[name=n]').value.trim(),phone:normalizePhone(r.querySelector('[name=p]').value)})).filter(g=>g.name||g.phone);
  if(!guests.length)throw new ApiError('Add the guest name and WhatsApp number.',400);
  const bad=guests.find(g=>!g.name||!/^\+?[0-9]{9,15}$/.test(g.phone));if(bad)throw new ApiError('Check the name and number for '+(bad.name||'each guest')+'.',400);
  const amount=Number($('amt').value);if($('amt').value===''||!Number.isSafeInteger(amount)||amount<0)throw new ApiError('Choose the amount paid (Free for a complimentary pass).',400);
  if(!$('ref').value.trim())throw new ApiError('Enter the MoMo or payment reference.',400);if(!$('ver').checked)throw new ApiError('Tick that you checked the payment.',400);
  const d=await api('issue',{reference:$('ref').value.trim(),amount,verified:true,guests});remember(amount);st.issued={passes:d.passes,at:Date.now()};st.q='';await load();show();$('issued')?.scrollIntoView({block:'center'});toast(d.passes.length>1?d.passes.length+' passes ready.':'Pass ready. Send it on WhatsApp.');
 }catch(x){$('ierr').textContent=x.message}})});
}

// ---------- Questions and phones down ----------
function live(){
 const h=st.h;if(!h)return head('Room · Live','Live.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 const polls=h.polls||[],a=h.activity,open=st.w.event.phase==='open';
 return head('Room · Live','Questions and phones.')+(!open?'<div class="nx-banner red"><p>Live tools open at doors.</p></div>':'')+
 `<div class="nx-grid nx-g-2" style="align-items:start"><div><form class="nx-card nx-form" id="pf"><h2 class="nx-h3">Ask the room</h2>
  <label class="ui-field">Question<input id="pq" maxlength="160" required placeholder="Which pitch should get the last slot?"></label>
  <label class="ui-field">Choices, one per line (2 to 6)<textarea id="po" rows="4" placeholder="Choice one&#10;Choice two"></textarea></label>
  <div class="nx-row" style="flex-wrap:wrap"><label class="ui-field" style="min-width:160px">Open for<select id="pd"><option value="120">2 minutes</option><option value="300" selected>5 minutes</option><option value="600">10 minutes</option><option value="1800">30 minutes</option></select></label><button class="btn" ${open?'':'disabled'}>Post question</button></div><p class="nx-err" id="perr" role="alert"></p></form>
  ${polls.length?polls.slice().reverse().map(p=>{const tot=p.counts.reduce((x,y)=>x+y,0);return `<div class="nx-card ${p.closed?'':'nx-card--yellow'}"><div class="nx-row"><p class="nx-label">${p.closed?'Closed':'Open · <span data-until="'+p.closesAt+'">'+mmss(p.closesAt-now())+'</span>'}</p>${p.closed?'':`<button class="btn btn--sm btn--ink" data-close-poll="${esc(p.id)}">Close</button>`}</div><h2 class="nx-h3" style="margin-top:8px">${esc(p.question)}</h2><ul class="nx-feed">${p.options.map((o,i)=>`<li><span>${esc(o)}</span><b class="nx-num">${p.counts[i]}${tot?' · '+Math.round(p.counts[i]/tot*100)+'%':''}</b></li>`).join('')}</ul><p class="ui-fine">${tot} vote${tot===1?'':'s'}. Votes are anonymous.</p></div>`}).join(''):''}</div>
 <div><div class="nx-card nx-card--ink"><p class="nx-label" style="color:var(--yellow)">Phones down</p>${a&&!a.oagoGroups?`<p class="big nx-num" style="font:400 3.2rem/1 var(--display);margin:8px 0" data-until="${a.endsAt}">${mmss(a.endsAt-now())}</p><button class="btn" id="ph-off">End phones down</button>`:`<h2 class="nx-h3" style="margin:8px 0;color:var(--paper)">Everyone face down.</h2><p>Checked-in guests see a dark screen with a timer.</p><div class="nx-row" style="flex-wrap:wrap;margin-top:12px"><select id="ph-s" class="nx-search" style="margin:0;max-width:170px" aria-label="Length"><option value="120">2 minutes</option><option value="180" selected>3 minutes</option><option value="300">5 minutes</option><option value="600">10 minutes</option></select><button class="btn" id="ph-on" ${open&&!a?'':'disabled'}>Start</button></div>`}</div>
 <div class="nx-card nx-card--blue"><p class="nx-label">Bonus chats · OAGO</p>${a?.oagoGroups?`<h2 class="nx-h3" style="margin-top:8px">On now · <span data-until="${a.endsAt}">${mmss(a.endsAt-now())}</span></h2><p>${a.oagoGroups.length} small groups of guests who opted in.</p><button class="btn btn--ghost" id="ph-off">End bonus chats</button>`:`<h2 class="nx-h3" style="margin-top:8px">3-minute mixers.</h2><p>Only guests who opted in. Not during a round.</p><div class="nx-actions"><button class="btn btn--ghost" id="play" ${open&&!a&&!(h.round&&h.roundEndsAt>now()&&!h.paused)?'':'disabled'}>Preview groups</button></div><div id="playres"></div>`}</div></div></div>`;
}
function bindLive(){
 $('pf')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{const options=$('po').value.split('\n').map(x=>x.trim()).filter(Boolean);if(options.length<2||options.length>6)throw new ApiError('Add 2 to 6 choices, one per line.',400);await api('poll-add',{question:$('pq').value.trim(),options,duration:Number($('pd').value)});await load();show();toast('Question is live on every guest phone.')}catch(x){$('perr').textContent=x.message}})});
 document.querySelectorAll('[data-close-poll]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{await api('poll-close',{pollId:b.dataset.closePoll});await load();show();toast('Question closed.')})));
 $('ph-on')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('activity',{kind:'conversation',seconds:Number($('ph-s').value)});await load();show();toast('Phones down is on.')}));
 $('ph-off')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('activity',{kind:'off'});await load();show();toast('Ended.')}));
 $('play')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{const r=await api('play-preview');if(!r.ok){$('playres').innerHTML=`<p class="nx-err">${esc(r.reason||r.error||'Not enough opted-in guests right now.')}</p>`;return}$('playres').innerHTML=`<p style="margin:12px 0 0">${(r.groups||[]).length} groups ready.</p><div class="nx-actions"><button class="btn" id="play-go">Start bonus chats (3 min)</button></div>`;$('play-go').addEventListener('click',ev=>busy(ev.currentTarget,async()=>{try{await api('activity',{kind:'conversation',useOago:true,expectedRevision:r.revision});await load();show();toast('Bonus chats started.')}catch(x){if(x.status===409){toast('The room changed. Preview again.',true);return}throw x}}))}));
}

// ---------- More ----------
function more(){
 const items=[['seats','Seating','Rows, seats, moves and the usher list','host'],['live','Questions and phones','Live questions, phones down and bonus chats','host']].filter(x=>can(x[3]));
 return head('After · More','More tools.')+`<ul class="nx-list">${items.map(([v,t,s])=>`<li><span class="nx-av c1" aria-hidden="true">${t[0]}</span><div><b>${t}</b><small>${s}</small></div><button class="btn btn--sm" data-view="${v}">Open</button></li>`).join('')}
 <li><span class="nx-av c4" aria-hidden="true">C</span><div><b>Classic tools</b><small>Edit event, money and receipts, team access, revoke or recover passes, rehearsal, close the event</small></div><a class="btn btn--sm btn--ghost" href="/pass/team/classic/?event=${esc(st.event)}">Open</a></li>
 <li><span class="nx-av c2" aria-hidden="true">×</span><div><b>Sign out</b><small>${esc(st.signed?.name||'Local test key')}</small></div><button class="btn btn--sm btn--ghost" id="so">Sign out</button></li></ul>
 <p class="ui-fine">Keys on a laptop: 1 Run · 2 Door · 3 Groups · 4 Seats · 5 Bookings · 6 Live · / find a code at the door.</p>${sticker(15,120,'position:relative;display:block;margin:30px 0 0;transform:rotate(-6deg)')}`;
}
function bindMore(){$('so')?.addEventListener('click',signOut)}

boot().catch(e=>signIn(e.message));
