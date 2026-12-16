// Unified participant experience: the verified classic layout plus current guest capabilities.
// Only guest HTML, script, style and experience are changed. Staff assets remain byte-identical.
import {createHash} from 'node:crypto';
import fs from 'node:fs';
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Guest merge drift: '+a.slice(0,110));return s.replace(a,b)};
const asset=(body,type)=>[body,type,'"'+createHash('sha256').update(body).digest('hex')+'"'];
export function mergeGuestAssets(assets,guest){
 let html=guest[0].replace(/\r\n/g,'\n'),client=assets['/pass/client.mjs'][0],experience=assets['/pass/experience.mjs'][0];
 const h=(a,b)=>html=patch(html,a,b),j=(a,b)=>client=patch(client,a,b),x=(a,b)=>experience=patch(experience,a,b);
 h('href="/pass/pass.css"','href="/pass/pass.css"><link rel="stylesheet" href="/pass/guest.css"');
 h('src="/pass/client.mjs"','src="/pass/guest.mjs"');
 h('src="/pass/experience.mjs"','src="/pass/guest-experience.mjs"');
 h('<button class="ui-plain" type="button" data-guest-pane="history" data-icon="stamps">History</button>','<button class="ui-plain" type="button" data-guest-pane="history" data-icon="stamps">Passport</button>');
 h('<div class="px-ticket-stub">','<p id="guest-admission-closed" class="pg-admission-closed" hidden>Event ended. Admission is closed.</p><div class="px-ticket-stub" id="guest-admission-stub">');
 h('<section id="guest-next"','<div id="guest-pilot" class="pg-pilot" role="status" hidden>Pilot mode · Test attendance only</div><aside id="guest-announcement" class="pg-announcement" hidden><span class="ui-kicker">From the host</span><p></p></aside><section id="guest-now" class="pg-now" hidden aria-live="polite" aria-label="Right now"></section><div id="guest-quick" class="pg-quick"><button id="guest-door-quick" class="btn btn--primary" type="button">Show QR at the door</button><button id="guest-pref-edit" class="btn btn--ghost" type="button">My preferences</button></div><section id="guest-next"');
 h('<dd id="event-programme-display" class="ps-lines"></dd>','<dd id="event-programme-display" class="ps-lines"></dd>');
 h('<div id="event-open-row">','<div id="event-open-row" hidden>');
 h('<h2>Phones down. Talk to someone.</h2>','<h2 id="activity-title">Phones down. Talk to someone.</h2>');
 h('<p>Ask: what\'s something you\'ve been curious about lately? Listen, then share yours.</p>','<p id="activity-prompt">Ask: what\'s something you\'ve been curious about lately? Listen, then share yours.</p><ul id="activity-members" class="ui-chips" hidden></ul>');
 h('<div class="px-live-grid">\n    <article id="guest-group-card"','<div id="guest-room-locked" class="ui-card pg-room-note" hidden></div><div id="guest-bonus" class="ui-card pg-room-note" hidden></div><div class="px-live-grid">\n    <article id="guest-group-card"');
 h('<h3>My group</h3>','<h3 id="guest-group-title">My group</h3>');
 h('<div id="passport-book" class="pp" aria-label="OffScript passport"></div>','<div id="passport-pilot" class="pg-pilot" hidden>This is a test event. You can open your book, but test attendance cannot earn a genuine stamp.</div><div id="passport-book" class="pp" aria-label="OffScript passport"></div><div id="passport-followups" class="ui-card pg-room-note" hidden></div>');
 h('<footer class="px-account">','<footer class="px-account" aria-label="Account tools"><h3 class="pg-account-title">Your account</h3>');
 h('class="px-key-settings pk-settings" hidden','class="px-key-settings pk-settings" hidden');
 // Compact saved choices, retaining the admission ticket's visual character.
 const compact='<div id="profile-summary" class="ui-card pg-profile-summary" hidden><div class="pg-pref-head"><div><span class="ui-kicker">Your choices</span><h3 id="profile-saved-title">Preferences saved.</h3></div><button id="edit-profile" class="btn btn--sm btn--ghost" type="button">Edit preferences</button></div><p id="profile-saved-text"></p><p id="profile-topline" class="pg-pref-sub" hidden></p><details id="profile-more" class="pg-pref-more"><summary>All saved choices</summary><dl id="profile-values" class="pg-profile-values"></dl></details></div>';
 const summaryStart=html.indexOf('<div id="profile-summary"'),summaryEnd=html.indexOf('<form id="profile-form"',summaryStart);
 if(summaryStart<0||summaryEnd<0)throw Error('Missing profile summary');
 html=html.slice(0,summaryStart)+compact+'\n   '+html.slice(summaryEnd);
 h('<div class="ps-profile-actions">','<div class="ps-profile-actions"><button id="profile-cancel" type="button" class="btn btn--ghost" hidden>Cancel changes</button>');
 h('<button id="seat-preferences" type="button">Set my preferences</button>','<button id="seat-preferences" type="button">Set my preferences</button>');
 h('<!-- CONNECT / PREFERENCES -->','<ol id="guest-progress" class="pg-progress" aria-label="Your event progress"></ol><!-- CONNECT / PREFERENCES -->');
 h('<div class="px-side">','<div class="px-side"><div class="pg-ticket-tools"><button id="guest-download" type="button" class="btn btn--ghost">Save pass image</button><p class="ui-fine" id="guest-download-note">Keep a private copy for the door. It includes your admission QR, not your sign-in link.</p></div>');
 h('<h3>Conversation starters</h3>','<h3>People you could meet</h3>');
 h('Tap Open to meeting. Only when you both choose it will you see a mutual introduction. Contact details stay private.','Choose Say hi if you want to meet someone. When they also choose you, you both see a mutual introduction. No contact details are shared.');
 // Native guest deep links from the previous interface continue to work.
 j("let guestPane='ticket',lastLiveSig=null;","let guestPane=({tonight:'ticket',room:'live',people:'connect',passport:'history',ticket:'ticket',live:'live',connect:'connect',history:'history'})[new URL(location.href).searchParams.get('tab')]||'ticket',lastLiveSig=null;");
 j("function chooseGuestPane(p){guestPane=p;","function chooseGuestPane(p){if(!['ticket','live','connect','history'].includes(p))return;guestPane=p;document.body.dataset.passPane=p;const u=new URL(location.href);if(p==='ticket')u.searchParams.delete('tab');else u.searchParams.set('tab',({live:'room',connect:'people',history:'passport'})[p]);history.replaceState(null,'',u.pathname+u.search);");
 j("function renderGuest(d,loadProfile=false){guestState=d;","function renderGuest(d,loadProfile=false){const firstGuest=!guestState;guestState=d;");
 j("const scan=new URL('/pass/team/',location.origin);scan.searchParams.set('event',event);scan.hash=new URLSearchParams({scan:d.admission}).toString();q.addData(scan.href);","q.addData(d.admission);");
 j("if(d.round){group.append(el('p','Round '+d.round+' of '+d.roundTotal+' · Group '+d.groupNumber));const ul=el('ul',undefined,'ui-chips');for(const g of d.group)ul.append(el('li',g.alias,'ui-chip'));group.append(ul)}","if(d.round&&d.group.length){const label=d.event.features?.label||'Round';group.append(el('p',label+' '+d.round+' of '+d.roundTotal,'pg-round-label'),el('strong','Find table '+d.groupNumber,'pg-table-number'));const ul=el('ul',undefined,'ui-chips');for(const g of d.group)ul.append(el('li',g.alias,'ui-chip'));group.append(ul)}");
 j("r.reason||(r.shared.length?'Shared: '+r.shared.join(', '):'Open to a new conversation.')","r.reason||((r.shared||[]).length?'Shared: '+r.shared.join(', '):'Open to a new conversation.')");
 j("r.requested?'Withdraw interest':'Open to meeting'","r.requested?'Withdraw interest':'Say hi'");
 j("else for(const m of d.matches)item(mutual,m.alias,'You both chose to meet. Contact details stay private.');","else for(const m of d.matches){const match=item(mutual,m.alias,'You both chose to say hi. Contact details stay private.');match.append(button('Withdraw my hi',async()=>{await api('interest',{target:m.id,on:false},false);await refreshGuest();status('Your hi was withdrawn.');if(document.activeElement===document.body){mutual.setAttribute('tabindex','-1');mutual.focus({preventScroll:true})}}))}");
 // Choosing not to connect is a valid event experience.
 j("const recKey=JSON.stringify(d.recommendations);", "const recKey=JSON.stringify([d.ticket.checkedIn,d.profile.consent,d.recommendations]);");
 j("No suggestions yet. Check in and share your interests if you want to take part.", "No suggestions yet.");
 j("if(!d.recommendations.length)rec.append(el('p','No suggestions yet.'));", "if(!d.recommendations.length)rec.append(el('p',d.ticket.checkedIn?(d.profile.consent?'No introductions to suggest yet. Enjoy the event at your own pace.':'Want introductions? You can opt in under Preferences. It is optional.'):'You can browse introductions after checking in, if you opt in.'));");
 j("lastLiveSig=liveSig;emit('guest',d)","lastLiveSig=liveSig;mergeGuestState(d);if(firstGuest)chooseGuestPane(guestPane);emit('guest',d)");
 j("for(const person of d.followUps||[])item(list,'Suggested mutual follow-up',person.alias+' (both opted in; no contact information shared)');$('passport-stamp').hidden=!d.eligible||d.saved;$('passport-delete').hidden=!d.stamps.length;emit('passport',d)","const follow=$('passport-followups');follow.replaceChildren();follow.hidden=!(d.followUps||[]).length||!!d.pilot;if(!follow.hidden){follow.append(el('h3','Mutual follow-ups'));for(const person of d.followUps)item(follow,person.alias,'You both opted in. Contact details stay private.')}if(d.pilot&&!d.stamps.length)list.replaceChildren(el('p','Pilot attendance cannot earn genuine stamps.'));$('passport-stamp').hidden=!d.eligible||d.saved||!!d.pilot;$('passport-delete').hidden=!d.stamps.length||!!d.pilot;emit('passport',d)");
 j("function renderGuestAction(){const a=guestState?.nextAction","function renderGuestAction(){const a=guestState?.nextAction");
 j("function phaseLabel(e){return e.phase","function phaseLabel(e){if(!team&&e.pilot)return e.phase==='completed'?'Pilot finished':'Pilot event';return e.phase");
 j("function setProfileSummary(p){","function setProfileSummary(p){renderPreferenceSummary(p);");
 j("$('edit-profile').addEventListener('click',()=>{$('profile-summary').hidden=true;","$('edit-profile').addEventListener('click',()=>{$('profile-cancel').hidden=false;$('profile-summary').hidden=true;");
 j("showSavedPass();$('resume-pass').addEventListener","$('guest-door-quick').addEventListener('click',()=>{$('guest-door-quick').focus({preventScroll:true});document.querySelector('[data-door-open]')?.click()});$('guest-pref-edit').addEventListener('click',()=>chooseGuestPane('connect'));$('profile-cancel').addEventListener('click',()=>{if(guestState){renderGuest(guestState,true);$('edit-profile')?.focus({preventScroll:true})}});$('guest-download').addEventListener('click',task(async()=>{await saveGuestTicket()}));showSavedPass();$('resume-pass').addEventListener");
 j("!['/pass','/pass/'].includes(u.pathname)","!['/pass','/pass/','/pass/classic','/pass/classic/'].includes(u.pathname)");
 j("function renderPolls(container,polls,isStaff,serverTime){const prevOpen=", "function renderPolls(container,polls,isStaff,serverTime){const focused=!isStaff&&container.contains(document.activeElement)?document.activeElement:null;const mayRestore=document.activeElement===document.body;const focusPoll=focused?.closest('[data-poll-id]')?.dataset.pollId||(mayRestore?container.dataset.focusPoll:'');const focusOption=focused?.dataset.vote??(mayRestore?container.dataset.focusOption:undefined);delete container.dataset.focusPoll;delete container.dataset.focusOption;const prevOpen=");
 j("b.dataset.vote='true';b.setAttribute", "b.dataset.vote=String(i);b.addEventListener('click',()=>{if(document.activeElement===b){container.dataset.focusPoll=p.id;container.dataset.focusOption=String(i)}},true);b.setAttribute");
 j("if(archived.length)container.append(archive);updatePollTimers()}", "if(archived.length)container.append(archive);updatePollTimers();if(focusPoll){const current=[...container.querySelectorAll('[data-poll-id]')].find(x=>x.dataset.pollId===focusPoll);const option=[...current?.querySelectorAll('[data-vote]')||[]].find(x=>x.dataset.vote===focusOption&&!x.disabled);const next=option||(current?.matches('details')?(archive.open?current.querySelector('summary'):archive.querySelector('summary')):null);next?.focus({preventScroll:true})}}");
 j("const target=$('guest-next-go').dataset.target;if(target)chooseGuestPane(target)", "const b=$('guest-next-go'),target=b.dataset.target,question=target==='live'&&b.textContent==='View question';if(target)chooseGuestPane(target);if(question){const poll=$('guest-poll-card');if(poll&&!poll.hidden){poll.tabIndex=-1;poll.focus({preventScroll:true});poll.scrollIntoView({block:'start',behavior:'instant'})}}");
 j("status('Vote saved.');await refreshGuest().catch(()=>{})", "status('Vote saved.');try{await refreshGuest()}catch{}finally{delete container.dataset.focusPoll;delete container.dataset.focusOption}");
 j(" const sequence=++dashboardSequence,slug=event,response=await api('dashboard',undefined,false,load?null:dashboardTag);", " const sequence=++dashboardSequence,slug=event;let response;\n try{response=await api('dashboard',undefined,false,load?null:dashboardTag)}catch(e){if(sequence!==dashboardSequence||event!==slug)return;if(e.status===401&&guestState){const message=clearExpiredGuest();throw Object.assign(new Error(message),{status:401})}throw e}");
 j("function clearGuestValidator(){", "function clearExpiredGuest(){const dashboard=$('guest-dashboard'),entry=$('claim-panel'),dialog=$('door-mode'),focused=!!dialog?.open||dashboard.contains(document.activeElement),message='Your session has ended. Use your private code or ask the team for help.';forgetPass();showSavedPass();guestState=null;clearGuestValidator();profileLoaded=false;document.body.classList.remove('ps-claimed');dashboard.hidden=true;entry.hidden=false;if(dialog?.open)dialog.close();clearKeyResult();status(message,true);if(focused){const heading=$('gate-title')||entry;heading.tabIndex=-1;heading.focus()}return message}\nfunction clearGuestValidator(){");
 j("document.addEventListener('visibilitychange',()=>{if(!document.hidden&&guestState&&!busy)refreshGuest().catch(()=>{})});window.addEventListener('online',()=>{if(guestState&&!busy)refreshGuest().catch(()=>{})});", "const revalidateGuest=()=>{if(!document.hidden&&guestState&&!busy)void refreshGuest().catch(()=>{})};document.addEventListener('visibilitychange',revalidateGuest);window.addEventListener('online',revalidateGuest);window.addEventListener('pageshow',e=>{if(e.persisted)revalidateGuest()});");
 j("refreshGuest().catch(e=>{if(e.status===401){forgetPass();showSavedPass();guestState=null;clearGuestValidator();profileLoaded=false;document.body.classList.remove('ps-claimed');$('guest-dashboard').hidden=true;$('claim-panel').hidden=false;clearKeyResult();status('Your session has ended. Use your private code or ask the team for help.',true)}}).finally(()=>{refreshing=false})", "refreshGuest().catch(()=>{}).finally(()=>{refreshing=false})");
 // Classic's rendering is retained, with state-aware additions and no second app.
 client += '\n'+fs.readFileSync(new URL('./guest/merge-state.js',import.meta.url),'utf8');
 // Keep global notices outside both the hidden sign-in gate and any hidden dashboard.
 j("const anchor=$('guest-dashboard').hidden?$('claim-panel'):document.querySelector('#guest-dashboard>.ui-head');", "clearCodeProblem();const anchor=$('claim-panel').closest('.px-gate');");
 // Keep private-code errors beside the field, not in a toast over the next attempt.
 j("const r=await fetch('/api/pass/access/open',", "const field=$('private-code'),submitted=field.value;let r,d;try{r=await fetch('/api/pass/access/open',");
 j("const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to open your pass.');", "d=await r.json()}catch{showCodeProblem(field,submitted,'Connection interrupted. Check your connection and try again.');return}if(!r.ok){showCodeProblem(field,submitted,d?.error||'Unable to open your pass.',r.status===400||r.status===401);return}");
 h('aria-describedby="key-hint" required','aria-describedby="key-hint private-code-help" required');
 h('placeholder="XXXX-XXXX-XXXX-XXXX" aria-describedby="key-hint private-code-help"', 'placeholder="Code or link" aria-describedby="key-hint private-code-help"');
 h("It's in your booking message. Paste the whole link if that's what you have.", "Use the 16-character private code or the full link from your booking message.");
 j("$('claim-link').value='';rememberPass();", "$('claim-link').value='';$('private-code').value='';delete $('private-code').dataset.kind;rememberPass();");
 h('<p id="key-hint"','<p id="private-code-help" class="ui-fine" role="alert"></p><p id="key-hint"');
 h('required></label><button class="btn" type="submit">Open my pass</button></form>','required></label><button class="btn" type="submit">Open pasted link</button></form>');
 const entryStart=experience.indexOf('function bindCodeField(){'),entryEnd=experience.indexOf('\nlet guest=null,lookKey=null,countdownTimer=null;',entryStart);
 if(entryStart<0||entryEnd<entryStart)throw Error('Guest merge drift: expected pass entry function');
 experience=experience.slice(0,entryStart)+fs.readFileSync(new URL('./guest/entry-experience.js',import.meta.url),'utf8')+experience.slice(entryEnd);
 x("let guest=null,lookKey=null,countdownTimer=null;", "let guest=null,lookKey=null,countdownTimer=null,guestClockSkew=0;");
 x("const e=guest.event,skew=(guest.serverTime||Date.now())-Date.now();", "const e=guest.event;");
 x("const left=start-(Date.now()+skew);", "const left=start-(Date.now()+guestClockSkew);");
 x("const first=!guest;guest=d;lookKey=", "const first=!guest;guest=d;guestClockSkew=d.serverTime?d.serverTime-Date.now():0;lookKey=");
 x("if(e.phase==='completed'||e.completedAt){box.hidden=true;return}","if(e.pilot||e.phase==='completed'||e.completedAt){box.hidden=true;return}");
 x("cal.hidden=!(d.event.opensAt||d.event.eventDate)||d.event.phase==='completed'","cal.hidden=!!d.event.pilot||!(d.event.opensAt||d.event.eventDate)||d.event.phase==='completed'");
 x("let wakeLock=null;", "let wakeLock=null,doorInvoker=null;");
 x("dlg.showModal();try{wakeLock=", "doorInvoker=document.activeElement;dlg.showModal();try{wakeLock=");
 x("wakeLock=null;q('[data-door-open]')?.focus()", "wakeLock=null;if(doorInvoker?.isConnected)doorInvoker.focus({preventScroll:true});doorInvoker=null");
 x("const go=n=>{pp.turned=Math.max(0,Math.min(pp.leaves-1,n));sync()};", "const go=n=>{const before=pp.turned,active=document.activeElement,inside=host.contains(active);pp.turned=Math.max(0,Math.min(pp.leaves-1,n));sync();if(inside&&pp.turned!==before&&(pp.turned===0||active.disabled||active.hidden||active.closest('[inert]'))){const next=pp.turned===0?q('[data-leaf=\"0\"] .pp-front',host):q('[data-pp-next]:not(:disabled)',host)||q('[data-pp-prev]:not(:disabled)',host);if(next){next.focus({preventScroll:true});const bounds=next.getBoundingClientRect();if(bounds.bottom>innerHeight-76||bounds.top<70)next.scrollIntoView({block:'center',behavior:'instant'})}}};");
 x("const wideQ=matchMedia('(min-width: 860px)');","const wideQ=matchMedia('(min-width: 980px)');");
 x("wideQ.addEventListener('change',()=>{if(host.children.length)sync(false)});","const onPassportWidth=()=>{if(host.children.length)sync(false)};if(typeof wideQ.addEventListener==='function')wideQ.addEventListener('change',onPassportWidth);else wideQ.addListener?.(onPassportWidth);");
 const css=fs.readFileSync(new URL('./guest/merge.css',import.meta.url),'utf8');
 assets['/pass/']=asset(html,'text/html; charset=utf-8');
 assets['/pass/guest.mjs']=asset(client,'text/javascript; charset=utf-8');
 assets['/pass/guest-experience.mjs']=asset(experience,'text/javascript; charset=utf-8');
 assets['/pass/guest.css']=asset(css,'text/css; charset=utf-8');
 const shared=assets['/pass/site.js'];
 if(shared){
  const old='window.matchMedia("(min-width: 901px)").addEventListener("change", function (m) { if (m.matches) closeMenu(false); });';
  const next='var menuWidth = window.matchMedia("(min-width: 901px)"), onMenuWidth = function (m) { if (m.matches) closeMenu(false); }; if (menuWidth.addEventListener) menuWidth.addEventListener("change", onMenuWidth); else if (menuWidth.addListener) menuWidth.addListener(onMenuWidth);';
  assets['/pass/site.js']=asset(patch(shared[0],old,next),shared[1]);
 }
 delete assets['/pass/classic/'];
 return assets;
}
