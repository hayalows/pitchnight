import {unifiedHelpers} from './helper-source.mjs';
export const NATIVE_TEAM_SHA256='d7c85debecaf750f8c4ff568109af35091d27a4a90a0a8aa9a92e61133c0eb69';
const enc=new TextEncoder();
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
const unique=(s,needle,replacement)=>{const i=s.indexOf(needle);if(i<0||s.indexOf(needle,i+needle.length)>=0)throw Error('Pinned native patch point changed');return s.slice(0,i)+replacement+s.slice(i+needle.length)};
export async function patchNativeTeamScript(source){
 if(typeof source!=='string'||await sha(source)!==NATIVE_TEAM_SHA256)return null;
 try{
 let s=source;
 // Background navigation, visibility and poll completions should never rebuild
 // an unchanged event editor (native 7 s poll). Keep explicit user redraws.
 const poll='load().then(()=>{if(!busyUI())show(true)})';
 if(s.split(poll).length!==5)throw Error('Native refresh points changed');
 s=s.split(poll).join('load().then(()=>{if(!busyUI())uEventBackground()})');
 s=unique(s,'if(document.hidden||busyUI())return;load().then(', 'if(document.hidden)return;if(busyUI()){if(uEditorCanRead())uEventBackground();return;}load().then(');
 // Two integrated sections come after all original native fields, just before
 // the same single Save/Create button. The native event payload is unchanged.
 s=unique(s,' <p class="nx-err" id="ef-err" role="alert"></p>',' ${uCatalogMarkup()}${uSectionMarkup()}\n <p class="nx-err" id="ef-err" role="alert"></p>');
 s=unique(s,"try{syncLineup();await onSubmit(readEvent())}catch(x){const err=$('ef-err');","try{syncLineup();await uCheckNativeBeforeSave();const body=readEvent(),ticketing=uPrepare(),publication=uCatalogPrepare(body);await onSubmit(body,ticketing,publication)}catch(x){const err=$('ef-err');");
 s=unique(s,"else toast(x.message,true)}})});\n}\nfunction readEvent(loose=false)","else toast(x.message,true)}})});\n uCatalogMount();uMount();\n}\nfunction readEvent(loose=false)");
 // Discard resets the ticket and publication drafts as well; existing native
 // discard confirmation and native booking/seat protection remain unchanged.
 s=unique(s," st.evDraft=null;st.lineDraft=null;st.lineFor=null;return true;"," uDiscard();st.evDraft=null;st.lineDraft=null;st.lineFor=null;return true;");
 s=unique(s,"async function signOut(){clearWorkspace();","async function signOut(){uTicketStates.clear();uCatalogStates.clear();clearWorkspace();");
 s=unique(s,"function createEvent(){\n stop();tabs.innerHTML='';","function createEvent(){\n uNewCreate();stop();tabs.innerHTML='';");
 // The long creation form has a top exit using the original Cancel handler.
 s=unique(s,'<p class="ui-kicker">New event</p><h1 class="nx-h1" style="margin:12px 0 18px">Plan the <span class="blue">night.</span></h1>${eventForm(d,true)}','<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><p class="ui-kicker" style="margin:0">New event</p><button type="button" class="btn btn--sm btn--ghost" id="ef-cancel-top" style="min-height:44px" aria-label="Cancel creating event">Cancel <span aria-hidden="true">×</span></button></div><h1 class="nx-h1" style="margin:12px 0 18px">Plan the <span class="blue">night.</span></h1>${eventForm(d,true)}');
 s=unique(s,"},()=>render())};\n render();\n}","},()=>render());$('ef-cancel-top')?.addEventListener('click',()=>$('ef-cancel')?.click())};\n render();window.scrollTo(0,0);\n}");
 // Preserve actual event save semantics and original API. The sidecar write
 // is subsequent and idempotent; if it fails never re-create the native event.
 s=unique(s,"bindEventForm(async b=>{const {slug,...body}=b;try{await api('edit-event',body)}catch(x){if(x.status===409&&/Confirm the schedule/.test(x.message)&&confirm(x.message+'. Continue?')){await api('edit-event',{...body,confirmSchedule:true})}else throw x}st.lineFor=null;st.evDraft=null;await load();show();toast('Saved. Guests see the changes on their pass.')},()=>show(true));","bindEventForm(async (b,ticketing,publication)=>{const form=$('evf'),nativeSlug=st.event,editor=st.signed,here=()=>form===$('evf')&&nativeSlug===st.event&&editor===st.signed;const {slug,...body}=b;try{await api('edit-event',body)}catch(x){if(x.status===409&&/Confirm the schedule/.test(x.message)&&confirm(x.message+'. Continue?')){await api('edit-event',{...body,confirmSchedule:true})}else throw x}const testResult=await uAfterNativeSave(nativeSlug,ticketing),listingResult=await uCatalogAfterSave(nativeSlug,publication);if(!here())return;st.lineFor=null;st.evDraft=null;await load();if(!here())return;show();const error=testResult.error||listingResult.error;toast(error?'Event details saved; ticketing or listing needs attention.':listingResult.listed?'Saved. Event listing visibility is updated.':testResult.ticketed?'Saved. Test ticketing updated.':'Saved. Guests see the changes on their pass.',!!error)},()=>show(true));");
 s=unique(s,"bindEventForm(async b=>{const slug=b.slug||","bindEventForm(async (b,ticketing,publication)=>{const slug=b.slug||");
 s=unique(s,"try{await api('create',body)}catch(x){st.event=null;throw x}history.replaceState(null,'',location.pathname+'?event='+slug+'&view=event');st.view='event';st.lineFor=null;st.evDraft=null;await open();toast('Event created. Share passes from Bookings.')","try{await api('create',body)}catch(x){st.event=null;throw x}const testResult=await uAfterNativeSave(slug,ticketing),listingResult=await uCatalogAfterSave(slug,publication);history.replaceState(null,'',location.pathname+'?event='+slug+'&view=event');st.view='event';st.lineFor=null;st.evDraft=null;await open();const error=testResult.error||listingResult.error;toast(error?'Event created. Ticketing or listing needs attention.':listingResult.listed?'Event created. Listing visibility saved.':testResult.ticketed?'Event created. Test checkout remains off.':'Event created. Share passes from Bookings.',!!error)");
 // Actual rehearsal mode remains a separate native control. It lives in the
 // existing right-hand tools column, after the event form on narrow screens.
 const start="return head('Set up · Event','Event settings.')+`";
 const i=s.indexOf(start),j=s.indexOf('<div class="nx-grid nx-g-2" style="align-items:start;grid-template-columns:minmax(0,760px) minmax(280px,1fr)" id="evgrid">',i+start.length);
 if(i<0||j<0)throw Error('Native rehearsal layout changed');
 let fragment=s.slice(i+start.length,j);
 if(!fragment.startsWith('<div class="nx-card nx-card--')||!fragment.includes('id="ev-pilot"'))throw Error('Native rehearsal block changed');
 fragment=unique(fragment,' nx-pilot-panel">',' nx-pilot-panel" style="display:grid;align-items:start;justify-content:stretch;gap:14px;margin-bottom:0;text-align:left">');
 fragment=unique(fragment,'id="ev-pilot">','id="ev-pilot" style="width:100%;white-space:normal;text-align:center">');
 s=s.slice(0,i+start.length)+s.slice(j);
 s=unique(s,'<div class="nx-grid" style="align-content:start"><div class="nx-card nx-card--blue"><h2 class="nx-h3">Preview the end</h2>','<div class="nx-grid" style="align-content:start">'+fragment+'<div class="nx-card nx-card--blue"><h2 class="nx-h3">Preview the end</h2>');
 // Rehearsal booking summary. Original accounting and door admission stay native.
 s=unique(s,"function clearWorkspace(){\n trail=null","function clearWorkspace(){\n urReset();trail=null");
 s=unique(s," await Promise.all(jobs);\n}"," if(valid()&&urEligible())jobs.push(urRead());await Promise.all(jobs);if(valid())urMeterRefresh();\n}");
 s=unique(s," <div class=\"nx-meter\"><div class=\"nx-row\"><span class=\"nx-label\">Arrived</span><b class=\"nx-num\">${f.checked}<span class=\"nx-muted\" style=\"font-size:1rem\">/${f.total}</span></b></div><div class=\"nx-bar-track\" role=\"progressbar\" aria-label=\"Guests arrived\" aria-valuenow=\"${f.checked}\" aria-valuemin=\"0\" aria-valuemax=\"${f.total}\"><span style=\"width:${pct}%\"></span></div></div>"," ${urEligible()?urMeter():`<div class=\"nx-meter\"><div class=\"nx-row\"><span class=\"nx-label\">Arrived</span><b class=\"nx-num\">${f.checked}<span class=\"nx-muted\" style=\"font-size:1rem\">/${f.total}</span></b></div><div class=\"nx-bar-track\" role=\"progressbar\" aria-label=\"Guests arrived\" aria-valuenow=\"${f.checked}\" aria-valuemin=\"0\" aria-valuemax=\"${f.total}\"><span style=\"width:${pct}%\"></span></div></div>`}");
 s=unique(s,"badge={bookings:String(f.total)","badge={bookings:urEligible()&&!urData()?'':String(urFacts(f).total)");
 s=unique(s,"const m=document.querySelector('.nx-meter');if(m)","const m=document.querySelector('.nx-meter:not(.ur-meter)');if(m)");
 s=unique(s," const counts={all:t.filter"," const nativeCounts={all:t.filter");
 s=unique(s," const list=t.filter(x=>(fl==='all'"," const counts=urCombinedCounts(nativeCounts);const testRows=urRows(fl,q);\n const list=t.filter(x=>(fl==='all'");
 s=unique(s,"+`<div id=\"bkgrid\" class=\"nx-booking-workspace\">","+urPanel()+`<div id=\"bkgrid\" class=\"nx-booking-workspace\">");
 s=unique(s,"<ul class=\"nx-list\" id=\"blist\">${list.length?list.slice().reverse()","<ul class=\"nx-list\" id=\"blist\">${testRows}${list.length?list.slice().reverse()");
 s=unique(s,"join(''):`<li class=\"nx-booking-empty\">${t.length?'No guests match.'","join(''):testRows?'':`<li class=\"nx-booking-empty\">${t.length||urData()?.registered?'No guests match.'");
 s=unique(s,"function bindBookings(){\n const form","function bindBookings(){\n urBind();const form");
 s=unique(s,"const f=F(),h=st.h,e=st.w.event,a=runAction(e,f,st.w.director.action);","const f=F(),h=st.h,e=st.w.event,a=runAction(e,f,st.w.director.action),roster=urFacts(f);");
 s=unique(s,"['Passes issued',f.total>0,f.total?f.total+' registered':'No passes yet'","['Passes issued',roster.total>0,roster.total?roster.total+' registered':'No passes yet'");
 s=unique(s,"['Guests checked in',f.total>0&&f.checked>=f.total,f.checked+' of '+f.total+' in','door']","['Guests checked in',roster.total>0&&roster.checked>=roster.total,roster.checked+' of '+roster.total+' in',urData()?'bookings':'door']");
 s=unique(s,"${f.total?rosterOverview(f):''}","${roster.total?rosterOverview(urData()?{...roster,nativeFacts:f}:f):''}");
 s=unique(s,"${f.total?waitingOverview(f,e):''}","${roster.total?waitingOverview(roster,e):''}");
 s=unique(s,"const people=(st.rec?.tickets||[]).filter","const people=[...(st.rec?.tickets||[]),...(urData()?.guests||[])].filter");
 s=unique(s,"const seatSub=f.seatingStatus","const nf=f.nativeFacts||f;const seatSub=f.seatingStatus");
 s=unique(s,"small('Seats',f.total-f.seatPending,f.total","small('Seats',nf.total-f.seatPending,nf.total");
 s=unique(s,"small('Profiles',f.preferencesSaved,f.total","small('Profiles',f.preferencesSaved,nf.total");
 s=unique(s,"door:f.waiting?f.waiting+' left':'All in'","door:urEligible()?(f.waiting?f.waiting+' original left':'Originals in'):(f.waiting?f.waiting+' left':'All in')");
 s=unique(s,"extra={door:f.waiting&&st.w.event.phase","extra={door:!urEligible()&&f.waiting&&st.w.event.phase");
 s=unique(s,"st.bookingPane='list'}go(a.dataset.view","st.bookingPane='list'}if(a.hasAttribute('data-ur-filter'))st.q='Paystack test';go(a.dataset.view");
 s=unique(s,"head('Doors · Check-in','Door.',","head(urEligible()?'Doors · Original passes':'Doors · Check-in','Door.',");
 s=unique(s," <div class=\"nx-door-grid\"><section"," ${urDoorNote()}<div class=\"nx-door-grid\"><section");
 s=unique(s,">Not arrived <span id=\"door-wait-count\">",">${urEligible()?'Originals not in':'Not arrived'} <span id=\"door-wait-count\">");
 s=unique(s,"${counts.all} registered · ${counts.in} arrived","${counts.all} ${urEligible()&&!urData()?'original registrations':'registered'} · ${counts.in} arrived");
 s=unique(s,"tile('Passes',f.total,'all','Registered')","tile(urEligible()&&!urData()?'Original passes':'Passes',f.total,'all','Registered')");
 return s+'\n'+unifiedHelpers+'\n';
 }catch{return null}
}
