// Presentation only. Authorization and privacy stay on the existing Pass API.
function mergeGuestState(d){
 const e=d.event,t=d.ticket,f=e.features||{},p=d.profile||{};
 $('guest-pilot').hidden=!e.pilot;$('passport-pilot').hidden=!e.pilot;
 $('event-open-row').hidden=!e.opensAt;
 const announce=$('guest-announcement'),a=e.announcement;
 announce.hidden=!a?.text||!(a.at>(d.serverTime||Date.now())-4*3600000)||e.phase==='completed';
 announce.querySelector('p').textContent=announce.hidden?'':a.text;
 const list=$('guest-progress'),steps=[['Pass',true],['Prefs',!!p.saved],['Check-in',!!t.checkedIn]];
 if(f.seating!==false)steps.push(['Seat',!!d.seat]);
 if(f.groups!==false)steps.push([f.label||'Round',!!d.round||!!d.roundFinished]);
 steps.push(['Finish',e.phase==='completed']);
 const key=JSON.stringify(steps);
 if(list.dataset.key!==key){list.dataset.key=key;list.replaceChildren();const next=steps.findIndex(s=>!s[1]);steps.forEach(([name,done],i)=>{const li=el('li',undefined,done?'done':i===next?'next':'');li.append(el('span',done?'✓':String(i+1),'pg-step-dot'),el('span',name));if(i===next)li.setAttribute('aria-current','step');if(done)li.setAttribute('aria-label',name+' completed');list.append(li)})}
 $('guest-seat').hidden=f.seating===false;$('guest-seat-help').hidden=f.seating===false;
 $('guest-seat-location').textContent=d.seat?'Row '+d.seat.row+' · Seat '+d.seat.seat:t.checkedIn?'Sit anywhere':'Seat pending';
 $('guest-seat-help').textContent=d.seat?'Take this seat when you arrive. Ask staff if you need a different one.':t.checkedIn?'No seat assigned. Sit anywhere unless the team says otherwise.':p.saved?'Your preferences are saved. Your seat will appear when published.':'Optional preferences help us plan useful neighbours.';
 $('guest-seat-label').textContent=d.seat?d.seat.label:t.checkedIn?'Ask the team if needed':'Not assigned';
 $('seat-preferences').hidden=!!p.saved||!!d.seat;
 const prog=$('event-programme-display'),line=e.lineup||[],index=Number.isInteger(e.nowIndex)?e.nowIndex:(e.eventDate===new Date(d.serverTime||Date.now()).toISOString().slice(0,10)&&!e.pilot?line.reduce((j,x,i)=>x.at<=new Date(d.serverTime||Date.now()).toISOString().slice(11,16)?i:j,-1):-1);
 if(line.length){const ol=el('ol',undefined,'pg-lineup');line.forEach((x,i)=>{const li=el('li',undefined,i===index?'current':'');li.append(el('time',x.at),el('span',(i===index?'Now · ':'')+x.title));if(i===index)li.setAttribute('aria-current','step');ol.append(li)});prog.replaceChildren(ol)}
 const live=$('guest-room-locked'),group=$('guest-group-card'),poll=$('guest-poll-card'),bonus=$('guest-bonus');
 live.hidden=!!t.checkedIn;live.textContent=t.checkedIn?'':'Groups, live questions and bonus chats appear after you check in.';
 group.hidden=!t.checkedIn||f.groups===false;poll.hidden=!t.checkedIn||f.questions===false;
 $('guest-group-title').textContent='My '+(f.label||'round').toLowerCase()+' group';
 bonus.hidden=!t.checkedIn||f.bonus===false;
 bonus.replaceChildren(el('h3','Bonus conversations'),el('p',d.activity?.group?.length?'Your bonus conversation is active.':p.playConsent?'You opted in. The host will invite you when a group is ready.':'Optional. Turn this on in your preferences if you want to take part.'));
 const members=$('activity-members');members.hidden=!d.activity?.group?.length;members.replaceChildren();
 $('activity-title').textContent=d.activity?.group?.length?'Your bonus conversation.':'Phones down. Talk to someone.';
 $('activity-prompt').textContent=d.activity?.group?.length?'Find the people in your group, then put your phone away.':'Ask: what’s something you’ve been curious about lately? Listen, then share yours.';
 for(const g of d.activity?.group||[])members.append(el('li',g.id===t.id?'You':g.alias,'ui-chip'));
 // Admission stays available for the staff to verify; mark the status accurately.
 if(e.pilot&&e.phase==='completed'){$('guest-next-title').textContent='Pilot finished.';$('guest-next-body').textContent='Test attendance cannot earn genuine stamps.'}
 const tab=document.querySelector('[data-guest-pane=live]');tab.hidden=f.groups===false&&f.questions===false&&f.bonus===false&&f.phones===false;
 if(tab.hidden&&guestPane==='live')chooseGuestPane('ticket');
}
