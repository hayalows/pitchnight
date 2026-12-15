// Team console redesign prototype. Screens via ?s=command|groups|seating|door|newpass
const S=window.SNAP,W=S.workspace,F=W.director.facts,P=S.plan,M=P.metrics;
const q=new URLSearchParams(location.search),screen=q.get('s')||'command';
const app=document.getElementById('app'),tabs=document.getElementById('tabs');
const byId=Object.fromEntries(S.guests.map(g=>[g.id,g]));
const num=id=>(byId[id]?.alias||'').split('/')[0].replace('Guest','').trim();
const fname=id=>(byId[id]?.name||'').split(' ')[0];
const seatOf=id=>{const i=S.seating.slots.indexOf(id);return i<0?null:'R'+(Math.floor(i/S.seating.perRow)+1)+'-'+String(i%S.seating.perRow+1).padStart(2,'0')};
const logo='<svg class="nx-logo" viewBox="0 0 202.2 185.4" role="img" aria-label="OffScript"><use href="#os-logo"/></svg>';
const av=(n,i)=>`<span class="nx-av c${i%5}" aria-hidden="true">${n[0]}</span>`;
const pct=Math.round(F.checked/F.total*100);

const bar=()=>`<header class="nx-bar">${logo}
<button class="nx-switch" aria-label="Switch event"><b>Pitch Night 002</b><small>Sat 13 Feb · Kumasi Creative Hub</small></button>
<span class="nx-phase">Live · Round ${F.round} of ${F.rounds}</span>
<div class="nx-meter"><div class="nx-row"><span class="nx-label">Arrived</span><b class="nx-num">${F.checked}<span class="nx-muted" style="font-size:1rem">/${F.total}</span></b></div><div class="nx-bar-track" role="progressbar" aria-valuenow="${F.checked}" aria-valuemax="${F.total}" aria-label="Guests arrived"><span style="width:${pct}%"></span></div></div>
<span class="nx-who">${av('I',3)}Iconka · Owner</span></header>`;

const nav=[
 ['Before','done',[['newpass','Bookings','i-plus',S.guests.length],['seating','Seating','i-seat','Done']]],
 ['Doors','done',[['door','Check-in','i-scan',F.waiting+' left']]],
 ['Room','now',[['groups','Groups','i-groups','Live'],['questions','Questions','i-q','1 open'],['phones','Phones down','i-phone','']]],
 ['After','',[['money','Money','i-cedi','']]]];
const rail=cur=>`<nav class="nx-rail" aria-label="Run of show"><a href="?s=command" ${cur==='command'?'aria-current="page"':''}><span><svg aria-hidden="true"><use href="#i-home"/></svg>Run the night</span></a>${nav.map(([h,st,items],i)=>`<h4 class="${st}"><i>${st==='done'?'✓':i+1}</i>${h}</h4>${items.map(([k,l,ic,b])=>`<a href="?s=${k}" ${k===cur?'aria-current="page"':''}><span><svg aria-hidden="true"><use href="#${ic}"/></svg>${l}</span>${b?`<em class="${b==='Live'?'live':''}">${b}</em>`:''}</a>`).join('')}`).join('')}</nav>`;
const mtabs=cur=>{tabs.innerHTML=[['command','Run','i-home'],['door','Door','i-scan'],['groups','Groups','i-groups'],['seating','Seats','i-seat'],['newpass','Book','i-plus']].map(([k,l,i])=>`<a href="?s=${k}" ${k===cur?'aria-current="page"':''}><svg aria-hidden="true"><use href="#${i}"/></svg>${l}</a>`).join('')};
const shell=(cur,body)=>{mtabs(cur);return bar()+`<div class="nx-shell">${rail(cur)}<main class="nx-main">${body}</main></div>`};
const head=(k,t,right='')=>`<div class="nx-pagehead"><div><p class="ui-kicker">${k}</p><h1>${t}</h1></div>${right}</div>`;

const screens={
command(){const arrivals=S.guests.filter(g=>g.checkedIn).slice(-5).reverse();const waiting=S.guests.filter(g=>!g.checkedIn);
return shell('command',`${head('Pitch Night 002 · Run of show','Run the night.')}
<div class="nx-card nx-card--ink nx-director" style="margin-bottom:24px">
 <div><p class="nx-label" style="color:var(--yellow)">Do this now</p><h2>${W.director.action.title.replace(' is in progress.',' is on.')}</h2><p style="max-width:560px">Let tables talk. When the clock hits zero, publish round 2. It is already planned and checked.</p>
 <div class="nx-actions" style="max-width:520px"><a class="btn" href="?s=groups">Open groups</a><button class="btn btn--ghost" style="background:transparent;color:var(--paper);border-color:var(--paper)">Pause round</button></div></div>
 <div class="nx-clock" role="timer" aria-label="Round 1 time left"><span class="nx-label" style="color:var(--yellow)">Round 1 ends in</span><b>07:42</b><span class="nx-label" style="color:var(--rule)">of 8:00</span></div>
</div>
<div class="nx-kpis" style="margin-bottom:24px">
 <div class="nx-kpi hot"><span>Arrived</span><b class="nx-num">${F.checked}<small>/${F.total}</small></b><p>${F.waiting} still to come. Replan to add late guests.</p></div>
 <div class="nx-kpi"><span>Tuned their night</span><b class="nx-num">${F.preferencesSaved}<small>/${F.total}</small></b><p>Interests saved, used by OAGO.</p></div>
 <div class="nx-kpi"><span>Seats</span><b class="nx-num">${S.seating.assigned}<small>/${F.total}</small></b><p>Published. 0 waiting.</p></div>
 <div class="nx-kpi"><span>Live questions</span><b class="nx-num">${F.openPolls}</b><p>Open now, closes 21:14.</p></div>
</div>
<div class="nx-grid nx-g-2">
 <div class="nx-card"><div class="nx-row"><h2 class="nx-h3">Tonight's checklist</h2><span class="nx-label nx-muted">5 of 8 done</span></div>
 <ul class="nx-todo">
  <li class="done"><i>✓</i><div><b>Passes issued</b><small>${S.guests.length} guests, payments verified</small></div><span></span></li>
  <li class="done"><i>✓</i><div><b>Seats published</b><small>OAGO seating, every row checked</small></div><span></span></li>
  <li class="done"><i>✓</i><div><b>Doors open</b><small>${F.checked} checked in</small></div><span></span></li>
  <li class="done"><i>✓</i><div><b>Groups planned</b><small>3 rounds, tables of 4</small></div><span></span></li>
  <li class="done"><i>✓</i><div><b>Round 1 live</b><small>Ends in 7:42</small></div><span></span></li>
  <li><i>6</i><div><b>Publish round 2</b><small>Ready after round 1</small></div><a class="btn btn--sm" href="?s=groups">Review</a></li>
  <li><i>7</i><div><b>Phones down</b><small>Optional, any time</small></div><button class="btn btn--sm btn--ghost">Start</button></li>
  <li><i>8</i><div><b>Close the night</b><small>Stamps unlock at 21:30</small></div><span></span></li>
 </ul></div>
 <div class="nx-grid" style="align-content:start">
  <div class="nx-card nx-card--blue"><div class="nx-row"><h2 class="nx-h3">Just arrived</h2><a class="nx-link" href="?s=door">Door</a></div><ul class="nx-feed">${arrivals.map(g=>`<li><span>${g.name}</span><time>${seatOf(g.id)||'No seat'}</time></li>`).join('')}</ul></div>
  <div class="nx-card"><div class="nx-row"><h2 class="nx-h3">Not here yet</h2><span class="nx-label nx-muted">${waiting.length}</span></div><ul class="nx-feed">${waiting.map(g=>`<li><span>${g.name}</span><button class="nx-link" style="padding:0;min-height:0">WhatsApp</button></li>`).join('')}</ul></div>
 </div>
</div>`)},

groups(){const rounds=P.schedule;
return shell('groups',`${head('Room · Groups','Groups.','<div class="nx-actions" style="margin:0"><button class="btn btn--ghost">Replan rounds 2–3</button><button class="btn">Publish round 2</button></div>')}
<div class="nx-controls" role="group" aria-label="Plan settings">
 <label>People per table<span class="nx-stepper"><button aria-label="Fewer">−</button><output>${S.groupDefaults.size}</output><button aria-label="More">+</button></span></label>
 <label>Rounds<span class="nx-stepper"><button aria-label="Fewer">−</button><output>${S.groupDefaults.rounds}</output><button aria-label="More">+</button></span></label>
 <label>Minutes each<span class="nx-stepper"><button aria-label="Less">−</button><output>${S.groupDefaults.minutes}</output><button aria-label="More">+</button></span></label>
 <label>Who<span class="nx-seg"><button aria-pressed="true">Checked in · ${F.checked}</button><button aria-pressed="false">Everyone booked · ${F.total}</button></span></label>
 <label>Planner<span class="nx-seg"><button aria-pressed="true">OAGO 9</button><button aria-pressed="false">Previous</button></span></label>
</div>
<h2 class="nx-h3" style="margin:0 0 10px">Why this plan</h2>
<div class="nx-why-plan">
 <div class="ok"><b class="nx-num">${M.minContacts}–${M.maxContacts}</b><span>new people each guest meets</span></div>
 <div><b class="nx-num">${M.uniquePairs}<small style="font-size:1rem">/${M.totalPairSlots}</small></b><span>table pairings are first meetings</span></div>
 <div><b class="nx-num">${M.guestsWithAnchor}/${F.checked}</b><span>share an interest at a table</span></div>
 <div><b class="nx-num">${M.guestsHelped}</b><span>guests seated with a skill they asked for</span></div>
 <div class="ok"><b class="nx-num">${M.violations}</b><span>blocks broken. Nobody sits with someone they blocked</span></div>
</div>
<div class="nx-rounds">${rounds.map((r,ri)=>`<section class="nx-round ${ri===0?'live':ri===1?'next':''}" aria-label="Round ${ri+1}">
 <header><b>Round ${ri+1}</b><span class="nx-label">${ri===0?'Live · 07:42':ri===1?'Up next':'Planned'}</span></header>
 <div class="body">${r.map((t,ti)=>`<div class="nx-tbl"><h5><span>Table ${ti+1}</span><span>${t.length}</span></h5><ul>${t.map(id=>`<li><i>#${num(id)}</i>${fname(id)}</li>`).join('')}</ul></div>`).join('')}</div>
 <footer>${ri===0?'<button class="btn btn--sm btn--ghost" style="width:100%">End round early</button>':ri===1?'<button class="btn btn--sm" style="width:100%">Publish round 2</button>':'<p class="ui-fine" style="margin:0">Publishes after round 2.</p>'}</footer>
</section>`).join('')}</div>
<p class="nx-legend"><span>Guests see only their own table. Skill and interest picks stay private; you see totals.</span></p>`)},

seating(){const sm=S.seating;let rows='';for(let r=0;r<sm.rows;r++){rows+=`<div class="nx-srow"><span>R${r+1}</span>`;for(let c=0;c<sm.perRow;c++){const id=sm.slots[r*sm.perRow+c],g=byId[id];rows+=g?`<div class="nx-seat ${g.checkedIn?'in':''} ${id===S.guestView.ticket.id?'sel':''}"><small>R${r+1}-0${c+1} · #${num(id)}</small><b>${g.name}</b></div>`:`<div class="nx-seat empty"><small>R${r+1}-0${c+1}</small><b class="nx-muted">Open</b></div>`}rows+='</div>'}
return shell('seating',`${head('Before · Seating','Seating.','<div class="nx-actions" style="margin:0"><span class="ui-tag ui-tag--ink">Published</span><button class="btn btn--ghost">Move a guest</button><button class="btn btn--ghost">Export for ushers</button></div>')}
<div class="nx-grid nx-g-2" style="grid-template-columns:1fr 320px">
 <div class="nx-room"><div class="nx-stage">Stage</div>${rows}</div>
 <div class="nx-grid" style="align-content:start">
  <div class="nx-card nx-card--yellow"><p class="nx-label">Selected</p><h2 class="nx-h2" style="margin-top:8px">${S.guestView.ticket.name}</h2><p>Seat ${seatOf(S.guestView.ticket.id)} · Checked in</p><div class="nx-actions"><button class="btn btn--ink btn--sm">Move seat</button></div></div>
  <div class="nx-card"><h2 class="nx-h3">How it was placed</h2><ul class="nx-todo">
   <li class="ok"><i>✓</i><div><b>${sm.metrics.anchors} of ${sm.metrics.eligible}</b><small>have a shared interest nearby</small></div><span></span></li>
   <li class="ok"><i>✓</i><div><b>${sm.waiting} waiting</b><small>everyone with a pass has a seat</small></div><span></span></li>
   <li class="ok"><i>✓</i><div><b>Blocks respected</b><small>checked again before publishing</small></div><span></span></li>
  </ul><p class="ui-fine">Layout ${sm.rows} rows × ${sm.perRow} seats. New passes get a safe open seat when one exists.</p></div>
 </div>
</div>`)},

door(){const last=S.guests.filter(g=>g.checkedIn).slice(-3).reverse();const next=S.guests.find(g=>!g.checkedIn);
return shell('door',`<div class="nx-door">${head('Doors · Check-in','Door.',`<b class="nx-num" style="font:400 2.4rem/1 var(--display)">${F.checked}<span class="nx-muted" style="font-size:1.2rem">/${F.total}</span></b>`)}
<button class="nx-scan" aria-label="Scan a pass with the camera"><svg aria-hidden="true"><use href="#i-scan"/></svg><span class="nx-label" style="color:var(--yellow)">Tap to scan a pass</span></button>
<label class="nx-label" for="code">Or type the pass code</label>
<div class="nx-codefield" style="margin-top:8px"><input id="code" value="${next.code}" aria-describedby="hint"><button type="button">Find</button></div>
<div class="nx-confirm" role="region" aria-label="Confirm guest">
 <header><span class="nx-label">Is this them?</span><span class="ui-tag">Paid</span></header>
 <div class="who">${av(next.name,2)}<div><b>${next.name}</b><p class="nx-muted" style="margin:4px 0 0">Ask for their name before admitting.</p></div></div>
 <div class="nx-facts"><div><span class="nx-label nx-muted">Pass</span><strong class="nx-num">${next.code}</strong></div><div><span class="nx-label nx-muted">Seat</span><strong>${seatOf(next.id)}</strong></div><div><span class="nx-label nx-muted">Ref</span><strong>${next.reference.replace('MOMO-','')}</strong></div></div>
 <div class="nx-actions"><button class="btn btn--ghost">Not them</button><button class="btn">Admit</button></div>
</div>
<h2 class="nx-h3" style="margin:6px 0 4px">Just admitted</h2><ul class="nx-feed">${last.map(g=>`<li><span>${g.name}</span><time>${seatOf(g.id)}</time></li>`).join('')}</ul></div>`)},

newpass(){return shell('newpass',`${head('Before · Bookings','New pass.','<button class="btn btn--ghost">Guest list · '+S.guests.length+'</button>')}
<div class="nx-grid nx-g-2" style="grid-template-columns:minmax(0,640px) 1fr">
 <div class="nx-card">
  <div class="ui-fields" style="grid-template-columns:1fr 1fr">
   <label class="ui-field">Guest name<input value="Kwame Asare"></label>
   <label class="ui-field">WhatsApp number<input value="024 401 0016" inputmode="tel"></label>
  </div>
  <p class="nx-label" style="margin:22px 0 8px">Amount (GH₵)</p>
  <div class="nx-seg" style="display:inline-flex"><button aria-pressed="false">Free</button><button aria-pressed="true">70</button><button aria-pressed="false">100</button><button aria-pressed="false">Other</button></div>
  <div class="ui-fields" style="grid-template-columns:1fr;margin-top:18px"><label class="ui-field">MoMo or payment reference<input value="MOMO-241016"></label></div>
  <label class="ui-check" style="margin-top:16px"><input type="checkbox" checked> I checked this payment in the MoMo or bank record.</label>
  <div class="nx-actions"><button class="btn">Issue pass</button></div>
 </div>
 <div class="nx-card nx-card--blue"><p class="nx-label">After you issue</p><h2 class="nx-h3" style="margin-top:8px">One tap to send.</h2>
  <ol class="nx-tl" style="margin-top:16px"><li><b>1</b><span>Send on WhatsApp. The message has their private link.</span></li><li><b>2</b><span>They open it and tune their night.</span></li><li><b>3</b><span>OAGO seats them when you refresh seating.</span></li></ol>
  <p class="ui-fine">Never share the link in a group chat. It opens their pass.</p></div>
</div>`)},
};
app.innerHTML=(screens[screen]||screens.command)();
