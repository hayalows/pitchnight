// OffScript Pass team console ("Run the night"). Uses the existing /api/pass staff endpoints only.
import {$,esc,cleanSlug,local,first,syncClock,now,mmss,fmtShortDate,fmtTime,call,ApiError,toast,busy,overlay,logo,sticker,icon,normalizePhone,waLink,qrSVG} from './nx-common.mjs';

const app=$('app'),tabs=$('tabs');
tabs.addEventListener('click',e=>{const a=e.target.closest('[data-view]');if(a){e.preventDefault();go(a.dataset.view)}});
const st={railClosed:new Set(),seatOptions:null,dragging:false,walkPass:null,signed:null,key:'',event:null,view:'run',w:null,h:null,rec:null,seat:null,timer:null,poller:null,issued:null,scan:{stream:null,loop:null,busy:false,pending:null,last:'',manualCode:''},sel:null,filter:'all',q:'',lastAmounts:[]};
try{st.lastAmounts=JSON.parse(localStorage.getItem('offscript-amounts')||'[]').filter(Number.isFinite).slice(0,3)}catch{}
const VIEWS=[['event','Event settings','i-cal','admin'],['team','Team access','i-people','owner'],['report','Night report','i-chart','admin'],['money','Money','i-cedi','admin'],['run','Run the night','i-home',null],['bookings','Bookings','i-plus','issuer'],['seats','Seating','i-seat','host'],['door','Check-in','i-scan','scanner'],['groups','Groups','i-groups','host'],['live','Live room','i-q','host'],['more','More tools','i-dots',null]];
const can=x=>{if(x==='owner')return !!st.signed?.owner;const p=st.w?.permissions||[];return !x||p.includes('admin')||p.includes(x)};
const FX=()=>st.w?.event?.features||{groups:true,seating:true,questions:true,phones:true,bonus:true,label:'Round',prompts:[]};
const L=()=>FX().label||'Round';
const on=v=>v==='groups'?FX().groups:v==='seats'?FX().seating:v==='live'?true:true;

// ---------- API ----------
async function api(action,body,retry=true){
 const account=st.signed,event=st.event,headers={};if(account)headers['X-OffScript-Staff']='1';else if(local&&st.key)headers.Authorization='Bearer '+st.key;else throw new ApiError('Sign in first.',401);
 try{return (await call('/api/pass/'+event+'/'+action,body,{headers})).data}
 catch(e){
  if(e.status===428&&retry&&account&&st.signed===account&&st.event===event){if(await stepUp()&&st.signed===account&&st.event===event)return api(action,body,false);throw new ApiError('Confirmation cancelled.',428)}
  if((e.status===401||e.status===403)&&account&&st.signed===account){const s=await auth('status').catch(()=>null);if(s&&!s.account&&st.signed===account){st.signed=null;signIn('Your session ended. Sign in again.');}}
  throw e;
 }
}
const auth=async(action,body,retry=true)=>{try{return (await call('/api/pass/staff-auth/'+action,body)).data}catch(e){if(e.status===428&&retry&&action!=='staff-stepup'){if(await stepUp())return auth(action,body,false);throw new ApiError('Confirmation cancelled.',428)}throw e}};
function stepUp(){return new Promise(res=>{const o=overlay(`<form class="in" id="su"><h2 class="nx-h2">Confirm it is you.</h2><p>This action needs your staff password again.</p><label class="ui-field" style="width:100%">Password<input type="password" id="su-pw" autocomplete="current-password" autofocus></label><p class="nx-err" id="su-err" role="alert"></p><div class="nx-actions" style="width:100%"><button type="button" class="btn btn--ghost" data-close>Cancel</button><button class="btn">Confirm</button></div></form>`,'',()=>res(false));
 $('su').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{await auth('staff-stepup',{password:$('su-pw').value});res(true);o.close()}catch(x){$('su-err').textContent=x.message}})})})}

// ---------- Boot and sign-in ----------
async function boot(){
 const u=new URL(location.href);st.event=cleanSlug(u.searchParams.get('event')||'');const v=u.searchParams.get('view');if(VIEWS.some(x=>x[0]===v))st.view=v;
 app.innerHTML=`<main id="main" tabindex="-1"><div class="nx-wait" role="status"><div class="nx-spin" aria-hidden="true"></div><span class="nx-label">Opening the team console</span></div></main>`;
 const s=await auth('status').catch(()=>({}));
 if(s.account){
  st.signed=s.account;
  if(inviteToken())return signedInInvitation();
  if(st.event)return open();return pick()
 }
 signIn('',s.setup);
}
const inviteToken=()=>{const token=new URLSearchParams(location.hash.slice(1)).get('invite');return token&&/^[a-f0-9]{64}$/.test(token)?token:null};
function signedInInvitation(){
 clearWorkspace();tabs.innerHTML='';
 app.innerHTML=`<main id="main" tabindex="-1" class="nx-signin"><h1 class="nx-h1">You’re already signed in.</h1><div class="nx-card nx-form"><p>You’re signed in as <b>${esc(st.signed.name)}</b>. If this invite is for a different account, open the invitation in a private browser window.</p><button class="btn" id="invite-back">Back to your events</button></div></main>`;
 $('invite-back').addEventListener('click',()=>pick());$('invite-back').focus();
}
function signIn(msg='',setup=false){
 clearWorkspace();tabs.innerHTML='';
 app.innerHTML=`<main id="main" tabindex="-1" class="nx-signin"><div style="display:flex;justify-content:center;margin-bottom:18px">${logo.replace('nx-logo','nx-logo" style="width:92px;height:84px')}</div>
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
 const invite=inviteToken();if(invite)return acceptInvite(invite);
 $('login').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{const d=await auth('login',{username:$('lu').value.trim(),password:$('lp').value});st.signed=d.account;st.event?await open():await pick()}catch(x){$('lerr').textContent=x.message;$('lp').value='';$('lp').focus()}})});
 $('keyform')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{st.key=$('lk').value.trim();st.event=cleanSlug($('le').value.trim());if(!st.event)throw new ApiError('Enter the event code.',400);await open()})});
 $('lu')?.focus();
}
async function pick(notice=''){
 clearWorkspace();tabs.innerHTML='';
 const epoch=st.loadEpoch;
 app.innerHTML='<main id="main" tabindex="-1" class="nx-signin"><p role="status">Opening the event list…</p></main>';
 history.replaceState(null,'',location.pathname);
 const d=await auth('events').catch(e=>({events:[],error:e.message}));
 if(st.loadEpoch!==epoch)return;
 if(Number.isFinite(d.serverTime))syncClock(d.serverTime);
 const today=new Date(now()).toISOString().slice(0,10),days=x=>x?Math.round((Date.parse(x+'T12:00:00Z')-Date.parse(today+'T12:00:00Z'))/864e5):null;
 const status=e=>{
  const n=days(e.eventDate);
  if(e.phase==='completed'||e.completedAt&&e.completedAt!=='null')return ['done','Finished',3];
  if(e.pilotMode||e.pilot===true||e.pilot==='true'||e.pilot===1)return ['pilot','Pilot',2];
  if(e.phase==='rehearsal')return ['pilot','Rehearsal',2];
  if(n===null||!Number.isFinite(n))return ['soon','Date not set',4];
  if(e.phase==='open')return ['open','Doors open',0];
  if(n===0)return ['soon',e.phase==='upcoming'?'Before doors':'Tonight',1];
  if(n<0)return ['done',-n+' day'+(n===-1?'':'s')+' ago',3];
  return ['soon',n===1?'Tomorrow':'In '+n+' days',1];
 };
 const list=d.events.map(e=>({e,badge:status(e),when:e.opensAt??(Date.parse(e.eventDate+'T00:00:00Z')||e.endsAt||0)}))
  .sort((a,b)=>a.badge[2]-b.badge[2]||([0,3].includes(a.badge[2])?b.when-a.when:a.when-b.when)||a.e.slug.localeCompare(b.e.slug));
 app.innerHTML=`<main id="main" tabindex="-1" class="nx-signin nx-picker"><p class="ui-kicker">Signed in as ${esc(st.signed?.name||'')}</p><h1 class="nx-h1" style="margin:12px 0 18px">Pick the <span class="blue">night.</span></h1>
 ${notice?`<p id="picker-notice" class="nx-banner" role="status" tabindex="-1">${esc(notice)}</p>`:''}
 ${list.length?`<ul class="nx-evlist">${list.map(({e,badge:[tone,label]})=>{return `<li><button class="nx-evcard${e.slug===st.event?' is-current':''}" data-ev="${esc(e.slug)}"><span class="nx-evnum" aria-hidden="true">${esc(String(e.edition||'?').slice(-3))}</span><span class="nx-evbody"><b>${esc(e.title)}</b><small>${esc(e.eventDate?fmtShortDate(e.eventDate):'No date')}${e.venue?' · '+esc(e.venue):''}</small></span><span class="nx-phase" data-tone="${tone}">${esc(label)}</span>${icon('i-arrow')}</button></li>`}).join('')}</ul>`:`<div class="nx-empty">${d.error?`<p role="alert">${esc(d.error)}</p><button type="button" class="btn btn--sm btn--ghost" id="retry-events">Try again</button>`:'No events yet.'}</div>`}
 <div class="nx-actions">${st.signed?.owner||st.signed?.permissions?.includes('admin')?'<button class="btn" id="new-ev">'+icon('i-plus')+'Create an event</button>':''}<button class="btn btn--ghost" id="out">Sign out</button></div></main>`;
 $('picker-notice')?.focus({preventScroll:true});
 $('retry-events')?.addEventListener('click',()=>pick(notice));
 $('new-ev')?.addEventListener('click',createEvent);
 app.querySelectorAll('[data-ev]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{st.event=b.dataset.ev;await open()})));
 $('out').addEventListener('click',signOut);
}
async function signOut(){clearWorkspace();try{await auth('logout',{})}catch{}st.signed=null;st.key='';st.event=null;history.replaceState(null,'',location.pathname);signIn()}
function clearWorkspace(){
 trail=null;travel++;
 stop();stopCamera();st.nowSaving=null;st.w=st.h=st.rec=st.seat=st.money=st.report=st.team=null;st.q='';st.doorQ='';st.filter='all';st.bookingPane='list';st.issueSubmitting=false;st.scan.result=null;st.scan.pending=null;st.scan.busy=false;st.scan.admitting=false;st.walkInOpen=false;st.walkInSubmitting=false;st.scan.last='';st.scan.manualCode='';st.scan.justIn=null;st.walkPass=null;st.lastInvite=null;st.seatOptions=null;st.dragging=false;st.seatDrag=null;st.seatMove=null;st.seatReceipt=null;clearTimeout(st.scan.clear);st.loadEpoch=(st.loadEpoch||0)+1;
 st.lineFor=null;st.evDraft=null;st.lineDraft=null;st.sel=null;st.issued=null;st.size=st.rounds=st.minutes=st.mode=st.engine=null;st.groupDirty=false;
}
async function open(){
 clearWorkspace();
 const epoch=st.loadEpoch;
 try{
  const w=await api('workspace');
  if(st.loadEpoch!==epoch)return;
  st.w=w;syncClock(w.director?.facts?.asOf);
  if(!on(st.view)||!can(VIEWS.find(v=>v[0]===st.view)?.[3]))st.view='run';
  await load();if(st.loadEpoch===epoch){beginTrail();start();show()}
 }catch(error){
  if(st.loadEpoch!==epoch)return;
  if(st.signed&&[403,404].includes(error.status)&&!st.w){st.event=null;st.view='run';return pick('That event is not available. Choose an event from your list.')}
  if(st.signed&&(error.status===0||!error.status||error.status>=500)){workspaceRetry();return}
  throw error;
 }
}
function workspaceRetry(){
 const label=VIEWS.find(v=>v[0]===st.view)?.[1]||'Team console';
 tabs.innerHTML='';
 app.innerHTML=`<main id="main" tabindex="-1" class="nx-signin"><p class="ui-kicker">Still signed in</p><h1 class="nx-h1">Couldn’t load ${esc(label)}.</h1><div class="nx-card nx-form"><p role="alert">Check your connection and try again. Nothing was changed.</p><div class="nx-actions"><button type="button" class="btn" id="retry-workspace">Try again</button><button type="button" class="btn btn--ghost" id="retry-picker">Back to your events</button></div></div></main>`;
 $('retry-workspace').addEventListener('click',e=>busy(e.currentTarget,open));
 $('retry-picker').addEventListener('click',()=>pick());
 $('main').focus({preventScroll:true});
}

// ---------- Data loops ----------
async function load(){
 const event=st.event,v=st.view,epoch=st.loadEpoch||0;
 const valid=()=>st.event===event&&st.view===v&&(st.loadEpoch||0)===epoch;
 const jobs=[api('workspace').then(w=>{if(valid())st.w=w})];
 if(can('host'))jobs.push(api('host').then(h=>{if(valid()){st.h=h;syncClock(h.serverTime)}}));
 if(can('issuer')&&['run','bookings','door','groups','seats'].includes(v))jobs.push(api('records').then(r=>{if(valid()){st.rec=r;discardRetiredShares(r.tickets)}}));
 else if(can('scanner')&&['run','door'].includes(v))jobs.push(api('door-roster').then(r=>{if(valid())st.rec=r}));
 const hostRoster=!can('issuer')&&can('host')&&['door','seats','groups'].includes(v)&&!(can('scanner')&&v==='door');
 if(can('host')&&(v==='seats'||hostRoster))jobs.push(api('seating').then(s=>{
  if(!valid()||s.seating&&st.seat?.seating&&s.seating.revision<st.seat.seating.revision)return;
  st.seat=s;if(hostRoster)st.rec={tickets:s.guests.map(g=>({...g,revoked:false}))};
 }));
 if(can('admin')&&v==='money')jobs.push(api('signal').then(x=>{if(valid())st.money=x}));
 if(can('admin')&&v==='report')jobs.push(api('report').then(x=>{if(valid())st.report=x}));
 if(st.signed?.owner&&v==='team')jobs.push(auth('team').then(x=>{if(valid())st.team=x}));
 await Promise.all(jobs);
}
function start(){stop();st.poller=setInterval(()=>{if(document.hidden||busyUI())return;load().then(()=>{if(!busyUI())show(true)}).catch(()=>{})},7000);st.timer=setInterval(tick,1000)}
function stop(){clearInterval(st.poller);clearInterval(st.timer)}
const busyUI=()=>st.dragging||!!st.seatMove||!!st.sel||!!document.querySelector('.nx-over,[aria-busy=true],form[data-dirty=true]:not([hidden]),#play-go,#inv-copy')||(document.activeElement&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName))||st.scan.pending;
function tick(){document.querySelectorAll('[data-until]').forEach(n=>{const left=Number(n.dataset.until)-now();n.textContent=mmss(left);if(left<=0&&n.dataset.done!=='1'){n.dataset.done='1';setTimeout(()=>{if(st.w&&!busyUI())load().then(()=>{if(!busyUI())show(true)}).catch(()=>{})},1200)}})}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.w&&!busyUI())load().then(()=>{if(!busyUI())show(true)}).catch(()=>{})});
document.addEventListener('keydown',e=>{if(!st.w||e.target.closest?.('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('.nx-over'))return;const map={'1':'run','2':'door','3':'groups','4':'seats','5':'bookings','6':'live'};if(map[e.key]&&can(VIEWS.find(v=>v[0]===map[e.key])[3])){e.preventDefault();go(map[e.key])}if(e.key==='/'&&st.view==='door'){e.preventDefault();$('code')?.focus()}});

// ---------- Shell ----------
const F=()=>st.w.director.facts;
const nameOf=id=>{const t=st.rec?.tickets?.find(x=>x.id===id);if(t)return t.name;const g=st.h?.guests?.find(x=>x.id===id);return g?first(g.alias):'Guest'};
const numOf=id=>{const g=st.h?.guests?.find(x=>x.id===id);return g?String(g.alias).split('/')[0].replace('Guest','').trim():''};
function discardEventEdits(){
 if($('evf')?.getAttribute('aria-busy')==='true'||$('evf')?.querySelector('[aria-busy=true]'))return false;
 if($('evf')?.dataset.dirty==='true'&&!confirm('Discard your unsaved event changes?'))return false;
 st.evDraft=null;st.lineDraft=null;st.lineFor=null;return true;
}
function canLeaveView(){
 if(st.issueSubmitting){toast('Finishing this pass…');return false}if(st.scan.admitting||st.walkInSubmitting)return false;
 if(st.view==='event')return discardEventEdits();
 const drafts={bookings:['#issue','booking'],live:['#an, #pf','live room'],money:['#mx','money'],team:['#inv','invite']};
 const draft=drafts[st.view];
 if(draft&&[...app.querySelectorAll(draft[0])].some(f=>f.querySelector('[aria-busy=true]')))return false;
 return !draft||![...app.querySelectorAll(draft[0])].some(f=>f.dataset.dirty==='true')||confirm('Discard your unsaved '+draft[1]+' details?');
}
// A history entry holds only a view and a position in this open event. Neither
// account details nor forms are serialized, and switching events ends the trail.
let trail=null,travel=0;
const routeURL=v=>location.pathname+'?event='+st.event+(v==='run'?'':'&view='+v);
function beginTrail(){
 trail=st.signed?{scope:crypto.getRandomValues(new Uint32Array(4)).join('-'),at:0,view:st.view}:null;
 if(trail)history.scrollRestoration='manual';
 history.replaceState(trail,'',routeURL(st.view));
}
function recordView(v,traversed){
 if(!trail||traversed||history.state?.scope!==trail.scope||history.state.at!==trail.at){
  if(traversed)trail=traversed;
  else beginTrail();
  return;
 }
 if(trail.view===v)return;
 trail={scope:trail.scope,at:trail.at+1,view:v};
 history.pushState(trail,'',routeURL(v));
}
document.querySelector('.skip[href="#main"]')?.addEventListener('click',e=>{
 if($('main')){e.preventDefault();$('main').focus()}
});
window.addEventListener('beforeunload',e=>{
 if(st.w&&(st.issueSubmitting||st.walkInSubmitting||st.scan.admitting||st.seatMove||document.querySelector('form[data-dirty=true]'))){
  e.preventDefault();e.returnValue=true;
 }
});
window.addEventListener('popstate',async({state:to})=>{
 const request=++travel,from=trail;
 if(!from){
  // Picker, sign-out, or a new sign-in: never replay a former workspace.
  if(to?.scope)history.replaceState(null,'',location.pathname);
  return;
 }
 if(!to||to.scope!==from.scope||!Number.isSafeInteger(to.at)||to.at<0||!VIEWS.some(x=>x[0]===to.view)||location.pathname+location.search!==routeURL(to.view)){
  beginTrail();return;
 }
 if(to.at===from.at)return; // Returning after a cancelled traversal: preserve the form DOM.
 const restore=()=>history.go(from.at-to.at);
 if(document.querySelector('.nx-over')||st.dragging||st.seatMove){restore();return}
 const current=()=>request===travel&&trail===from&&history.state?.scope===from.scope&&history.state.at===to.at;
 // Check the cookie's current principal, permissions and event flags before
 // displaying cached data. A slow response cannot override a newer navigation.
 const permissions=x=>[...(x.permissions||[])].sort().join(',');
 try{
  const [{account},response]=await Promise.all([auth('status'),call('/api/pass/'+st.event+'/workspace',undefined,{headers:{'X-OffScript-Staff':'1'}}).catch(error=>({error}))]);
  if(!current())return;
  const w=response.data;
  if(!account||account.id!==st.signed.id||account.owner!==st.signed.owner||permissions(account)!==permissions(st.signed)||w&&permissions(w)!==permissions(account)){
   st.event=null;st.view='run';st.signed=account||null;
   history.replaceState(null,'',location.pathname);
   return account?pick('Your access changed. Choose an event again.'):signIn('Your session ended. Sign in again.');
  }
  if(response.error)throw response.error;
  st.w=w;
 }catch(e){
  if(!current())return;
  if([401,403,404].includes(e.status)){
   st.event=null;st.view='run';history.replaceState(null,'',location.pathname);
   if(e.status===401){st.signed=null;return signIn('Your session ended. Sign in again.')}
   return pick('That event is not available. Choose an event from your list.');
  }
  restore();toast('Couldn’t check access. Try again when connected.',true);return;
 }
 if(document.querySelector('.nx-over')||st.dragging||st.seatMove||!go(to.view,false,to))restore();
});
function go(v,force=false,traversed=null){const spec=VIEWS.find(x=>x[0]===v);if(!st.w||!spec||!can(spec[3])||!on(v)||v===st.view&&!force||!canLeaveView())return;st.loadEpoch=(st.loadEpoch||0)+1;if(st.view==='door'&&v!=='door'){stopCamera();st.scan.busy=false;st.scan.pending=null;st.scan.manualCode='';}if(st.view==='run'&&v!=='run')st.nowSaving=null;st.view=v;const section=[['event','team'],['bookings','seats'],['door'],['groups','live'],['report','money','more']].findIndex(a=>a.includes(v));if(section>=0)st.railClosed.delete(section);st.sel=null;st.seatOptions=null;st.seatDrag=null;st.seatMove=null;st.seatReceipt=null;st.dragging=false;recordView(v,traversed);show();window.scrollTo(0,0);$('main')?.focus({preventScroll:true});load().then(()=>{if(!busyUI())show(true)}).catch(e=>toast(e.message,true));return true}
const liveNow=()=>{const h=st.h;return !!(h?.round&&h.roundEndsAt>now()&&!h.paused)};
// Where the night is: 0 set up, 1 before, 2 doors, 3 room, 4 after. Drives the rail markers.
function phaseOf(){const e=st.w.event,f=F();if(e.phase==='completed')return 4;if(liveNow()||st.h?.activity||(f.round&&f.round>0))return 3;if(e.phase==='open')return 2;return f.total?1:0}
function bar(){
 const f=F(),e=st.w.event,pct=f.total?Math.round(f.checked/f.total*100):0,live=liveNow();
 const tone=e.pilot?'pilot':e.phase==='completed'?'done':live?'live':st.h?.activity?'live':e.phase==='open'?'open':'soon';
 const phase=e.pilot?'Pilot · '+(e.phase==='completed'?'Finished':'Testing'):e.phase==='completed'?'Finished':e.phase==='upcoming'?'Before doors':live?L()+' '+st.h.round+(st.h.plan?' of '+st.h.plan.schedule.length:'')+' live':st.h?.activity?(st.h.activity.oagoGroups?'Bonus chats':'Phones down'):e.phase==='open'?'Doors open':esc(e.phase);
 const who=st.signed?.name||'Local test';
 return `<header class="nx-bar">${logo}<button class="nx-switch" id="switch" aria-label="Switch event. Now open: ${esc(e.title)} ${esc(e.edition)}"><b>${esc(e.title)} ${esc(e.edition)}</b><small>${esc(fmtShortDate(e.eventDate))}${e.venue?' · '+esc(e.venue):''}</small></button>
 <span class="nx-phase" data-tone="${tone}">${phase}</span>
 <div class="nx-meter"><div class="nx-row"><span class="nx-label">Arrived</span><b class="nx-num">${f.checked}<span class="nx-muted" style="font-size:1rem">/${f.total}</span></b></div><div class="nx-bar-track" role="progressbar" aria-label="Guests arrived" aria-valuenow="${f.checked}" aria-valuemin="0" aria-valuemax="${f.total}"><span style="width:${pct}%"></span></div></div>
 <span class="nx-who"><i class="nx-who-av" aria-hidden="true">${esc(who[0]||'?')}</i><span>${esc(who)}<small>${esc(st.signed?.owner?'Owner':(st.w.roleName||st.w.role||''))}</small></span></span></header>`;
}
function rail(){
 const f=F(),cur=phaseOf(),badge={bookings:String(f.total),door:f.waiting?f.waiting+' left':'All in',groups:liveNow()?'Live':'',live:f.openPolls?f.openPolls+' open':'',seats:f.seatingStatus==='published'?(f.seatPending?f.seatPending+' unseated':'Done'):f.seatingStatus==='unset'?'':'Draft'};
 const group=[['Set up',['event','team']],['Before',['bookings','seats']],['Doors',['door']],['Room',['groups','live']],['After',['report','money']]];
 return `<nav class="nx-rail" aria-label="Run of show"><div class="nx-rail-overview"><a href="#" class="nx-rail-home" data-view="run" ${st.view==='run'?'aria-current="page"':''}><span>${icon('i-home')}Run the night</span></a></div><ol class="nx-rail-line">${group.map(([h,vs],i)=>{const items=vs.filter(v=>can(VIEWS.find(x=>x[0]===v)[3])&&on(v));if(!items.length)return '';const state=i<cur?'done':i===cur?'now':'later';return `<li class="nx-rail-phase" data-state="${state}"><h4 class="${state}"><button class="nx-rail-toggle" data-rail-group="${i}" aria-expanded="${!st.railClosed.has(i)}"><i aria-hidden="true">${i<cur?'<svg><use href="#i-check"/></svg>':i+1}</i>${h}${i===cur?'<b class="nx-rail-now">Now</b>':''}<span aria-hidden="true"></span></button></h4><div data-rail-items="${i}" ${st.railClosed.has(i)?'hidden':''}>${items.map(v=>{const [k,l,ic]=VIEWS.find(x=>x[0]===v);const b=badge[k];return `<a href="#" data-view="${k}" ${k===st.view?'aria-current="page"':''}><span>${icon(ic)}${l}</span>${b?`<em class="${b==='Live'?'live':b==='Done'||b==='All in'?'ok':''}">${esc(b)}</em>`:''}</a>`}).join('')}</div></li>`}).join('')}</ol><a href="#" class="nx-rail-home nx-account-link" data-view="more" ${st.view==='more'?'aria-current="page"':''}><span>${icon('i-lock')}Staff account</span></a></nav>`;
}
function mtabs(){
 const f=F(),list=[['run','Run','i-home'],['door','Door','i-scan','scanner'],['groups',L()+'s','i-groups','host'],['bookings','Book','i-plus','issuer'],['more','More','i-dots']].filter(x=>can(x[3])&&on(x[0]));
 const extra={door:f.waiting&&st.w.event.phase==='open'?`<i class="nx-tab-badge" aria-hidden="true">${f.waiting>99?'99+':f.waiting}</i><span class="nx-vh">, ${f.waiting} not arrived</span>`:'',groups:liveNow()?'<i class="nx-tab-live" aria-hidden="true"></i><span class="nx-vh">, live now</span>':''};
 tabs.style.gridTemplateColumns=`repeat(${list.length},1fr)`;
 tabs.innerHTML=list.map(([k,l,i])=>`<a href="#" data-view="${k}" ${k===st.view||(k==='more'&&['seats','live','more','event','team','report','money'].includes(st.view))?'aria-current="page"':''}>${icon(i)}<span>${l}</span>${extra[k]||''}</a>`).join('');
}
let headerObserver;
function measureHeader(){headerObserver?.disconnect();const bar=document.querySelector('.nx-bar');if(!bar)return;const update=()=>document.documentElement.style.setProperty('--nx-header-h',bar.getBoundingClientRect().height+'px');update();if(window.ResizeObserver){headerObserver=new ResizeObserver(update);headerObserver.observe(bar)}}
let groupPaintKey=null;
function show(soft=false){
 if(!st.w)return;
 const groupHTML=st.view==='groups'?groups():null, groupBar=groupHTML===null?null:bar(),groupRail=groupHTML===null?null:rail();
 const groupKey=groupHTML===null?null:groupBar+groupRail+groupHTML.replace(/(<span data-until="\d+">)[^<]*(<\/span>)/g,'$1$2');
 if(soft&&groupKey!==null&&$('main')?.dataset.route==='groups'&&groupKey===groupPaintKey)return;
 groupPaintKey=groupKey;
 if(soft&&st.view==='team'&&$('inv')&&st.team){const next=JSON.stringify(st.team);if(st.teamRendered===next)return;refreshTeamList();return}
 if(soft&&st.view==='door'&&(st.scan.stream||st.walkPass)){bump();updateDoorRoster();return}
 const liveDraft=soft&&st.view==='live'?['an','pf'].flatMap(id=>{const f=$(id);return f?.dataset.dirty==='true'?[[id,[...f.querySelectorAll('input[id],textarea[id],select[id]')].map(x=>[x.id,x.value])]]:[]}):[];
 const focused=soft?document.activeElement:null;
 const oldFocus=focused?.closest('.nx-rail [data-view],.nx-teamtabs [data-view]'), focusView=oldFocus?.dataset.view, focusRail=!!oldFocus?.closest('.nx-rail');
 const innerFocus=focused?.closest('#main')?(focused.id?'#'+CSS.escape(focused.id):focused.matches('[data-guest-open]')?'[data-guest-open='+JSON.stringify(focused.dataset.guestOpen)+']':focused.matches('[data-f]')?'[data-f='+JSON.stringify(focused.dataset.f)+']':focused.matches('[data-mk]')?'[data-mk='+JSON.stringify(focused.dataset.mk)+']':focused.matches('[data-step]')?'[data-step='+JSON.stringify(focused.dataset.step)+'][data-d='+JSON.stringify(focused.dataset.d)+']':focused.matches('[data-engine],[data-mode]')?'['+(focused.hasAttribute('data-engine')?'data-engine='+JSON.stringify(focused.dataset.engine):'data-mode='+JSON.stringify(focused.dataset.mode))+']':focused.matches('summary')&&focused.parentElement.classList.length?'details.'+CSS.escape(focused.parentElement.classList[0])+' > summary':focused.matches('.nx-account-help a[href]')?'.nx-account-help a':null):null;
 const expanded=soft?[...app.querySelectorAll('details[open]')].map(x=>x.className).filter(x=>['nx-lineup-all','nx-account-help'].includes(x)):[];const y=window.scrollY,x=window.scrollX,roomX=document.querySelector('.nx-room')?.scrollLeft||0,railY=document.querySelector('.nx-rail')?.scrollTop||0;
 const groupDetails=soft&&groupHTML!==null?['g-settings','g-reasons'].flatMap(id=>$(id)?[[id,$(id).open]]:[]):[];
 const groupRounds=soft&&groupHTML!==null?[...app.querySelectorAll('.nx-rounds .nx-round')]:[];
 const groupAnchor=y>0?groupRounds.find(round=>{const r=round.getBoundingClientRect();return r.bottom>0&&r.top<window.innerHeight}):null;
 const groupTop=groupAnchor?.getBoundingClientRect().top,groupIndex=groupRounds.indexOf(groupAnchor);
 const seatRows=soft&&st.view==='seats'?[...app.querySelectorAll('.nx-room .nx-srow')]:[];
 const seatAnchor=y>0?seatRows.find(row=>{const r=row.getBoundingClientRect();return r.bottom>0&&r.top<window.innerHeight}):null;
 const seatAnchorTop=seatAnchor?.getBoundingClientRect().top, seatAnchorIndex=seatRows.indexOf(seatAnchor);
 const draft=soft&&st.view==='bookings'&&$('issue')?{rows:[...document.querySelectorAll('[data-guest]')].map(r=>[r.querySelector('[name=n]').value,r.querySelector('[name=p]').value]),amt:$('amt').value,ref:$('ref').value,ver:$('ver').checked,dirty:$('issue').dataset.dirty}:null;
 const v={run,door,groups,seats,bookings,live,more,event:eventView,team:teamView,report:reportView,money:moneyView}[st.view]||run;
 app.innerHTML=(groupBar??bar())+`<div class="nx-shell">${groupRail??rail()}<main class="nx-main${soft?'':' nx-enter'}" id="main" tabindex="-1" data-route="${st.view}">${st.w.event.pilot?'<div class="nx-pilot-note" role="status">PILOT MODE · Test data only · Date gates relaxed</div>':''}${groupHTML??v()}</main></div>`;
 measureHeader();mtabs();
 if(st.view==='team')st.teamRendered=JSON.stringify(st.team);
 document.querySelectorAll('[data-rail-group]').forEach(b=>b.addEventListener('click',()=>{const i=Number(b.dataset.railGroup),closed=!st.railClosed.has(i);if(closed)st.railClosed.add(i);else st.railClosed.delete(i);b.setAttribute('aria-expanded',String(!closed));document.querySelector('[data-rail-items="'+i+'"]').hidden=closed}));
 app.querySelectorAll('[data-view]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();if(st.view==='run'&&a.hasAttribute('data-new-pass'))st.bookingPane='form';if(a.dataset.roster){st.filter=a.dataset.roster;st.q='';st.bookingPane='list'}go(a.dataset.view,!!a.dataset.roster)}));
 $('switch').addEventListener('click',()=>{if(!canLeaveView())return;st.signed?pick():signIn()});
 ({door:bindDoor,groups:bindGroups,seats:bindSeats,bookings:bindBookings,live:bindLive,run:bindRun,more:bindMore,event:bindEvent,team:bindTeamView,report:bindReport,money:bindMoney}[st.view]||(()=>{}))();
 app.querySelectorAll('form:not(#code-form, #evf)').forEach(form=>{form.addEventListener('input',()=>form.dataset.dirty='true');form.addEventListener('change',()=>form.dataset.dirty='true')});
 for(const [id,values] of liveDraft){const form=$(id);if(!form)continue;form.dataset.dirty='true';for(const [key,value] of values){const field=$(key);if(field)field.value=value}}
 if(draft){for(let i=1;i<draft.rows.length;i++)$('addg').click();[...document.querySelectorAll('[data-guest]')].forEach((r,i)=>{r.querySelector('[name=n]').value=draft.rows[i][0];r.querySelector('[name=p]').value=draft.rows[i][1]});$('amt').value=draft.amt;$('ref').value=draft.ref;$('ver').checked=draft.ver;if(draft.dirty)$('issue').dataset.dirty='true'}
 if(soft){for(const [id,open] of groupDetails){const details=$(id);if(details)details.open=open}for(const cls of expanded){const d=app.querySelector('.'+cls);if(d)d.open=true}const room=document.querySelector('.nx-room');if(room)room.scrollLeft=roomX;const anchor=seatAnchorIndex<0?null:room?.querySelectorAll('.nx-srow')[seatAnchorIndex];const nextRound=groupIndex<0?null:app.querySelectorAll('.nx-rounds .nx-round')[groupIndex];window.scrollTo({left:x,top:anchor?window.scrollY+anchor.getBoundingClientRect().top-seatAnchorTop:nextRound?window.scrollY+nextRound.getBoundingClientRect().top-groupTop:y,behavior:'instant'})}const railEl=document.querySelector('.nx-rail');if(railEl)railEl.scrollTop=railY;if(focusView)[...(focusRail?railEl:tabs)?.querySelectorAll('[data-view]')||[]].find(el=>el.dataset.view===focusView)?.focus({preventScroll:true});else if(innerFocus){const next=$('main')?.querySelector(innerFocus);if(next&&!next.disabled&&next.getClientRects().length)next.focus({preventScroll:true})}
}
const head=(k,t,right='')=>`<div class="nx-pagehead"><div><p class="ui-kicker">${k}</p><h1>${t}</h1></div>${right}</div>`;

// ---------- Run the night ----------
const relabel=s=>L()==='Round'?String(s||''):String(s||'').replace(/\b([Rr])ound(s?)\b/g,(m,r,p)=>(r==='R'?L():L().toLowerCase())+p);
// The Worker names tools from the original console. Several share the same
// pane there, but have separate destinations in Team. Never suggest a tool
// when this event has it switched off or this staff member cannot open it.
const runCan=view=>VIEWS.some(([key,,,permission])=>key===view&&can(permission)&&on(view));
function runAction(e,f,a){
 const tool={'tool-groups':'groups','tool-seats':'seats','tool-questions':'live','tool-phones':'live'}[a.tool];
 const target=tool||({issue:'bookings',records:'bookings',seating:'seats'}[a.pane]||a.pane);
 const tip=(title,body,view,label)=>({title,body,target:view,label});
 const doors=e.opensAt?' at '+fmtTime(e.opensAt):' on the event date';
 if(e.phase==='completed'){
  const body=f.total?f.checked+' of '+f.total+' guests checked in. Check-in is closed.':'No active passes. Check-in is closed.';
  return tip('Event finished.',body,can('admin')?'report':can('issuer')?'bookings':null,can('admin')?'View night report':'Review bookings');
 }
 if(e.phase==='rehearsal')return tip('End preview is active.',a.body,'event','Event settings');
 if(a.code==='issue')return {...a,target,body:e.pilot?a.body:'Start a pass only after confirming the booking.',form:true};
 if(a.code==='activity'&&FX().bonus&&st.h?.activity?.oagoGroups)return tip('Bonus chats are running.','Leave guests time to talk. You can end the activity in Live room.','live','View activity');
 if(a.code==='wait'&&FX().groups)return tip(a.title,a.body,'groups','View groups');
 if(a.code!=='prepare-date'&&runCan(target)&&!(a.code==='poll'&&!FX().questions)&&!(a.code==='wrap'&&(!FX().groups||!FX().phones||!FX().questions))&&!(a.code==='activity'&&!FX().phones))return {...a,target};
 // A feature was switched off, or the team is preparing for doors.
 if(e.phase==='upcoming'){
  if(can('issuer'))return tip('Review bookings.','Check your guest list before doors open'+doors+'.','bookings','Review bookings');
  if(can('scanner'))return tip('Prepare for check-in.','Test the camera now. Check-in opens'+doors+'.','door','Open check-in');
  if(runCan('seats')&&f.total)return tip('Review seating.','Check the seating plan before doors open'+doors+'.','seats','Review seating');
  return tip('Before doors.','Live tools open'+doors+'.','live','View live room');
 }
 if(can('scanner')&&f.waiting)return tip('Check guests in.',f.waiting+' of '+f.total+' guests still expected.','door','Open check-in');
 if(runCan('groups')&&f.checked>=2)return tip('Review groups.',f.checked+' guests have checked in.','groups','Review groups');
 return tip('Live room.',f.checked+' of '+f.total+' guests checked in. You can share an update on every pass.','live','Open live room');
}
function run(){
 const f=F(),h=st.h,e=st.w.event,a=runAction(e,f,st.w.director.action);
 const ended=e.phase==='completed'||e.phase==='rehearsal';
 const live=!ended&&liveNow();
 const clock=live?`<div class="nx-clock" role="timer" aria-label="${L()} ${h.round} time left"><span class="nx-label">${L()} ${h.round} ends in</span><b data-until="${h.roundEndsAt}">${mmss(h.roundEndsAt-now())}</b><i class="nx-clock-track"><span style="--p:${Math.max(0,Math.min(1,(h.roundEndsAt-now())/((h.groupDefaults?.minutes||st.minutes||12)*60000)))}"></span></i></div>`:h?.activity?`<div class="nx-clock" role="timer"><span class="nx-label">${h.activity.oagoGroups?'Bonus chats':'Phones down'}</span><b data-until="${h.activity.endsAt}">${mmss(h.activity.endsAt-now())}</b></div>`:'';
 const target=a.target;
 const steps=[
  ['Passes issued',f.total>0,f.total?f.total+' registered':'No passes yet','bookings'],
  ['Seats published',f.seatingStatus==='published'&&!f.seatPending,{published:f.seatPending?f.seatPending+' without a seat':'Every pass has a seat',draft:'Draft ready to review',refresh:'Draft needs a refresh',unset:'Not started'}[f.seatingStatus]||'','seats'],
  ['Doors open',e.phase==='open',e.opensAt?'Doors '+fmtTime(e.opensAt):'Opens on the event date','door'],
  ['Guests checked in',f.total>0&&f.checked>=f.total,f.checked+' of '+f.total+' in','door'],
  [L()+'s started',!!f.round,f.rounds?(f.round?L()+' '+f.round+' of '+f.rounds:'Plan ready'):'No plan yet','groups'],
  ['End time set',!!e.endsAt,e.endsAt?'Ends '+fmtTime(e.endsAt):'Choose a closing time','event']];
 const visibleSteps=ended?[]:steps.filter(x=>runCan(x[3]));
 const done=visibleSteps.filter(s=>s[1]).length,nextStep=visibleSteps.findIndex(s=>!s[1]&&s[3]===target);
 const status=[e.phase==='upcoming'?(e.opensAt?'Doors '+fmtTime(e.opensAt):'Before doors'):e.phase==='completed'?'Finished':e.phase==='rehearsal'?'End preview':'Doors open',live?L()+' '+h.round+' of '+(h.plan?.schedule?.length||f.rounds||'?')+' live':'',fmtShortDate(e.eventDate)].filter(Boolean).join(' · ');
 const canGo=a.label&&runCan(target),kicker=ended?'Night summary':'Do this now';
 return head(esc(status),'Run the night.')+
 `<section class="nx-card nx-card--ink nx-director${live?' is-live':''}" aria-label="${kicker}"><div class="nx-director-copy"><p class="nx-label nx-director-kicker">${live?'<i class="nx-pulse-dot" aria-hidden="true"></i>':''}${kicker}</p><h2>${esc(relabel(a.title))}</h2><p>${esc(relabel(a.body))}</p>${canGo?`<div class="nx-actions"><button class="btn" data-view="${esc(target)}" ${a.form?'data-new-pass':target==='bookings'?'data-roster="all"':''}>${esc(relabel(a.label))}${icon('i-arrow')}</button></div>`:''}</div>${clock}</section>
 ${!ended&&f.late&&a.code!=='running'&&runCan('groups')?`<div class="nx-banner"><p>${f.late} checked-in guest${f.late>1?'s are':' is'} not in the group plan yet.</p><button class="btn btn--sm btn--ink" data-view="groups">Add them</button></div>`:''}
 ${f.total?rosterOverview(f):''}
 <div class="nx-run-grid">${lineupCard()}
 ${visibleSteps.length?`<section class="nx-card nx-nightprog" aria-label="Night progress"><div class="nx-row"><h2 class="nx-h3">${can('admin')?'Night progress':'Your checklist'}</h2><span class="nx-count" aria-label="${done} of ${visibleSteps.length} done"><b>${done}</b>/${visibleSteps.length}</span></div>
 <ol class="nx-steps">${visibleSteps.map(([t,ok,sub,v],i)=>{const go=!ok&&runCan(v);return `<li class="${ok?'done':i===nextStep?'next':''}"><i aria-hidden="true">${ok?icon('i-check'):i+1}</i><div><b>${esc(t)}</b><small>${esc(sub)}</small></div>${go?`<button class="nx-step-go" data-view="${v}" aria-label="Open ${esc(t)}">${i===nextStep?'Open':''}${icon('i-arrow')}</button>`:''}</li>`}).join('')}</ol></section>`:''}</div>
 ${f.total?waitingOverview(f,e):''}`;
}
function waitingOverview(f,event){
 const count=Math.max(0,Number(f.waiting)||0),finished=event.phase==='completed';
 const people=(st.rec?.tickets||[]).filter(t=>!t.revoked&&!t.checkedIn).slice(0,Math.min(count,4));
 const page=can('issuer')?'bookings':can('scanner')?'door':null;
 const desc=count?(finished?`${f.checked} of ${f.total} checked in before closing.`:`${f.checked} of ${f.total} checked in so far.`):'Everyone with an active pass checked in.';
 const action=count&&page?`<button type="button" id="waiting-roster" class="btn btn--sm btn--ghost" data-view="${page}" ${page==='bookings'?'data-roster="wait"':''}>${finished?'Review roster':`View ${count} waiting`}${icon('i-arrow')}</button>`:'';
 return `<section class="nx-card nx-waiting nx-arrivals-brief" aria-labelledby="waiting-title">
  <header class="nx-arrivals-head"><div><h2 class="nx-h3" id="waiting-title">${finished?'Did not check in':'Not here yet'}</h2><p>${desc}</p></div><span class="nx-arrivals-count nx-num" aria-label="${count} ${finished?'did not check in':'not here yet'}">${count}</span></header>
  ${people.length?`<ul class="nx-arrivals-preview" aria-label="Guest roster preview">${people.map(t=>`<li><span class="nx-av c3" aria-hidden="true">${esc(t.name[0]||'•')}</span><b>${esc(t.name)}</b>${!finished&&t.phone?`<a class="nx-icon-btn" target="_blank" rel="noopener" aria-label="Message ${esc(t.name)} on WhatsApp" href="${esc(waLink(t.phone,'Hi '+t.name.split(' ')[0]+', we are starting soon at '+(event.venue||'the venue')+'. See you there!'))}">${icon('i-chat')}</a>`:''}</li>`).join('')}</ul>`:''}
  ${action||count>0&&people.length<count?`<footer class="nx-arrivals-foot">${count>people.length?`<span>${people.length?`Showing ${people.length} of ${count}`:'Guest names need roster access.'}</span>`:''}${action}</footer>`:''}
 </section>`;
}

function rosterOverview(f){
 const action=can('issuer')?'bookings':null,pct=f.total?Math.round(f.checked/f.total*100):0,finished=st.w.event.phase==='completed';
 const tile=(label,num,filter,sub,extra='')=>{
  const inner='<span>'+esc(label)+'</span><b class="nx-num">'+Number(num||0)+'</b><small>'+esc(sub)+'</small>'+extra;
  if(action)return '<button type="button" class="nx-roster-tile nx-pulse-tile" data-view="'+action+'" data-roster="'+filter+'">'+inner+'</button>';
  if(filter==='wait'&&num&&can('scanner')&&!finished)return '<button type="button" class="nx-roster-tile nx-pulse-tile" data-view="door">'+inner+'</button>';
  return '<div class="nx-roster-tile nx-pulse-tile">'+inner+'</div>';
 };
 const small=(label,num,of,sub,view)=>{const inner=`<span>${esc(label)}</span><b class="nx-num">${num}${of!=null?`<small>/${of}</small>`:''}</b><small>${esc(sub)}</small>`;return view&&runCan(view)?`<button type="button" class="nx-pulse-tile is-quiet" data-view="${view}">${inner}</button>`:`<div class="nx-pulse-tile is-quiet">${inner}</div>`};
 const seatSub=f.seatingStatus==='published'?(f.seatPending?f.seatPending+' unseated':'Published'):f.seatingStatus==='unset'?'No draft':'Draft only';
 const ready=!finished&&can('host')?[
  FX().seating?small('Seats',f.total-f.seatPending,f.total,seatSub,'seats'):'',
  FX().seating||FX().groups?small('Profiles',f.preferencesSaved,f.total,'Preferences saved',null):'',
  FX().questions?small('Polls',f.openPolls,null,f.openPolls?'Open now':'None open','live'):''
 ].join(''):'';
 return '<section class="nx-roster nx-pulse" aria-label="Guest count and arrival status"><div class="nx-pulse-people">'+tile('Arrived',f.checked,'in',pct+'% in','<i class="nx-mini-bar" aria-hidden="true"><span style="width:'+pct+'%"></span></i>')+tile(finished?'Absent':'Waiting',f.waiting,'wait',finished?'No check-in':f.waiting?'Not here yet':'All in')+tile('Passes',f.total,'all','Registered')+'</div>'+(ready?'<div class="nx-pulse-ready">'+ready+'</div>':'')+'</section>';
}
function nowIdx(e){const l=e.lineup||[];if(!l.length)return -1;if(Number.isInteger(e.nowIndex))return e.nowIndex;const d=new Date(now());if(e.eventDate&&d.toISOString().slice(0,10)!==e.eventDate)return -1;const hm=d.toISOString().slice(11,16);let k=-1;l.forEach((i,j)=>{if(i.at<=hm)k=j});return k}
function lineupPosition(e){const l=e.lineup||[],k=nowIdx(e);return e.lineupState||{order:l.map((_,i)=>i),currentIndex:k,nextIndex:k+1<l.length?k+1:-1}}
function lineupCard(){const e=st.w.event,l=e.lineup||[];if(!l.length)return can('admin')&&!['completed','rehearsal'].includes(e.phase)?`<section class="nx-card nx-lineup is-empty"><h2 class="nx-h3">Lineup</h2><p class="nx-muted">Add the lineup so guests know what happens when.</p><button class="btn btn--sm btn--ink" data-view="event">Add lineup</button></section>`:'';const {order,currentIndex:k,nextIndex}=lineupPosition(e),cur=l[k],nxt=l[nextIndex],pos=order.indexOf(k);
 return `<section class="nx-card nx-card--blue nx-lineup" aria-label="Lineup"><div class="nx-row"><h2 class="nx-h3">Lineup</h2><span class="ui-fine">${Number.isInteger(e.nowIndex)?'Following the room':'Following the clock'}</span></div>
 <div class="nx-nownext"><div class="is-now"><span class="nx-label">Now</span><b>${cur?esc(cur.title):e.phase==='completed'?'Finished':'Not started'}</b><small class="nx-num">${cur?esc(cur.at):''}</small></div><div class="is-next"><span class="nx-label">Next</span><b>${nxt?esc(nxt.title):'End of lineup'}</b><small class="nx-num">${nxt?esc(nxt.at):''}</small></div></div>
 ${can('host')&&!['completed','rehearsal'].includes(e.phase)&&(nxt||Number.isInteger(e.nowIndex))?`<div class="nx-actions">${nxt?`<button class="btn nx-lineup-go" id="lu-next">${icon('i-next')}${k<0?'Start: ':'Move to: '}${esc(nxt.title)}</button>`:''}${Number.isInteger(e.nowIndex)?'<button type="button" class="btn btn--sm btn--ghost" id="lu-auto">Follow the clock</button>':''}</div>`:''}
 <details class="nx-lineup-all"><summary>Full lineup <span class="nx-muted">${l.length} items</span></summary><ol class="nx-tl">${order.map((j,p)=>{const i=l[j];return `<li class="${j===k?'on':p<pos||e.phase==='completed'?'past':''}"><b class="nx-num">${esc(i.at)}</b><span>${j===k?'<em class="nx-now-tag">Now</em>':''}${esc(i.title)}</span>${can('host')&&!['completed','rehearsal'].includes(e.phase)&&j!==k?`<button class="nx-link nx-mark" data-now="${j}" aria-label="Mark ${esc(i.title)} as now">Mark now</button>`:''}</li>`}).join('')}</ol><p class="ui-fine">Guests see the item marked Now. Marking one follows the room instead of the clock.</p></details></section>`}
function bindRun(){
 const set=(i,button)=>{
  if(st.nowSaving)return;
  const event=st.event,epoch=st.loadEpoch=(st.loadEpoch||0)+1;
  const request={};st.nowSaving=request;
  const same=()=>st.event===event&&st.view==='run'&&st.loadEpoch===epoch;
  busy(button,async()=>{try{
   const r=await api('now',{index:i});if(!same())return;
   if(!r?.event)throw new ApiError('Could not confirm the lineup update. Check the current lineup before trying again.',0);
   st.w={...st.w,event:r.event};show(true);
   const label=i===null?'The lineup is following the clock.':'Guests now see: '+(r.event.lineup?.[i]?.title||'the selected item.');
   toast(label);
  }catch(e){if(same())toast(e.message,true)}finally{if(st.nowSaving===request)st.nowSaving=null}});
 };
 $('lu-next')?.addEventListener('click',e=>{const i=lineupPosition(st.w.event).nextIndex;if(i>=0)set(i,e.currentTarget)});
 $('lu-auto')?.addEventListener('click',e=>set(null,e.currentTarget));
 document.querySelectorAll('[data-now]').forEach(b=>b.addEventListener('click',()=>set(Number(b.dataset.now),b)));
}

// ---------- Door ----------
const counter=()=>{const f=F();return `<b class="nx-num" style="font:400 2.4rem/1 var(--display)">${f.checked}<span class="nx-muted" style="font-size:1.2rem">/${f.total}</span></b>`};
function door(){
 const e=st.w.event,closed=e.phase!=='open';
 const recent=(st.rec?.tickets||[]).filter(t=>!t.revoked&&!t.checkedIn);
 return `<div class="nx-door nx-door-wide">${head('Doors · Check-in','Door.',`<span id="door-count">${counter()}</span>`)}
 ${closed?`<div class="nx-banner red"><p>${e.phase==='upcoming'?'Check-in opens at doors'+(e.opensAt?' ('+esc(fmtTime(e.opensAt))+')':'')+'. You can test the camera now.':'This event is closed.'}</p></div>`:''}
 <div class="nx-door-grid"><section class="nx-door-scan" aria-label="Scan or enter pass"><div class="nx-scanwrap" id="scanwrap">${st.scan.stream?'<video class="nx-video" id="cam" playsinline muted></video><div class="frame"></div>':`<button class="nx-scan" id="cam-start" aria-label="Start the camera to scan passes" style="width:100%">${icon('i-scan')}<span class="nx-label" style="color:var(--yellow)">Tap to scan passes</span></button>`}</div>
 ${st.scan.stream?'<div class="nx-actions" style="margin:0 0 16px"><button class="btn btn--ghost btn--sm" id="cam-stop">Stop camera</button></div>':''}
 <div id="door-result" aria-live="polite"></div>
 <form id="code-form" novalidate><label class="nx-label" for="code">Or type the code on their pass</label>
 <div class="nx-codefield" style="margin-top:8px"><input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" maxlength="120" value="${esc(st.scan.manualCode)}"><button>Find</button></div></form>
 </section>${can('scanner')?`<section class="nx-door-roster" aria-label="Guests not arrived"><div class="nx-row nx-door-roster-head"><h2 class="nx-h3">Not arrived <span id="door-wait-count">${recent.length}</span></h2>${can('issuer')?'<button class="btn btn--sm btn--ghost" id="walkin">Walk-in pass</button>':''}</div>
 <input class="nx-search" id="door-q" placeholder="Find by name or code" aria-label="Find a guest by name or code" value="${esc(st.doorQ)}"><ul class="nx-list" id="door-list">${doorList(recent)}</ul></section>`:''}</div></div>`;
}
const doorList=list=>{const q=(st.doorQ||'').trim().toLowerCase(),m=list.filter(t=>!q||t.name.toLowerCase().includes(q)||t.code.toLowerCase().includes(q));return m.length?m.map(t=>'<li><span class="nx-av c3" aria-hidden="true">'+esc(t.name[0])+'</span><div><b>'+esc(t.name)+'</b><small>'+esc(t.code)+'</small></div><button class="btn btn--sm" data-find="'+esc(t.code)+'">Check</button></li>').join(''):'<li><span></span><div><b>'+(q?'No matching guest.':(st.rec?.tickets||[]).some(t=>!t.revoked)?'Everyone is in.':'No passes yet.')+'</b></div><span></span></li>'};
function updateDoorRoster(){const list=$('door-list');if(!list)return;const recent=(st.rec?.tickets||[]).filter(t=>!t.revoked&&!t.checkedIn);const count=$('door-wait-count');if(count)count.textContent=recent.length;const html=doorList(recent);if(list.innerHTML!==html){const y=list.scrollTop;list.innerHTML=html;list.scrollTop=y;bindFind()}}
function bindDoor(){
 $('cam-start')?.addEventListener('click',startCamera);$('cam-stop')?.addEventListener('click',()=>{stopCamera();show()});
 if(st.scan.stream){const v=$('cam');v.srcObject=st.scan.stream;v.play().catch(()=>{})}
 $('code').addEventListener('input',e=>{st.scan.manualCode=e.target.value});
 $('code-form').addEventListener('submit',e=>{e.preventDefault();const v=$('code').value.trim();if(v)preview(v)});
 $('door-q')?.addEventListener('input',e=>{st.doorQ=e.target.value;$('door-list').innerHTML=doorList((st.rec?.tickets||[]).filter(t=>!t.revoked&&!t.checkedIn));bindFind()});bindFind();
 $('walkin')?.addEventListener('click',walkIn);
 if(st.scan.pending)renderPending();else if(st.walkPass)renderWalkPass();else if(st.scan.result&&st.scan.result.until>Date.now())$('door-result').innerHTML=st.scan.result.html.replace('nx-result ','nx-result is-settled ');
 $('door-result')?.addEventListener('click',e=>{if(e.target.closest('[data-dismiss-result]')){st.scan.result=null;$('door-result').innerHTML='';$('code')?.focus({preventScroll:true})}});
}
const bindFind=()=>document.querySelectorAll('[data-find]').forEach(b=>b.addEventListener('click',()=>preview(b.dataset.find)));
const fmtCode=v=>{const c=v.replace(/[^0-9a-z]/gi,'').toUpperCase();return c.length===8?c.slice(0,4)+'-'+c.slice(4):v.trim()};
async function preview(raw){
 const admission=raw.includes('.')?raw.trim():fmtCode(raw);
 if(st.walkPass){toast('Finish sharing the walk-in pass first.',true);return}if(st.scan.pending){toast('Finish the current check-in first.',true);return}if(st.scan.busy||st.walkInOpen||st.walkInSubmitting)return;const epoch=st.loadEpoch;st.scan.busy=true;st.scan.result=null;clearTimeout(st.scan.clear);
 try{const d=await api('scan-preview',{admission});if(st.loadEpoch!==epoch)return;st.scan.pending={admission,ticket:d.ticket,seat:d.seat};renderPending();if(navigator.vibrate)navigator.vibrate(40)}
 catch(e){if(st.loadEpoch!==epoch)return;const t=admission.includes('.')?(st.rec?.tickets||[]).find(x=>x.id===admission.split('.')[0]):(st.rec?.tickets||[]).find(x=>x.code===admission);
  result(e.status===409&&/Already/i.test(e.message)?`<div class="nx-result bad is-warn" role="alert"><button class="nx-result-x" data-dismiss-result aria-label="Dismiss">${icon('i-close')}</button><p class="nx-label">${icon('i-alert')}Already checked in</p><h2 class="nx-h3" style="margin-top:6px">${esc(t?.name||'This pass')} is already inside.</h2><p class="nx-muted">If someone else is holding this pass, ask the team lead before letting them in.</p></div>`:`<div class="nx-result bad" role="alert"><button class="nx-result-x" data-dismiss-result aria-label="Dismiss">${icon('i-close')}</button><p class="nx-label">${icon('i-close')}Not admitted</p><h2 class="nx-h3" style="margin-top:6px">${esc(e.status===404?'Not a pass for this event.':e.message)}</h2>${e.status===404?'<p class="nx-muted">Check the event and the code. Revoked or replaced passes stop working.</p>':''}</div>`);if(navigator.vibrate)navigator.vibrate([60,60,60])}
 finally{if(st.loadEpoch===epoch)st.scan.busy=false}
}
function result(html){const r=$('door-result');if(st.walkPass){toast('Finish sharing the walk-in pass first.',true);return}st.scan.result={html,until:Date.now()+9000};if(r)r.innerHTML=html;clearTimeout(st.scan.clear);st.scan.clear=setTimeout(()=>{st.scan.result=null;const n=$('door-result');if(n&&!st.scan.pending&&!st.walkPass){const k=n.firstElementChild;if(k){k.classList.add('is-leaving');setTimeout(()=>{if(!st.scan.pending&&!st.walkPass&&!st.scan.result)n.innerHTML=''},220)}}},9000)}
function renderPending(){
 const p=st.scan.pending,t=p.ticket,r=$('door-result');if(!r)return;
 r.innerHTML=`<div class="nx-confirm" role="region" aria-label="Confirm guest"><header><span class="nx-label">Is this them?</span><span class="ui-tag">${t.type==='complimentary'?'Free pass':'Paid'}</span></header>
 <div class="who"><span class="nx-av c2" aria-hidden="true">${esc(t.name[0])}</span><div style="min-width:0"><b style="overflow-wrap:anywhere">${esc(t.name)}</b><p class="nx-muted" style="margin:4px 0 0">Ask their name before you admit.</p></div></div>
 <div class="nx-facts"><div><span class="nx-label nx-muted">Pass</span><strong class="nx-num">${esc(t.code)}</strong></div><div><span class="nx-label nx-muted">Seat</span><strong>${p.seat?esc(p.seat.label):FX().seating?'Pending':'Free seating'}</strong></div><div><span class="nx-label nx-muted">Status</span><strong>Not in yet</strong></div></div>
 <div class="nx-actions"><button class="btn btn--ghost" id="not-them">Not them</button><button class="btn nx-admit" id="admit" autofocus>${icon('i-check')}Admit</button></div></div>`;
 $('not-them').addEventListener('click',()=>{if(st.scan.admitting)return;st.scan.pending=null;result('<div class="nx-result bad" role="alert"><button class="nx-result-x" data-dismiss-result aria-label="Dismiss">'+icon('i-close')+'</button><p class="nx-label">Not admitted</p><p style="margin:6px 0 0">Ask for ID or call the team lead.</p></div>');resume()});
 $('admit').addEventListener('click',e=>busy(e.currentTarget,admit));$('admit').focus();
}
async function admit(){
 const p=st.scan.pending;if(!p||st.scan.admitting)return;st.scan.admitting=true;const cancel=$('not-them');if(cancel)cancel.disabled=true;
 try{const d=await api('scan',{admission:p.admission,confirmed:true});st.scan.pending=null;st.w.director.facts.checked++;st.w.director.facts.waiting=Math.max(0,st.w.director.facts.waiting-1);
  const t=(st.rec?.tickets||[]).find(x=>x.id===d.ticket.id);if(t)t.checkedIn=true;
  result(`<div class="nx-result ok nx-welcome" role="status"><i class="nx-stamp-ok" aria-hidden="true">${icon('i-check')}</i><div><p class="nx-label">Welcome in</p><h2 class="nx-h2" style="margin-top:6px;overflow-wrap:anywhere">${esc(d.ticket.name)}</h2><p class="nx-welcome-seat">${d.seat?'Seat <b>'+esc(d.seat.label)+'</b>':FX().seating?'Seat pending. Ask the host.':'Free seating.'}</p></div><button class="nx-result-x" data-dismiss-result aria-label="Next guest">Next${icon('i-arrow')}</button></div>`);
  bump();st.scan.justIn={raw:p.admission,until:Date.now()+8000};st.scan.manualCode='';if($('code'))$('code').value='';if(st.doorQ&&$('door-list')){st.doorQ='';$('door-q').value=''}updateDoorRoster();
  if(navigator.vibrate)navigator.vibrate([30,40,30]);resume();
 }catch(e){st.scan.pending=null;result(`<div class="nx-result bad" role="alert"><p class="nx-label">Check admission in the roster before trying again</p><h2 class="nx-h3" style="margin-top:6px">${esc(e.message)}</h2></div>`);resume()}finally{st.scan.admitting=false;if(cancel)cancel.disabled=false}
}
const resume=()=>{st.scan.last='';st.scan.lastAt=0};
const bump=()=>{const f=F();mtabs();if($('door-count')){$('door-count').innerHTML=counter();$('door-count').classList.remove('nx-bumped');void $('door-count').offsetWidth;$('door-count').classList.add('nx-bumped')}const m=document.querySelector('.nx-meter');if(m){m.querySelector('b').innerHTML=f.checked+'<span class="nx-muted" style="font-size:1rem">/'+f.total+'</span>';m.querySelector('.nx-bar-track span').style.width=(f.total?Math.round(f.checked/f.total*100):0)+'%'}};
async function startCamera(){
 const epoch=st.loadEpoch;if(st.walkInOpen||st.scan.stream)return;
 if(!navigator.mediaDevices?.getUserMedia){toast('This browser cannot use the camera. Type the code instead.',true);return}
 let stream;try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})}catch(e){toast(e.name==='NotAllowedError'?'Camera blocked. Allow camera access in the browser settings, or type the code.':'No camera found. Type the code instead.',true);return}
 if(st.loadEpoch!==epoch||st.view!=='door'||st.walkInOpen||st.scan.stream){stream.getTracks().forEach(t=>t.stop());return}st.scan.stream=stream;
 show();
 let detect;
 if('BarcodeDetector' in window){try{const bd=new window.BarcodeDetector({formats:['qr_code']});detect=async v=>(await bd.detect(v))[0]?.rawValue}catch{}}
 if(!detect){const {default:jsQR}=await import('/pass/nx-jsqr.mjs');const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});detect=async v=>{const w=v.videoWidth,h=v.videoHeight;if(!w)return null;const s=Math.min(1,640/w);c.width=w*s|0;c.height=h*s|0;x.drawImage(v,0,0,c.width,c.height);return jsQR(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,{inversionAttempts:'dontInvert'})?.data}}
 const loop=async()=>{if(st.scan.stream!==stream||st.loadEpoch!==epoch)return;const v=$('cam');if(v&&v.readyState>=2&&!st.scan.pending&&!st.scan.busy){try{const raw=await detect(v);if(st.scan.stream!==stream||st.loadEpoch!==epoch)return;if(raw&&!(st.scan.justIn&&st.scan.justIn.raw===raw&&Date.now()<st.scan.justIn.until)&&(raw!==st.scan.last||Date.now()-st.scan.lastAt>4000)){st.scan.last=raw;st.scan.lastAt=Date.now();await preview(raw)}}catch{}}st.scan.loop=setTimeout(loop,220)};loop();
}
function stopCamera(){clearTimeout(st.scan.loop);st.scan.stream?.getTracks().forEach(t=>t.stop());st.scan.stream=null}
function renderWalkPass(){const d=st.walkPass,r=$('door-result');if(!d||!r)return;const p=d.passes[0];r.innerHTML='<div class="nx-result ok" role="status"><p class="nx-label">Walk-in admitted · Pass ready</p><h2 class="nx-h2">'+esc(p.name)+'</h2><p>'+esc(d.seat?'Seat '+d.seat.label:FX().seating?'Seat pending — ask the host':'Free seating')+'</p><p>Give them their private pass to set preferences and join the event.</p><div class="nx-actions"><a class="btn btn--sm" target="_blank" rel="noopener" href="'+esc(waLink(p.phone,message(p)))+'">Send on WhatsApp</a><button class="btn btn--sm btn--ghost" id="walk-copy">Copy private link</button><button class="btn btn--sm btn--ghost" id="walk-done">Done</button></div><details><summary>Show private link QR (only to this guest)</summary><div class="nx-walk-qr">'+(window.qrcode?qrSVG(link(p)):'QR unavailable. Copy the private link instead.')+'</div></details></div>';clearTimeout(st.scan.clear);$('walk-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(link(p));toast('Copied. Share privately.')}catch{toast('Use WhatsApp or the private QR.',true)}});$('walk-done').addEventListener('click',()=>{st.walkPass=null;r.replaceChildren()})}
function paymentPesewas(value){
 const raw=value.trim(),parts=raw.match(/^(\d+)(?:\.(\d{0,2}))?$|^\.(\d{1,2})$/);
 const cents=parts?Number(parts[1]||0)*100+Number((parts[2]||parts[3]||'').padEnd(2,'0')):NaN;
 if(!Number.isSafeInteger(cents))throw new ApiError('Enter the amount in cedis, for example 70 or 70.50.',400);
 return cents;
}
function walkIn(){
 if(st.walkPass){toast('Finish sharing the current pass first.',true);return}if(st.scan.pending||st.scan.busy||st.scan.admitting){toast('Finish the current check-in first.',true);return}if(st.walkInOpen||st.walkInSubmitting)return;if(st.w.event.phase!=='open'){toast('Walk-ins open at doors.',true);return}const availability=st.w.seatAvailability||{},full=FX().seating&&availability.remaining===0;if(full){toast('All chairs are reserved. Do not take payment. Confirm a real additional chair with the host.',true);return}if(st.scan.stream){stopCamera();show()}st.walkInOpen=true;const o=overlay(`<form class="in" id="wf"><header class="nx-row"><h2 class="nx-h2">Walk-in pass.</h2><button type="button" class="nx-link" data-close aria-label="Close walk-in">Close ×</button></header><div class="nx-walk-body"><p class="nx-muted" style="margin:0">${availability.remaining===null||!FX().seating?'Confirm actual room capacity before accepting payment.':availability.remaining+' unreserved chairs. Existing reservations stay protected.'}</p><div class="nx-walk-fields">
 <label class="ui-field">Name<input id="wn" required autofocus autocomplete="off"></label><label class="ui-field">WhatsApp number<input id="wp" inputmode="tel" required></label>
 <label class="ui-field">Amount (GH₵)<input id="wa" inputmode="decimal" placeholder="0 for complimentary" value="${st.lastAmounts[0]??''}"></label><label class="ui-field">MoMo or cash reference<input id="wr" autocomplete="off" placeholder="CASH-${Date.now().toString().slice(-5)}"></label></div>
 <label class="ui-check"><input type="checkbox" id="wc"> Available chair confirmed.</label><label class="ui-check"><input type="checkbox" id="wv"> I received this payment, or entered 0 for a free pass.</label><p class="nx-err" id="werr" role="alert"></p>
 </div><footer class="nx-walk-footer"><p class="ui-fine">Records payment, checks in the guest and creates their private pass.</p><div class="nx-actions"><button type="button" class="btn btn--ghost" data-close>Cancel</button><button class="btn">Issue and admit</button></div></footer></form>`,'walk-pop',()=>{st.walkInOpen=false});o.el.setAttribute('aria-label','Walk-in pass');
 $('wf').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{st.walkInSubmitting=true;try{
  const pesewas=paymentPesewas($('wa').value),amount=pesewas/100;if(!$('wc').checked)throw new ApiError('Confirm the available place first.',400);if(!$('wv').checked)throw new ApiError('Confirm you received the payment.',400);
  const d=await api('walk-in',{reference:($('wr').value.trim()||$('wr').placeholder),amount:pesewas,verified:true,capacityConfirmed:true,guests:[{name:$('wn').value.trim(),phone:normalizePhone($('wp').value)}]});
  remember(amount);st.walkPass=d;st.issued={passes:d.passes,at:Date.now()};o.close();try{await load()}catch{}show();bump();renderWalkPass();

 }catch(x){if($('werr'))$('werr').textContent=x.message;else toast(x.message,true)}finally{st.walkInSubmitting=false}})});
}

// ---------- Groups ----------
function metrics(m,checked){
 if(!m)return '';
 const n=v=>Number.isFinite(v)?v:'—',hasBlocks=Number.isFinite(m.violations);
 const range=Number.isFinite(m.minContacts)&&Number.isFinite(m.maxContacts)?m.minContacts===m.maxContacts?m.minContacts:m.minContacts+'–'+m.maxContacts:'—';
 return `<details class="nx-plantools nx-plan-reasons" id="g-reasons"><summary id="g-why-summary"><span>Why this plan?</span><small>Estimated connections and constraints</small></summary>
 <div class="nx-plan-panel"><p class="nx-muted">These are chances to meet, not conversations counted. At smaller events, some people will meet more than once.</p><div class="nx-why-plan">
 <div><span>People each guest could meet</span><b class="nx-num">${range}</b></div>
 <div><span>Different pairs vs. all pairings</span><b class="nx-num">${n(m.uniquePairs)}<small>/${n(m.totalPairSlots)}</small></b></div>
 <div><span>Guests with a shared interest at least once</span><b class="nx-num">${Number.isFinite(m.guestsWithAnchor)?m.guestsWithAnchor+'/'+checked:'—'}</b></div>
 <div><span>Guests matched to a skill they asked for</span><b class="nx-num">${n(m.guestsHelped)}</b></div>
 <div class="${hasBlocks&&m.violations===0?'ok':hasBlocks?'warn':''}"><span>Blocked pairs seated together</span><b class="nx-num">${n(m.violations)}</b><p>${!hasBlocks?'Not reported.':m.violations?'Review the plan before starting.':'No blocked pairs were seated together.'}</p></div>
 </div></div></details>`;
}
function groups(){
 const h=st.h;if(!h)return head('Room · '+L()+'s',L()+'s.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 const f=F(),d=h.groupDefaults||{},p=h.plan,running=h.round&&h.roundEndsAt>now()&&!h.paused,total=p?.schedule?.length||0,next=h.round+1;
 const mode=st.mode||(p?.mode)||(st.w.event.phase==='open'&&f.checked>=2?'checked-in':'booked');
 const size=st.size||d.size||4,rounds=Math.max(1,Math.min(12-(h.round||0),st.rounds||(h.round?Math.max(1,(d.rounds||3)-h.round):d.rounds||3))),minutes=st.minutes||d.minutes||8,engine=st.engine||'oago9';
 const stepper=(id,label,val,min,max)=>`<div class="nx-plan-field"><span class="nx-label" id="g-label-${id}">${esc(label)}</span><div class="nx-stepper" role="group" aria-labelledby="g-label-${id}"><button type="button" data-step="${id}" data-d="-1" aria-label="Less: ${esc(label)}" ${val<=min?'disabled':''}>−</button><output id="${id}">${val}</output><button type="button" data-step="${id}" data-d="1" aria-label="More: ${esc(label)}" ${val>=max?'disabled':''}>+</button></div></div>`;
 const controls=`<div class="nx-plan-fields" role="group" aria-label="Plan settings">${stepper('size','People per table',size,2,12)}${stepper('rounds',h.round?'Upcoming '+L().toLowerCase()+'s':L()+'s',rounds,1,Math.max(1,12-(h.round||0)))}${stepper('minutes','Minutes each',minutes,1,60)}</div>
 <div class="nx-plan-choices">${h.round?'':`<div class="nx-plan-field"><span class="nx-label" id="g-label-who">Who to group</span><div class="nx-seg" role="group" aria-labelledby="g-label-who"><button type="button" data-mode="checked-in" aria-pressed="${mode==='checked-in'}">Checked in · ${f.checked}</button><button type="button" data-mode="booked" aria-pressed="${mode==='booked'}">Everyone booked · ${f.total}</button></div></div>`}
 <div class="nx-plan-field"><span class="nx-label" id="g-label-planner">Planner</span><div class="nx-seg" role="group" aria-labelledby="g-label-planner"><button type="button" data-engine="oago9" aria-pressed="${engine==='oago9'}">OAGO adaptive</button><button type="button" data-engine="legacy" aria-pressed="${engine==='legacy'}">Previous</button></div></div></div>`;
 const settings=`<details class="nx-plantools" id="g-settings" ${!p||st.groupDirty?'open':''}><summary id="g-settings-summary"><span>Plan settings</span><small>${size} per table · ${rounds} ${h.round?'more ':''}${esc(L().toLowerCase())}${rounds===1?'':'s'} · ${minutes} min · ${engine==='oago9'?'OAGO adaptive':'Previous'}</small></summary><div class="nx-plan-panel">${controls}${st.groupDirty&&p?`<div class="nx-plan-changed"><p role="status">Settings changed. The saved plan hasn't changed.</p><button class="btn btn--sm" id="g-apply" ${h.round>=12?'disabled':''}>Apply settings</button></div>`:''}</div></details>`;
 let banner='',actions='';
 if(!p&&!h.round)actions=`<button class="btn" id="g-plan">Plan groups</button>`;
 else if(!p&&h.round)banner=`<div class="nx-banner red"><p>The next rounds were cleared because guests changed or arrived. ${L()} ${h.round} history is kept.</p><button class="btn btn--sm" id="g-repair">Plan the next rounds</button></div>`;
 else{
  if(p.mode==='booked'&&st.w.event.phase==='open')banner=`<div class="nx-banner"><p>This draft uses everyone booked. Plan with the guests checked in before you start.</p><button class="btn btn--sm btn--ink" id="g-plan-arrived">Re-plan with checked-in guests</button></div>`;
  if(h.pendingLate)banner+=`<div class="nx-banner"><p>${h.pendingLate} guest${h.pendingLate>1?'s':''} arrived after this plan. Add them to the next rounds.</p><button class="btn btn--sm btn--ink" id="g-repair">${running?'Add them (ends this round)':'Add them'}</button></div>`;
  if(h.round&&next>total&&!h.pendingLate)banner+=`<div class="nx-banner"><p>${p.trimmed?'A guest withdrew their preferences, so the unplayed rounds were cleared. The round on now keeps going.':'All planned rounds are used.'}</p><button class="btn btn--sm btn--ink" id="g-repair">${running?'Plan more (ends this round)':'Plan more rounds'}</button></div>`;
  actions=next<=total&&p.mode==='checked-in'?`<button class="btn" id="g-publish">${running?'End '+L().toLowerCase()+' '+h.round+' and start '+L().toLowerCase()+' '+next:h.round?'Start '+L().toLowerCase()+' '+next:'Start '+L().toLowerCase()+' 1'}</button>`:'';
  if(!h.round)actions=`<button class="btn btn--ghost" id="g-plan">Re-plan</button>`+actions;
 }
 const rosterById=new Map((st.rec?.tickets||[]).map(t=>[t.id,t.name])),roomById=new Map((h.guests||[]).map(g=>[g.id,g.alias]));
 const person=id=>{const alias=roomById.get(id)||'',name=rosterById.get(id)||first(alias)||'Guest',num=alias.split('/')[0].replace('Guest','').trim();return `<li title="${esc(name)}">${num?`<i aria-hidden="true">#${esc(num)}</i>`:''}<span>${esc(short(name))}</span></li>`};
 const cols=p?p.schedule.map((r,ri)=>{const n=ri+1,isLive=n===h.round&&running,done=n<h.round||(n===h.round&&!running),isNext=n===next;return `<section class="nx-round ${isLive?'live':isNext&&!done?'next':''}" aria-label="${L()} ${n}"><header><b>${L()} ${n}</b><span class="nx-label">${isLive?`Live · <span data-until="${h.roundEndsAt}">${mmss(h.roundEndsAt-now())}</span>`:done?'Done':isNext?'Up next':'Planned'}</span></header><div class="body">${r.map((t,ti)=>`<div class="nx-tbl"><h5><span>Table ${ti+1}</span><span>${t.length}</span></h5><ul>${t.map(person).join('')}</ul></div>`).join('')}</div></section>`}).join(''):'';
 return head('Room · '+L()+'s',L()+'s.',`<div class="nx-actions" style="margin:0">${actions}</div>`)+banner+
 (st.w.event.phase==='upcoming'&&mode==='checked-in'?'<div class="nx-banner red"><p>Groups with checked-in guests open at doors. You can draft with everyone booked now.</p></div>':'')+
 settings+
 (p?(p.trimmed?'<div class="nx-banner"><p>Future groups need a new plan. Previous plan metrics are no longer current.</p></div>':metrics(p.metrics,new Set(p.schedule.flat(2)).size))+`<div class="nx-rounds">${cols}</div><p class="nx-legend">Guests see only their own table. Interest and skill picks stay private; you see totals. Planner: ${esc(p.algorithm||p.engine||'')}.</p>`:`<div class="nx-empty">No plan yet. Choose table size and rounds, then plan.${f.checked<2&&mode==='checked-in'?' At least two checked-in guests are needed.':''}</div>`);
}
function bindGroups(){
 const lim={size:[2,12],rounds:[1,12],minutes:[1,60]};
 document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.step,v=Number($(id).textContent)+Number(b.dataset.d);st[id]=Math.min(id==='rounds'?Math.max(1,12-(st.h.round||0)):lim[id][1],Math.max(lim[id][0],v));st.groupDirty=true;show(true)}));
 document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(b.getAttribute('aria-pressed')==='true')return;st.mode=b.dataset.mode;st.groupDirty=true;show(true)}));
 document.querySelectorAll('[data-engine]').forEach(b=>b.addEventListener('click',()=>{if(b.getAttribute('aria-pressed')==='true')return;st.engine=b.dataset.engine;st.groupDirty=true;show(true)}));
 const val=id=>Number($(id).textContent),mode=()=>document.querySelector('[data-mode][aria-pressed="true"]')?.dataset.mode||'checked-in',engine=()=>document.querySelector('[data-engine][aria-pressed="true"]')?.dataset.engine||'oago9';
 document.querySelectorAll('#g-plan,#g-plan-arrived').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{try{await api('plan',{mode:b.id==='g-plan-arrived'?'checked-in':mode(),size:val('size'),rounds:val('rounds'),engine:engine()})}catch(x){if(x.status===409&&/safe group draft/i.test(x.message)){toast('No safe plan at this table size. Try fewer people per table; blocks remain protected.',true);return}throw x}st.mode=null;st.groupDirty=false;await load();show();toast('Plan ready. Review the tables, then start round 1.')})));
 $('g-repair')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(st.h.roundEndsAt>now()&&!st.h.paused&&!confirm('This ends the round on now and plans new tables for the rest of the night. Continue?'))return;await api('repair-plan',{size:val('size'),rounds:val('rounds'),engine:engine()});st.groupDirty=false;st.rounds=null;await load();show();toast('Next rounds re-planned with everyone checked in.')}));
 $('g-apply')?.addEventListener('click',e=>{if(st.h.round){if(st.h.roundEndsAt>now()&&!st.h.paused&&!confirm('End the current round and replace only upcoming rounds?'))return;busy(e.currentTarget,async()=>{await api('repair-plan',{size:val('size'),rounds:val('rounds'),engine:engine()});st.groupDirty=false;st.rounds=null;await load();show();toast('Upcoming rounds updated.')})}else busy(e.currentTarget,async()=>{await api('plan',{mode:mode(),size:val('size'),rounds:val('rounds'),engine:engine()});st.groupDirty=false;await load();show();toast('Plan updated.')})});
 $('g-publish')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(st.groupDirty)throw new ApiError('Apply the changed plan settings before starting a round.',409);const h=st.h,running=h.round&&h.roundEndsAt>now()&&!h.paused;if(running&&!confirm('End round '+h.round+' early and move everyone now?'))return;
  try{const r=await api('publish',{round:h.round+1,expectedRevision:h.plan?.revision??0,minutes:val('minutes')});await load();show();toast(L()+' '+r.round+' is live. Guests see their table now.')}catch(x){if(x.status===409){await load();show();toast('The plan changed. Review the new tables, then start the round.',true);return}throw x}}));
}

// ---------- Seating ----------
const short=n=>{const p=String(n).trim().split(/\s+/);return p.length>1?p[0]+' '+Array.from(p.at(-1))[0]+'.':p[0]};
function seats(){
 const s=st.seat?.seating,f=F();if(!st.seat)return head('Before · Seating','Seating.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 const guests=new Map((st.seat.guests||[]).map(g=>[g.id,g])),av=st.seat.availability||{},options=st.seatOptions?.options||[],choice=(row,seat)=>options.find(o=>o.row===row&&o.seat===seat),unassigned=[...guests.values()].filter(g=>!s?.slots.includes(g.id));
 const sugPer=f.total>192?5:6,sugRows=Math.min(Math.floor(200/sugPer),Math.max(1,Math.ceil(Math.max(f.total,1)*1.1/sugPer)));
 const form=`<form class="nx-controls" id="sf"><label>Rows<input class="nx-search" style="margin:0;width:100px" id="sr" inputmode="numeric" value="${s?.rows||sugRows}"></label><label>Seats per row<input class="nx-search" style="margin:0;width:100px" id="sp" inputmode="numeric" value="${s?.perRow||sugPer}"></label><button class="btn btn--ghost" ${s?.published?'disabled title="Published layouts are locked"':''}>${s?'Re-draft seats':'Draft seats'}</button><span class="ui-fine" style="margin:0">${f.total} passes. Leave a few spare seats.</span></form>`;
 if(!s)return head('Before · Seating','Seating.',showVenuePreview()?'<button type="button" class="btn btn--sm btn--ghost" id="nx-venue-open">3D venue preview</button>':'')+'<p class="ui-fine">Draft privately, then publish. Guests can see their seat before check-in.</p>'+form+'<div class="nx-empty">No seating yet. Enter the real rows and seats in the room, then draft.</div>';
 const pendingMove=st.seatMove,preview=pendingMove?.preview,ghost=pendingMove?.ghost;
 const visualSlots=preview&&s.revision===pendingMove.revision&&s.slots[preview.from]===preview.id&&!s.slots[preview.to]?s.slots.slice():s.slots;
 if(visualSlots!==s.slots){visualSlots[preview.from]=null;visualSlots[preview.to]=preview.id}
 let rows='';for(let r=0;r<s.rows;r++){rows+=`<div class="nx-srow"><span>R${r+1}</span>`;for(let c=0;c<s.perRow;c++){const i=r*s.perRow+c,id=visualSlots[i],g=guests.get(id),pendingSeat=visualSlots!==s.slots&&i===preview.to,checking=ghost?.to===i&&s.revision===pendingMove.revision&&!id,lbl='R'+(r+1)+'-'+String(c+1).padStart(2,'0');rows+=g?`<button draggable="${!pendingMove}" class="nx-seat ${pendingSeat?'nx-seat-pending ':''}${g.checkedIn?'in':'reserved'} ${st.sel===g.code?'sel':''} ${choice(r+1,c+1)?(choice(r+1,c+1).advice==='different'?'seat-caution':options.indexOf(choice(r+1,c+1))<3?'suggested best':'suggested'):''}" data-seat-position="${r+1},${c+1}" data-seat-guest="${esc(g.code)}" aria-label="Seat ${lbl}, ${esc(g.name)}, ${pendingSeat?'move pending':g.checkedIn?'checked in':'reserved'}" aria-pressed="${st.sel===g.code}"><small>${lbl}</small><b title="${esc(g.name)}">${esc(short(g.name))}</b></button>`:`<button class="nx-seat empty ${checking?'nx-seat-checking ':''}${choice(r+1,c+1)?(choice(r+1,c+1).advice==='different'?'seat-caution':options.indexOf(choice(r+1,c+1))<3?'suggested best':'suggested'):''}" data-seat-position="${r+1},${c+1}" data-seat-empty="${r+1},${c+1}" ${st.sel?'':'tabindex="-1"'} aria-label="${checking?'Checking seat ':'Empty seat '}${lbl}"><small>${lbl}</small><b class="nx-muted">${checking?'Checking…':choice(r+1,c+1)?(choice(r+1,c+1).advice==='different'?'Review':'Suggested'):st.sel?'Unavailable':'Open'}</b></button>`}rows+='</div>'}
 const m=s.metrics;const seatTools='<div class="nx-seat-strip"><div><b>'+esc(String(av.remaining??0))+' unreserved</b><span>'+esc(String(av.capacity??s.rows*s.perRow))+' chairs · '+esc(String(av.graceMinutes??30))+' min grace'+(av.canReassign?' · Exchanges open':'')+'</span></div><div class="nx-seat-tools">'+(showVenuePreview()?'<button type="button" class="btn btn--sm btn--ghost" id="nx-venue-open">3D venue preview</button>':'')+'<button class="btn btn--sm btn--ghost" id="seat-policy-edit">Seat settings</button></div></div>';const pending=unassigned.length?'<section class="nx-card nx-seat-unassigned"><h2 class="nx-h3">Guests without seats</h2><ul class="nx-list">'+unassigned.map(g=>'<li><span>'+esc(g.name)+'</span><button class="btn btn--sm btn--ghost" data-seat-assign="'+esc(g.code)+'">Assign</button></li>').join('')+'</ul></section>':'';
 return head('Before · Seating','Seating.',`<div class="nx-actions" style="margin:0">${s.published?'<span class="ui-tag ui-tag--ink">Published</span>':`<button class="btn" id="s-pub" ${s.dirty||s.waiting?'disabled':''}>Publish seats</button>`}${s.dirty?'<button class="btn btn--ghost" id="s-ref">Refresh draft</button>':''}<button class="btn btn--ghost" id="s-csv">Export for ushers</button></div>`)+
 seatTools+`<p class="nx-seat-progress" role="status" id="seat-progress">${esc(pendingMove?.text||'')}</p>`+pending+(s.published?'<p class="ui-fine">Published: guests can see their assigned seats even before check-in.</p>':'<p class="ui-fine">Draft only: guests cannot see these seats until you publish.</p>')+(s.dirty?'<div class="nx-banner"><p>Bookings or preferences changed since this draft. Refresh it before publishing.</p></div>':'')+(s.waiting?`<div class="nx-banner red"><p>${s.waiting} pass${s.waiting>1?'es have':' has'} no seat. ${s.published?'Assign an open chair, or add rows only if the venue has physical space.':'Add rows or seats, then re-draft.'}</p></div>`:'')+(s.published?(s.waiting?`<form class="nx-controls" id="sg"><label>Rows<input class="nx-search" style="margin:0;width:100px" id="sgr" inputmode="numeric" value="${s.rows+Math.ceil(s.waiting/s.perRow)}"></label><button class="btn">Add rows for walk-ins</button><span class="ui-fine" style="margin:0">Seated guests keep their seats. New rows go at the back, ${s.perRow} seats each.</span></form>`:''):form)+
 `<div class="nx-grid" style="grid-template-columns:minmax(0,1fr) 300px;align-items:start" id="seatgrid"><div class="nx-room-wrap">${dragGuide()}<div class="nx-room" style="--nx-row-seats:${Number(s.perRow)};overflow-x:auto"><div class="nx-stage">Stage</div>${rows}</div><ul class="nx-seatkey" aria-label="Seat key"><li><i class="k-in"></i>Checked in</li><li><i class="k-res"></i>Reserved</li><li><i class="k-open"></i>Open</li>${st.sel?'<li><i class="k-sug"></i>OAGO suggestion</li><li><i class="k-cau"></i>Review first</li>':'<li><i class="k-sel"></i>Selected</li>'}</ul></div>
 <div class="nx-grid" style="align-content:start">${st.sel?`<div class="nx-card nx-card--yellow" id="seat-action-panel"><p class="nx-label">Moving</p><h2 class="nx-h3" id="seat-moving-name" tabindex="-1" style="margin-top:8px;overflow-wrap:anywhere">${esc([...guests.values()].find(g=>g.code===st.sel)?.name||'')}</h2><p>Choose a blue suggestion. Amber means no shared interests were recorded. Restricted seats cannot be used.</p><div class="nx-actions">${options.slice(0,3).map(o=>`<button class="btn btn--sm btn--ink" data-suggest-seat="${o.row},${o.seat}" title="${esc(o.reason)}">${esc(o.label)}${o.swap?' · exchange':''}</button>`).join('')}<button class="btn btn--sm btn--ghost" id="s-cancel">Cancel</button></div></div>`:st.seatReceipt?seatReceiptCard(st.seatReceipt):'<div class="nx-card"><p class="nx-label">Move someone</p><p id="seat-drag-hint" role="status">Drag a guest, or select them for OAGO suggestions.</p></div>'}
 <div class="nx-card"><h2 class="nx-h3">How it was placed</h2><ul class="nx-todo">${m&&!s.dirty&&Number.isInteger(m.compatibleAnchors)&&Number.isInteger(m.eligible)&&m.eligible>0&&Number.isInteger(m.anchors)&&m.anchors>=0&&m.anchors<=m.eligible?`<li class="ok"><i>✓</i><div><b>${m.anchors} of ${m.eligible}</b><small>guests with interests shared one with a neighbour in the plan</small></div><span></span></li>`:''}<li class="${s.waiting?'':'ok'}"><i>${s.waiting?'!':'✓'}</i><div><b>${s.waiting} waiting</b><small>${s.waiting?'need a seat':'every pass has a seat'}</small></div><span></span></li><li class="ok"><i>✓</i><div><b>Blocks respected</b><small>checked on the server before every change</small></div><span></span></li></ul><p class="ui-fine">${s.rows} rows × ${s.perRow} seats. ${s.published?'New passes get a safe open seat when one exists.':'Publish when it looks right.'}</p></div></div></div>
 <style>@media(max-width:900px){#seatgrid{grid-template-columns:1fr!important}}</style>`;
}
function seatReceiptCard(r){
 const title=r.status==='assigned'?'Seat assigned':r.status==='unknown'?'Not confirmed':'Seat not changed';
 return `<div class="nx-card nx-seat-receipt" id="seat-action-panel" style="--seat-action-height:${r.height}px"><p class="nx-label">${title}</p><h2 class="nx-h3">${esc(r.name)}</h2><p>${r.status==='assigned'?'Assigned to '+esc(r.label)+'.':'Check the current map before trying again.'}</p><div class="nx-actions"><button class="btn btn--sm btn--ghost" id="seat-receipt-view">Show guest</button></div></div>`
}
const guestSeatControl=code=>[...app.querySelectorAll('[data-seat-guest],[data-seat-assign]')].find(b=>(b.dataset.seatGuest||b.dataset.seatAssign)===code);
const focusSeat=code=>guestSeatControl(code)?.focus({preventScroll:true});
async function chooseSeatGuest(code){if(st.seatMove)return;st.seatReceipt=null;st.sel=code;st.seatOptions=null;try{const d=await api('seat-options',{code});if(st.sel!==code)return;st.seatOptions=d;show(true);const heading=$('seat-moving-name'),bounds=heading?.getBoundingClientRect(),visible=bounds&&bounds.top>=0&&bounds.bottom<=window.innerHeight;if(visible)heading.focus({preventScroll:true});else focusSeat(code);if(!d.options.length)toast('No safe alternative seats right now.',true);else if(!visible)toast('Seat suggestions ready. Choose a highlighted seat.')}catch(e){if(st.sel!==code)return;st.sel=null;show(true);focusSeat(code);toast(e.message,true)}}
const dragMarks=['nx-drag-top','nx-drag-fit','nx-drag-open','nx-drag-swap','nx-drag-caution','nx-drag-unavailable','nx-drag-source'];
const dragLegend=[['top','Top fit'],['fit','Fits'],['open','Open'],['swap','Exchange'],['caution','Review'],['unavailable','Blocked']];
function dragGuide(){return '<div class="nx-seat-guide" aria-label="Seat move guide"><p id="seat-map-advice" role="status" aria-atomic="true">Drag a guest to see seat guidance.</p><ul aria-label="OAGO seat guidance key">'+dragLegend.map(([kind,label])=>'<li class="nx-drag-'+kind+'">'+label+'</li>').join('')+'</ul></div>'}
function dragStatus(text,active=true){const p=$('seat-map-advice');if(p){if(p.textContent!==text)p.textContent=text;p.parentElement?.classList.toggle('is-active',active)}}
function markDragChoices(d,source){
 const options=new Map(d.options.map(o=>[o.row+','+o.seat,o]));
 const reasons=new Map((d.unavailable||[]).map(o=>[o.row+','+o.seat,o.reason]));
 const top=d.options.filter(o=>!o.swap&&o.advice==='match').slice(0,3);
 document.querySelectorAll('.nx-room [data-seat-position]').forEach(x=>{
  const o=options.get(x.dataset.seatPosition);
  const kind=x===source?'source':!o?'unavailable':o.advice==='different'?'caution':o.swap?'swap':o.advice==='match'?top.includes(o)?'top':'fit':'open';
  const label=kind==='source'?'Moving':(dragLegend.find(([k])=>k===kind)?.[1]||'Review');
  const reason=x===source?'Current seat':o?.reason||reasons.get(x.dataset.seatPosition)||'This seat is unavailable';
  x.classList.add('nx-drag-'+kind);x.dataset.dragLabel=label;x.dataset.dragReason=reason;
  x.dataset.dragBaseLabel=x.getAttribute('aria-label')||'';x.dataset.dragBaseTitle=x.getAttribute('title')||'';
  x.setAttribute('aria-label',x.dataset.dragBaseLabel+', '+label+': '+reason);x.title=reason;
 });
 dragStatus(d.options.length?'Seat guidance is ready. Choose a seat.':'No valid destination. Release to cancel.');
 const hovered=document.querySelector('.nx-room .drop-target');
 if(hovered)dragStatus(hovered.dataset.dragLabel+': '+hovered.dataset.dragReason);
}
function clearDragMarks(){
 document.querySelectorAll('.nx-room .drop-target,.nx-room [data-drag-label]').forEach(x=>{
  x.classList.remove('drop-target',...dragMarks);
  if(x.hasAttribute('data-drag-label')){
   if(x.dataset.dragBaseLabel)x.setAttribute('aria-label',x.dataset.dragBaseLabel);else x.removeAttribute('aria-label');
   if(x.dataset.dragBaseTitle)x.title=x.dataset.dragBaseTitle;else x.removeAttribute('title');
   for(const k of ['dragLabel','dragReason','dragBaseLabel','dragBaseTitle'])delete x.dataset[k];
  }
 });
 dragStatus('Drag a guest to see seat guidance.',false);
}
async function performSeatMove(code,row,seat,drag=null){
 if(!code||st.seatMove)return;
 const current=st.seat?.seating, guest=st.seat?.guests?.find(g=>g.code===code);
 if(!current||!guest)return;
 const from=current.slots.indexOf(guest.id),to=(row-1)*current.perRow+seat-1;
 if(to===from)return toast('This is their current seat.');
 const fast=drag&&drag.event===st.event&&drag.epoch===st.loadEpoch&&drag.revision===current.revision;
 const known=fast?drag.value:st.sel===code?st.seatOptions:null;
 const candidate=known?.options?.find(x=>x.row===row&&x.seat===seat);
 const hint=(fast||known?.revision===current.revision&&candidate)&&(!known||known.revision===current.revision)&&from>=0&&to>=0&&to<current.slots.length&&!current.slots[to]&&(!known||candidate&&!candidate.swap&&candidate.advice!=='different')?{from,to,id:guest.id}:null;
 const op={event:st.event,epoch:++st.loadEpoch,revision:current.revision,preview:known?hint:null,ghost:known?null:hint,text:'Checking the seat…'};
 const receiptHeight=from<0?Math.ceil($('seat-action-panel')?.getBoundingClientRect().height||0):0;
 const receipt=receiptHeight?{code,name:guest.name,label:'R'+row+'-'+String(seat).padStart(2,'0'),height:receiptHeight,status:'unknown'}:null;
 st.seatMove=op;
 const active=()=>st.seatMove===op&&st.event===op.event&&st.view==='seats'&&st.loadEpoch===op.epoch;
 const message=txt=>{op.text=txt;if($('seat-progress'))$('seat-progress').textContent=txt};
 const undoPreview=()=>{if(!op.preview&&!op.ghost)return;op.preview=null;op.ghost=null;show(true)};
 let saved=false,restoreFocus=!drag;
 show(true);
 try{
  const d=known||(fast?await drag.promise:await api('seat-options',{code}));
  if(!active())return;
  if(!d)throw drag?.error||new ApiError('Could not check the seat. Try again.',0);
  if(d.revision!==op.revision)throw new ApiError('The seating map changed. Review the latest seats before moving anyone.',409);
  const m=d.options.find(x=>x.row===row&&x.seat===seat);
  if(!m){undoPreview();toast(d.unavailable?.find(x=>x.row===row&&x.seat===seat)?.reason||'This seat is unavailable.',true);return}
  if(m.advice==='different'||m.swap)undoPreview();
  if(m.advice==='different'&&!confirm('OAGO: '+m.reason+' Continue with this safe seat?'))return;
  if(m.swap&&!confirm('Exchange reserved seats? The absent guest keeps seat '+m.replacement+'. Their live pass will update.'))return;
  if(!active())return;
  if(op.ghost){op.preview=op.ghost;op.ghost=null;show(true)}
  message('Saving the move…');
  const result=await api('seat-move',{code,row,seat,expectedRevision:d.revision,swap:m.swap,confirmed:m.swap,acceptAdvice:m.advice==='different'});
  if(!active())return;
  if(!result?.seating)throw new ApiError('Could not confirm the move.',0);
  st.seat={...st.seat,seating:result.seating};op.preview=null;st.sel=null;st.seatOptions=null;saved=true;
  if(receipt&&result.seating.slots[to]===guest.id)st.seatReceipt={...receipt,status:'assigned'};
  toast('Seat moved.');
 }catch(e){
  if(!active())return;
  st.sel=null;st.seatOptions=null;undoPreview();
  const uncertain=!e.status||e.status>=500;
  message(uncertain?'Checking whether the move saved…':'Refreshing the seating map…');
  try{await load();if(active()){
   const seated=st.seat?.seating?.slots[to]===guest.id;
   if(receipt)st.seatReceipt={...receipt,status:seated?'assigned':'retry'};
   toast(uncertain?(seated?'Seat moved; confirmed on the refreshed map.':'The move was not saved. Review the refreshed seating map.'):e.message,!uncertain||!seated);
  }}catch{if(active()){if(receipt)st.seatReceipt={...receipt,status:uncertain?'unknown':'retry'};toast(uncertain?'Could not confirm the move. Refresh the map before trying again.':e.message,true)}}
 }finally{
  if(active()){st.seatMove=null;show(true);if(restoreFocus)focusSeat(code);
   if(saved)load().then(()=>{if(!busyUI()&&st.view==='seats'&&st.event===op.event&&st.loadEpoch===op.epoch){const restore=document.activeElement?.dataset.seatGuest===code;show(true);if(restore)focusSeat(code)}}).catch(()=>{});
  }
 }
}
const showVenuePreview=()=>can('host')&&!!st.signed&&['demo-001','demo-002'].includes(st.event);
function openVenuePreview(){
 const event=st.event,epoch=st.loadEpoch;if(!showVenuePreview())return;
 let scene=null;
 const panel=overlay(`<div class="in nx-venue-dialog">
 <header class="nx-venue-head"><div><p class="nx-label">Demo only · Mango Road, Kumasi</p><h2 class="nx-h2">Los Barbados in 3D</h2></div><button class="btn btn--ghost btn--sm" type="button" data-close autofocus>Close</button></header>
 <p class="ui-fine">Photo-inspired preview. Building dimensions, chair spacing and sightlines are approximate. This does not change any seats.</p>
 <p id="nx-venue-status" class="ui-fine" role="status">Loading the venue…</p>
 <canvas id="nx-venue-canvas" role="img" aria-label="Illustrative 3D view of the open-air courtyard with timber pergolas, warm string lights, planters and your demo chair layout" hidden></canvas>
 <div id="nx-venue-tools" class="nx-venue-tools" hidden><div class="nx-seg" role="group" aria-label="Camera view"><button type="button" data-vp-view="overview" aria-pressed="true">Overview</button><button type="button" data-vp-view="eye" aria-pressed="false">Guest view</button></div>
 <div class="nx-seg" role="group" aria-label="Rotate and zoom"><button type="button" data-vp-turn="-1" aria-label="Rotate left">←</button><button type="button" data-vp-turn="1" aria-label="Rotate right">→</button><button type="button" data-vp-zoom="-1" aria-label="Zoom in">+</button><button type="button" data-vp-zoom="1" aria-label="Zoom out">−</button></div></div></div>`,'seat-pop',()=>scene?.dispose());
 panel.el.setAttribute('aria-label','Los Barbados in 3D');
 const gate=()=>panel.el.isConnected&&st.event===event&&st.loadEpoch===epoch&&st.view==='seats';
 api('seat-preview').then(async d=>{
  if(!gate())return panel.close();if(d.model!=='los-barbados-v1')throw Error('Venue preview unavailable');
  const {mountVenuePreview}=await import('/api/pass/'+event+'/seat-model');if(!gate())return panel.close();
  const canvas=$('nx-venue-canvas');canvas.hidden=false;scene=mountVenuePreview(canvas,d);$('nx-venue-tools').hidden=false;
  $('nx-venue-status').textContent='Drag to rotate, or use the controls below.';
  const views=[...panel.el.querySelectorAll('[data-vp-view]')];
  views.forEach(b=>b.addEventListener('click',()=>{scene.view(b.dataset.vpView);views.forEach(v=>v.setAttribute('aria-pressed',String(v===b)))}));
  panel.el.querySelectorAll('[data-vp-turn]').forEach(b=>b.addEventListener('click',()=>scene.turn(Number(b.dataset.vpTurn)*.22)));
  panel.el.querySelectorAll('[data-vp-zoom]').forEach(b=>b.addEventListener('click',()=>scene.zoom(Number(b.dataset.vpZoom)*1.65)));
 }).catch(()=>{if(gate()){$('nx-venue-canvas').hidden=true;$('nx-venue-status').textContent='The preview could not load. Close this window to return to the seating map.'}});
}
function bindSeats(){
 $('seat-receipt-view')?.addEventListener('click',()=>{
  const code=st.seatReceipt?.code,target=code&&guestSeatControl(code);
  if(!target){toast('This guest is no longer on the current seating list.',true);return}
  target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});target.focus({preventScroll:true});
 });
 $('nx-venue-open')?.addEventListener('click',openVenuePreview);
 $('seat-policy-edit')?.addEventListener('click',()=>{const av=st.seat.availability||{},o=overlay('<form class="in" id="seat-policy"><div class="nx-row"><h2 class="nx-h2">Seat settings</h2><button type="button" class="nx-link" data-close>Close ×</button></div><label class="ui-field">Grace period after doors (minutes)<input id="seat-grace" type="number" min="0" max="180" required value="'+Number(av.graceMinutes??30)+'"></label><p>After this time, an absent guest can change seats only if another safe chair remains reserved for them. Their pass stays valid.</p><p class="nx-err" id="policy-err" role="alert"></p><div class="nx-actions"><button type="button" class="btn btn--ghost" data-close>Cancel</button><button class="btn">Save</button></div></form>','guest-pop');o.el.setAttribute('aria-label','Seat settings');$('seat-policy').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{const saved=await api('seat-policy',{graceMinutes:Number($('seat-grace').value)});st.seat.availability=saved.availability;st.w.seatAvailability=saved.availability;try{await load()}catch{}o.close();show(true);toast('Seat settings saved.')}catch(x){if($('policy-err'))$('policy-err').textContent=x.message;else toast(x.message,true)}})})});

 document.querySelectorAll('[data-suggest-seat]').forEach(b=>b.addEventListener('click',()=>{const [row,seat]=b.dataset.suggestSeat.split(',').map(Number);performSeatMove(st.sel,row,seat)}));
 document.querySelectorAll('[data-seat-assign]').forEach(b=>b.addEventListener('click',()=>chooseSeatGuest(b.dataset.seatAssign)));
 document.querySelectorAll('[data-seat-position]').forEach(b=>{
  b.addEventListener('dragover',e=>{const drag=st.seatDrag;if(!drag||st.seatMove)return;
   if(drag.stale||drag.error){e.dataTransfer.dropEffect='none';return}
   e.preventDefault();if(b.classList.contains('drop-target'))return;
   app.querySelector('.nx-room .drop-target')?.classList.remove('drop-target');b.classList.add('drop-target');
   dragStatus(b.dataset.dragLabel?b.dataset.dragLabel+': '+b.dataset.dragReason:'Checking seats with OAGO…');
  });
  b.addEventListener('dragleave',e=>{if(!e.relatedTarget||!b.contains(e.relatedTarget))b.classList.remove('drop-target')});
  b.addEventListener('drop',e=>{
   const drag=st.seatDrag;if(!drag||st.seatMove||drag.code!==e.dataTransfer.getData('text/plain'))return;
   e.preventDefault();const [row,seat]=b.dataset.seatPosition.split(',').map(Number);
   st.seatDrag=null;st.dragging=false;clearDragMarks();performSeatMove(drag.code,row,seat,drag);
  });
 });
 document.querySelectorAll('[data-seat-guest]').forEach(b=>{
  b.addEventListener('dragstart',e=>{
   if(st.seatMove||!st.seat?.seating){e.preventDefault();return}
   const code=b.dataset.seatGuest,drag={code,event:st.event,epoch:st.loadEpoch,revision:st.seat.seating.revision};
   st.seatDrag=drag;st.dragging=true;dragStatus('Checking seats with OAGO…');
   e.dataTransfer.setData('text/plain',code);e.dataTransfer.effectAllowed='move';
   drag.promise=api('seat-options',{code}).then(d=>{
    drag.value=d;
    if(st.seatDrag!==drag||st.loadEpoch!==drag.epoch)return d;
    if(d.revision!==drag.revision){drag.stale=true;app.querySelector('.nx-room .drop-target')?.classList.remove('drop-target');dragStatus('Seating changed. Release to refresh.');return d}
    markDragChoices(d,b);return d;
   }).catch(e=>{drag.error=e;if(st.seatDrag===drag&&st.loadEpoch===drag.epoch){app.querySelector('.nx-room .drop-target')?.classList.remove('drop-target');dragStatus('Could not check seats. Release and try again.')}return null});
  });
  b.addEventListener('dragend',()=>{
   const drag=st.seatDrag;if(drag?.code!==b.dataset.seatGuest)return;
   st.seatDrag=null;st.dragging=false;clearDragMarks();
   if(drag.stale&&drag.event===st.event&&drag.epoch===st.loadEpoch)load().then(()=>{if(st.loadEpoch===drag.epoch&&st.view==='seats'&&!busyUI())show(true)}).catch(()=>{if(st.loadEpoch===drag.epoch&&st.view==='seats')toast('Could not refresh seating. Try again when connected.',true)});
  });
 });
 $('sg')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{const rows=Number($('sgr').value);await api('seat-plan',{rows,perRow:st.seat.seating.perRow});await load();show();toast('Rows added. Walk-ins have seats now.')})});
 $('sf')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{const rows=Number($('sr').value),perRow=Number($('sp').value);if(!Number.isInteger(rows)||!Number.isInteger(perRow))throw new ApiError('Use whole numbers.',400);await api('seat-plan',{rows,perRow});await load();show();toast('Draft ready. Check it, then publish.')})});
 $('s-pub')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!confirm('Publish seats? Guests see their seat right away.'))return;try{await api('seat-publish',{expectedRevision:st.seat.seating.revision});await load();show();toast('Seats published.')}catch(x){if(x.status===409){await load();show();toast('Seating changed. Review the new draft, then publish.',true);return}throw x}}));
 $('s-ref')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('seat-refresh',{});await load();show();toast('Draft refreshed.')}));
 $('s-cancel')?.addEventListener('click',()=>{const code=st.sel;st.sel=null;st.seatOptions=null;show(true);focusSeat(code)});
 document.querySelectorAll('[data-seat-guest]').forEach(b=>b.addEventListener('click',()=>{if(st.seatMove)return;if(st.sel&&st.sel!==b.dataset.seatGuest){const [row,seat]=b.dataset.seatPosition.split(',').map(Number);performSeatMove(st.sel,row,seat);return}const g=st.seat.guests.find(x=>x.code===b.dataset.seatGuest);if(!g)return;const label=b.querySelector('small')?.textContent||'';const o=overlay(`<div class="in nx-seat-detail"><p class="nx-label">Seat ${esc(label)}</p><h2 class="nx-h2">${esc(g.name)}</h2><p>${g.checkedIn?'Checked in':'Not checked in'}</p><div class="nx-actions"><button class="btn btn--ghost" data-close>Close</button><button class="btn" id="seat-pick">Suggest a seat</button></div></div>`,'seat-pop');o.el.setAttribute('aria-label','Guest seating details');o.el.addEventListener('click',e=>{if(e.target===o.el)o.close()});$('seat-pick').addEventListener('click',()=>{o.close();chooseSeatGuest(g.code)})}));
 document.querySelectorAll('[data-seat-empty]').forEach(b=>b.addEventListener('click',()=>{if(!st.sel)return;const [row,seat]=b.dataset.seatEmpty.split(',').map(Number);busy(b,()=>performSeatMove(st.sel,row,seat))}));

 $('s-csv')?.addEventListener('click',()=>{
 const o=overlay(`<div class="in"><h2 class="nx-h2">Usher seating plan</h2><p>Download a printable room map or the CSV list. Only share with your event team.</p><div class="nx-actions"><button class="btn" id="s-png">Download picture (PNG)</button><button class="btn btn--ghost" id="s-list">Download CSV</button><button class="btn btn--ghost" data-close>Close</button></div></div>`);
 $('s-list').addEventListener('click',()=>{const s=st.seat.seating,g=new Map(st.seat.guests.map(x=>[x.id,x]));const rows=[['Seat','Name','Checked in']];s.slots.forEach((id,i)=>{const x=g.get(id);rows.push(['R'+(Math.floor(i/s.perRow)+1)+'-'+String(i%s.perRow+1).padStart(2,'0'),x?.name||'OPEN',x?.checkedIn?'yes':'no'])});download('offscript-'+st.event+'-seats.csv',rows.map(r=>r.map(csvCell).join(',')).join('\r\n'))});
 $('s-png').addEventListener('click',()=>{const s=st.seat.seating,g=new Map(st.seat.guests.map(x=>[x.id,x])),e=st.w.event,c=document.createElement('canvas'),cellW=240,cellH=112,margin=42;c.width=2*margin+68+s.perRow*cellW;c.height=220+s.rows*cellH;const ctx=c.getContext('2d');if(!ctx)return toast('Image export unavailable on this device.',true);
 ctx.fillStyle='#faf4e7';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#161616';ctx.font='bold 38px Arial';ctx.fillText('OFFSCRIPT / USHER SEATING',margin,55);ctx.font='22px Arial';ctx.fillText(e.title+' '+e.edition+' · '+(e.pilot?'PILOT / TEST':e.eventDate||'Date TBC')+' · '+(s.published?'Published':'Draft'),margin,92,c.width-2*margin);
 ctx.fillRect(margin,116,c.width-2*margin,48);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 22px Arial';ctx.fillText('STAGE / FRONT',c.width/2,148);ctx.textAlign='left';
 for(let r=0;r<s.rows;r++){const y=182+r*cellH;ctx.fillStyle='#161616';ctx.font='bold 22px Arial';ctx.fillText('R'+(r+1),margin,y+36);for(let k=0;k<s.perRow;k++){const p=g.get(s.slots[r*s.perRow+k]),x=margin+68+k*cellW;ctx.fillStyle=p?(p.checkedIn?'#c7edb0':'#fffdf4'):'#f0e9d9';ctx.fillRect(x,y,cellW-8,cellH-8);ctx.strokeStyle='#161616';ctx.lineWidth=2;ctx.strokeRect(x,y,cellW-8,cellH-8);ctx.fillStyle='#161616';ctx.font='18px Arial';ctx.fillText('R'+(r+1)+' / S'+(k+1),x+12,y+25);ctx.font='bold 20px Arial';const words=(p?.name||'OPEN').split(/\s+/);let lines=[''];for(const word of words){const j=lines.length-1;if(ctx.measureText(lines[j]+' '+word).width>cellW-28&&lines[j])lines.push(word);else lines[j]+=(lines[j]?' ':'')+word}if(lines.length>2)lines=[lines[0],lines.slice(1).join(' ')];lines.forEach((line,j)=>ctx.fillText(line,x+12,y+54+j*23,cellW-28))}}
 c.toBlob(blob=>{if(!blob)return toast('Could not create the image.',true);const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='offscript-'+st.event+'-seating.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)},'image/png')});
 });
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
 const issued=st.issued?.passes?.length&&Date.now()-st.issued.at<15*60000?`<div class="nx-card nx-card--yellow" id="issued"><p class="nx-label">Pass ready</p>${st.issued.passes.map(p=>`<div class="nx-row" data-issued-id="${esc(p.id)}" style="flex-wrap:wrap;margin-top:10px"><div><h2 class="nx-h3">${esc(p.name)}</h2><p style="margin:4px 0 0">Code ${esc(p.code)}</p></div><div class="nx-actions" style="margin:0"><a class="btn btn--sm btn--ink" target="_blank" rel="noopener" href="${esc(waLink(p.phone,message(p)))}">Send on WhatsApp</a><button class="btn btn--sm btn--ghost" data-copy="${esc(p.id)}">Copy message</button></div></div>`).join('')}<p class="ui-fine" style="color:var(--ink)">Send it only to them. The link opens their pass.</p></div>`:'';
 const formOpen=st.bookingPane==='form';
 return head('Before · Bookings','Bookings.',`<button type="button" id="booking-toggle" class="btn btn--sm${formOpen?' btn--ghost':''}" aria-controls="issue" aria-expanded="${formOpen}">${icon('i-plus')}<span>${formOpen?'Hide form':'New pass'}</span></button>`)+`<div id="bkgrid" class="nx-booking-workspace">
 <form class="nx-card nx-form" id="issue" aria-labelledby="issue-title" ${formOpen?'':'hidden'} novalidate><h2 class="nx-h3" id="issue-title">New pass</h2>
  <div id="gl"><div class="nx-2" data-guest><label class="ui-field">Guest name<input name="n" required autocomplete="off"></label><label class="ui-field">WhatsApp number<input name="p" inputmode="tel" required autocomplete="off" placeholder="024 000 0000"></label></div></div>
  <button type="button" class="nx-link" id="addg" style="justify-self:start">+ Another guest on this payment</button>
  <div><p class="nx-label" style="margin:0 0 8px">Amount (GH₵, total)</p><div class="nx-seg" style="display:inline-flex;flex-wrap:wrap">${amounts.map(a=>`<button type="button" data-amt="${a}" aria-pressed="false">${a?a:'Free'}</button>`).join('')}</div><input id="amt" class="nx-search" style="margin:8px 0 0;max-width:200px" inputmode="decimal" placeholder="e.g. 70.50" aria-label="Amount in cedis"></div>
  <label class="ui-field">MoMo or payment reference<input id="ref" required autocomplete="off" placeholder="e.g. MOMO 0123456789"></label>
  <label class="ui-check"><input type="checkbox" id="ver"> I checked this payment in the MoMo or bank record.</label>
  <p class="nx-err" id="ierr" role="alert"></p><button class="btn">Issue pass</button></form>
 <section class="nx-booking-list" aria-labelledby="booking-list-title">${issued}<div class="nx-booking-head"><h2 class="nx-h3" id="booking-list-title">Guest list</h2><p class="nx-label">${counts.all} registered · ${counts.in} arrived</p></div>
 <div class="nx-booking-tools"><input class="nx-search" id="bq" placeholder="Search name, code, phone or reference" aria-label="Search guests" value="${esc(st.q)}">
 <div class="nx-filters" role="group" aria-label="Filter guests">${[['all','All'],['in','In'],['wait','Not in'],['off','Revoked']].map(([k,l])=>`<button type="button" data-f="${k}" aria-pressed="${fl===k}">${l} · ${counts[k]}</button>`).join('')}</div></div>
 <ul class="nx-list" id="blist">${list.length?list.slice().reverse().slice(0,200).map(x=>`<li class="nx-booking-row"><button type="button" class="nx-booking-guest" data-guest-open="${esc(x.code)}" aria-label="Open ${esc(x.name)}" aria-describedby="bk-status-${esc(x.code)}"><span class="nx-av c${x.type==='paid'?1:3}" aria-hidden="true">${esc(x.name[0])}</span><span class="nx-booking-person"><b>${esc(x.name)}</b><small>${esc(x.code)}${x.reference?' · '+esc(x.reference):''} · ${x.type==='paid'?'Paid':'Free'}</small></span><span class="nx-pill ${x.revoked?'off':x.checkedIn?'in':''}" id="bk-status-${esc(x.code)}">${x.revoked?'Revoked':x.checkedIn?'In':'Not in'}${icon('i-arrow')}</span></button></li>`).join(''):`<li class="nx-booking-empty">${t.length?'No guests match.':'No guests yet. Use New pass to add your first booking.'}</li>`}</ul></section></div>`;
}
function bindBookings(){
 const form=$('issue'),toggle=$('booking-toggle');
 toggle.addEventListener('click',()=>{
  if(st.issueSubmitting){toast('Finishing this pass…');return}
  const open=form.hidden;st.bookingPane=open?'form':'list';form.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));toggle.querySelector('span').textContent=open?'Hide form':'New pass';toggle.classList.toggle('btn--ghost',open);
  if(open){form.scrollIntoView({block:'nearest',behavior:'instant'});form.querySelector('[name=n]')?.focus({preventScroll:true})}
 });
 document.querySelectorAll('[data-f]').forEach(b=>b.addEventListener('click',()=>{st.filter=b.dataset.f;show(true)}));
 $('bq').addEventListener('input',e=>{st.q=e.target.value;const pos=e.target.selectionStart;show(true);$('bq').focus();$('bq').setSelectionRange(pos,pos)});
 $('addg').addEventListener('click',()=>{$('issue').dataset.dirty='true';const n=document.querySelectorAll('[data-guest]').length;if(n>=12)return toast('Up to 12 guests per payment.',true);$('gl').insertAdjacentHTML('beforeend',`<div class="nx-2 nx-extra-guest" data-guest style="margin-top:12px"><label class="ui-field">Guest ${n+1} name<input name="n" autocomplete="off"></label><label class="ui-field">WhatsApp number<input name="p" inputmode="tel" autocomplete="off"></label><button type="button" class="nx-link" data-remove-guest>Remove guest</button></div>`);$('gl').lastElementChild.querySelector('input').focus()});
 $('gl').addEventListener('click',e=>{const b=e.target.closest('[data-remove-guest]');if(!b)return;b.closest('[data-guest]').remove();[...$('gl').querySelectorAll('[data-guest]')].forEach((row,i)=>{if(i)row.querySelector('label').firstChild.textContent='Guest '+(i+1)+' name'});$('issue').dataset.dirty='true'});
 document.querySelectorAll('[data-amt]').forEach(b=>b.addEventListener('click',()=>{$('issue').dataset.dirty='true';document.querySelectorAll('[data-amt]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('amt').value=b.dataset.amt}));
 document.querySelectorAll('[data-guest-open]').forEach(b=>b.addEventListener('click',()=>guestSheet(b.dataset.guestOpen)));
 document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{const p=st.issued?.passes.find(x=>x.id===b.dataset.copy);if(!p)return toast('This sharing link is no longer available.',true);try{await navigator.clipboard.writeText(message(p));toast('Copied. Paste it in a private chat with them.')}catch{toast('Copy failed. Use Send on WhatsApp.',true)}}));
 $('issue').addEventListener('submit',e=>{e.preventDefault();if(st.issueSubmitting)return;busy(e.submitter,async()=>{const event=st.event,epoch=st.loadEpoch,valid=()=>st.event===event&&st.loadEpoch===epoch&&st.view==='bookings';st.issueSubmitting=true;try{
  const guests=[...document.querySelectorAll('[data-guest]')].map(r=>({name:r.querySelector('[name=n]').value.trim(),phone:normalizePhone(r.querySelector('[name=p]').value)})).filter(g=>g.name||g.phone);
  if(!guests.length)throw new ApiError('Add the guest name and WhatsApp number.',400);
  const bad=guests.find(g=>!g.name||!/^\+?[0-9]{9,15}$/.test(g.phone));if(bad)throw new ApiError('Check the name and number for '+(bad.name||'each guest')+'.',400);
  const amount=Number($('amt').value);if($('amt').value===''||!Number.isFinite(amount)||amount<0||Math.abs(Math.round(amount*100)-amount*100)>1e-6)throw new ApiError('Choose the amount paid (Free for a complimentary pass).',400);
  if(!$('ref').value.trim())throw new ApiError('Enter the MoMo or payment reference.',400);if(!$('ver').checked)throw new ApiError('Tick that you checked the payment.',400);
  const d=await api('issue',{reference:$('ref').value.trim(),amount:Math.round(amount*100),verified:true,guests});if(!valid())return;remember(amount);st.issued={passes:d.passes,at:Date.now()};st.q='';st.bookingPane='list';try{await load()}catch{}if(!valid())return;show();const ready=$('issued');if(ready){ready.tabIndex=-1;ready.scrollIntoView({block:'center',behavior:'instant'});ready.focus({preventScroll:true})}toast(d.passes.length>1?d.passes.length+' passes ready.':'Pass ready. Send it on WhatsApp.');
 }catch(x){if(!valid())return;const msg=!x.status||x.status>=500?'Could not confirm issuance. Search Guest list by payment reference before trying again.':x.message;const err=$('ierr');if(err)err.textContent=msg;else toast(msg,true)}finally{if(valid())st.issueSubmitting=false}})});
}

// ---------- Questions and phones down ----------
function live(){
 const h=st.h;if(!h)return head('Room · Live','Live.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 const polls=h.polls||[],a=h.activity,open=st.w.event.phase==='open';
 const ann=st.w.event.announcement;
 return head('Room · Live','Live room.')+(!open?'<div class="nx-banner red"><p>Live tools open at doors.</p></div>':'')+`<form class="nx-card nx-card--yellow nx-form" id="an" style="margin-bottom:22px"><h2 class="nx-h3">Message every guest</h2>${ann?`<p style="margin:0">Showing now: <b>${esc(ann.text)}</b> <button type="button" class="nx-link" id="an-clear">Take down</button></p>`:''}<div class="nx-codefield nx-codefield--text" style="box-shadow:none"><input id="an-text" maxlength="160" placeholder="Pitches start in 5 minutes. Find your seat." aria-label="Message"><button>Send</button></div><p class="ui-fine" style="color:var(--ink);margin:0">Shows at the top of every guest pass. Keep it short.</p></form>`+
 `<div class="nx-grid nx-g-2" style="align-items:start"><div>${FX().questions?'':'<div class="nx-empty">Live questions are off for this event.</div>'}<form class="nx-card nx-form" id="pf" ${FX().questions?'':'hidden'}><h2 class="nx-h3">Ask the room</h2>
  <label class="ui-field">Question<input id="pq" maxlength="160" required placeholder="Which pitch should get the last slot?"></label>
  <label class="ui-field">Choices, one per line (2 to 6)<textarea id="po" rows="4" placeholder="Choice one&#10;Choice two"></textarea></label>
  <div class="nx-row" style="flex-wrap:wrap"><label class="ui-field" style="min-width:160px">Open for<select id="pd"><option value="120">2 minutes</option><option value="300" selected>5 minutes</option><option value="600">10 minutes</option><option value="1800">30 minutes</option></select></label><button class="btn" ${open?'':'disabled'}>Post question</button></div><p class="nx-err" id="perr" role="alert"></p></form>
  ${polls.length?polls.slice().reverse().map(p=>{const tot=p.counts.reduce((x,y)=>x+y,0);return `<div class="nx-card ${p.closed?'':'nx-card--yellow'}"><div class="nx-row"><p class="nx-label">${p.closed?'Closed':'Open · <span data-until="'+p.closesAt+'">'+mmss(p.closesAt-now())+'</span>'}</p>${p.closed?'':`<button class="btn btn--sm btn--ink" data-close-poll="${esc(p.id)}">Close</button>`}</div><h2 class="nx-h3" style="margin-top:8px">${esc(p.question)}</h2><ul class="nx-feed nx-votes">${p.options.map((o,i)=>{const pc=tot?Math.round(p.counts[i]/tot*100):0,top=tot&&p.counts[i]===Math.max(...p.counts);return `<li class="${top?'is-top':''}" style="--w:${pc}%"><span>${esc(o)}</span><b class="nx-num">${p.counts[i]}${tot?' · '+pc+'%':''}</b></li>`}).join('')}</ul><div class="nx-row"><p class="ui-fine">${tot} vote${tot===1?'':'s'}. Votes are anonymous.</p><button class="nx-link nx-danger" data-delete-poll="${esc(p.id)}">Delete question</button></div></div>`}).join(''):''}</div>
 <div>${FX().phones?`<div class="nx-card nx-card--ink"><p class="nx-label" style="color:var(--yellow)">Phones down</p>${a&&!a.oagoGroups?`<p class="big nx-num" style="font:400 3.2rem/1 var(--display);margin:8px 0" data-until="${a.endsAt}">${mmss(a.endsAt-now())}</p><button class="btn" id="ph-off">End phones down</button>`:`<h2 class="nx-h3" style="margin:8px 0;color:var(--paper)">Everyone face down.</h2><p>Checked-in guests see a dark screen with a timer.</p><div class="nx-row" style="flex-wrap:wrap;margin-top:12px"><select id="ph-s" class="nx-search" style="margin:0;max-width:170px" aria-label="Length"><option value="120">2 minutes</option><option value="180" selected>3 minutes</option><option value="300">5 minutes</option><option value="600">10 minutes</option></select><button class="btn" id="ph-on" ${open&&!a?'':'disabled'}>Start</button></div>`}</div>
 `:''}${FX().bonus?`<div class="nx-card nx-card--blue"><p class="nx-label">Bonus chats · OAGO</p>${a?.oagoGroups?`<h2 class="nx-h3" style="margin-top:8px">On now · <span data-until="${a.endsAt}">${mmss(a.endsAt-now())}</span></h2><p>${a.oagoGroups.length} small groups of guests who opted in.</p><button class="btn btn--ghost" id="ph-off">End bonus chats</button>`:`<h2 class="nx-h3" style="margin-top:8px">3-minute mixers.</h2><p>Only guests who opted in. Not during a round.</p><div class="nx-actions"><button class="btn btn--ghost" id="play" ${open&&!a&&!(h.round&&h.roundEndsAt>now()&&!h.paused)?'':'disabled'}>Preview groups</button></div><div id="playres"></div>`}</div>`:''}</div></div>`;
}
function bindLive(){
 document.querySelectorAll('[data-delete-poll]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{if(!confirm('Permanently delete this question and all of its votes? It will disappear from guest passes.'))return;await api('poll-delete',{pollId:b.dataset.deletePoll,confirmed:true});await load();show(true);toast('Question deleted.')})));
 $('an')?.addEventListener('submit',e=>{e.preventDefault();const v=$('an-text').value.trim();if(!v)return;busy(e.submitter,async()=>{await api('announce',{text:v});delete $('an').dataset.dirty;await load();show(true);toast('Sent to every guest pass.')})});
 $('an-clear')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('announce',{text:''});await load();show(true);toast('Message taken down.')}));
 $('pf')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{const options=$('po').value.split('\n').map(x=>x.trim()).filter(Boolean);if(options.length<2||options.length>6)throw new ApiError('Add 2 to 6 choices, one per line.',400);await api('poll-add',{question:$('pq').value.trim(),options,duration:Number($('pd').value)});delete $('pf').dataset.dirty;await load();show(true);toast('Question is live on every guest phone.')}catch(x){$('perr').textContent=x.message}})});
 document.querySelectorAll('[data-close-poll]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{await api('poll-close',{pollId:b.dataset.closePoll});await load();show(true);toast('Question closed.')})));
 $('ph-on')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('activity',{kind:'conversation',seconds:Number($('ph-s').value)});await load();show(true);toast('Phones down is on.')}));
 $('ph-off')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('activity',{kind:'off'});await load();show(true);toast('Ended.')}));
 $('play')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{const r=await api('play-preview');if(!r.ok){$('playres').innerHTML=`<p class="nx-err">${esc(r.reason||r.error||'Not enough opted-in guests right now.')}</p>`;return}$('playres').innerHTML=`<p style="margin:12px 0 0">${(r.groups||[]).length} groups ready.</p><ul class="nx-list">${(r.groups||[]).map((g,i)=>`<li><b>Group ${i+1}</b><span>${g.map(id=>esc(nameOf(id))).join(' / ')}</span></li>`).join('')}</ul><div class="nx-actions"><button class="btn" id="play-go">Start bonus chats (3 min)</button></div>`;$('play-go').addEventListener('click',ev=>busy(ev.currentTarget,async()=>{try{await api('activity',{kind:'conversation',useOago:true,expectedRevision:r.revision});await load();show(true);toast('Bonus chats started.')}catch(x){if(x.status===409){toast('The room changed. Preview again.',true);return}throw x}}))}));
}

// ---------- More ----------
function more(){
 const items=[['event','Event settings','Name, date, lineup, what runs tonight, what to call rounds','admin'],['seats','Seating','Rows, seats, moves and the usher list','host'],['live','Live room','Message guests, questions, phones down, bonus chats','host'],['report','Night report','Attendance, meetings, votes and money, ready to share','admin'],['money','Money','Payments, refunds, expenses and corrections','admin'],['team','Team access','Invite people and choose what they can do','owner']].filter(x=>can(x[3])&&on(x[0]));
 const ic={event:'i-cal',seats:'i-seat',live:'i-q',report:'i-chart',money:'i-cedi',team:'i-people'};
 return head('Team','<span class="nx-more-phone">More tools.</span><span class="nx-more-desktop">Staff account.</span>')+
 `<section class="nx-more-phone" aria-label="Other event tools">${items.length?`<ul class="nx-list nx-tools">${items.map(([v,t,s])=>`<li><span class="nx-tool-ic" aria-hidden="true">${icon(ic[v])}</span><div><b>${t}</b><small>${s}</small></div><button class="btn btn--sm" data-view="${v}" aria-label="Open ${t}">Open</button></li>`).join('')}</ul>`:''}</section>
 <section class="nx-card nx-account-tools" aria-labelledby="staff-account-label"><h2 class="nx-h3" id="staff-account-label">${esc(st.signed?.name||'Local test key')}</h2><div class="nx-actions"><button class="btn btn--ghost" id="so">Sign out</button></div>
 <details class="nx-account-help"><summary>Help and backup console</summary><p>Use the classic console if a staff tool is not working.</p><a class="nx-link" href="/pass/team/classic/?event=${esc(st.event)}">Open classic console</a><p class="ui-fine nx-more-desktop">Laptop shortcuts: 1 Run · 2 Door · 3 Groups · 4 Seats · 5 Bookings · 6 Live · / Door lookup.</p></details></section>`;
}
function bindMore(){$('so')?.addEventListener('click',signOut)}

// ---------- Money helpers ----------
const cedi=p=>'GH₵ '+(Number(p||0)/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const toPesewas=v=>{const n=Number(String(v).trim().replace(/,/g,''));if(String(v).trim()===''||!Number.isFinite(n)||n<0||Math.abs(Math.round(n*100)-n*100)>1e-6)throw new ApiError('Enter the amount in cedis, for example 70 or 70.50.',400);return Math.round(n*100)};
const download=(name,text,type='text/csv')=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)};
const csvCell=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};

// ---------- Event settings, lineup and features ----------
const KINDS=[['doors','Doors'],['talk','Talk'],['pitch','Pitches'],['groups','Groups'],['break','Break'],['food','Food'],['music','Music'],['games','Games'],['close','Close'],['other','Other']];
const FEATURES=[['groups','Groups in rounds','Guests move between small tables, planned by OAGO.'],['seating','Assigned seats','Every pass gets a numbered seat.'],['questions','Live questions','Anonymous votes on guest phones.'],['phones','Phones down','A dark timer screen on every phone.'],['bonus','Bonus chats','3-minute OAGO mixers for guests who opt in.']];
const TEMPLATES={
 'pitch':{name:'Pitch night',features:{groups:true,seating:true,questions:true,phones:true,bonus:true,label:'Round'},lineup:[['18:00','Doors open','doors'],['19:00','Pitches','pitch'],['20:00','Groups','groups'],['21:15','Winner and close','close']]},
 'mixer':{name:'Mixer',features:{groups:true,seating:false,questions:true,phones:true,bonus:true,label:'Scene'},lineup:[['18:30','Doors open','doors'],['19:00','Welcome','talk'],['19:15','Groups','groups'],['20:30','Food and free mingling','food'],['21:30','Close','close']]},
 'talk':{name:'Talk or workshop',features:{groups:false,seating:true,questions:true,phones:false,bonus:false,label:'Round'},lineup:[['17:30','Doors open','doors'],['18:00','Talk','talk'],['19:00','Q and A','talk'],['19:30','Close','close']]},
 'blank':{name:'Blank',features:{groups:true,seating:true,questions:true,phones:true,bonus:true,label:'Round'},lineup:[]}};
const timeOf=ms=>{if(!ms)return '';const d=new Date(ms);return Number.isFinite(+d)?d.toISOString().slice(11,16):''};
function eventForm(e,create=false){
 const f=e.features||TEMPLATES.pitch.features,lineup=st.lineDraft;
 return `<form class="nx-form" id="evf" novalidate>
 ${create?`<div class="nx-card"><h2 class="nx-h3">Start from</h2><div class="nx-seg" style="display:inline-flex;flex-wrap:wrap;margin-top:10px">${Object.entries(TEMPLATES).map(([k,v])=>`<button type="button" data-tpl="${k}" aria-pressed="${st.tpl===k}">${v.name}</button>`).join('')}</div></div>`:''}
 <div class="nx-card"><h2 class="nx-h3">The basics</h2><div class="nx-2" style="margin-top:12px"><label class="ui-field">Event name<input id="ef-title" maxlength="100" required value="${esc(e.title||'')}" placeholder="Pitch Night"></label><label class="ui-field">Edition<input id="ef-ed" maxlength="30" required value="${esc(e.edition||'')}" placeholder="003"></label></div>
 ${create?`<label class="ui-field" style="margin-top:14px">Event code (used in links)<input id="ef-slug" maxlength="40" pattern="[a-z0-9-]+" value="${esc(st.slugDraft||'')}" placeholder="pitch-night-003"></label>`:''}
 <div class="nx-2" style="margin-top:14px"><label class="ui-field">Date<input type="date" id="ef-date" value="${esc(e.eventDate||'')}"></label><label class="ui-field">Venue<input id="ef-venue" maxlength="200" value="${esc(e.venue||'')}" placeholder="Kumasi Creative Hub, Adum"></label></div>
 <div class="nx-2" style="margin-top:14px"><label class="ui-field">Doors open (Ghana time)<input type="time" id="ef-open" value="${esc(e.openText??timeOf(e.opensAt))}"></label><label class="ui-field">Ends<input type="time" id="ef-end" value="${esc(e.endText??timeOf(e.endsAt))}"></label></div></div>
 <div class="nx-card"><div class="nx-row"><h2 class="nx-h3">Lineup</h2><button type="button" class="btn btn--sm btn--ghost" id="lu-add">Add item</button></div><p class="nx-muted" style="margin:6px 0 12px">Guests see this on their pass. The team marks what is on now.</p><p class="nx-err" id="ef-lineup-note" aria-live="polite" hidden></p>
 <ol class="nx-list" id="lu-list" style="list-style:none">${lineup.length?lineup.map((i,k)=>`<li class="nx-lu"><input type="time" class="nx-search" style="margin:0" data-lu="at" data-k="${k}" value="${esc(i.at)}" aria-label="Time"><input class="nx-search" style="margin:0" data-lu="title" data-k="${k}" maxlength="80" value="${esc(i.title)}" aria-label="What happens" placeholder="What happens?"><select class="nx-search" style="margin:0" data-lu="kind" data-k="${k}" aria-label="Kind">${KINDS.map(([v,l])=>`<option value="${v}" ${i.kind===v?'selected':''}>${l}</option>`).join('')}</select><button type="button" class="nx-link" data-lu-del="${k}" aria-label="Remove ${esc(i.title)}">Remove</button></li>`).join(''):'<li><span></span><div><b>No lineup yet.</b><small>Add doors, talks, groups and the close.</small></div><span></span></li>'}</ol></div>
 <div class="nx-card"><h2 class="nx-h3">What runs at this event</h2><div style="display:grid;gap:4px;margin-top:10px">${FEATURES.map(([k,l,d])=>`<label class="ui-check"><input type="checkbox" data-feat="${k}" ${f[k]!==false?'checked':''}><span><b>${l}.</b> <span class="nx-muted">${d}</span></span></label>`).join('')}</div>
 <div class="nx-2" style="margin-top:14px"><label class="ui-field">Call the rounds<select id="ef-label">${['Round','Scene','Take','Table','Turn'].map(v=>`<option ${f.label===v?'selected':''}>${v}</option>`).join('')}</select></label><span></span></div>
 <label class="ui-field" style="margin-top:14px">Table talk prompts, up to 12, one per line (shown to each table, one per ${esc((f.label||'Round').toLowerCase())})<textarea id="ef-prompts" rows="4" placeholder="What is something you are building right now?&#10;Best advice you ignored?">${esc(e.promptText??(f.prompts||[]).join('\n'))}</textarea></label></div>
 <p class="nx-err" id="ef-err" role="alert"></p>
 <div class="nx-actions nx-savebar"><button class="btn">${create?'Create event':'Save changes'}</button>${create?'<button type="button" class="btn btn--ghost" id="ef-cancel">Cancel</button>':'<button type="button" class="btn btn--ghost" id="ef-discard" hidden>Discard changes</button>'}</div></form>`;
}
function syncLineup(){document.querySelectorAll('[data-lu]').forEach(x=>{const row=st.lineDraft[Number(x.dataset.k)];if(row)row[x.dataset.lu]=x.value})}
function bindEventForm(onSubmit,rerender){
 const draft=()=>{syncLineup();st.evDraft=readEvent(true);st.slugDraft=$('ef-slug')?.value||''};
 const renderDraft=()=>{rerender();if($('evf'))$('evf').dataset.dirty='true';if($('ef-discard'))$('ef-discard').hidden=false};
 document.querySelectorAll('[data-tpl]').forEach(b=>b.addEventListener('click',()=>{draft();st.tpl=b.dataset.tpl;const tp=TEMPLATES[st.tpl];st.evDraft.features=structuredClone(tp.features);st.lineDraft=tp.lineup.map(([at,title,kind])=>({at,title,kind}));renderDraft()}));
 $('lu-add').addEventListener('click',()=>{draft();if(st.lineDraft.length>=30)return toast('Up to 30 lineup items.',true);const last=st.lineDraft.at(-1)?.at||'18:00';st.lineDraft.push({at:last,title:'',kind:'other'});renderDraft();document.querySelector(`[data-lu="title"][data-k="${st.lineDraft.length-1}"]`)?.focus()});
 document.querySelectorAll('[data-lu-del]').forEach(b=>b.addEventListener('click',()=>{draft();st.lineDraft.splice(Number(b.dataset.luDel),1);renderDraft();$('lu-add')?.focus({preventScroll:true})}));
 const note=$('ef-lineup-note');
 const compareDoors=()=>{
  const open=$('ef-open').value, mismatches=(st.lineDraft||[]).map((_,i)=>({kind:document.querySelector(`[data-lu="kind"][data-k="${i}"]`)?.value,at:document.querySelector(`[data-lu="at"][data-k="${i}"]`)?.value})).filter(x=>x.kind==='doors'&&x.at&&x.at!==open);
  const message=open&&mismatches.length?`Check-in opens at ${open}, but a Doors item in the guest lineup says ${mismatches[0].at}. Change the lineup or the check-in time if they should match.`:'';
  if(note.textContent!==message)note.textContent=message;note.hidden=!message;
 };
 const form=$('evf'),markDirty=()=>{form.dataset.dirty='true';if($('ef-discard'))$('ef-discard').hidden=false;compareDoors()};
 if(st.evDraft&&!$('ef-cancel'))markDirty();
 compareDoors();
 form.addEventListener('input',markDirty);form.addEventListener('change',markDirty);
 $('ef-cancel')?.addEventListener('click',()=>{if(discardEventEdits())pick()});
 $('ef-discard')?.addEventListener('click',()=>{if(discardEventEdits()){show(true);toast('Unsaved changes discarded.');}});
 $('evf').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{syncLineup();await onSubmit(readEvent())}catch(x){const err=$('ef-err');if(err){err.textContent=x.message;err.scrollIntoView({block:'center'})}else toast(x.message,true)}})});
}
function readEvent(loose=false){
 const v=id=>$(id)?.value.trim()||'',date=v('ef-date'),open=v('ef-open'),end=v('ef-end');
 const lineup=st.lineDraft.filter(i=>i.title.trim()||!loose).map(i=>({at:i.at,title:i.title.trim(),kind:i.kind}));
 if(!loose){if(!v('ef-title')||!v('ef-ed'))throw new ApiError('Add the event name and edition.',400);if((open||end)&&!date)throw new ApiError('Pick the date before setting times.',400);if(lineup.some(i=>!i.title||!/^\d\d:\d\d$/.test(i.at)))throw new ApiError('Every lineup item needs a time and a title.',400)}
 let endsAt='';if(date&&end){endsAt=date+'T'+end;if(open&&end<open){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);endsAt=d.toISOString().slice(0,10)+'T'+end}}
 const promptText=$('ef-prompts')?.value||'',prompts=promptText.split('\n').map(x=>x.trim()).filter(Boolean);if(!loose&&prompts.length>12)throw new ApiError('Keep up to 12 table talk prompts.',400);const features={label:$('ef-label')?.value||'Round',prompts};document.querySelectorAll('[data-feat]').forEach(c=>features[c.dataset.feat]=c.checked);
 return {title:v('ef-title'),edition:v('ef-ed'),venue:v('ef-venue'),eventDate:date,opensAt:date&&open?date+'T'+open:'',endsAt,lineup,features,slug:v('ef-slug'),...(loose?{openText:open,endText:end,promptText}:{})};
}
function eventView(){
 const e=st.w.event;if(!st.lineDraft||st.lineFor!==st.event){st.lineDraft=(e.lineup||[]).map(i=>({...i}));st.lineFor=st.event;st.evDraft=null}
 return head('Set up · Event','Event settings.')+`<div class="nx-card nx-card--${e.pilot?'yellow':'blue'} nx-pilot-panel"><div><p class="nx-label">Event mode · ${e.pilot?'Pilot':'Scheduled live'}</p><h2 class="nx-h3">${e.pilot?'Test the whole night.':'Ready to rehearse?'}</h2><p>${e.pilot?'Doors, groups and polls work now, regardless of the date. Changes are test-only; leaving pilot restores the event as it was before testing.':'Start a pilot on a demo event to test check-in, seating, rounds and polls without waiting for the date. Existing live events with bookings remain protected.'}</p></div><button class="btn ${e.pilot?'btn--ink':'btn--ghost'}" id="ev-pilot">${e.pilot?'Exit pilot & restore':'Start pilot mode'}</button></div><div class="nx-grid nx-g-2" style="align-items:start;grid-template-columns:minmax(0,760px) minmax(280px,1fr)" id="evgrid"><div>${eventForm(st.evDraft?{...e,...st.evDraft}:e)}</div>
 <div class="nx-grid" style="align-content:start"><div class="nx-card nx-card--blue"><h2 class="nx-h3">Preview the end</h2><p>Pause tools to preview the end screen. For actual check-in and event testing, use Pilot mode above.</p><div class="nx-actions"><button class="btn btn--ghost" id="ev-rehearse">${e.rehearsalEnd?'Resume event':'Preview end screen'}</button></div></div>
 <div class="nx-card nx-card--red"><h2 class="nx-h3">Close the night</h2><p>${e.pilot?(e.phase==='completed'?'Pilot finished. No genuine stamps will be issued.':'Finish this test when ready. Your actual event remains protected.'):(e.phase==='completed'?'This event is closed. Guests can collect their Passport stamp.':'Closes by itself at the end time. Close it by hand after the end time if needed.')}</p>${e.phase==='completed'?'':`<div class="nx-actions"><button class="btn btn--ink" id="ev-close" ${e.pilot||e.endsAt&&now()>=e.endsAt?'':'disabled'}>Close event now</button></div>`}</div></div></div><style>@media(max-width:1180px){#evgrid{grid-template-columns:1fr!important}}</style>`;
}
function bindEvent(){
 const readyForModeChange=()=>{
  const form=$('evf');
  if(form?.dataset.dirty==='true'||form?.querySelector('[aria-busy=true]')){
   toast('Save or discard your event changes before switching modes.',true);return false;
  }
  return true;
 };
 bindEventForm(async b=>{const {slug,...body}=b;try{await api('edit-event',body)}catch(x){if(x.status===409&&/Confirm the schedule/.test(x.message)&&confirm(x.message+'. Continue?')){await api('edit-event',{...body,confirmSchedule:true})}else throw x}st.lineFor=null;st.evDraft=null;await load();show();toast('Saved. Guests see the changes on their pass.')},()=>show(true));
 $('ev-pilot')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!readyForModeChange())return;const on=!st.w.event.pilot;if(!confirm(on?'Start pilot mode? Use fictional guest and payment data. The current event is saved for restoration.':'Exit pilot? All changes made during this pilot will be discarded and the pre-pilot event restored.'))return;await api('pilot-mode',{on,confirmed:true});st.lineFor=null;st.evDraft=null;st.sel=null;st.issued=null;st.groupDirty=false;await load();show();toast(on?'Pilot mode is on. Check-in and live tools are available now.':'Pilot ended. Original event restored.')}));
 $('ev-rehearse')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!readyForModeChange())return;await api('rehearse-end',{on:!st.w.event.rehearsalEnd});await load();show();toast(st.w.event.rehearsalEnd?'Practice mode on. Live tools are paused.':'Practice mode off.')}));
 $('ev-close')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!readyForModeChange())return;if(!confirm('Close the event now? Questions close and stamps unlock.'))return;await api('complete-event',{});await load();show();toast('Event closed.')}));
}
function createEvent(){
 stop();tabs.innerHTML='';st.tpl='pitch';st.lineDraft=TEMPLATES.pitch.lineup.map(([at,title,kind])=>({at,title,kind}));st.evDraft={features:TEMPLATES.pitch.features};
 const render=()=>{const d=st.evDraft||{};app.innerHTML=`<main id="main" tabindex="-1" class="nx-signin" style="max-width:820px"><p class="ui-kicker">New event</p><h1 class="nx-h1" style="margin:12px 0 18px">Plan the <span class="blue">night.</span></h1>${eventForm(d,true)}</main>`;
  bindEventForm(async b=>{const slug=b.slug||(b.title+'-'+b.edition).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40);if(!cleanSlug(slug))throw new ApiError('Use lowercase letters, numbers and dashes for the event code.',400);const {slug:_,...body}=b;st.event=slug;try{await api('create',body)}catch(x){st.event=null;throw x}history.replaceState(null,'',location.pathname+'?event='+slug+'&view=event');st.view='event';st.lineFor=null;st.evDraft=null;await open();toast('Event created. Share passes from Bookings.')},()=>render())};
 render();
}

// ---------- Team access ----------
const ROLES=[['admin','Admin','Everything, including money and settings'],['issuer','Bookings','Issue passes, guest list, resend links'],['scanner','Door','Check guests in'],['host','Host','Seats, groups, questions, phones down'],['custom','Custom','Pick exactly what they can do']];
const roleName=a=>a.owner?'Owner':a.role==='custom'?(a.roleName||'Custom')+' ('+(a.permissions||[]).map(p=>ROLES.find(r=>r[0]===p)?.[1]).join(', ')+')':ROLES.find(r=>r[0]===a.role)?.[1]||a.role;
function teamView(){
 if(!st.signed?.owner)return head('Set up · Team','Team access.')+'<div class="nx-empty">Only the owner manages the team.</div>';
 const d=st.team;if(!d)return head('Set up · Team','Team access.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 return head('Set up · Team','Team access.')+`<div class="nx-grid nx-g-2" style="align-items:start">
 <div id="team-roster"><ul class="nx-list nx-list--stack">${d.accounts.map(a=>`<li><span class="nx-av c${a.owner?4:a.disabled?2:1}" aria-hidden="true">${esc(a.name[0])}</span><div style="min-width:0"><b>${esc(a.name)}</b><small>@${esc(a.username)} · ${esc(roleName(a))}${a.disabled?' · Switched off':''}</small></div>${a.owner?'<span class="nx-pill">Owner</span>':`<div class="nx-actions" style="margin:0;flex-wrap:nowrap"><select class="nx-search" style="margin:0;min-height:42px;width:auto" data-role-for="${esc(a.id)}" aria-label="Role for ${esc(a.name)}">${ROLES.filter(r=>r[0]!=='custom').map(([v,l])=>`<option value="${v}" ${a.role===v?'selected':''}>${l}</option>`).join('')}${a.role==='custom'?'<option value="custom" selected>Custom</option>':''}</select><button class="btn btn--sm btn--ghost" data-toggle="${esc(a.id)}" data-off="${a.disabled?1:0}">${a.disabled?'Switch on':'Switch off'}</button></div>`}</li>`).join('')}</ul>
 ${d.invites.length?`<div class="nx-section"><span class="ui-kicker">Waiting to join</span></div><ul class="nx-list">${d.invites.map(i=>`<li><span class="nx-av c3" aria-hidden="true">@</span><div><b>${esc(i.email)}</b><small>${esc(roleName(i))} · expires ${esc(new Date(i.expires).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</small></div><button class="nx-link" data-cancel-invite="${esc(i.id)}">Cancel</button></li>`).join('')}</ul>`:''}</div>
 <form class="nx-card nx-form" id="inv"><h2 class="nx-h3">Invite someone</h2><div class="nx-banner"><p><b>This invite is for the OffScript team.</b> The role you choose applies to every event, not just the one open now. Pick only the access they need.</p></div><label class="ui-field">Their email<input id="inv-email" type="email" required autocomplete="off"></label>
 <fieldset class="nx-rolecards"><legend class="nx-label" style="margin-bottom:6px">What they do</legend>${ROLES.map(([v,l,dsc],i)=>`<label class="ui-check nx-rolecard"><input type="radio" name="inv-role" value="${v}" ${i===2?'checked':''}><span><b>${l}</b><span class="nx-muted">${dsc}</span></span></label>`).join('')}</fieldset>
 <div id="inv-custom" hidden><label class="ui-field">Role name<input id="inv-rname" maxlength="48" placeholder="Door and bookings"></label><div class="nx-tag-row" style="margin-top:8px">${['issuer','scanner','host'].map(p=>`<label class="ui-check"><input type="checkbox" data-perm="${p}"> ${ROLES.find(r=>r[0]===p)[1]}</label>`).join('')}</div></div>
 <p class="nx-err" id="inv-err" role="alert"></p><button class="btn">Create invite link</button><button type="button" class="btn btn--sm btn--ghost" id="inv-ready" ${st.lastInvite?'':'hidden'}>View last invite link</button></form></div>`;
}
function inviteConfirmation(){const v=st.lastInvite;if(!v)return;if(v.expires&&now()>=v.expires){clearLastInvite();toast('This invite has expired. Create a new one.',true);return}const o=overlay('<div class="in"><div class="nx-row"><h2 class="nx-h2">Invite ready.</h2><button class="btn btn--sm btn--ghost" data-close>Close ×</button></div><div id="inv-out"><p>Send privately to '+esc(v.email)+'. Valid for 48 hours and one use. Their role applies across all events.</p><p style="overflow-wrap:anywhere;font-size:.9rem">'+esc(v.link)+'</p><div class="nx-actions"><button type="button" class="btn" id="inv-copy">Copy link</button></div></div></div>','guest-pop');o.el.setAttribute('aria-label','Invite ready');$('inv-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(v.link);toast('Copied.')}catch{toast('Copy failed. Select the link and copy it.',true)}})}
function bindTeamView(){
 if(!$('inv'))return;
 $('inv-ready')?.addEventListener('click',inviteConfirmation);
 document.querySelectorAll('[name="inv-role"]').forEach(r=>r.addEventListener('change',()=>{$('inv-custom').hidden=document.querySelector('[name="inv-role"]:checked').value!=='custom'}));
 $('inv').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{const role=document.querySelector('[name="inv-role"]:checked').value,body={email:$('inv-email').value.trim(),role};if(role==='custom'){body.roleName=$('inv-rname').value.trim();body.permissions=[...document.querySelectorAll('[data-perm]:checked')].map(c=>c.dataset.perm)}
  const r=await auth('invite',body),link=location.origin+'/pass/team/#invite='+r.token;try{await load();refreshTeamList()}catch{}
  st.lastInvite={email:r.email,link,expires:r.expires};delete $('inv').dataset.dirty;const ready=$('inv-ready');ready.hidden=false;inviteConfirmation();}catch(x){$('inv-err').textContent=x.message}})});
 bindTeamRoster();
}
function refreshTeamList(){const list=$('team-roster');if(!list)return;const tmp=document.createElement('div');tmp.innerHTML=teamView();const next=tmp.querySelector('#team-roster');if(next&&list.innerHTML!==next.innerHTML){list.innerHTML=next.innerHTML;bindTeamRoster()}st.teamRendered=JSON.stringify(st.team)}
function clearLastInvite(){
 st.lastInvite=null;
 const ready=$('inv-ready');if(ready)ready.hidden=true;
}
function changeTeamRole(select){
 const id=select.dataset.roleFor,member=st.team?.accounts.find(a=>a.id===id),role=select.value;
 if(!member||role===member.role)return;
 // Keep confirmed access on screen while a global permission change is being authorized.
 select.value=member.role;
 const label=ROLES.find(r=>r[0]===role)?.[1];
 if(!label||!confirm('Change '+member.name+' to '+label+' for every event? They will be signed out.'))return;
 const epoch=st.loadEpoch,here=()=>st.view==='team'&&st.loadEpoch===epoch&&$('team-roster');
 select.disabled=true;select.setAttribute('aria-busy','true');
 void busy(null,async()=>{
  try{
   const {account}=await auth('update-role',{id,role});
   if(!here())return;
   if(account?.id!==id)throw new ApiError('The role response was incomplete.',0);
   st.team.accounts=st.team.accounts.map(a=>a.id===id?account:a);
   refreshTeamList();toast('Role changed. They sign in again.');
  }catch(e){
   if(!here())return;
   if(e.status&&e.status<500)throw e;
   // A lost response can follow a successful write, so verify instead of assuming failure.
   const latest=await auth('team').catch(()=>null);
   if(!here())return;
   if(latest){
    st.team=latest;refreshTeamList();
    if(latest.accounts.find(a=>a.id===id)?.role===role){toast('The team list confirms their new role.');return}
   }
   throw new ApiError('Could not confirm the role change. Check the team list before trying again.',e.status);
  }finally{
   select.disabled=false;select.removeAttribute('aria-busy');
   if(here()&&(document.activeElement===document.body||document.activeElement===select)){
    const control=[...$('team-roster').querySelectorAll('[data-role-for]')].find(el=>el.dataset.roleFor===id);
    control?.focus({preventScroll:true});
   }
  }
 });
}
function bindTeamRoster(){
 document.querySelectorAll('[data-role-for]').forEach(s=>s.addEventListener('change',()=>changeTeamRole(s)));
 document.querySelectorAll('[data-toggle]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{if(b.dataset.off!=='1'&&!confirm('Switch off this account? They are signed out everywhere.'))return;await auth(b.dataset.off==='1'?'enable':'disable',{id:b.dataset.toggle});await load();refreshTeamList();toast('Done.')})));
 document.querySelectorAll('[data-cancel-invite]').forEach(b=>b.addEventListener('click',()=>busy(b,async()=>{const pending=st.team?.invites?.find(i=>i.id===b.dataset.cancelInvite);await auth('cancel-invite',{id:b.dataset.cancelInvite});if(pending&&st.lastInvite?.email===pending.email)clearLastInvite();try{await load();refreshTeamList()}catch{}toast('Invite cancelled.')})));
}
function acceptInvite(token){
 app.innerHTML=`<main id="main" tabindex="-1" class="nx-signin"><div style="display:flex;justify-content:center;margin-bottom:18px">${logo.replace('nx-logo','nx-logo" style="width:92px;height:84px')}</div><p class="ui-kicker">You are invited</p><h1 class="nx-h1" style="margin:12px 0 18px">Join the <span class="blue">team.</span></h1>
 <form class="nx-card nx-card--blue nx-form" id="acc"><label class="ui-field">Your name<input id="ac-name" required autocomplete="name"></label><label class="ui-field">Pick a username<input id="ac-user" required autocomplete="username" placeholder="ama.o"></label><label class="ui-field">Password (12 or more characters)<input id="ac-pw" type="password" minlength="12" required autocomplete="new-password"></label><p class="nx-err" id="ac-err" role="alert"></p><button class="btn">Join</button></form></main>`;
 $('acc').addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{try{const d=await auth('accept',{token,name:$('ac-name').value.trim(),username:$('ac-user').value.trim().toLowerCase(),password:$('ac-pw').value});history.replaceState(null,'',location.pathname);st.signed=d.account;await pick();toast('Welcome to the team.')}catch(x){$('ac-err').textContent=x.message}})});
}

// The previous claim link is invalid as soon as recovery or cancellation succeeds.
function discardRetiredShares(tickets=[]){
 const byId=new Map(tickets.map(t=>[t.id,t]));
 const retired=p=>{const t=byId.get(p.id);return t&&(t.revoked||t.code!==p.code)};
 if(st.issued){
  const passes=st.issued.passes.filter(p=>!retired(p));
  if(passes.length!==st.issued.passes.length){
   st.issued=passes.length?{...st.issued,passes}:null;
   const visible=$('issued');
   visible?.querySelectorAll('[data-issued-id]').forEach(n=>{if(!passes.some(p=>p.id===n.dataset.issuedId))n.remove()});
   if(!passes.length)visible?.remove();
  }
 }
 if(st.walkPass?.passes?.some(retired)){
  st.walkPass=null;
  if(st.view==='door')$('door-result')?.replaceChildren();
 }
}

// ---------- Guest details ----------
async function changeGuestPass(action,ticket,code){
 try{return await api(action,{code})}
 catch(e){
  if(!e.status||e.status>=500){
   discardRetiredShares([{id:ticket.id,revoked:true}]);
   for(const id of ['gs-admit','gs-new','gs-revoke'])$(id)?.remove();
   try{await load()}catch{}
   throw new ApiError('Could not confirm the change. Reopen guest details before sharing again.',e.status||0);
  }
  throw e;
 }
}
async function guestSheet(code){
 const t=(st.rec?.tickets||[]).find(x=>x.code===code);if(!t)return;
 const event=st.event,epoch=st.loadEpoch;let d=null;if(can('admin'))d=await api('guest-detail',{code}).catch(()=>null);if(st.event!==event||st.loadEpoch!==epoch)return;
 const tk=d?.ticket||t,open=st.w.event.phase==='open';
 const o=overlay(`<div class="in" style="text-align:left;justify-items:stretch"><div class="nx-row"><p class="nx-label">Guest details</p><button class="btn btn--ghost btn--sm" data-close aria-label="Close guest details">Close ×</button></div><h2 class="nx-h2" style="overflow-wrap:anywhere">${esc(tk.name)}</h2>
 <div class="nx-facts" style="border:var(--line);grid-template-columns:1fr 1fr"><div><span class="nx-label nx-muted">Pass</span><strong>${esc(tk.code)}</strong></div><div><span class="nx-label nx-muted">Status</span><strong>${tk.revoked?'Cancelled':tk.checkedIn?'In'+(d?.ticket?.checkedInAt?' at '+esc(fmtTime(d.ticket.checkedInAt)):''):'Not in yet'}</strong></div>
 <div style="border-top:var(--line)"><span class="nx-label nx-muted">Phone</span><strong>${esc(t.phone||d?.ticket?.phone||'—')}</strong></div><div style="border-top:var(--line)"><span class="nx-label nx-muted">Payment</span><strong>${tk.type==='paid'?'Paid':'Free'}${d?.payment?' · '+esc(cedi(d.payment.amount))+(d.payment.quantity>1?' for '+d.payment.quantity:''):''}</strong></div>
 ${d?`<div style="border-top:var(--line)"><span class="nx-label nx-muted">Opened pass</span><strong>${d.ticket.claimed?'Yes':'Not yet'}</strong></div><div style="border-top:var(--line)"><span class="nx-label nx-muted">Tuned night</span><strong>${d.profile.consent?'Yes':d.profile.saved?'Kept private':'Not yet'}</strong></div>`:''}</div>
 ${tk.revoked?'':`<div class="nx-actions">${!tk.checkedIn&&open&&can('scanner')?'<button class="btn" id="gs-admit">Admit now</button>':''}${can('issuer')?'<button class="btn btn--ghost" id="gs-new">Send a new link</button>':''}${can('admin')?'<button class="btn btn--ghost" id="gs-revoke">Cancel pass</button>':''}</div><p class="ui-fine">A new link stops the old link, code and QR. Use it for lost phones.</p>`}<div id="gs-out"></div></div>`,'guest-pop');o.el.setAttribute('aria-label','Guest details');
 $('gs-admit')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!confirm('Admit '+tk.name+'? Check their name first.'))return;await api('scan',{admission:code,confirmed:true});o.close();await load();show();toast(tk.name+' is in.')}));
 $('gs-new')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!confirm('Send '+tk.name+' a new link? Their old link and QR stop working.'))return;const r=await changeGuestPass('recover',t,code);const p={...r.pass,phone:r.pass.phone||t.phone};discardRetiredShares([p]);t.code=p.code;$('gs-new')?.remove();$('gs-admit')?.remove();$('gs-revoke')?.remove();$('gs-out').innerHTML=`<div class="nx-card nx-card--yellow" style="margin-top:12px"><p class="nx-label">New pass code ${esc(p.code)}</p><div class="nx-actions"><a class="btn btn--sm btn--ink" target="_blank" rel="noopener" href="${esc(waLink(p.phone,message(p)))}">Send on WhatsApp</a></div></div>`;try{await load()}catch{}}));
 $('gs-revoke')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(prompt('Type CANCEL to cancel '+tk.name+'\u2019s pass. Refunds are recorded separately in Money.')!=='CANCEL')return;await changeGuestPass('revoke',t,code);t.revoked=true;discardRetiredShares([t]);o.close();try{await load()}catch{}show();toast('Pass cancelled.')}));
}

// ---------- Money ----------
function moneyView(){
 const m=st.money;if(!m)return head('After · Money','Money.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';const f=m.finance;
 return head('After · Money','Money.',`<div class="nx-actions" style="margin:0"><button type="button" class="btn btn--ghost" id="mx-csv">Export CSV</button><button type="button" class="btn" id="mx-record" aria-controls="mx">Record movement</button></div>`)+`<div class="nx-kpis nx-money-kpis" style="margin-bottom:24px"><div class="nx-kpi hot"><span>Received</span><b class="nx-num nx-money-amount">${cedi(f.receipts)}</b><p>${m.paid} paid · ${m.complimentary} free passes</p></div><div class="nx-kpi"><span>Refunds</span><b class="nx-num nx-money-amount">${cedi(f.refunds)}</b><p>Recorded by the team</p></div><div class="nx-kpi"><span>Expenses</span><b class="nx-num nx-money-amount">${cedi(f.expenses)}</b><p>Venue, food, prints</p></div><div class="nx-kpi"><span>Balance</span><b class="nx-num nx-money-amount">${cedi(f.recordedBalance)}</b><p>Recorded only. Check against MoMo.</p></div></div>
 <div class="nx-grid nx-g-2" style="align-items:start"><div><h2 class="nx-h3" style="margin-bottom:10px">Movements</h2><ul class="nx-list nx-ledger">${[...f.payments.map(p=>({at:p.verifiedAt,kind:'receipt',reference:p.reference,amount:p.amount,note:p.quantity+' pass'+(p.quantity>1?'es':'')})),...f.entries].sort((a,b)=>b.at-a.at).slice(0,300).map(x=>`<li><span class="nx-av c${x.kind==='receipt'?3:x.kind==='expense'?2:1}" aria-hidden="true">${x.kind==='receipt'?'+':x.kind==='reverse'?'↺':'−'}</span><div style="min-width:0"><b>${esc(x.note||x.reference)}</b><small>${esc(x.reference)} · ${esc({receipt:'Payment',expense:'Expense',refund:'Refund',reverse:'Correction'}[x.kind])}${x.target?' of '+esc(x.target):''}${x.reversed?' · corrected':''} · ${esc(new Date(x.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</small></div><b class="nx-num" style="${x.reversed?'text-decoration:line-through':''}">${x.kind==='receipt'?'':'−'}${cedi(x.amount)}</b></li>`).join('')||'<li><span></span><div><b>No money recorded yet.</b></div><span></span></li>'}</ul></div>
 <form class="nx-card nx-form" id="mx" aria-labelledby="mx-title"><h2 class="nx-h3" id="mx-title" tabindex="-1">Record a movement</h2><div class="nx-seg" style="display:inline-flex;flex-wrap:wrap">${[['expense','Expense'],['refund','Refund'],['reverse','Fix a mistake']].map(([k,l],i)=>`<button type="button" data-mk="${k}" aria-pressed="${(st.mk||'expense')===k}">${l}</button>`).join('')}</div>
 <label class="ui-field">${(st.mk||'expense')==='expense'?'What was it for':'Why'}<input id="mx-note" maxlength="160" required placeholder="${(st.mk||'expense')==='expense'?'Venue deposit':'Guest could not attend'}"></label>
 ${(st.mk||'expense')!=='expense'?`<label class="ui-field">${st.mk==='refund'?'Original payment reference':'Reference of the entry to fix'}<input id="mx-target" required list="mx-refs" autocomplete="off"><datalist id="mx-refs">${(st.mk==='refund'?f.payments:f.entries.filter(e=>e.kind!=='reverse'&&!e.reversed)).map(p=>`<option value="${esc(p.reference)}">`).join('')}</datalist></label>`:''}
 <div class="nx-2 ${st.mk==='reverse'?'nx-single':''}">${(st.mk||'expense')!=='reverse'?'<label class="ui-field">Amount (GH₵)<input id="mx-amt" inputmode="decimal" required></label>':''}<label class="ui-field">Its own reference<input id="mx-ref" required autocomplete="off" placeholder="MOMO 0123456789"></label></div>
 <label class="ui-check"><input type="checkbox" id="mx-ok"> I checked this in the MoMo or bank record.</label><p class="nx-err" id="mx-err" role="alert"></p><button class="btn">Record</button><p class="ui-fine">Entries are never deleted. Fix a mistake records a correction instead.</p></form></div>`;
}
function bindMoney(){
 $('mx-record')?.addEventListener('click',()=>{const form=$('mx'),title=$('mx-title');if(!form||!title)return;form.scrollIntoView({block:'start',behavior:'instant'});title.focus({preventScroll:true})});
 document.querySelectorAll('[data-mk]').forEach(b=>b.addEventListener('click',()=>{if((st.mk||'expense')===b.dataset.mk)return;if($('mx')?.dataset.dirty==='true'&&!confirm('Discard these unsaved money details?'))return;st.mk=b.dataset.mk;show(true)}));
 $('mx')?.addEventListener('submit',e=>{e.preventDefault();const form=e.currentTarget,event=st.event,epoch=st.loadEpoch=(st.loadEpoch||0)+1;
 const same=()=>st.event===event&&st.loadEpoch===epoch&&st.view==='money'&&form.isConnected;
 busy(e.submitter,async()=>{let sent=false;try{const kind=st.mk||'expense';if(!form.querySelector('#mx-ok').checked)throw new ApiError('Tick that you checked the record.',400);
  const body={kind,reference:form.querySelector('#mx-ref').value.trim(),target:form.querySelector('#mx-target')?.value.trim()||'',amount:kind==='reverse'?0:toPesewas(form.querySelector('#mx-amt').value),note:form.querySelector('#mx-note').value.trim(),verified:true};
  sent=true;const saved=await api('finance-entry',body);if(!same())return;
  if(!saved?.finance)throw new ApiError('No confirmation returned.',0);
  st.money={...st.money,finance:saved.finance};show(true);toast('Recorded in the ledger.');
 }catch(x){if(!same())return;form.querySelector('#mx-err').textContent=sent&&(!x.status||x.status>=500)?'Could not confirm this entry. Check its reference in Movements before trying again.':x.message}})});
 $('mx-csv')?.addEventListener('click',()=>{const f=st.money.finance,rows=[['kind','reference','original_reference','amount_ghs','note','recorded_at_utc','actor','corrected'],...f.payments.map(p=>['receipt',p.reference,'',(p.amount/100).toFixed(2),p.quantity+' passes',new Date(p.verifiedAt).toISOString(),'','']),...f.entries.map(x=>[x.kind,x.reference,x.target||'',(x.amount/100).toFixed(2),x.note,new Date(x.at).toISOString(),x.actor,x.reversed?'yes':'no'])];download('offscript-'+st.event+'-money.csv',rows.map(r=>r.map(csvCell).join(',')).join('\r\n'))});
}

// ---------- Night report ----------
const bars=(list,max)=>`<div style="display:grid;gap:8px;margin-top:10px">${list.map(x=>`<div style="display:grid;grid-template-columns:minmax(90px,30%) 1fr 44px;gap:10px;align-items:center"><span style="font-size:.92rem;overflow-wrap:anywhere">${esc(x.name)}</span><span style="height:16px;border:2px solid var(--ink);background:var(--chalk);position:relative"><i style="position:absolute;inset:0 auto 0 0;width:${max?Math.round(x.count/max*100):0}%;background:var(--blue)"></i></span><b class="nx-num" style="text-align:right">${x.count}</b></div>`).join('')}</div>`;
function reportView(){
 const r=st.report;if(!r)return head('After · Report','Night report.')+'<div class="nx-wait"><div class="nx-spin"></div></div>';
 const rd=r.rounds,lbl=rd.label||'Round',pct=r.booked?Math.round(r.checkedIn/r.booked*100):0,amax=Math.max(1,...r.arrivals.map(a=>a.count));
 const goal=Object.fromEntries([['meet','Meet new people'],['professional','Grow my network'],['fun','Have fun'],['try','Try something new'],['present','Share my idea']]),part=Object.fromEntries([['conversation','Small-group chats'],['games','Games'],['observe','Watching first'],['present','Speaking up']]);
 return head('After · Report','Night report.','<div class="nx-actions" style="margin:0"><button class="btn btn--ghost" id="rp-csv">Export CSV</button><button class="btn btn--ghost" id="rp-print">Print or save PDF</button></div>')+
 `<div class="nx-kpis" style="margin-bottom:24px"><div class="nx-kpi hot"><span>Came</span><b class="nx-num">${r.checkedIn}<small>/${r.booked}</small></b><p>${pct}% of passes. ${r.noShows} ${r.event.phase==='completed'?'no-show'+(r.noShows===1?'':'s'):'not checked in yet'}.</p></div><div class="nx-kpi"><span>Walk-ins</span><b class="nx-num">${r.walkIns}</b><p>Passes sold after doors opened.</p></div><div class="nx-kpi"><span>Distinct group pairs</span><b class="nx-num">${rd.uniqueMeetings}</b><p>${rd.played} ${esc(lbl.toLowerCase())}${rd.played===1?'':'s'} published. These are pairings, not confirmed conversations.</p></div><div class="nx-kpi"><span>Mutual hellos</span><b class="nx-num">${r.connections.mutual}</b><p>${r.connections.hellos} active hello${r.connections.hellos===1?'':'s'}.</p></div></div>
 <div class="nx-grid nx-g-2" style="align-items:start"><div class="nx-card"><h2 class="nx-h3">Arrivals</h2>${r.arrivals.length?`<div class="nx-report-arrivals" style="--arrival-slots:${r.arrivals.length}">${r.arrivals.map(a=>`<div title="${esc(fmtTime(a.at))}: ${a.count}" style="--arrival-height:${Math.max(2,Math.round(a.count/amax*100))}%"></div>`).join('')}</div><div class="nx-row" style="margin-top:6px"><span class="nx-label nx-muted">${esc(fmtTime(r.arrivals[0].at))}</span><span class="nx-label nx-muted">${esc(fmtTime(r.arrivals.at(-1).at))}</span></div><p class="ui-fine">Each bar is 15 minutes. First guest in at ${esc(fmtTime(r.firstArrival))}, last at ${esc(fmtTime(r.lastArrival))}.</p>`:'<p class="nx-muted">Nobody checked in yet.</p>'}</div>
 <div class="nx-card"><h2 class="nx-h3">${esc(lbl)}s and people</h2><ul class="nx-todo"><li class="ok"><i>✓</i><div><b>${rd.guestsInRounds} guest${rd.guestsInRounds===1?'':'s'} grouped with others</b><small>Different tablemates: ${rd.minNewPeople===rd.maxNewPeople?rd.minNewPeople:rd.minNewPeople+' to '+rd.maxNewPeople}. Average: ${rd.avgNewPeople}</small></div><span></span></li><li class="ok"><i>✓</i><div><b>${r.activities} phones-down or bonus moment${r.activities===1?'':'s'}</b><small>Started by the host</small></div><span></span></li><li class="ok"><i>✓</i><div><b>${r.preferences.shared} of ${r.preferences.total} opted in</b><small>Shared preferences are optional</small></div><span></span></li>${r.seating?`<li class="ok"><i>✓</i><div><b>${r.seating.assigned} of ${r.seating.capacity} seats assigned</b><small>${r.seating.waiting?r.seating.waiting+' without a seat':'Every pass has a seat'}</small></div><span></span></li>`:''}</ul></div>
 <div class="nx-card"><h2 class="nx-h3">Reasons for attending</h2>${r.preferences.goals.length?bars(r.preferences.goals.map(g=>({...g,name:goal[g.name]||g.name})),Math.max(...r.preferences.goals.map(g=>g.count))):'<p class="nx-muted">Not enough answers.</p>'}<h2 class="nx-h3" style="margin-top:18px">How they like to take part</h2>${r.preferences.participation.length?bars(r.preferences.participation.map(g=>({...g,name:part[g.name]||g.name})),Math.max(...r.preferences.participation.map(g=>g.count))):'<p class="nx-muted">Not enough answers.</p>'}${(r.preferences.interests||[]).length?`<h2 class="nx-h3" style="margin-top:18px">Top interests</h2>${bars(r.preferences.interests.slice(0,8).map(i=>({name:i.name||i.topic,count:i.count})),Math.max(...r.preferences.interests.map(i=>i.count)))}`:''}<p class="ui-fine">Only choices shared by at least five guests appear here.</p></div>
 <div class="nx-card"><h2 class="nx-h3">Questions</h2>${r.polls.length?r.polls.map(p=>{const tot=p.counts.reduce((a,b)=>a+b,0);return `<p style="margin:14px 0 0;font-weight:700">${esc(p.question)}</p>${bars(p.options.map((o,i)=>({name:o,count:p.counts[i]})),Math.max(1,...p.counts))}<p class="ui-fine">${tot} votes</p>`}).join(''):'<p class="nx-muted">No questions asked.</p>'}${can('admin')?`<h2 class="nx-h3" style="margin-top:18px">Money</h2><ul class="nx-feed"><li><span>Received</span><b>${cedi(r.money.receipts)}</b></li><li><span>Refunds</span><b>−${cedi(r.money.refunds)}</b></li><li><span>Expenses</span><b>−${cedi(r.money.expenses)}</b></li><li><span>Recorded balance</span><b>${cedi(r.money.balance)}</b></li></ul>`:''}</div></div>`;
}
function bindReport(){
 $('rp-print')?.addEventListener('click',()=>window.print());
 $('rp-csv')?.addEventListener('click',()=>{const r=st.report,rd=r.rounds,rows=[['metric','value'],['event',r.event.title+' '+r.event.edition],['date',r.event.eventDate||''],['passes',r.booked],['checked_in',r.checkedIn],[r.event.phase==='completed'?'no_shows':'not_checked_in',r.noShows],['walk_ins',r.walkIns],['cancelled',r.revoked],['paid',r.paid],['free',r.complimentary],[(rd.label||'round').toLowerCase()+'s_played',rd.played],['new_meetings',rd.uniqueMeetings],['avg_new_people',rd.avgNewPeople],['hellos',r.connections.hellos],['group_pairings',rd.uniqueMeetings],['avg_distinct_tablemates',rd.avgNewPeople],[(rd.label||'round').toLowerCase()+'s_published',rd.played],['active_hellos',r.connections.hellos],['group_pairings_definition','Distinct co-assignments, not confirmed conversations'],['mutual',r.connections.mutual],['preferences_shared',r.preferences.shared],['received_ghs',(r.money.receipts/100).toFixed(2)],['expenses_ghs',(r.money.expenses/100).toFixed(2)],['balance_ghs',(r.money.balance/100).toFixed(2)],...r.arrivals.map(a=>['arrivals_'+new Date(a.at).toISOString().slice(11,16),a.count]),...r.polls.flatMap(p=>p.options.map((o,i)=>['poll: '+p.question+' | '+o,p.counts[i]]))];download('offscript-'+st.event+'-report.csv',rows.map(x=>x.map(csvCell).join(',')).join('\r\n'))});
}

boot().catch(e=>signIn(e.message));
