// Presentation only. Keep the existing ledger and guest/door operations unchanged.
// Each transformed baseline is tested; if the upstream UI changes, serve it as-is.
function substitutions(s,pairs){
 let out=s;
 for(const [a,b] of pairs){const i=out.indexOf(a);if(i<0||i!==out.lastIndexOf(a))return s;out=out.slice(0,i)+b+out.slice(i+a.length)}
 return out;
}
export const teamMoneyCode=String.raw`
var osAuditMoneyState;
function osMoneyAllowed(){return st.view==='money'&&uOwner()&&can('admin')&&st.w?.event?.pilot===true}
function osMoneyCard(){
 if(!osMoneyAllowed())return '';
 return '<section id="os-test-money" class="nx-card" aria-labelledby="os-test-money-title" style="margin-bottom:20px"><p class="nx-label">Rehearsal only · Paystack test</p><h2 class="nx-h3" id="os-test-money-title">Test ticket sales</h2><p id="os-test-money-status" role="status">Loading verified test sales…</p><p class="ui-fine">These are simulated payments, not payouts. They do not change the recorded balance or its CSV. Refunds and settlement are not tracked here.</p><button type="button" class="btn btn--ghost btn--sm" id="os-test-money-refresh">Refresh test sales</button></section>';
}
function osMoneyUpdate(force=false){
 if(!osMoneyAllowed()||!$('os-test-money'))return;
 const account=st.signed,event=st.event,now=Date.now();
 if(osAuditMoneyState?.event!==event||osAuditMoneyState.account!==account){osAuditMoneyState={account,event,at:0,value:'',flight:null}}
 const s=osAuditMoneyState,here=()=>s===osAuditMoneyState&&account===st.signed&&event===st.event&&osMoneyAllowed();
 function paint(){if(!here())return;const p=$('os-test-money-status'),b=$('os-test-money-refresh');
  if(p){const text=s.value||'Loading verified test sales…';if(p.textContent!==text)p.textContent=text}
  if(b){b.disabled=!!s.flight;b.onclick=()=>osMoneyUpdate(true)}}
 if(s.flight||!force&&s.at&&now-s.at<20000){paint();return}
 let timeout;
 const request=Promise.resolve().then(()=>uApi('native-events/'+encodeURIComponent(event)+'/rehearsal-money',undefined,false));
 s.flight=Promise.race([request,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Test sales read timed out')),8000)})]).then(d=>{
  if(!here())return;
  if(d?.testOnly!==true||d.nativeSlug!==event||typeof d.linked!=='boolean')throw Error();
  if(!d.linked){s.value='No test checkout is linked to this event.';return}
  const n=k=>Number.isSafeInteger(d[k])&&d[k]>=0;
  if(!['grossVerified','issuedPasses','pending','failed','review'].every(n))throw Error();
  s.value=cedi(d.grossVerified)+' gross verified test payments (before refunds) · '+d.issuedPasses+' test passes issued. '+d.pending+' pending · '+d.failed+' failed · '+d.review+' need review.';
 }).catch(()=>{if(here())s.value='Test sales could not be verified. Refresh to try again.'}).finally(()=>{clearTimeout(timeout);s.flight=null;s.at=here()?Date.now():0;paint()});
 paint();
}
`;
export function patchAuditTeam(s){
 const v=substitutions(s,[
 ['function bindMoney(){','function bindMoney(){\n osMoneyUpdate();'],
 ['<span>Received</span><b class="nx-num nx-money-amount">','<span>Recorded receipts</span><b class="nx-num nx-money-amount">'],
 ['<div class="nx-grid nx-g-2" style="align-items:start"><div><h2 class="nx-h3" style="margin-bottom:10px">Movements', '${osMoneyCard()}<div class="nx-grid nx-g-2" style="align-items:start"><div><h2 class="nx-h3" style="margin-bottom:10px">Movements'],
 ["['Doors open',e.phase==='open',e.opensAt?'Doors '+fmtTime(e.opensAt):'Opens on the event date','door']", "[e.pilot?'Rehearsal check-in':'Doors open',e.phase==='open',e.pilot?(e.phase==='open'?'Test passes can check in now. Real admission is closed.':'Rehearsal check-in is closed.'):(e.opensAt?'Doors '+fmtTime(e.opensAt):'Opens on the event date'),'door']"],
 ["e.phase==='rehearsal'?'End preview':'Doors open',live?", "e.phase==='rehearsal'?'End preview':e.pilot?'Rehearsal check-in open':'Doors open',live?"]
 ]);return v===s?s:v+'\n'+teamMoneyCode;
}
export function patchAuditGuest(s){
 return substitutions(s,[
 ["const open=e.phase==='open';tone='yellow';", "const open=e.phase==='open',practice=open&&(e.pilot===true||!!document.querySelector('[data-rehearsal-notice]'));tone='yellow';"],
 ["open?'Doors are open':'Your way in'", "practice?'Rehearsal check-in':open?'Doors are open':'Your way in'"],
 ["open?'Show your QR at the door.':'See you '", "practice?'Use your QR to practise check-in.':open?'Show your QR at the door.':'See you '"],
 ["open?'Doors opened':'Doors'", "practice?'Scheduled event':open?'Doors opened':'Doors'"],
 ["pgEsc(pgTime(e.opensAt)||'Soon')", "pgEsc(practice?(e.eventDate||'Date to be confirmed'):(pgTime(e.opensAt)||'Soon'))"],
 ["const list=$('profile-values'),key=JSON.stringify(p);", "const list=$('profile-values'),show=p.consent===true,help=show&&p.helpConsent===true,key=show?JSON.stringify([p.nickname||'',p.goal||'',p.participation||'',help?p.helpNeed||'':'',help?p.helpOffer||'':'',!!p.playConsent,!!p.followUpConsent]):'private';"],
 ["$('profile-more').hidden=!p.consent;$('profile-topline').hidden=true;$('profile-cancel').hidden=true;if(!p.consent)return;", "$('profile-more').hidden=!show;$('profile-topline').hidden=true;$('profile-topline').textContent='';$('profile-cancel').hidden=true;if(!show)return;"],
 ["const top=[map[p.goal]||p.goal,map[p.participation]||p.participation].filter(Boolean).join(' / ');", "const top=[map[p.goal]||p.goal,map[p.participation]||p.participation,help&&p.helpNeed?'Seeking help: '+p.helpNeed:'',help&&p.helpOffer?'Can help with: '+p.helpOffer:''].filter(Boolean).join(' / ');"],
 ["['Would like help with',p.helpConsent?p.helpNeed:''],['Can help with',p.helpConsent?p.helpOffer:'']", "['Would like help with',help?p.helpNeed:''],['Can help with',help?p.helpOffer:'']"]
 ]);
}
