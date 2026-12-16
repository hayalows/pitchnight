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
 j("lastLiveSig=liveSig;emit('guest',d)","lastLiveSig=liveSig;mergeGuestState(d);if(firstGuest)chooseGuestPane(guestPane);emit('guest',d)");
 j("for(const person of d.followUps||[])item(list,'Suggested mutual follow-up',person.alias+' (both opted in; no contact information shared)');$('passport-stamp').hidden=!d.eligible||d.saved;$('passport-delete').hidden=!d.stamps.length;emit('passport',d)","const follow=$('passport-followups');follow.replaceChildren();follow.hidden=!(d.followUps||[]).length||!!d.pilot;if(!follow.hidden){follow.append(el('h3','Mutual follow-ups'));for(const person of d.followUps)item(follow,person.alias,'You both opted in. Contact details stay private.')}if(d.pilot&&!d.stamps.length)list.replaceChildren(el('p','Pilot attendance cannot earn genuine stamps.'));$('passport-stamp').hidden=!d.eligible||d.saved||!!d.pilot;$('passport-delete').hidden=!d.stamps.length||!!d.pilot;emit('passport',d)");
 j("function renderGuestAction(){const a=guestState?.nextAction","function renderGuestAction(){const a=guestState?.nextAction");
 j("function phaseLabel(e){return e.phase","function phaseLabel(e){if(!team&&e.pilot)return e.phase==='completed'?'Pilot finished':'Pilot event';return e.phase");
 j("function setProfileSummary(p){","function setProfileSummary(p){renderPreferenceSummary(p);");
 j("$('edit-profile').addEventListener('click',()=>{$('profile-summary').hidden=true;","$('edit-profile').addEventListener('click',()=>{$('profile-cancel').hidden=false;$('profile-summary').hidden=true;");
 j("showSavedPass();$('resume-pass').addEventListener","$('guest-door-quick').addEventListener('click',()=>document.querySelector('[data-door-open]')?.click());$('guest-pref-edit').addEventListener('click',()=>chooseGuestPane('connect'));$('profile-cancel').addEventListener('click',()=>{if(guestState)renderGuest(guestState,true)});$('guest-download').addEventListener('click',task(async()=>{await saveGuestTicket()}));showSavedPass();$('resume-pass').addEventListener");
 j("!['/pass','/pass/'].includes(u.pathname)","!['/pass','/pass/','/pass/classic','/pass/classic/'].includes(u.pathname)");
 // Classic's rendering is retained, with state-aware additions and no second app.
 client += '\n'+fs.readFileSync(new URL('./guest/merge-state.js',import.meta.url),'utf8');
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
 x("const wideQ=matchMedia('(min-width: 860px)');","const wideQ=matchMedia('(min-width: 980px)');");
 const css=fs.readFileSync(new URL('./guest/merge.css',import.meta.url),'utf8');
 assets['/pass/']=asset(html,'text/html; charset=utf-8');
 assets['/pass/guest.mjs']=asset(client,'text/javascript; charset=utf-8');
 assets['/pass/guest-experience.mjs']=asset(experience,'text/javascript; charset=utf-8');
 assets['/pass/guest.css']=asset(css,'text/css; charset=utf-8');
 delete assets['/pass/classic/'];
 return assets;
}
