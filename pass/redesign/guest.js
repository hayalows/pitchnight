// Guest Pass redesign prototype. Screens via ?s=entry|before|tune|swap|tonight|room|people
const S=window.SNAP,G=S.guestView,q=new URLSearchParams(location.search),screen=q.get('s')||'tonight';
const app=document.getElementById('app'),tabs=document.getElementById('tabs');
const first=a=>(a||'').split('/').pop().replace(')','').trim();
const logo='<svg class="nx-logo" viewBox="0 0 202.2 185.4" role="img" aria-label="OffScript"><use href="#os-logo"/></svg>';
const topbar=(live=true)=>`<header class="nx-top">${logo}<div class="nx-evt"><b>Pitch Night 002</b>${live?'<span class="nx-live">Live tonight</span>':'<span class="nx-label nx-muted">Sat 13 Feb</span>'}</div></header>`;
const line=n=>{const stops=['Pass','Tune','Door','Seat','Groups'];return `<ol class="nx-line" aria-label="Your night, step ${n+1} of 5">${stops.map((s,i)=>`<li class="nx-stop ${i<n?'done':i===n?'now':''}"><i>${i<n?'✓':i+1}</i>${s}</li>`).join('')}</ol>`};
const tabbar=cur=>{const t=[['tonight','Tonight','i-ticket'],['room','Room','i-room'],['people','People','i-people'],['passport','Passport','i-book']];tabs.innerHTML=t.map(([k,l,i])=>`<a href="?s=${k}" ${k===cur?'aria-current="page"':''} class="${k==='room'&&cur!=='room'?'dot':''}"><svg aria-hidden="true"><use href="#${i}"/></svg>${l}</a>`).join('')};
const sticker=(n,style)=>`<img class="nx-sticker" src="/site/src/stickers/sticker-${String(n).padStart(2,'0')}.svg" alt="" style="${style}">`;
const seatMap=(me)=>{let h='<div class="nx-seatmap" aria-hidden="true"><div class="nx-stage">Stage</div>';for(let r=1;r<=S.seating.rows;r++){h+=`<div class="row"><span>R${r}</span>`;for(let c=1;c<=S.seating.perRow;c++){const id=S.seating.slots[(r-1)*S.seating.perRow+c-1];h+=`<i class="${r===me.row&&c===me.seat?'me':id?'taken':''}"></i>`}h+='</div>'}return h+'</div>'};
const programme=[['18:00','Doors open',''],['19:00','Pitches',''],['20:15','Groups',''],['21:30','Close','']];
const avatar=(name,i)=>`<span class="nx-av c${i%5}" aria-hidden="true">${name[0]}</span>`;

const screens={
entry(){tabs.remove();return `${topbar(false)}
<section class="nx-hello"><p class="ui-kicker">My pass</p><h1 class="nx-h1" style="margin-top:12px">Your night,<br><span class="blue">one tap.</span></h1><p class="nx-serif">Good company awaits.</p></section>
<div class="nx-card nx-card--blue" style="margin-top:22px">
 <button class="btn" style="width:100%"><svg class="icon" aria-hidden="true"><use href="#i-lock"/></svg>Open with passkey</button>
 <p class="nx-muted" style="font-size:.92rem">Face, fingerprint or phone PIN. Works if you opened your pass on this phone before.</p>
 <div style="display:flex;align-items:center;gap:12px;margin:18px 0 14px"><span style="flex:1;border-top:2px solid var(--rule)"></span><span class="nx-label nx-muted">or</span><span style="flex:1;border-top:2px solid var(--rule)"></span></div>
 <label class="ui-field" for="code">Paste your pass link or code</label>
 <div class="nx-codefield" style="margin-top:8px;box-shadow:none"><input id="code" inputmode="text" autocomplete="one-time-code" placeholder="XXXX-XXXX-XXXX-XXXX" aria-describedby="code-help"><button type="button">Open</button></div>
 <p id="code-help" class="ui-fine">It is in the WhatsApp message from the OffScript team.</p>
</div>
<p class="nx-muted" style="font-size:.95rem;margin-top:26px">No pass yet? <a href="#">Ask the team on WhatsApp</a>.</p>
${sticker(1,'width:120px;right:4px;top:110px;transform:rotate(9deg)')}`},

before(){tabbar('tonight');return `${topbar(false)}
<section class="nx-hello"><p class="ui-kicker">You are on the list</p><h1 class="nx-h1" style="margin-top:12px">See you Saturday,<br><span class="blue">${first(G.connectionAlias)}.</span></h1></section>
${line(1)}
<div class="nx-card nx-card--ink" style="margin-top:20px">
 <p class="nx-label" style="color:var(--yellow)">Next step · 1 minute</p>
 <h2 class="nx-h2" style="margin-top:8px">Tune your night.</h2>
 <p>Five quick taps help us seat you near people you will enjoy. Skip any of them.</p>
 <div class="nx-actions"><a class="btn" href="?s=tune">Start<svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a><button class="nx-link" style="color:var(--paper)">Keep it private</button></div>
</div>
<div class="nx-ticket">
 <div class="nx-ticket-main"><div><p class="nx-label">Edition 002</p><h2 class="nx-h2">Pitch Night</h2>
 <dl><dt>Guest</dt><dt>Seat</dt><dd>Ama Owusu</dd><dd>At the door</dd></dl></div>
 <button class="nx-qr" aria-label="Show my pass full screen for the door"><img src="/pass/redesign/qr.svg" alt=""></button></div>
 <div class="nx-perf"></div>
 <div class="nx-stub"><span class="code nx-num">${G.ticket.code}</span><span class="nx-label">Tap QR at the door</span></div>
</div>
<div class="nx-section"><span class="ui-kicker">The night</span><button class="nx-link">Add to calendar</button></div>
<div class="nx-card">
 <ol class="nx-tl">${programme.map(([t,l])=>`<li><b class="nx-num">${t}</b><span>${l}</span></li>`).join('')}</ol>
 <div class="nx-meta"><div><span class="nx-label nx-muted">Date</span><strong>Sat 13 Feb 2027</strong></div><div><span class="nx-label nx-muted">Where</span><strong>Kumasi Creative Hub, Adum</strong></div></div>
 <div class="nx-actions"><a class="btn btn--ghost btn--sm" href="#">Directions</a></div>
</div>`},

tune(){tabs.remove();const tags='music finance technology design business photography travel movies books sports fashion food'.split(' ');const on=new Set(G.profile.interests.concat(['technology']));
return `${topbar(false)}
<div class="nx-progress" aria-label="Step 2 of 5"><span class="on"></span><span class="now"></span><span></span><span></span><span></span></div>
<p class="nx-label nx-muted">2 of 5 · Interests</p>
<h1 class="nx-q">What are you into?</h1>
<p class="nx-muted">Pick a few. We use them to seat you near people who share one.</p>
<ul class="nx-chips">${tags.map(t=>`<li><button class="nx-chip" aria-pressed="${on.has(t)}">${t[0].toUpperCase()+t.slice(1)}</button></li>`).join('')}</ul>
<p class="nx-privacy"><svg aria-hidden="true"><use href="#i-lock"/></svg><span>Only the planner sees your picks. The team sees totals, never names. Change or clear them any time.</span></p>
<div class="nx-stepbar"><a class="btn btn--ghost" href="?s=before">Back</a><a class="btn" href="?s=swap">Next</a></div>`},

swap(){tabs.remove();const topics=['graphic design','web development','digital marketing','accounting','public speaking','photography','video editing','data analysis','entrepreneurship','music production'];const cap=t=>t[0].toUpperCase()+t.slice(1);
return `${topbar(false)}
<div class="nx-progress" aria-label="Step 4 of 5"><span class="on"></span><span class="on"></span><span class="on"></span><span class="now"></span><span></span></div>
<p class="nx-label nx-muted">4 of 5 · Skill swap · optional</p>
<h1 class="nx-q">Trade a skill.</h1>
<p class="nx-muted">Pick one of each. We try to put you at a table with someone who matches.</p>
<div class="nx-swap">
 <div><h3>I could use help with</h3><ul class="nx-chips" style="margin-top:8px">${topics.map(t=>`<li><button class="nx-chip nx-chip--y" aria-pressed="${t===G.profile.helpNeed}">${cap(t)}</button></li>`).join('')}</ul></div>
 <div style="margin-top:6px"><h3>I can help with</h3><ul class="nx-chips" style="margin-top:8px">${topics.map(t=>`<li><button class="nx-chip nx-chip--b" aria-pressed="${t===G.profile.helpOffer}">${cap(t)}</button></li>`).join('')}</ul></div>
</div>
<p class="nx-privacy"><svg aria-hidden="true"><use href="#i-lock"/></svg><span>Used only to plan groups tonight. Helping is a chat, not a promise of work.</span></p>
<div class="nx-stepbar"><a class="btn btn--ghost" href="?s=tune">Back</a><a class="btn" href="?s=tonight">Next</a></div>`},

tonight(){tabbar('tonight');const me=G.seat;const mm=String(7).padStart(2,'0');
return `${topbar()}
<div class="nx-air" role="status"><div><p class="nx-label">Round ${G.round} of ${G.roundTotal} · on now</p></div><b class="nx-num">${mm}:42</b></div>
<section class="nx-hello"><h1 class="nx-h1" style="font-size:2.6rem">You're in,<br><span class="blue">${first(G.connectionAlias)}.</span></h1></section>
${line(4)}
<div class="nx-card nx-card--red" style="margin-top:18px">
 <div class="nx-row" style="align-items:flex-start"><div><p class="nx-label">Your group now</p><h2 class="nx-h2" style="margin-top:8px">Find table ${G.groupNumber}.</h2><p class="nx-muted" style="margin-top:6px">Say hi first. You have about 8 minutes.</p></div><div class="nx-table"><div><small>Table</small><br><b>${G.groupNumber}</b></div></div></div>
 <div class="nx-group">${G.group.map((p,i)=>{const me=p.alias.startsWith('You');return `<div class="nx-person ${me?'me':''}">${avatar(first(p.alias),i+1)}<div><b>${me?'You':first(p.alias)}</b><small>${me?'Guest 1':p.alias.split('/')[0].trim()}</small></div></div>`}).join('')}</div>
 <p class="ui-fine" style="margin-top:12px">Round 2 moves you to a new table. This page updates by itself.</p>
</div>
<div class="nx-card nx-card--yellow">
 <div class="nx-row"><p class="nx-label">Live question · closes 21:14</p><a class="nx-link" href="?s=room">Room</a></div>
 <h2 class="nx-h3" style="margin-top:8px">${S.poll.question}</h2>
 <div class="nx-poll">${S.poll.options.map((o,i)=>`<button class="nx-opt" aria-pressed="false">${o}<span>Vote</span></button>`).join('')}</div>
</div>
<div class="nx-card nx-card--blue">
 <div class="nx-row"><div><p class="nx-label">Your seat</p><h2 class="nx-h2" style="margin-top:6px">Row ${me.row} · Seat ${me.seat}</h2></div><span class="ui-tag ui-tag--ink">Checked in ✓</span></div>
 ${seatMap(me)}
 <div class="nx-actions"><button class="btn btn--ghost btn--sm">Show my pass</button></div>
</div>`},

room(){tabbar('room');return `${topbar()}
<section class="nx-hello"><p class="ui-kicker">In the room</p><h1 class="nx-h1" style="margin-top:12px;font-size:2.8rem">What's live.</h1></section>
<div class="nx-card nx-card--yellow" style="margin-top:18px">
 <div class="nx-row"><p class="nx-label">Question 1 · closes in 9 min</p><span class="ui-tag">Anonymous</span></div>
 <h2 class="nx-h3" style="margin-top:10px">${S.poll.question}</h2>
 <div class="nx-poll">${S.poll.options.map((o,i)=>`<button class="nx-opt" aria-pressed="${i===1}">${o}<span>${i===1?'Your vote':'Vote'}</span></button>`).join('')}</div>
 <p class="ui-fine" style="color:var(--ink)">Change your vote until it closes.</p>
</div>
<div class="nx-card">
 <div class="nx-row"><div><p class="nx-label">Conversation groups · 3 min</p><h2 class="nx-h3" style="margin-top:8px">Not started yet.</h2></div><span class="ui-tag">Opt-in</span></div>
 <p class="nx-muted">The host may run short bonus chats. You said yes, so you may be invited. Turn this off in People.</p>
</div>
<div class="nx-card nx-card--ink">
 <p class="nx-label" style="color:var(--yellow)">Phones down</p>
 <h2 class="nx-h3" style="margin-top:8px;color:var(--paper)">Not called yet.</h2>
 <p>When the host calls it, this screen goes dark with a timer. Put the phone face down and talk.</p>
</div>
${sticker(3,'width:104px;right:6px;bottom:170px;transform:rotate(8deg)')}`},

people(){tabbar('people');const recs=G.recommendations.slice(0,5);
return `${topbar()}
<section class="nx-hello"><p class="ui-kicker">People</p><h1 class="nx-h1" style="margin-top:12px;font-size:2.8rem">Who to meet.</h1></section>
<div class="nx-card nx-card--blue" style="margin-top:18px;padding:14px 16px">
 <p class="nx-label">How you appear</p>
 <div class="nx-row" style="margin-top:8px"><div class="nx-person me" style="flex:1">${avatar('Ama',0)}<div><b>Guest 1 · Ama</b><small>No surname, no number</small></div></div><a class="nx-link" href="?s=tune">Edit</a></div>
</div>
<div class="nx-section"><span class="ui-kicker">Suggested tonight</span><span class="nx-label nx-muted">${recs.length}</span></div>
<p class="nx-muted" style="margin:0 0 4px;font-size:.95rem">Tap Say hi. You only connect if they tap it back.</p>
<div class="nx-people">${recs.map((r,i)=>`<div class="nx-meet">${avatar(first(r.alias),i+1)}<div><b>${first(r.alias)}</b> <span class="nx-muted" style="font-size:.82rem">${r.alias.split('/')[0].trim()}</span><div class="nx-why">${r.shared.length?r.shared.map(s=>`<span class="hot">Both: ${s.replace(' interests','')}</span>`).join(''):`<span>${r.reason.replace('Similar','Same').toLowerCase()}</span>`}${G.group.some(g=>g.id===r.id)?'<span>At your table</span>':''}</div></div><button class="btn btn--sm ${i===0?'':'btn--ghost'}">${i===0?'Sent ✓':'Say hi'}</button></div>`).join('')}</div>
<div class="nx-section"><span class="ui-kicker">Mutual</span></div>
<div class="nx-card" style="text-align:left"><p style="margin:0">No mutual hellos yet. When someone says hi back, you will both see each other here.</p><p class="ui-fine">You can withdraw or block anyone from their card.</p></div>
${sticker(7,'width:96px;right:2px;top:150px;transform:rotate(-8deg)')}`},
};
app.innerHTML=(screens[screen]||screens.tonight)();
