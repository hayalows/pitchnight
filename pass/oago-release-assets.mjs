import {createHash} from 'node:crypto';
const topics=['graphic design','web development','digital marketing','accounting','public speaking','photography','video editing','data analysis','entrepreneurship','music production'];
const options='<option value="">Skip</option>'+topics.map(x=>'<option value="'+x+'">'+x[0].toUpperCase()+x.slice(1)+'</option>').join('');
export const guestAddition='<fieldset class="ui-fields"><legend>Help and skills (optional)</legend><label class="ui-check"><input id="help-consent" type="checkbox"> Use these choices privately to plan discussion groups. You can change them at any time.</label><label class="ui-field">What would you like help with?<select id="help-need">'+options+'</select></label><label class="ui-field">What could you help someone with?<select id="help-offer">'+options+'</select></label><p class="ui-fine">Skip either question. Offering help is not a commitment to provide a service.</p></fieldset>';
export const hostAddition='<label class="ui-field">Group planner<select id="group-engine"><option value="oago9">OAGO 9 (review before publishing)</option><option value="legacy">Previous planner</option></select></label>';
const optionalActivities='<fieldset class="ui-fields"><legend>Optional activities</legend><label class="ui-check"><input id="play-consent" type="checkbox"> Invite me into optional conversation groups during this event.</label><label class="ui-check"><input id="followup-consent" type="checkbox"> After the event, suggest a follow-up only when we both choose this and have already accepted an introduction.</label></fieldset>';
const playControls='<div class="ops-actions"><button id="oago-play-preview" type="button">Review optional conversation groups</button><button id="oago-play-start" type="button" hidden>Start reviewed groups (3 min)</button></div><div id="oago-play-result" class="ps-list" aria-live="polite"></div>';
const replace=(s,a,b)=>{if(s.split(a).length!==2)throw Error('OAGO release asset drift: '+a.slice(0,80));return s.replace(a,b)};
export function patchOagoClient(s){
 s=replace(s,"profileLoaded=true;$('profile-save')","$('help-consent').checked=d.profile.helpConsent===true;$('help-need').value=d.profile.helpNeed||'';$('help-offer').value=d.profile.helpOffer||'';syncHelpConsent();profileLoaded=true;$('profile-save')");
 s=replace(s,"goal:$('goal').value,participation:$('participation').value},false);await refreshGuest(true);status('Preferences saved.')","goal:$('goal').value,participation:$('participation').value,helpConsent:$('help-consent').checked,helpNeed:$('help-need').value,helpOffer:$('help-offer').value},false);await refreshGuest(true);status('Preferences saved.')");
 s=replace(s,"mode:$('plan-mode').value});await refreshHost()","mode:$('plan-mode').value,engine:$('group-engine').value});await refreshHost()");
 s=replace(s,"rounds:remaining});await refreshHost()","rounds:remaining,engine:$('group-engine').value});await refreshHost()");
 s=replace(s,"const m=h.plan.metrics;list.append","const m=h.plan.metrics;if(h.plan.engine==='oago9')list.append(el('p','OAGO 9 · '+m.skillOpportunities+' requested-skill opportunities across the draft. Review before publishing.','ui-fine'));list.append");
 s=replace(s,"$('consent').addEventListener('change',()=>{$('profile-save').textContent=$('consent').checked?'Save preferences':'Continue without sharing'});","$('help-consent').addEventListener('change',syncHelpConsent);$('consent').addEventListener('change',()=>{$('profile-save').textContent=$('consent').checked?'Save preferences':'Continue without sharing';syncHelpConsent()});syncHelpConsent();");
 s=replace(s,'function setProfileSummary(p){',"function syncHelpConsent(){const allowed=$('consent').checked;$('help-consent').disabled=!allowed;if(!allowed)$('help-consent').checked=false;const enabled=allowed&&$('help-consent').checked;for(const id of ['help-need','help-offer'])$(id).disabled=!enabled} function setProfileSummary(p){");
 s=replace(s,"if(!values.length)section.append(el('p','No selections yet.'));","if(!values.length)section.append(el('p',label==='Popular interests'?'No approved topic has five or more consenting guests.':'No selections yet.'));");
 return patchUnifiedClient(s);
}
export function patchOagoAssets(assets){
 const update=(key,fn)=>{const [body,type]=assets[key];const x=fn(body);assets[key]=[x,type,'"'+createHash('sha256').update(x).digest('hex')+'"']};
 update('/pass/',s=>replace(s,'<p class="ui-fine">Up to three, separated by commas. Avoid private or sensitive information.</p>','<p class="ui-fine">Up to three, separated by commas. Avoid private or sensitive information.</p>'+guestAddition));
 update('/pass/',s=>replace(s,'<div class="ps-profile-actions">',optionalActivities+'<div class="ps-profile-actions">'));
 update('/pass/team/',s=>replace(s,'<p id="activity-host-status" class="ui-fine"></p>','<p id="activity-host-status" class="ui-fine"></p>'+playControls));
 update('/pass/team/',s=>replace(s,'<option value="booked">All bookings (draft)</option></select></label>','<option value="booked">All bookings (draft)</option></select></label>'+hostAddition));
 update('/pass/client.mjs',patchOagoClient);
 return assets;
}

export function patchUnifiedClient(s){
 s=replace(s,"$('help-consent').checked=d.profile.helpConsent===true;","$('play-consent').checked=d.profile.playConsent===true;$('followup-consent').checked=d.profile.followUpConsent===true;$('help-consent').checked=d.profile.helpConsent===true;");
 s=replace(s,"helpConsent:$('help-consent').checked,","playConsent:$('play-consent').checked,followUpConsent:$('followup-consent').checked,helpConsent:$('help-consent').checked,");
 s=replace(s,"$('help-consent').disabled=!allowed;","for(const id of ['play-consent','followup-consent']){$(id).disabled=!allowed;if(!allowed)$(id).checked=false}$('help-consent').disabled=!allowed;");
 s=replace(s,"$('activity-start').addEventListener('click',","let playRevision=null;const playResult=$('oago-play-result'),playStart=$('oago-play-start');$('oago-play-preview').addEventListener('click',task(async()=>{playStart.hidden=true;playRevision=null;playResult.replaceChildren();const d=await api('play-preview');if(!d.ok){playResult.append(el('p',d.reason));return}const aliases=new Map(hostState.guests.map(g=>[g.id,g.alias]));for(const [i,g] of d.groups.entries())item(playResult,'Conversation '+(i+1),g.map(id=>aliases.get(id)||'Guest').join(' / '));playRevision=d.revision;playStart.hidden=false}));playStart.addEventListener('click',task(async()=>{try{await api('activity',{kind:'conversation',useOago:true,expectedRevision:playRevision});await refreshHost();status('Optional conversation groups started.')}finally{playStart.hidden=true;playRevision=null;playResult.replaceChildren()}}));$('activity-start').addEventListener('click',");
 s=replace(s,"$('phone-down-time').textContent=d.activity?'Talk together':'';","$('phone-down-time').textContent=d.activity?.group?.length?'Your conversation group: '+d.activity.group.map(g=>g.alias).join(' / '):d.activity?'Talk together':'';");
 s=replace(s,"$('passport-stamp').hidden=!d.eligible||d.saved;","for(const person of d.followUps||[])item(list,'Suggested mutual follow-up',person.alias+' (both opted in; no contact information shared)');$('passport-stamp').hidden=!d.eligible||d.saved;");
 return s;
}
