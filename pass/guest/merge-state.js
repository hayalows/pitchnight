// Presentation only. Authorization and privacy stay on the existing Pass API.
function clearCodeProblem(){
 const field=$('private-code'),note=$('guest-status');
 if(!note.closest('#key-form'))return;
 note.textContent='';note.hidden=true;
 field.setAttribute('aria-describedby',field.getAttribute('aria-describedby').split(' ').filter(id=>id!==note.id).join(' '));
 field.removeAttribute('aria-invalid');
 field.removeEventListener('input',clearCodeProblem);
}
function showCodeProblem(field,submitted,message,invalid=false){
 // A delayed failure belongs to the submitted value, never a replacement.
 if(field.value!==submitted||$('claim-panel').hidden)return;
 const note=$('guest-status'),hint=$('private-code-help'),description=field.getAttribute('aria-describedby');
 clearTimeout(statusTimer);
 hint.before(note);
 note.hidden=false;note.classList.add('ps-status-error');note.textContent=message;
 if(invalid)field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid');
 if(!description.split(' ').includes(note.id))field.setAttribute('aria-describedby',note.id+' '+description);
 field.addEventListener('input',clearCodeProblem);
 if(document.activeElement===document.body||document.activeElement===field){
  field.focus({preventScroll:true});
  if(note.getBoundingClientRect().bottom>innerHeight)note.scrollIntoView({block:'nearest',behavior:'instant'});
 }
}
const compactDoor=matchMedia('(max-width:480px)');
function syncCompactDoor(d){
 const dashboard=$('guest-dashboard'),q=$('guest-door-quick'),quick=$('guest-quick');if(!d||!dashboard||!q||!quick)return;
 let slot=$('guest-compact-door');const early=compactDoor.matches&&!d.ticket.checkedIn&&!d.ticket.revoked&&d.event.phase!=='completed';
 if(early&&!slot){slot=el('div',undefined,'pg-compact-door');slot.id='guest-compact-door';dashboard.prepend(slot)}
 const target=early?slot:quick,active=document.activeElement===q,relocating=q.parentElement!==target;
 if(relocating)target.prepend(q);
 if(slot)slot.hidden=!early;
 if(relocating&&active&&!q.hidden)q.focus({preventScroll:true});
}
const syncDoorWidth=()=>syncCompactDoor(guestState);
if(typeof compactDoor.addEventListener==='function')compactDoor.addEventListener('change',syncDoorWidth);else compactDoor.addListener?.(syncDoorWidth);
function guestLineup(d){
 const e=d.event,line=e.lineup||[],ts=new Date(d.serverTime||Date.now()).toISOString();
 if(e.lineupState)return e.lineupState;
 const currentIndex=Number.isInteger(e.nowIndex)?e.nowIndex:(e.eventDate===ts.slice(0,10)&&!e.pilot?line.reduce((j,x,i)=>x.at<=ts.slice(11,16)?i:j,-1):-1);
 return {order:line.map((_,i)=>i),currentIndex,nextIndex:currentIndex+1<line.length?currentIndex+1:-1};
}
function mergeGuestState(d){
 const e=d.event,t=d.ticket,f=e.features||{},p=d.profile||{};
 $('guest-pilot').hidden=!e.pilot;$('passport-pilot').hidden=!e.pilot;
 $('event-open-row').hidden=!e.opensAt;
 const announce=$('guest-announcement'),a=e.announcement;
 announce.hidden=!a?.text||!(a.at>(d.serverTime||Date.now())-4*3600000)||e.phase==='completed';
 announce.querySelector('p').textContent=announce.hidden?'':a.text;
 const list=$('guest-progress'),finished=e.phase==='completed',steps=[['Pass',true],['Prefs',!!p.saved,!!t.checkedIn||finished],['Check-in',!!t.checkedIn]];
 if(f.seating!==false)steps.push(['Seat',!!d.seat]);
 if(f.groups!==false)steps.push([f.label||'Round',!!d.round||!!d.roundFinished]);
 steps.push(['Finish',finished]);
 const key=JSON.stringify([finished,steps]);
 if(list.dataset.key!==key){list.dataset.key=key;list.replaceChildren();const next=finished?-1:steps.findIndex(([name,done,skip])=>!done&&!skip);steps.forEach(([name,done,skip],i)=>{const li=el('li',undefined,done?'done':skip?'is-skipped':i===next?'next':'');li.append(el('span',done?'✓':skip?'–':String(i+1),'pg-step-dot'),el('span',name));if(i===next)li.setAttribute('aria-current','step');if(done||skip)li.setAttribute('aria-label',name+(done?' completed':' optional, skipped'));list.append(li)})}
 $('guest-seat').hidden=f.seating===false;$('guest-seat-help').hidden=f.seating===false;
 $('guest-seat-location').textContent=d.seat?'Row '+d.seat.row+' · Seat '+d.seat.seat:'Seat pending';
 $('guest-seat-help').textContent=d.seat?'Take this seat when you arrive. Ask staff if you need a different one.':t.checkedIn?'No seat published for you yet. Ask the team where to sit.':p.saved?'Your preferences are saved. Your seat will appear when published.':'Optional preferences help us plan useful neighbours.';
 $('guest-seat-label').textContent=d.seat?d.seat.label:t.checkedIn?'Ask the team':'Not assigned';
 $('seat-preferences').hidden=true;$('guest-pref-edit').textContent=p.saved?'My preferences':'Set preferences';$('guest-door-quick').hidden=!!t.checkedIn||!!t.revoked||e.phase==='completed';syncCompactDoor(d);$('guest-download').hidden=!!t.revoked||e.phase==='completed';$('guest-download-note').hidden=$('guest-download').hidden;
 const prog=$('event-programme-display'),line=e.lineup||[],{order,currentIndex:index}=guestLineup(d);
 if(line.length){const ol=el('ol',undefined,'pg-lineup');order.forEach(i=>{const x=line[i],li=el('li',undefined,i===index?'current':'');li.append(el('time',x.at),el('span',(i===index?'Now · ':'')+x.title));if(i===index)li.setAttribute('aria-current','step');ol.append(li)});prog.replaceChildren(ol)}
 const live=$('guest-room-locked'),group=$('guest-group-card'),poll=$('guest-poll-card'),bonus=$('guest-bonus');
 live.hidden=!!t.checkedIn;live.textContent=t.checkedIn?'':'Groups, live questions and bonus chats appear after you check in.';
 group.hidden=!t.checkedIn||f.groups===false;poll.hidden=!t.checkedIn||f.questions===false;
 $('guest-group-title').textContent='My '+(f.label||'round').toLowerCase()+' group';const prompt=f.prompts?.length&&d.round?f.prompts[(d.round-1)%f.prompts.length]:null;if(prompt&&d.group.length){const note=el('p',undefined,'pg-talk-prompt');note.append(el('strong','Table talk: '),document.createTextNode(prompt));$('my-group').append(note)}
 bonus.hidden=!t.checkedIn||f.bonus===false;
 bonus.replaceChildren(el('h3','Bonus conversations'),el('p',d.activity?.group?.length?'Your bonus conversation is active.':p.playConsent?'You opted in. The host will invite you when a group is ready.':'Optional. Turn this on in your preferences if you want to take part.'));
 const members=$('activity-members');members.hidden=!d.activity?.group?.length;members.replaceChildren();
 $('activity-title').textContent=d.activity?.group?.length?'Your bonus conversation.':'Phones down. Talk to someone.';
 $('activity-prompt').textContent=d.activity?.group?.length?'Find the people in your group, then put your phone away.':'Ask: what’s something you’ve been curious about lately? Listen, then share yours.';
 for(const g of d.activity?.group||[])members.append(el('li',g.id===t.id?'You':g.alias,'ui-chip'));
 // Keep past attendance visible, but stop presenting an expired pass as a current admission step.
 const admissionClosed=e.phase==='completed'||!!t.revoked;
 $('guest-admission-stub').hidden=admissionClosed;
 const endNotice=$('guest-admission-closed');endNotice.hidden=!admissionClosed;
 endNotice.textContent=t.revoked?'This pass is cancelled.':'Event ended. Admission is closed.';
 if(admissionClosed&&$('door-mode')?.open)$('door-mode').close();
 if(e.pilot&&e.phase==='completed'){$('guest-next-title').textContent='Pilot finished.';$('guest-next-body').textContent='Test attendance cannot earn genuine stamps.'}
 const tab=document.querySelector('[data-guest-pane=live]');tab.hidden=f.groups===false&&f.questions===false&&f.bonus===false&&f.phones===false;
 if(tab.hidden&&guestPane==='live')chooseGuestPane('ticket');
 try{renderNow(d)}catch(x){console.warn(x)}
}

function renderPreferenceSummary(p){
 const list=$('profile-values'),key=JSON.stringify(p);if(list.dataset.key===key)return;list.dataset.key=key;list.replaceChildren();$('profile-more').open=false;$('profile-more').hidden=!p.consent;$('profile-topline').hidden=true;$('profile-cancel').hidden=true;if(!p.consent)return;
 const map={meet:'Meet new people',fun:'Have fun',professional:'Professional connections',try:'Try something different',present:'Present an idea',conversation:'Conversation',observe:'Observe',games:'Games'};
 const top=[map[p.goal]||p.goal,map[p.participation]||p.participation].filter(Boolean).join(' / ');$('profile-topline').textContent=top;$('profile-topline').hidden=!top;const rows=[['Nickname',p.nickname],['Here to',map[p.goal]||p.goal],['Taking part',map[p.participation]||p.participation],['Would like help with',p.helpConsent?p.helpNeed:''],['Can help with',p.helpConsent?p.helpOffer:''],['Bonus conversations',p.playConsent?'Opted in':'Not opted in'],['Mutual follow-ups',p.followUpConsent?'Opted in':'Not opted in']];
 for(const [k,v] of rows){if(!v)continue;const row=el('div');row.append(el('dt',k),el('dd',v));list.append(row)}
}
async function saveGuestTicket(){
 await refreshGuest();const d=guestState;if(!d||d.ticket.revoked||d.event.phase==='completed')throw Error('This pass is not available for admission.');
 if(!window.qrcode)throw Error('Your QR is still loading. Try again.');
 const q=window.qrcode(0,'M');q.addData(d.admission);q.make();
 const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1100;const c=canvas.getContext('2d');
 const tone=document.querySelector('[data-ticket]')?.dataset.tone||'yellow',palette={yellow:'#ffd333',blue:'#1238b3',red:'#e8382b',paper:'#faf4e7',ink:'#141414'},bg=palette[tone]||palette.yellow,light=['blue','red','ink'].includes(tone),ink=light?'#fffdf5':'#141414';
 c.fillStyle='#faf4e7';c.fillRect(0,0,900,1100);c.fillStyle='#141414';c.fillRect(38,38,840,1040);c.fillStyle=bg;c.fillRect(25,25,840,1040);c.strokeStyle='#141414';c.lineWidth=5;c.strokeRect(25,25,840,1040);
 c.fillStyle=ink;c.font='bold 25px Arial';c.fillText('OFFSCRIPT  /  ADMISSION PASS',65,90);
 function line(txt,y,max=770,size=54){c.font='bold '+size+'px Arial';while(c.measureText(txt).width>max&&size>22)c.font='bold '+(--size)+'px Arial';c.fillText(txt,65,y,max)}
 line(d.event.title,163);line(d.ticket.name,230,770,37);
 c.font='25px Arial';c.fillText('Edition '+d.event.edition+(d.event.eventDate?'  •  '+d.event.eventDate:''),65,277,770);
 c.fillText(d.seat?'Assigned seat: '+d.seat.label:d.event.features?.seating===false?'Free seating':'Seat shown in live pass when published',65,320,770);
 const n=q.getModuleCount(),cell=Math.floor(460/(n+8)),side=(n+8)*cell,x=Math.floor((900-side)/2),y=360;c.fillStyle='#fff';c.fillRect(x,y,side,side);c.fillStyle='#000';for(let r=0;r<n;r++)for(let j=0;j<n;j++)if(q.isDark(r,j))c.fillRect(x+(j+4)*cell,y+(r+4)*cell,cell,cell);
 c.fillStyle=ink;c.textAlign='center';c.font='bold 57px Arial';c.fillText(d.ticket.code,450,875);c.font='24px Arial';c.fillText('Staff verify this pass at the door.',450,930);c.fillText('Keep this image private. A replacement invalidates it.',450,968,750);c.font='20px Arial';c.fillText('Check your live pass for seat or schedule changes.',450,1003,750);if(d.event.pilot){c.font='bold 20px Arial';c.fillText('PILOT · TEST PASS ONLY',450,1032)}
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Could not make the image.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='offscript-pass-'+d.ticket.code+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status('Pass image saved. Keep it private.');
}

// "Right now": one card that answers the guest's question for this moment of the night.
const pgEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let pgOffset=0;
const pgClock=ms=>{ms=Math.max(0,ms);const m=Math.floor(ms/60000),s=Math.floor(ms%60000/1000);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')};
const pgTime=ms=>ms?new Date(ms).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Accra'}):'';
function renderNow(d){
 const box=$('guest-now');if(!box)return;const e=d.event,t=d.ticket,f=e.features||{},label=f.label||'Round',server=d.serverTime||Date.now();pgOffset=server-Date.now();
 const line=e.lineup||[],{currentIndex:k,nextIndex}=guestLineup(d),cur=line[k],nxt=line[nextIndex];
 const seat=d.seat?`<div class="pg-now-seat"><span>Your seat</span><b>${pgEsc(d.seat.label)}</b><small>Row ${pgEsc(d.seat.row)} · Seat ${pgEsc(d.seat.seat)}</small></div>`:'';
 let tone='',html='';
 const restore=()=>{const q=$('guest-quick');if(q?.closest('#guest-now')){box.after(q);q.classList.remove('is-docked')}};
 if(t.revoked){restore();box.hidden=true;return}
 const dash=$('guest-dashboard'),na=d.nextAction||{},actionable=na.label&&na.pane&&na.pane!=='ticket';
 if(e.phase==='completed'){restore();box.hidden=true;dash?.removeAttribute('data-now-covers');return}
 if(!t.checkedIn){
  const open=e.phase==='open';tone='yellow';
  html=`<p class="pg-now-k">${open?'Doors are open':'Your way in'}</p><h2>${open?'Show your QR at the door.':'See you '+pgEsc(e.eventDate?new Date(e.eventDate+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'}):'soon')+'.'}</h2><div class="pg-now-row">${seat}<div class="pg-now-meta"><span>${open?'Doors opened':'Doors'}</span><b>${pgEsc(pgTime(e.opensAt)||'Soon')}</b><small>${pgEsc(e.venue||'')}</small></div></div><div class="pg-now-actions" data-pg-slot></div>`}
 else if(d.round&&d.group?.length&&!d.paused&&d.roundEndsAt>server){
  tone='ink';const mates=d.group.filter(g=>g.id!==t.id).map(g=>`<li>${pgEsc(String(g.alias).split('/').pop().trim())}</li>`).join('');const prompt=f.prompts?.length?f.prompts[(d.round-1)%f.prompts.length]:'';
  html=`<div class="pg-now-top"><p class="pg-now-k"><i class="pg-dot"></i>${pgEsc(label)} ${d.round} of ${d.roundTotal}</p><b class="pg-now-timer" role="timer" aria-live="off" data-pg-until="${d.roundEndsAt}"></b></div><div class="pg-now-table"><span>Find</span><b>Table ${pgEsc(d.groupNumber)}</b></div>${mates?`<p class="pg-now-with">With</p><ul class="pg-now-mates">${mates}</ul>`:''}${prompt?`<p class="pg-now-prompt"><strong>Table talk:</strong> ${pgEsc(prompt)}</p>`:''}<div class="pg-now-actions"><button class="btn" type="button" data-pg-go="live">Open the room</button></div>`}
 else if(d.waitingForGroup){tone='blue';html=`<p class="pg-now-k">You're in</p><h2>Next ${pgEsc(label.toLowerCase())}, you join a table.</h2><p>The host adds latecomers between ${pgEsc(label.toLowerCase())}s. Stay close.</p>${seat?`<div class="pg-now-row">${seat}</div>`:''}`}
 else{tone='blue';html=`<p class="pg-now-k">You're in</p><h2>${d.seat?'Take seat '+pgEsc(d.seat.label)+'.':f.seating===false?'Free seating. Enjoy the night.':'Ask the team where to sit.'}</h2>${cur||nxt?`<div class="pg-now-line"><div class="is-now"><span>Now</span><b>${pgEsc(cur?.title||'Starting soon')}</b></div><div><span>Next${nxt?' · '+pgEsc(nxt.at):''}</span><b>${pgEsc(nxt?.title||'End of the night')}</b></div></div>`:''}`}
 if(dash){if(actionable)dash.removeAttribute('data-now-covers');else dash.setAttribute('data-now-covers','')}
 const key=tone+html;if(box.dataset.key===key){box.hidden=false;paintGuestTimers(box);return}box.dataset.key=key;restore();box.className='pg-now pg-now--'+tone;box.innerHTML=html;box.hidden=false;
 const quick=$('guest-quick'),slot=box.querySelector('[data-pg-slot]');if(slot&&quick){slot.append(quick);quick.classList.add('is-docked')}else if(quick&&quick.parentElement!==box.parentElement){box.after(quick);quick.classList.remove('is-docked')}
 box.querySelectorAll('[data-pg-go]').forEach(b=>b.addEventListener('click',()=>{chooseGuestPane(b.dataset.pgGo);window.scrollTo({top:0,behavior:'smooth'})}));
 paintGuestTimers(box);
 box.querySelector('[data-pg-qr]')?.addEventListener('click',()=>document.querySelector('[data-door-open]')?.click());
}
function paintGuestTimers(root=document){root.querySelectorAll('[data-pg-until]').forEach(n=>{const txt=pgClock(Number(n.dataset.pgUntil)-(Date.now()+pgOffset));if(n.textContent!==txt)n.textContent=txt})}
setInterval(paintGuestTimers,1000);
