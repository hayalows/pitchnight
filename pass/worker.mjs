import {neonRoomDb} from '../connection/neon-adapter.mjs';
import {makePasskeyHandler} from './passkey.mjs';
import {makeStaffPasskeys} from './staff-passkey.mjs';
import {adaptivePreview} from './adaptive-preview.mjs';
import {interestPlan,suggest} from './intelligence-v095.mjs';
import {planOago10,HELP_TOPICS,seatOago10,suggestOago10,pulseOago9,playOago9,passportOago9,rankSeatMoves} from './oago-adapter.mjs';
import {optimizeSeats,seatNeighborPairs} from './seating-engine.mjs';
const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ', encoder=new TextEncoder();
const TAGS=new Set('music finance technology design business photography travel movies books sports fashion food'.split(' ')),GOALS=new Set(['meet','fun','professional','try','present']),PREFS=new Set(['present','observe','games','conversation']);
const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async x=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(x)));
let hmacSecret=null,hmacKey=null;
const sign=async(k,x)=>{if(hmacSecret!==k||!hmacKey){hmacSecret=k;hmacKey=crypto.subtle.importKey('raw',encoder.encode(k),{name:'HMAC',hash:'SHA-256'},false,['sign'])}const key=hmacKey;return hex(await crypto.subtle.sign('HMAC',await key,encoder.encode(x)))};
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0};
const code=()=>{let x=0n;for(const b of crypto.getRandomValues(new Uint8Array(5)))x=(x<<8n)|BigInt(b);let s='';for(let i=0;i<8;i++){s=alphabet[Number(x&31n)]+s;x>>=5n}return s.slice(0,4)+'-'+s.slice(4)};
const normalize=x=>typeof x==='string'?x.trim().toUpperCase().replace(/[ -]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1'):'';
const normalizePhone=x=>{let n=typeof x==='string'?x.trim().replace(/[\s().-]/g,''):'';if(/^0[0-9]{9}$/.test(n))n='+233'+n.slice(1);else if(/^233[0-9]{9}$/.test(n))n='+'+n;else if(/^00[1-9][0-9]{8,14}$/.test(n))n='+'+n.slice(2);return /^\+[1-9][0-9]{8,14}$/.test(n)?n:null};
const clean=(x,n=100)=>typeof x==='string'?x.trim().slice(0,n):'';
const pair=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const now=()=>Date.now();
class Fault extends Error{constructor(status,message){super(message);this.status=status}}
const need=(v,status,message)=>{if(!v)throw new Fault(status,message)};
const json=(obj,status=200,headers={})=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',...headers}});
const q=(db,s,...args)=>db.prepare(s).bind(...args);
// Recent operational audit is bounded; never prevent a valid state transition.
const audit=(s,role,action,detail)=>{s.audit??=[];if(s.audit.length>=10000)s.audit.splice(0,s.audit.length-9999);s.audit.push({at:now(),role,action,detail})};
const roleFor=(request,env)=>{const k=request.headers.get('Authorization')?.replace(/^Bearer /,'');if(!k)return null;for(const r of ['admin','issuer','scanner','host'])if(env['PASS_'+r.toUpperCase()+'_KEY']&&same(k,env['PASS_'+r.toUpperCase()+'_KEY']))return r;return null};
const permissionsFor=a=>a?.role==='custom'?(a.permissions||[]).filter(p=>['issuer','scanner','host'].includes(p)):a?.role?[a.role]:[];
const authorize=(role,...roles)=>{const p=Array.isArray(role)?role:[role];need(p.includes('admin')||roles.some(r=>p.includes(r)),403,'Staff access required')};
function roleSpec(b){const role=b.role;need(['admin','issuer','scanner','host','custom'].includes(role),400,'Choose a valid role');if(role!=='custom')return {role};const roleName=clean(b.roleName,48),permissions=Array.isArray(b.permissions)?[...new Set(b.permissions)]:[];need(roleName&&permissions.length&&permissions.every(p=>['issuer','scanner','host'].includes(p)),400,'Name the custom role and select at least one permitted responsibility');return {role,roleName,permissions}}
const sessionCookie=(slug,token,local,maxAge=2592000)=>'os_pass_'+slug.replace(/-/g,'_')+'='+token+'; Path=/api/pass/'+slug+'/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(local?'':'; Secure');
const cookieValue=(request,slug)=>request.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith('os_pass_'+slug.replace(/-/g,'_')+'='))?.split('=')[1];
const sessionGuest=async(s,request,slug)=>{const token=cookieValue(request,slug);need(token&&/^[a-f0-9]{48}$/.test(token),401,'Open your private pass link or ask the team for help');const h=await hash(token);const t=s.tickets.find(t=>!t.revoked&&t.sessionHash&&t.sessionExpires>now()&&same(t.sessionHash,h));need(t,401,'Open your private pass link or ask the team for help');return t};
const ticketByCode=(s,c)=>s.tickets.find(t=>normalize(t.code)===normalize(c));
const eventEnded=(s,at=now())=>!!s.completedAt||!s.pilotBaseline&&!!s.endsAt&&at>=s.endsAt;
const openingTime=s=>s.opensAt??(s.eventDate?Date.parse(s.eventDate+'T00:00:00Z'):null);
const eventPhase=(s,at=now())=>eventEnded(s,at)?'completed':s.rehearsalEnd?'rehearsal':s.pilotBaseline?'open':openingTime(s)!==null&&at<openingTime(s)?'upcoming':'open';
const roundActive=s=>!!(s.round&&!s.roundPaused&&s.roundEndsAt>now()&&eventPhase(s)==='open');
function applyEnd(s){if(!eventEnded(s))return;if(!s.completedAt)s.completedAt=s.endsAt;for(const p of allPolls(s))if(!p.closedAt||p.closedAt>s.completedAt)p.closedAt=Math.min(s.completedAt,p.closesAt||s.completedAt);s.polls=allPolls(s);s.roundPaused=!!s.round;s.roundEndsAt=null;s.rehearsalEnd=false}
// Night UI (V2.5): per-event feature switches, a structured lineup, a host announcement and the "now" item.
const FEATURE_KEYS=['groups','seating','questions','phones','bonus'],LABELS=['Round','Scene','Take','Table','Turn'],LINEUP_KINDS=['doors','talk','pitch','groups','break','food','music','games','close','other'];
const features=s=>{const f=s.features||{};return {...Object.fromEntries(FEATURE_KEYS.map(k=>[k,f[k]!==false])),label:LABELS.includes(f.label)?f.label:'Round',prompts:Array.isArray(f.prompts)?f.prompts:[]}};
function cleanFeatures(x){need(x&&typeof x==='object'&&!Array.isArray(x),400,'Invalid event features');const out={};for(const k of FEATURE_KEYS){need(x[k]===undefined||typeof x[k]==='boolean',400,'Invalid event features');out[k]=x[k]!==false}need(x.label===undefined||LABELS.includes(x.label),400,'Choose a valid name for rounds');out.label=x.label||'Round';const prompts=x.prompts===undefined?[]:x.prompts;need(Array.isArray(prompts)&&prompts.length<=12,400,'Up to 12 conversation prompts');out.prompts=prompts.map(v=>clean(v,140)).filter(Boolean);return out}
function cleanLineup(x){need(Array.isArray(x)&&x.length<=30,400,'Up to 30 lineup items');return x.map(i=>{need(i&&typeof i==='object',400,'Invalid lineup item');const at=String(i.at||'');need(/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(at),400,'Use 24-hour times like 18:30 in the lineup');const title=clean(i.title,80);need(title,400,'Give every lineup item a title');const kind=LINEUP_KINDS.includes(i.kind)?i.kind:'other';return {at,title,kind,note:clean(i.note,140)}}).sort((a,b)=>a.at.localeCompare(b.at))}
const lineupText=l=>l.map(i=>i.title+' '+i.at+'.').join(' ').slice(0,1000);
// Lineup times are Ghana time (UTC). Keep stored indices stable for the manual 'now' API.
function lineupState(s, timestamp, phase){
 const line=Array.isArray(s.lineup)?s.lineup:[], day=Date.parse(s.eventDate+'T00:00:00Z'), tomorrow=day+86400000;
 // For a single overnight night, times inside the after-midnight tail belong to tomorrow.
 // A same-day pre-doors item stays on the event date; no saved lineup fields are rewritten.
 const overnight=Number.isFinite(day)&&s.endsAt<tomorrow+86400000&&
  (s.endsAt>tomorrow||s.endsAt===tomorrow&&s.opensAt>day);
 const sorted=line.map((x,i)=>{
  const minute=Number(x.at?.slice(0,2))*60+Number(x.at?.slice(3,5)), first=day+minute*60000, second=first+86400000;
  const effective=overnight&&second<=s.endsAt&&(!s.opensAt||first<s.opensAt)?second:first;
  return {i,at:effective};
 }).sort((a,b)=>a.at-b.at||a.i-b.i);
 const order=sorted.map(x=>x.i), pinned=Number.isInteger(s.lineupNow)&&s.lineupNow>=0&&s.lineupNow<line.length;
 let currentIndex=-1,nextIndex=order[0]??-1;
 if(phase==='completed')nextIndex=-1;
 else if(pinned)currentIndex=s.lineupNow;
 else if(!s.pilotBaseline)for(const item of sorted){if(item.at<=timestamp)currentIndex=item.i;else break}
 if(currentIndex>=0)nextIndex=order[order.indexOf(currentIndex)+1]??-1;
 return {order,currentIndex,nextIndex};
}
const publicEvent=(s,timestamp=now(),phase=eventPhase(s))=>({title:s.title,edition:s.edition,venue:s.venue,programme:s.programme,features:features(s),lineup:Array.isArray(s.lineup)?s.lineup:[],lineupState:lineupState(s,timestamp,phase),nowIndex:Number.isInteger(s.lineupNow)?s.lineupNow:null,announcement:s.announcement&&s.announcement.at>now()-4*3600000?s.announcement:null,eventDate:s.eventDate||null,opensAt:s.opensAt||null,endsAt:s.endsAt||null,completedAt:s.completedAt||null,phase,rehearsalEnd:!!s.rehearsalEnd,pilot:!!s.pilotBaseline});
function eventSchedule(b){
 const date=b.eventDate??'',end=b.endsAt??'',open=b.opensAt??'';
 const midnight=Date.parse(date+'T00:00:00Z'),deadline=Date.parse(end+'Z');
 const dateValid=typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(midnight)&&new Date(midnight).toISOString().slice(0,10)===date;
 need(date===''||dateValid,400,'Choose a valid event date');
 const endValid=dateValid&&typeof end==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(end)&&Number.isFinite(deadline)&&new Date(deadline).toISOString().slice(0,16)===end&&deadline>=midnight;
 need(end===''||endValid,400,'Choose a valid end time on or after the event date');
 const opens=Date.parse(open+'Z'),closing=end?deadline:midnight+86400000;
 const openValid=dateValid&&typeof open==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(open)&&Number.isFinite(opens)&&new Date(opens).toISOString().slice(0,16)===open&&opens>=midnight&&opens<closing;
 need(open===''||openValid,400,'Choose a doors-open time on the event date, before the end');
 return {eventDate:date||null,opensAt:open?opens:null,endsAt:date?closing:null};
}
const stampEligible=(s,t)=>!!(!s.pilotBaseline&&s.eventDate&&s.endsAt&&s.completedAt&&now()>=s.endsAt&&t.checkedIn&&!t.revoked&&!s.rehearsalEnd&&t.checkedIn>=Date.parse(s.eventDate+'T00:00:00Z')&&t.checkedIn<=s.endsAt&&t.checkedIn<=s.completedAt);
const active=s=>s.tickets.filter(t=>!t.revoked);
const viewTicket=t=>({id:t.id,code:t.code,name:t.name,checkedIn:!!t.checkedIn,revoked:!!t.revoked,type:t.type});
const allPolls=s=>Array.isArray(s.polls)?s.polls:s.poll?[s.poll]:[];
const pollClosed=p=>!!p.closedAt||!!p.closesAt&&now()>=p.closesAt;
const questionView=(p,t)=>({id:p.id,question:p.question,options:p.options,...(!t||pollClosed(p)?{counts:p.options.map((_,i)=>Object.values(p.votes).filter(v=>v===i).length)}:{}),closesAt:p.closesAt||null,closed:pollClosed(p),...(t?{myVote:p.votes[t.id]??null}:{})});
const pollView=(s,t)=>s.poll?questionView(allPolls(s).find(p=>p.id===s.poll.id)||s.poll,t):null;
const pollsView=(s,t)=>allPolls(s).map(p=>questionView(p,t));
const profile=t=>({consent:t.consent,nickname:t.nickname,interests:t.interests,goal:t.goal,participation:t.participation,saved:!!t.profileSavedAt||!!t.consent,playConsent:t.consent===true&&t.playConsent===true,followUpConsent:t.consent===true&&t.followUpConsent===true,helpConsent:t.consent===true&&t.helpConsent===true,helpNeed:t.consent===true&&t.helpConsent===true?t.helpNeed||'':'',helpOffer:t.consent===true&&t.helpConsent===true?t.helpOffer||'':''});
const customTags=x=>Array.isArray(x)?[...new Set(x.map(v=>clean(v,32).normalize('NFKC').toLowerCase().replace(/\s+/g,' ')).filter(v=>v&&/^[\p{L}\p{N}][\p{L}\p{N} &+.'-]*$/u.test(v)))].slice(0,3):[];
// After-event report: aggregates only. No names, no individual preferences.
function eventReport(s){
 const guests=active(s),checked=guests.filter(t=>t.checkedIn),open=openingTime(s),pay=new Map(s.payments.map(p=>[p.reference,p]));
 const walkIns=open?guests.filter(t=>(pay.get(t.reference)?.verifiedAt||0)>=open).length:0;
 const times=checked.map(t=>t.checkedIn).sort((a,b)=>a-b),bucket=15*60000,arrivals=[];
 if(times.length){const start=Math.floor((open&&open<=times[0]?open:times[0])/bucket)*bucket;for(let at=Math.max(start,Math.floor(times.at(-1)/bucket)*bucket-191*bucket);at<=times.at(-1);at+=bucket)arrivals.push({at,count:times.filter(x=>x>=at&&x<at+bucket).length})}
 const played=(s.publishedHistory&&s.publishedHistory.length>=s.round?s.publishedHistory:s.plan?.schedule?.slice(0,s.round))||[];
 const met=new Map(checked.map(t=>[t.id,new Set()])),pairs=new Set();
 for(const r of played)for(const g of r)for(const a of g)for(const b of g)if(a!==b&&met.has(a)){met.get(a).add(b);pairs.add(a<b?a+'|'+b:b+'|'+a)}
 const counts=[...met.values()].map(x=>x.size),inRounds=counts.filter(Boolean);
 const hellos=s.signals.length,mutual=s.signals.filter(([a,b])=>a<b&&s.signals.some(([c,d])=>c===b&&d===a)).length;
 const acts=(s.audit||[]).filter(e=>e.action==='activity'&&e.detail==='conversation').length;
 const sv=seatView(s),f=financeView(s),i=summarize(s);
 return {event:publicEvent(s),booked:guests.length,checkedIn:checked.length,noShows:guests.length-checked.length,walkIns,revoked:s.tickets.filter(t=>t.revoked).length,paid:guests.filter(t=>t.type==='paid').length,complimentary:guests.filter(t=>t.type!=='paid').length,
  firstArrival:times[0]||null,lastArrival:times.at(-1)||null,arrivals,
  rounds:{played:played.length,label:features(s).label,uniqueMeetings:pairs.size,guestsInRounds:inRounds.length,avgNewPeople:inRounds.length?Math.round(inRounds.reduce((a,b)=>a+b,0)/inRounds.length*10)/10:0,minNewPeople:inRounds.length?Math.min(...inRounds):0,maxNewPeople:inRounds.length?Math.max(...inRounds):0},
  connections:{hellos,mutual},activities:acts,polls:pollsView(s),seating:sv?{assigned:sv.assigned,waiting:sv.waiting,capacity:sv.rows*sv.perRow,published:sv.published}:null,
  preferences:{shared:i.profiled,total:i.total,interests:i.interests,goals:i.goals,participation:i.participation},
  money:{receipts:f.receipts,refunds:f.refunds,expenses:f.expenses,balance:f.recordedBalance,currency:'GHS',unit:'pesewas'}};
}
function summarize(s){const guests=active(s),shared=guests.filter(t=>t.consent===true);const tally=values=>{const m=new Map();for(const v of values)if(v)m.set(v,(m.get(v)||0)+1);return [...m].filter(([,count])=>count>=5).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))};return {total:guests.length,profiled:shared.length,interests:pulseOago9(guests),goals:tally(shared.map(t=>t.goal)),participation:tally(shared.map(t=>t.participation))}}
const admission=async(env,slug,t)=>t.id+'.'+(await sign(env.PASS_SECRET,slug+'|admission|'+t.id+'|'+t.generation)).slice(0,40);
// A preference change during live rounds must not stop the round on now. Withdrawn data only removes
// unpublished future rounds; the host plans them again when ready.
function trimFuture(s){if(!s.plan||!s.round)return;s.publishedHistory=structuredClone(s.plan.schedule.slice(0,s.round));s.planRevision=(s.planRevision??s.plan.revision??0)+1;s.plan={...s.plan,schedule:s.plan.schedule.slice(0,s.round),revision:s.planRevision,trimmed:true}}
function invalidate(s){if(s.plan&&s.round)s.publishedHistory=structuredClone(s.plan.schedule.slice(0,s.round));s.plan=null;s.roundEndsAt=null;s.roundPaused=!!s.round;}
function removeSignals(s,id){s.signals=s.signals.filter(p=>!p.includes(id))}
function canConnect(s,a,b){return a&&b&&a.id!==b.id&&!a.revoked&&!b.revoked&&a.checkedIn&&b.checkedIn&&a.consent&&b.consent&&!s.blocks.some(p=>pair(...p)===pair(a.id,b.id))}
function assignedEncounters(s, guest){
 const seen=new Set();
 for(const round of s.publishedHistory??s.plan?.schedule.slice(0,s.round)??[]){
  const members=round.find(group=>group.includes(guest.id));
  for(const other of members||[])seen.add(pair(guest.id,other));
 }
 const seats=s.seating;
 if(seats?.published){
  const index=seats.slots.indexOf(guest.id);
  if(index>=0)for(const neighbor of [index-1,index+1]){
   if(Math.floor(neighbor/seats.perRow)===Math.floor(index/seats.perRow)&&seats.slots[neighbor])
    seen.add(pair(guest.id,seats.slots[neighbor]));
  }
 }
 return seen;
}
// A private validator skips repeated graph scoring and response transfers. Authenticate
// before considering it, and include time-driven state changes even without a DB write.
async function dashboardTag(s,t,slug,version,timestamp=now()){
 const phase=eventPhase(s);
 // Clock-driven stage changes invalidate the guest representation, not the event row.
 const {currentIndex,nextIndex}=lineupState(s,timestamp,phase);
 const timeState=[phase,currentIndex,nextIndex,!!(s.announcement&&s.announcement.at>now()-4*3600000),!!(s.activity?.endsAt>now()),!!(s.roundEndsAt>now()),allPolls(s).map(p=>Number(pollClosed(p))).join('')].join('|');
 return '"'+await hash('dashboard-v21|'+slug+'|'+t.id+'|'+version+'|'+timeState)+'"'
}
function nextGuestAction(s,t,seat,group,polls,activity){
 const phase=eventPhase(s), f=features(s);
 if(phase==='completed')return t.checkedIn?{title:'Thanks for coming.',body:'Your attendance history is available after the event.',pane:'history',label:'View Passport'}:{title:'This event has ended.',body:'Your pass is no longer valid for admission.',pane:null};
 if(phase==='rehearsal')return {title:'This is a rehearsal.',body:'The team is previewing the end of the event.',pane:null};
 if(activity)return {title:'Enjoy the conversation.',body:'No action on your phone is needed.',pane:null};
 if(phase==='upcoming'&&!profile(t).saved)return {title:f.seating?'Help us plan your seat.':'Set your preferences.',body:'Share a few interests if you would like. You can keep them private and still attend.',pane:'connect',label:'Save preferences'};
 if(!t.checkedIn)return {title:'Your pass is ready.',body:seat?'Show your pass at the door, then take your assigned seat.':f.seating?'Show your pass at the door. Your seat appears here when published.':'Show your pass at the door when you arrive.',pane:'ticket',label:'Show pass'};
 if(polls.some(p=>!p.closed&&p.myVote===null))return {title:'A live question is open.',body:'Share your answer if you would like to.',pane:'live',label:'View question'};
 if(group.length)return {title:'Your group is ready.',body:'Find your group and meet the people in it.',pane:'live',label:'View my group'};
 if(f.groups&&s.round&&!group.length&&!s.roundPaused&&roundActive(s))return {title:'Wait for the next group.',body:'You are checked in. Ask the host where to join while the current round finishes.',pane:null};
 if(f.groups&&s.round&&!roundActive(s)&&!s.roundPaused)return {title:'Round finished.',body:'Wait for the host to share the next activity.',pane:null};
 if(f.groups&&s.roundPaused)return {title:'Follow the host.',body:'Groups are being reviewed. Your next assignment will appear here.',pane:null};
 return {title:'You are checked in.',body:'Enjoy the event. Updates will appear here when the host shares them.',pane:null};
}
function socialAlias(t,index){return 'Guest '+(index+1)+(t.consent&&t.nickname?' / '+t.nickname:'')}
async function guestView(s,t,env,slug,timestamp=now()){
 const f=features(s),group=f.groups&&roundActive(s)&&s.plan?.mode==='checked-in'?s.plan.schedule[s.round-1]?.find(g=>g.includes(t.id))||[]:[];
 // Admission codes belong to the pass holder. Use a stable event alias for all social surfaces.
 const aliases=new Map(s.tickets.map((guest,i)=>[guest.id,socialAlias(guest,i)]));
 const outgoing=new Set(),incoming=new Set();
 for(const [from,to] of s.signals){
  if(from===t.id)outgoing.add(to);
  if(to===t.id)incoming.add(from);
 }
 const matches=s.tickets.filter(b=>outgoing.has(b.id)&&incoming.has(b.id)&&canConnect(s,t,b)).map(b=>({id:b.id,alias:aliases.get(b.id)}));
 const recommendations=suggestOago10(t,s.tickets,s.blocks,s.signals,assignedEncounters(s,t)).map(entry=>({id:entry.id,alias:aliases.get(entry.id),shared:[],reason:entry.requested?"You said hi. They only see a match if they choose to say hi back.":"Suggested for this event. Saying hi is optional.",requested:entry.requested===true}));
 const seat=f.seating?guestSeat(s,t):null,polls=t.checkedIn&&f.questions?pollsView(s,t):[],activity=(s.activity?.oagoGroups?f.bonus:f.phones)&&t.checkedIn&&!eventEnded(s)&&!s.rehearsalEnd&&s.activity?.endsAt>now()&&(!s.activity.oagoGroups||s.activity.oagoGroups.some(g=>g.includes(t.id)))?s.activity:null;
 return {event:publicEvent(s,timestamp),ticket:viewTicket(t),privateKeyReady:!!(t.privateKeyHash&&t.privateKeyExpires>now()),seat,profile:profile(t),connectionAlias:aliases.get(t.id),nextAction:nextGuestAction(s,t,seat,group,polls,activity),admission:await admission(env,slug,t),round:group.length?s.round:0,roundTotal:s.plan?.schedule.length||s.round,groupNumber:group.length?s.plan.schedule[s.round-1].findIndex(g=>g.includes(t.id))+1:0,roundEndsAt:group.length?s.roundEndsAt:null,paused:!!s.round&&(!s.plan||!!s.roundPaused||s.rehearsalEnd||eventEnded(s)),waitingForGroup:f.groups&&!!t.checkedIn&&roundActive(s)&&!group.length,roundFinished:f.groups&&!!s.round&&!roundActive(s)&&!s.roundPaused&&!eventEnded(s),group:group.map(id=>({id,alias:id===t.id?'You ('+aliases.get(id)+')':aliases.get(id)||'Guest'})),recommendations,matches,activity:activity?{kind:activity.kind,startedAt:activity.startedAt,endsAt:activity.endsAt,group:(activity.oagoGroups?.find(g=>g.includes(t.id))||[]).map(id=>({id,alias:aliases.get(id)||'Guest'}))}:null,poll:t.checkedIn&&f.questions?pollView(s,t):null,polls,serverTime:timestamp};
}

const seatLabel=(index,perRow)=>'R'+(Math.floor(index/perRow)+1)+'-'+String(index%perRow+1).padStart(2,'0');
function seatView(s){
 const x=s.seating;
 if(!x)return null;
 const valid=new Set(active(s).map(t=>t.id));
 const slots=x.slots.map(id=>valid.has(id)?id:null);
 const assigned=slots.filter(Boolean).length;
 return {rows:x.rows,perRow:x.perRow,slots,published:!!x.published,assigned,metrics:x.dirty?null:x.metrics,dirty:!!x.dirty,updated:x.updated,revision:x.revision??0,waiting:valid.size-assigned};
}
function guestSeat(s,t){const x=s.seating;if(!x?.published)return null;const i=x.slots.indexOf(t.id);return i<0?null:{label:seatLabel(i,x.perRow),row:Math.floor(i/x.perRow)+1,seat:i%x.perRow+1}}
function seatingPlan(s,b){
 const rows=b.rows,perRow=b.perRow;need(Number.isInteger(rows)&&rows>=1&&rows<=50&&Number.isInteger(perRow)&&perRow>=2&&perRow<=12&&rows*perRow<=200,400,'Choose up to 200 numbered seats, 2–12 per row');const people=active(s),n=people.length;need(n<=rows*perRow,409,'Not enough seats for valid passes');need(n>0,409,'Issue at least one pass first');let previous=s.seating;const locked=!!previous?.published;need(!locked||previous.perRow===perRow&&rows>=previous.rows,409,'Published seats stay where they are. You can add rows of the same width for extra guests.');if(locked&&rows>previous.rows)previous={...previous,rows,slots:[...previous.slots,...Array((rows-previous.rows)*perRow).fill(null)]};const seed=Number.isInteger(b.seed)&&b.seed>=0&&b.seed<=4294967295?b.seed:42;
 const x=seatOago10(people,s.blocks,rows,perRow,previous,seed,optimizeSeats);need(x.ok,409,x.error);return {rows,perRow,slots:x.slots,published:locked,dirty:false,seed,updated:now(),metrics:x.metrics}
}
const seatGrace=s=>Number.isInteger(s.seatGraceMinutes)?s.seatGraceMinutes:30;
const seatLateAt=s=>openingTime(s)==null?null:openingTime(s)+seatGrace(s)*60000;
const seatReassignable=s=>eventPhase(s)==='open'&&seatLateAt(s)!==null&&now()>=seatLateAt(s);
function seatAvailability(s){const x=seatView(s),total=active(s).length;return {capacity:x?x.rows*x.perRow:null,remaining:x?Math.max(0,x.rows*x.perRow-total):null,graceMinutes:seatGrace(s),lateAt:seatLateAt(s),canReassign:seatReassignable(s),assigned:x?.assigned??0}}
function safeSeatMoves(s,t){
 const x=s.seating;need(x,409,'Generate seating first');const people=active(s),valid=new Set(people.map(g=>g.id)),slots=x.slots.map(id=>valid.has(id)?id:null),from=slots.indexOf(t.id),by=new Map(people.map(g=>[g.id,g])),blocked=new Set(s.blocks.map(p=>pair(...p)));
 const safe=(id,i,a)=>a.slice(i-i%x.perRow,i-i%x.perRow+x.perRow).every(v=>!v||v===id||!blocked.has(pair(v,id)));
 const moves=[],unavailable=[];
 for(let i=0;i<slots.length;i++){if(i===from){unavailable.push({index:i,reason:'This is their current seat.'});continue}const occupant=slots[i],other=by.get(occupant),a=slots.slice();if(from>=0)a[from]=null;a[i]=t.id;if(other?.checkedIn){unavailable.push({index:i,reason:'A checked-in guest already has this seat.'});continue}if(!safe(t.id,i,a)){unavailable.push({index:i,reason:'This row conflicts with a seating restriction.'});continue}
  if(!other){moves.push({index:i,swap:false});continue}
  // Never displace an arrived guest, or leave an absent guest without another safe chair.
  if(!t.checkedIn||!x.published||!seatReassignable(s)){unavailable.push({index:i,reason:'This seat is reserved. Exchanges require an arrived guest and an open grace period.'});continue}
  const destinations=from>=0?[from]:a.map((v,j)=>v===null?j:-1).filter(j=>j>=0);
  let found=false;for(const j of destinations){if(j===i||a[j])continue;a[j]=other.id;if(safe(other.id,j,a)&&safe(t.id,i,a)){moves.push({index:i,swap:true,replacement:j});a[j]=null;found=true;break}a[j]=null}if(!found)unavailable.push({index:i,reason:'The reserved guest has no safe replacement seat.'});
 }
 return {slots,moves:rankSeatMoves(t,people,s.blocks,slots,x.perRow,moves),unavailable};
}
function seatOptions(s,b){const t=ticketByCode(s,b.code);need(t&&!t.revoked,404,'Active pass not found');const x=s.seating,{moves,unavailable}=safeSeatMoves(s,t);return {revision:x.revision??0,unavailable:unavailable.map(m=>({row:Math.floor(m.index/x.perRow)+1,seat:m.index%x.perRow+1,reason:m.reason})),options:moves.map(m=>({row:Math.floor(m.index/x.perRow)+1,seat:m.index%x.perRow+1,label:seatLabel(m.index,x.perRow),swap:m.swap,replacement:m.swap?seatLabel(m.replacement,x.perRow):null,advice:m.advice||'unknown',reason:m.advice==='match'?'Shared interests with a nearby guest':m.advice==='different'?'No shared interests recorded with the nearby guests. A different seat may offer a better match.':'Not enough shared preference data nearby; this seat is safe.'}))}}
function moveSeat(s,b){
 const x=s.seating;need(x,409,'Generate seating first');const t=ticketByCode(s,b.code);need(t&&!t.revoked,404,'Active pass not found');
 need(Number.isInteger(b.row)&&Number.isInteger(b.seat)&&b.row>=1&&b.row<=x.rows&&b.seat>=1&&b.seat<=x.perRow,400,'Choose a valid row and seat');
 if(b.expectedRevision!==undefined||b.swap===true)need(Number.isSafeInteger(b.expectedRevision)&&b.expectedRevision===(x.revision??0),409,'Seating changed. Select the guest again.');
 const index=(b.row-1)*x.perRow+b.seat-1,{slots,moves,unavailable}=safeSeatMoves(s,t),m=moves.find(v=>v.index===index);if(slots[index]===t.id)return seatView(s);
 need(m,409,unavailable.find(v=>v.index===index)?.reason||'Seat unavailable.');if(b.expectedRevision!==undefined&&m.advice==='different')need(b.acceptAdvice===true,409,'OAGO: no shared interests recorded nearby. Choose another seat or confirm this safe move.');need(!m.swap||b.swap===true&&b.confirmed===true,409,'Confirm the reserved seat exchange');
 const from=slots.indexOf(t.id),other=slots[index];if(from>=0)slots[from]=null;slots[index]=t.id;if(m.swap)slots[m.replacement]=other;
 x.slots=slots;x.updated=now();x.metrics=null;return seatView(s);
}


function direct(s,role){
 const p=Array.isArray(role)?role:[role],can=x=>p.includes('admin')||p.includes(x),guests=active(s),checked=guests.filter(t=>t.checkedIn),n=checked.length,total=guests.length,phase=eventPhase(s),open=allPolls(s).filter(q=>!pollClosed(q)).length,activity=phase==='open'&&!!(s.activity?.endsAt>now()),roundRunning=phase==='open'&&roundActive(s),future=s.plan?.schedule?.length||0;
 const current=new Set((s.plan?.schedule?.[s.round-1]||[]).flat()),next=new Set((s.plan?.schedule?.[s.round]||[]).flat()),late=s.round?checked.filter(t=>!current.has(t.id)&&!next.has(t.id)).length:0;
 const sv=seatView(s),seatPending=sv?.waiting??total;const facts={seatPending,seatingStatus:sv?.published?'published':sv?.dirty?'refresh':sv?'draft':'unset',preferencesSaved:guests.filter(t=>t.profileSavedAt||t.consent).length,total,checked:n,waiting:total-n,attendance:total?Math.round(n/total*100):null,openPolls:open,round:s.round,rounds:future,late,roundRunning,activity,phase,asOf:now()};
 const make=(code,title,body,pane,label,tool)=>({code,title,body,pane,label,tool:tool||null});
 let action;
 if(phase==='completed')action=make('complete','Event completed.','Live actions are closed. Review attendance and recorded finances.','overview','Review overview');
 else if(phase==='rehearsal')action=make('rehearsal','End preview is active.','No verified stamps are awarded in this rehearsal. An administrator can resume the test from Edit event.','overview','Review overview');
 else if(can('host')&&activity)action=make('activity','Let the conversation continue.','Phones Down is active. Allow guests to talk; the host can end it from the live room.','live','View activity','tool-phones');
 else if(can('host')&&roundRunning)action=make('running','Round '+s.round+' is in progress.',late?late+' checked-in guests are not in the current or next group plan. Replan after the round if needed.':'Give guests time to talk. Wait for the round to finish before moving them.','live','View round','tool-groups');
 else if(can('host')&&open)action=make('poll','Voting is open.',open+' live question'+(open===1?' is':'s are')+' still accepting answers. Review results when voting closes.','live','View questions','tool-questions');
 else if(can('host')&&s.round&&(late||s.roundPaused&&!s.plan)&&n>=2)action=make('repair','Review remaining groups.',late?late+' checked-in guests are missing from the current and next group plan. Review a repaired schedule.':'The existing plan was paused or invalidated. Review a safe replacement.','live','Review groups','tool-groups');
 else if(can('host')&&s.round&&s.plan?.mode==='checked-in'&&s.round<future)action=make('next','Prepare round '+(s.round+1)+'.','The next planned round is ready for host review. Publish only when the room is ready.','live','Review next round','tool-groups');
 else if(can('host')&&!s.round&&s.plan?.mode==='checked-in'&&n>=2)action=make('publish','Your group draft is ready.','Review the checked-in group plan before publishing round one.','live','Review draft','tool-groups');
 else if(can('host')&&sv&&!sv.published&&!sv.dirty&&!seatPending&&!s.round)action=make('seat-publish','Your seating draft is ready.','Review the rows, then publish so each guest can see their own seat.','live','Review and publish','tool-seats');
 else if(can('host')&&sv?.published&&seatPending)action=make('seat-waiting','Guests need a seat.',seatPending+' valid passes are waiting. Check the available seats and safety restrictions before directing guests.','live','Review waiting guests','tool-seats');
 else if(can('host')&&!s.round&&total&&(seatPending||sv?.dirty)&&(phase==='upcoming'||sv?.dirty))action=make('seating','Prepare assigned seating.','Review the physical seating layout and publish seats before guests arrive.','live','Review seating','tool-seats');
 else if(phase==='upcoming'&&total)action=make('prepare-date','Prepare for event day.','Bookings and seating can be reviewed now. Admission opens at the scheduled time.',can('issuer')?'records':can('host')?'live':'door',can('issuer')?'Review bookings':can('host')?'Review seating':'View admission schedule',can('host')&&!can('issuer')?'tool-seats':null);
 else if(can('host')&&n>=2&&!s.round)action=make('plan','Prepare the first groups.',n+' guests have checked in. Generate a checked-in plan and review it before starting.','live','Prepare groups','tool-groups');
 else if(can('issuer')&&!total)action=make('issue','Issue a pass.','Start with a fictional guest and a verified test booking.','issue','Issue a pass');
 else if(can('scanner')&&total>n)action=make('door','Check guests in.',(total-n)+' valid passes are not checked in. Verify the guest before admission.','door','Open check-in');
 else if(can('host')&&n>=2)action=make('wrap','Review the room.','The planned rounds may be finished. Use an in-person activity or a question if useful.','live','Open live room','tool-phones');
 else if(can('issuer'))action=make('issue','Manage bookings.','Issue a pass for a verified booking when needed.','issue','Issue a pass');
 else if(can('scanner'))action=make('door','Admission is up to date.','Keep check-in ready for additional guests.','door','Open check-in');
 else action=make('wait','Waiting for guests.','At least two checked-in guests are needed to generate groups.','live','View live room','tool-groups');
 return {action,facts}
}
function financeView(s){const entries=s.financeEntries||[],reversed=new Set(entries.filter(e=>e.kind==='reverse').map(e=>e.target)),activeEntries=entries.filter(e=>e.kind!=='reverse'&&!reversed.has(e.reference)),receipts=s.payments.reduce((a,p)=>a+p.amount,0),refunds=activeEntries.filter(e=>e.kind==='refund').reduce((a,e)=>a+e.amount,0),expenses=activeEntries.filter(e=>e.kind==='expense').reduce((a,e)=>a+e.amount,0);return {receipts,refunds,expenses,netReceipts:receipts-refunds,recordedBalance:receipts-refunds-expenses,entries:entries.map(e=>({...e,reversed:reversed.has(e.reference)})),payments:s.payments.map(p=>({reference:p.reference,amount:p.amount,verifiedAt:p.verifiedAt,quantity:p.quantity})),currency:'GHS'}}
function recordFinance(s,b,actor){const reference=clean(b.reference,100).toUpperCase(),note=clean(b.note,160),target=clean(b.target,100).toUpperCase(),kind=b.kind;need(['expense','refund','reverse'].includes(kind)&&reference&&note&&b.verified===true,400,'Verified movement reference and description required');const entries=s.financeEntries||=[];need(entries.length<1000,409,'Ledger capacity reached');need(!entries.some(e=>e.reference===reference)&&!s.payments.some(p=>p.reference===reference),409,'Reference already recorded');let amount=b.amount;if(kind==='reverse'){const old=entries.find(e=>e.reference===target&&e.kind!=='reverse');need(old&&!entries.some(e=>e.kind==='reverse'&&e.target===target),409,'Find an active movement to correct');amount=old.amount}else{need(Number.isSafeInteger(amount)&&amount>0&&amount<=100000000,400,'Enter a positive amount in pesewas');if(kind==='refund'){const p=s.payments.find(p=>p.reference===target);need(p,404,'Original payment not found');const used=financeView(s).entries.filter(e=>e.kind==='refund'&&e.target===target&&!e.reversed).reduce((a,e)=>a+e.amount,0);need(used+amount<=p.amount,409,'Refund exceeds original recorded payment')}}entries.push({reference,kind,target:kind==='expense'?null:target,note,amount,actor,at:now()});return financeView(s)}
const hostView=s=>({event:publicEvent(s),groupDefaults:s.groupDefaults||null,activity:s.activity?.endsAt>now()&&!eventEnded(s)&&!s.rehearsalEnd?s.activity:null,booked:active(s).length,checkedIn:active(s).filter(t=>t.checkedIn).length,profiled:active(s).filter(t=>t.consent).length,plan:s.plan,round:s.round,roundEndsAt:s.roundEndsAt||null,paused:!!s.round&&(!s.plan||!!s.roundPaused),pendingLate:s.plan?.mode==='checked-in'&&s.round?active(s).filter(t=>t.checkedIn&&!(s.plan.schedule[s.roundPaused?s.round:s.round-1]||[]).flat().includes(t.id)).length:0,poll:pollView(s),polls:pollsView(s),serverTime:now(),guests:s.tickets.map((t,i)=>({id:t.id,alias:socialAlias(t,i),code:t.code,checkedIn:!!t.checkedIn,revoked:!!t.revoked})).filter(t=>!t.revoked).map(({revoked,...t})=>t)});
// Atomic vote update on the current row. Version advances so other
// compare-and-swap mutations cannot overwrite votes.
async function saveVote(db,env,slug,s,t,p,option){
 const ti=s.tickets.findIndex(x=>x.id===t.id),pi=allPolls(s).findIndex(x=>x.id===p.id);
 need(ti>=0&&pi>=0&&/^[a-f0-9]{16}$/.test(t.id)&&/^[a-f0-9]{16}$/.test(p.id),409,'Voting is unavailable');
 const local=env.PASS_LOCAL==='1',array=Array.isArray(s.polls),pp=array?['polls',pi]:['poll'],tp=['tickets',ti];
 const path=a=>local?"'"+'$'+a.map(x=>typeof x==='number'?'['+x+']':'."'+x+'"').join('')+"'":"'{" + a.join(',') + "}'";
 const val=a=>local?'json_extract(state,'+path(a)+')':'(state::jsonb #>> '+path(a)+')';
 const num=a=>local?'CAST('+val(a)+' AS INTEGER)':'CAST('+val(a)+' AS bigint)';
 const type=a=>local?'json_type(state,'+path(a)+')':'jsonb_typeof(state::jsonb #> '+path(a)+')';
 const falsey=a=>local?'COALESCE('+val(a)+',0)=0':"COALESCE("+val(a)+",'false')='false'";
 const patch=(expr,a)=>local?'json_set('+expr+','+path(a)+',CAST(? AS INTEGER))':'jsonb_set('+expr+','+path(a)+',to_jsonb(CAST(? AS integer)),true)';
 const base=local?'state':'state::jsonb',main=patch(base,[...pp,'votes',t.id]),mirror=patch(main,['poll','votes',t.id]);
 const expr=array?'CASE WHEN '+val(['poll','id'])+'=? THEN '+mirror+' ELSE '+main+' END':main;
 const args=array?[p.id,option,option,option]:[option],timestamp=now();
 // The current tuple must still authorize the guest and accept the vote.
 const later=local?'?':'GREATEST(CAST(? AS bigint),floor(extract(epoch FROM clock_timestamp())*1000)::bigint)';
 const checks=['slug=?',val([...tp,'id'])+'=?',val([...tp,'sessionHash'])+'=?',
  num([...tp,'sessionExpires'])+'>'+later,num([...tp,'checkedIn'])+'>0',falsey([...tp,'revoked']),
  val([...pp,'id'])+'=?','COALESCE('+num([...pp,'closedAt'])+',0)=0',
  '(COALESCE('+num([...pp,'closesAt'])+',0)=0 OR '+num([...pp,'closesAt'])+'>'+later+')',
  'COALESCE('+num(['completedAt'])+',0)=0',
  '(COALESCE('+num(['endsAt'])+',0)=0 OR '+num(['endsAt'])+'>'+later+')',falsey(['rehearsalEnd']),
  'COALESCE('+val(['eventDate'])+",'')=?",'COALESCE('+num(['opensAt'])+',0)=CAST(? AS '+(local?'INTEGER':'bigint')+')',
  array?type(['polls'])+"='array'":"COALESCE("+type(['polls'])+",'null')<>'array'"];
 const sql='UPDATE pass_events SET state='+ (local?expr:'('+expr+')::text')+',version=version+1 WHERE '+checks.join(' AND ');
 const r=await q(db,sql,...args,slug,t.id,t.sessionHash,timestamp,p.id,timestamp,timestamp,s.eventDate||'',s.opensAt||0).run();
 return r.meta.changes===1
}
// One-time claim: atomically consume only this pass's token, establish
// its session, and append the audit entry on the current stored state.
async function saveClaim(db,env,slug,s,t,sessionHash,at){
 const i=s.tickets.findIndex(x=>x.id===t.id),local=env.PASS_LOCAL==='1';
 need(i>=0&&/^[a-f0-9]{16}$/.test(t.id),401,'Invalid private pass');
 const path=a=>local?"'"+'$'+a.map(x=>typeof x==='number'?'['+x+']':'."'+x+'"').join('')+"'":"'{" + a.join(',') + "}'";
 const tp=['tickets',i],val=a=>local?'json_extract(state,'+path(a)+')':'(state::jsonb #>> '+path(a)+')';
 const num=a=>local?'CAST('+val(a)+' AS INTEGER)':'CAST('+val(a)+' AS bigint)';
 const falsey=a=>local?'COALESCE('+val(a)+',0)=0':"COALESCE("+val(a)+",'false')='false'";
 const patch={sessionHash,sessionExpires:at+30*86400000,claimedAt:at,claimHash:null,claimExpires:0};
 const entry={at,role:'guest',action:'claim',detail:t.id};
 const expr=local?
  "json_set(CASE WHEN json_array_length(state,'$.audit')>=10000 THEN json_remove(state,'$.audit[0]') ELSE state END,"+path([...tp,'sessionHash'])+',?,'+path([...tp,'sessionExpires'])+',CAST(? AS INTEGER),'+path([...tp,'claimedAt'])+',CAST(? AS INTEGER),'+path([...tp,'claimHash'])+',NULL,'+path([...tp,'claimExpires'])+',0,\'$.audit[#]\',json(?))':
  "(jsonb_set(jsonb_set(state::jsonb,"+path(tp)+",(state::jsonb #> "+path(tp)+") || CAST(? AS jsonb)), '{audit}', (CASE WHEN jsonb_array_length(state::jsonb -> 'audit')>=10000 THEN (state::jsonb -> 'audit') - 0 ELSE (state::jsonb -> 'audit') END) || CAST(? AS jsonb)))::text";
 const args=local?[sessionHash,patch.sessionExpires,at,JSON.stringify(entry)]:[JSON.stringify(patch),JSON.stringify([entry])];
 const deadline=local?'?':'GREATEST(CAST(? AS bigint),floor(extract(epoch FROM clock_timestamp())*1000)::bigint)';
 
 const sql='UPDATE pass_events SET state='+expr+',version=version+1 WHERE slug=? AND '+val([...tp,'id'])+'=? AND '+val([...tp,'claimHash'])+'=? AND '+num([...tp,'claimExpires'])+'>'+deadline+' AND '+falsey([...tp,'revoked']);
 const r=await q(db,sql,...args,slug,t.id,t.claimHash,at).run();
 return r.meta.changes===1
}
async function limitBucket(db,env,scope,limit,message){
 const bucket=await sign(env.PASS_SECRET,scope+'|'+Math.floor(now()/60000));
 const row=await q(db,'INSERT INTO pass_claim_limits(bucket,attempts,expires_at) VALUES(?,?,?) ON CONFLICT(bucket) DO UPDATE SET attempts=pass_claim_limits.attempts+1 RETURNING attempts',bucket,1,now()+120000).first();
 need(Number(row?.attempts)<=limit,429,message)
}
async function throttle(db,env,request,slug,body){
 const ip=request.headers.get('CF-Connecting-IP')||'local';
 await limitBucket(db,env,slug+'|claim|'+ip,240,'Too many requests from this network. Try again in a minute.');
 await limitBucket(db,env,slug+'|claim|'+ip+'|'+normalize(body.code).slice(0,16),12,'Too many attempts for this pass. Try again in a minute.')
}
// Recovery is independent of event selection. No public event/contact lookup.
const recoveryReply=()=>json({message:'If your access code and booking email match, a verification code will arrive shortly. If it does not arrive, contact the OffScript team.'},202);
const recoveryDenied=()=>json({error:'Invalid or expired verification code. Try again or contact the OffScript team.'},401);
function recoveryInput(b){
 const normalized=normalize(b.code),email=clean(b.email,160).toLowerCase();
 need(/^[0-9A-HJKMNP-TV-Z]{8}$/.test(normalized)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),400,'Enter your access code and the email used to book.');
 return {code:normalized.slice(0,4)+'-'+normalized.slice(4),email}
}
async function recoveryLimit(db,env,scope,max,window){
 const bucket=await sign(env.PASS_SECRET,'recovery-v1|'+scope+'|'+Math.floor(now()/window));
 const row=await q(db,'INSERT INTO pass_claim_limits(bucket,attempts,expires_at) VALUES(?,?,?) ON CONFLICT(bucket) DO UPDATE SET attempts=pass_claim_limits.attempts+1 RETURNING attempts',bucket,1,now()+window+60000).first();
 return Number(row?.attempts)<=max
}
async function recoveryRow(db,env,code,email){
 // Both predicates must match the SAME non-revoked ticket. Ambiguous matches fail closed.
 const local=env.PASS_LOCAL==='1';
 const predicate=local?"EXISTS (SELECT 1 FROM json_each(pass_events.state,'$.tickets') j WHERE json_extract(j.value,'$.code')=? AND lower(trim(COALESCE(json_extract(j.value,'$.email'),'')))=? AND COALESCE(json_extract(j.value,'$.revoked'),0)=0)":"EXISTS (SELECT 1 FROM jsonb_array_elements(state::jsonb->'tickets') AS t WHERE t->>'code'=? AND lower(btrim(COALESCE(t->>'email','')))=? AND COALESCE(t->>'revoked','false')='false')";
 return q(db,'WITH matches AS (SELECT slug,version,state FROM pass_events WHERE '+predicate+' LIMIT 2) SELECT slug,version,state FROM matches WHERE (SELECT COUNT(*) FROM matches)=1',code,email).first()
}
const codeForRecovery=code;
function recoveryOtp(){let value;do{value=crypto.getRandomValues(new Uint32Array(1))[0]}while(value>=4294000000);return String(value%1000000).padStart(6,'0')}
const recoveryDigest=(env,slug,t,nonce,otp)=>sign(env.PASS_SECRET,'pass-recovery-v1|'+slug+'|'+t.id+'|'+t.generation+'|'+nonce+'|'+otp);
async function sendRecoveryEmail(env,email,otp,nonce){
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.PASS_RECOVERY_EMAIL_KEY,'Content-Type':'application/json','Idempotency-Key':'offscript-pass-recovery-'+nonce},signal:AbortSignal.timeout(8000),body:JSON.stringify({from:'OffScript <hello@offscriptgh.com>',to:[email],reply_to:'offscript.beyondtheusual@gmail.com',subject:'Your OffScript verification code',text:'Your OffScript verification code is '+otp+'.\n\nEnter it on the OffScript pass page within 10 minutes. Do not share it with anyone. If you did not request this, you can ignore this message. Your pass has not changed.\n\nThe OffScript team'})});
 if(!r.ok)throw Error('Recovery email delivery rejected')
}
async function recoveryHandle(db,env,request,action,b,ctx){
 need(request.method==='POST',405,'Method not allowed');
 need(env.PASS_RECOVERY_EMAIL_KEY,503,'Email recovery is temporarily unavailable. Contact the OffScript team.');
 const {code,email}=recoveryInput(b),ip=request.headers.get('CF-Connecting-IP')||'local',send=action==='request';
 const rate=send?10:30;
 need(await recoveryLimit(db,env,'ip|'+action+'|'+ip,rate,60000),429,'Too many recovery requests. Try again in a minute.');
 // Rate limits are independent of whether the booking exists. Never reveal a match.
 const allowed=await recoveryLimit(db,env,'booking|'+action+'|'+code+'|'+email,send?3:10,900000);
 if(!allowed)return send?recoveryReply():recoveryDenied();

 if(!send)need(typeof b.otp==='string'&&/^\d{6}$/.test(b.otp),400,'Enter the six-digit verification code.');
 const started=now();let reserved=false;
 for(let tries=0;tries<12;tries++){
  const row=await recoveryRow(db,env,code,email);if(!row)return send?recoveryReply():recoveryDenied();
  const s=JSON.parse(row.state),matches=s.tickets.filter(t=>!t.revoked&&t.code===code&&typeof t.email==='string'&&t.email.trim().toLowerCase()===email);
  if(matches.length!==1)return send?recoveryReply():recoveryDenied();
  const t=matches[0],at=now();
  if(send){
   if(t.recovery&&Number(t.recovery.sentAt)+60000>at)return recoveryReply();
   // Global send ceiling protects the existing email service and its budget.
   if(!reserved){if(!await recoveryLimit(db,env,'mail|'+email,5,86400000)||!await recoveryLimit(db,env,'global-send',80,86400000))return recoveryReply();reserved=true}
   const nonce=random(16),otp=recoveryOtp();
   t.recovery={nonce,digest:await recoveryDigest(env,row.slug,t,nonce,otp),generation:t.generation,expiresAt:at+600000,sentAt:at,attempts:0};
   const saved=await q(db,'UPDATE pass_events SET state=?,version=version+1 WHERE slug=? AND version=?',JSON.stringify(s),row.slug,Number(row.version)).run();
   if(saved.meta.changes!==1)continue;
   // Only send after the winning durable write. Provider failure stays generic.
   const delivery=sendRecoveryEmail(env,t.email.trim(),otp,nonce).catch(()=>{});
   if(ctx?.waitUntil)ctx.waitUntil(delivery);else await delivery;
   return recoveryReply()
  }
  const challenge=t.recovery;
  if(!challenge||challenge.generation!==t.generation||challenge.expiresAt<=at||challenge.attempts>=5)return recoveryDenied();
  const correct=same(challenge.digest,await recoveryDigest(env,row.slug,t,challenge.nonce,b.otp));
  if(!correct){challenge.attempts++;if(challenge.attempts>=5)challenge.digest=null}
  let session=null;
  if(correct){
   // Same ticket and attendance; all former access credentials become unusable.
   session=random(24);t.sessionHash=await hash(session);t.sessionExpires=at+30*86400000;t.claimedAt=at;t.claimHash=null;t.claimExpires=0;t.generation++;t.recovery=null;clearPrivateKey(t);
   let replacement;do{replacement=codeForRecovery()}while(ticketByCode(s,replacement));t.code=replacement;
   audit(s,'guest','self-recover',t.id)
  }
  if(now()-started>8000||now()>=challenge.expiresAt)return recoveryDenied();
  const deadline=env.PASS_LOCAL==='1'?'? > ?':'CAST(? AS bigint) > GREATEST(CAST(? AS bigint),floor(extract(epoch FROM clock_timestamp())*1000)::bigint)';
  const saved=await q(db,'UPDATE pass_events SET state=?,version=version+1 WHERE slug=? AND version=? AND '+deadline,JSON.stringify(s),row.slug,Number(row.version),challenge.expiresAt,now()).run();
  if(saved.meta.changes!==1)continue;
  return correct?json({recovered:true,event:row.slug},200,{'Set-Cookie':sessionCookie(row.slug,session,env.PASS_LOCAL==='1')}):recoveryDenied()
 }
 return send?recoveryReply():recoveryDenied()
}
// OffScript Key: 80 independently random bits, domain-separated keyed verifier.
const PRIVATE_KEY_TTL=365*86400000,ASSIST_TTL=5*60000;
const privateKey=()=>{const bytes=crypto.getRandomValues(new Uint8Array(10));let n=0n;for(const v of bytes)n=(n<<8n)|BigInt(v);let result='';for(let i=0;i<16;i++){result=alphabet[Number(n&31n)]+result;n>>=5n}return result.match(/.{4}/g).join('-')};
const privateDigest=(env,value)=>sign(env.PASS_SECRET,'offscript-private-key-v1|'+normalize(value));
const newPrivateKey=async(env,t)=>{const value=privateKey();t.privateKeyHash=await privateDigest(env,value);t.privateKeyExpires=now()+PRIVATE_KEY_TTL;return value};
const clearPrivateKey=t=>{t.privateKeyHash=null;t.privateKeyExpires=0;t.assistHash=null;t.assistExpires=0;t.passkeys=null};
const passkeyHandle=makePasskeyHandler({need,json,q,sessionGuest,sign,same,random,hash,privateDigest,normalize,recoveryLimit,sessionCookie,audit,now});
const keyDenied=()=>json({error:'That private code is invalid or expired. Check your booking message or ask the team for help.'},401);
async function keyRow(db,env,digest){
 const local=env.PASS_LOCAL==='1';
 // Production has a targeted GIN expression index over verifier arrays only.
 const predicate=local?"EXISTS (SELECT 1 FROM json_each(pass_events.state,'$.tickets') j WHERE json_extract(j.value,'$.privateKeyHash')=? OR json_extract(j.value,'$.assistHash')=?)":"(jsonb_path_query_array(state::jsonb,'$.tickets[*].privateKeyHash') @> CAST(? AS jsonb) OR jsonb_path_query_array(state::jsonb,'$.tickets[*].assistHash') @> CAST(? AS jsonb))";
 const value=local?digest:JSON.stringify([digest]);
 return q(db,'WITH matches AS (SELECT slug,version,state FROM pass_events WHERE '+predicate+' LIMIT 2) SELECT slug,version,state FROM matches WHERE (SELECT COUNT(*) FROM matches)=1',value,value).first()
}
async function saveKeySession(db,env,slug,s,t,digest,assist,sessionHash,at,includeDashboard=false){
 const i=s.tickets.findIndex(x=>x.id===t.id),local=env.PASS_LOCAL==='1',tp=['tickets',i];
 need(i>=0&&/^[a-f0-9]{16}$/.test(t.id),401,'Invalid private code');
 const path=a=>local?"'"+'$'+a.map(x=>typeof x==='number'?'['+x+']':'."'+x+'"').join('')+"'":"'{"+a.join(',')+"}'";
 const val=a=>local?'json_extract(state,'+path(a)+')':'(state::jsonb #>> '+path(a)+')';
 const num=a=>'CAST('+val(a)+' AS '+(local?'INTEGER':'bigint')+')';
 const falsey=a=>local?'COALESCE('+val(a)+',0)=0':"COALESCE("+val(a)+",'false')='false'";
 const field=assist?'assistHash':'privateKeyHash',expires=assist?'assistExpires':'privateKeyExpires';
 const patch={sessionHash,sessionExpires:at+30*86400000,claimedAt:at,claimHash:null,claimExpires:0,generation:t.generation+1,recovery:null,assistHash:null,assistExpires:0,...(assist?{privateKeyHash:null,privateKeyExpires:0,passkeys:null}:{})};
 const entry={at,role:'guest',action:assist?'assist-open':'key-open',detail:t.id};
 const params=Object.entries(patch),expr=local?"json_set(CASE WHEN json_array_length(state,'$.audit')>=10000 THEN json_remove(state,'$.audit[0]') ELSE state END,"+params.map(([k,v])=>path([...tp,k])+','+(v===null?'NULL':typeof v==='number'?'CAST(? AS INTEGER)':'?')).join(',')+",'$.audit[#]',json(?))":"(jsonb_set(jsonb_set(state::jsonb,"+path(tp)+",(state::jsonb #> "+path(tp)+") || CAST(? AS jsonb)), '{audit}', (CASE WHEN jsonb_array_length(state::jsonb -> 'audit')>=10000 THEN (state::jsonb -> 'audit') - 0 ELSE (state::jsonb -> 'audit') END) || CAST(? AS jsonb)))::text";
 const args=local?[...params.filter(([,v])=>v!==null).map(([,v])=>v),JSON.stringify(entry)]:[JSON.stringify(patch),JSON.stringify([entry])];
 const deadline=local?'?':'GREATEST(CAST(? AS bigint),floor(extract(epoch FROM clock_timestamp())*1000)::bigint)';
 
 const sql='UPDATE pass_events SET state='+expr+',version=version+1 WHERE slug=? AND '+val([...tp,'id'])+'=? AND '+val([...tp,field])+'=? AND '+num([...tp,expires])+'>'+deadline+' AND '+num([...tp,'generation'])+'=CAST(? AS '+(local?'INTEGER':'bigint')+') AND '+falsey([...tp,'revoked']);
 if(includeDashboard)return q(db,sql+' RETURNING state,version',...args,slug,t.id,digest,at,t.generation).first();
 return (await q(db,sql,...args,slug,t.id,digest,at,t.generation).run()).meta.changes===1
}
async function keyHandle(db,env,request,b){
 need(request.method==='POST',405,'Method not allowed');
 need(typeof b.key==='string'&&b.key.length<=40,400,'Enter your 16-character private code.');
 const value=normalize(b.key);
 need(/^[0-9A-HJKMNP-TV-Z]{16}$/.test(value),400,'Enter your 16-character private code, not the eight-character admission code.');
 const ip=request.headers.get('CF-Connecting-IP')||'local';
 // Shared event networks permit 500+ legitimate opens per minute; low per-key limit
 // prevents replay abuse without revealing whether a code exists. Fixed-size IP buckets
 // avoid writing arbitrary attacker-chosen credential digests for invalid keys.
 need(await recoveryLimit(db,env,'key-ip|'+ip,600,60000),429,'Too many requests from this network. Try again in a minute.');
 const digest=await privateDigest(env,value),row=await keyRow(db,env,digest);if(!row)return keyDenied();
 const s=JSON.parse(row.state),at=now(),matches=s.tickets.filter(t=>!t.revoked&&((t.privateKeyExpires>at&&same(t.privateKeyHash,digest))||(t.assistExpires>at&&same(t.assistHash,digest))));
 if(matches.length!==1)return keyDenied();
 const t=matches[0],assist=same(t.assistHash,digest)&&t.assistExpires>at;
 if(!await recoveryLimit(db,env,'key-valid|'+digest,12,60000))return keyDenied();
 // Event cookies are path-scoped. Saved browser sessions resume on their event dashboard;
 // every explicit private-code sign-in establishes a fresh session.
 const session=random(24),sessionHash=await hash(session);
 const includeDashboard=b.includeDashboard===true,updated=await saveKeySession(db,env,row.slug,s,t,digest,assist,sessionHash,at,includeDashboard);if(!updated)return keyDenied();
 const reply={opened:true,event:row.slug,assisted:assist};
 // The committed row is the source of truth; never return raw event state or credential hashes.
 // A snapshot failure must not strand a successfully authenticated guest.
 if(includeDashboard){try{const state=JSON.parse(updated.state),guest=state.tickets.find(x=>x.id===t.id&&!x.revoked&&same(x.sessionHash,sessionHash));if(guest){const view=await guestView(state,guest,env,row.slug);const tag=await dashboardTag(state,guest,row.slug,updated.version,view.serverTime);reply.dashboard=view;reply.dashboardTag=tag}}catch{}}
 return json(reply,200,{'Set-Cookie':sessionCookie(row.slug,session,env.PASS_LOCAL==='1')})
}
const passportToken=request=>request.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith('os_passport='))?.split('=')[1];
const passportCookie=(token,local,age=31536000)=>'os_passport='+token+'; Path=/api/pass/; HttpOnly; SameSite=Strict; Max-Age='+age+(local?'':'; Secure');
async function passportRead(db,request,slug){const token=passportToken(request);if(!token||!/^[a-f0-9]{48}$/.test(token))return {stamps:[],saved:false};const id=await hash(token),row=await q(db,'SELECT state FROM pass_passports WHERE id=? AND expires_at>?',id,now()).first();const stamps=row?JSON.parse(row.state).stamps:[];return {stamps:stamps.map(({event,title,edition,at,verifiedDate})=>({event,title,edition,at,verifiedDate:!!verifiedDate})),saved:stamps.some(x=>x.event===slug&&x.verifiedDate)}}
async function passportChange(db,request,env,slug,s,t,action,b){
 const old=passportToken(request),valid=old&&/^[a-f0-9]{48}$/.test(old);
 if(action==='passport-delete'){need(!s.pilotBaseline,409,'Finish pilot mode before deleting real Passport history');need(b.confirmed===true,400,'Confirm Passport deletion');if(valid)await q(db,'DELETE FROM pass_passports WHERE id=?',await hash(old)).run();return json({deleted:true},200,{'Set-Cookie':passportCookie('',env.PASS_LOCAL==='1',0)})}
 need(b.consent===true&&stampEligible(s,t),403,'Attendance stamps unlock after the scheduled event is completed and attendance is verified');const token=valid?old:random(24),id=await hash(token);
 for(let tries=0;tries<12;tries++){const row=await q(db,'SELECT version,state,expires_at FROM pass_passports WHERE id=?',id).first();const state=row&&Number(row.expires_at)>now()?JSON.parse(row.state):{stamps:[]};state.stamps=state.stamps.filter(x=>x.event!==slug||x.verifiedDate);if(!state.stamps.some(x=>x.event===slug)){need(state.stamps.length<100,409,'Passport has reached the pilot limit');state.stamps.push({event:slug,title:s.title,edition:s.edition,at:Date.parse(s.eventDate+'T00:00:00Z'),verifiedDate:true})}
 const expires=now()+365*86400000;const result=row?await q(db,'UPDATE pass_passports SET state=?,version=version+1,expires_at=? WHERE id=? AND version=?',JSON.stringify(state),expires,id,Number(row.version)).run():await q(db,'INSERT INTO pass_passports(id,version,state,expires_at) VALUES(?,0,?,?) ON CONFLICT(id) DO NOTHING',id,JSON.stringify(state),expires).run();if(result.meta.changes!==1)continue;return json({saved:true},200,{'Set-Cookie':passportCookie(token,env.PASS_LOCAL==='1')})}
 throw new Fault(409,'Please retry saving your stamp');
}


const authCookie=(token,local,age=1209600)=>'os_staff='+token+'; Path=/api/pass/; HttpOnly; SameSite=Strict; Max-Age='+age+(local?'':'; Secure');
const authToken=r=>r.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith('os_staff='))?.slice(9);
const username=x=>typeof x==='string'?x.trim().toLowerCase():'';
const emailValue=x=>clean(x,160).toLowerCase();
const passwordHash=async(password,salt)=>hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:600000},await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']),256));
async function storedPassword(db,env,password,salt){if(env.PASS_LOCAL==='1')return passwordHash(password,salt);const peppered=await sign(env.PASS_SECRET,'staff-password|'+password);const r=await q(db,"SELECT crypt(?,gen_salt('bf',12)) AS digest",peppered).first();need(r?.digest,503,'Password service unavailable');return r.digest}
async function verifyPassword(db,env,password,a){if(env.PASS_LOCAL==='1')return same(await passwordHash(password,a?.salt||'00000000000000000000000000000000'),a?.passwordHash);const peppered=await sign(env.PASS_SECRET,'staff-password|'+password);const r=a?await q(db,'SELECT crypt(?,?) AS digest',peppered,a.passwordHash).first():await q(db,"SELECT crypt(?,gen_salt('bf',12)) AS digest",peppered).first();return !!a&&same(r?.digest,a.passwordHash)}
const safeAccount=a=>({id:a.id,name:a.name,username:a.username,email:a.email,role:a.role,roleName:a.roleName||null,permissions:permissionsFor(a),owner:!!a.owner,disabled:!!a.disabled});
async function authState(db){const r=await q(db,'SELECT version,state FROM pass_staff_config WHERE id=?','team').first();return r?{version:Number(r.version),state:JSON.parse(r.state)}:{version:null,state:{accounts:[],invites:[]}}}
async function authSave(db,row){const s=JSON.stringify(row.state);const r=row.version===null?await q(db,'INSERT INTO pass_staff_config(id,version,state) VALUES(?,0,?) ON CONFLICT(id) DO NOTHING','team',s).run():await q(db,'UPDATE pass_staff_config SET state=?,version=version+1 WHERE id=? AND version=?',s,'team',row.version).run();need(r.meta.changes===1,409,'Another team change was saved. Please retry.')}
// Existing sessions use a bare account id until the first credential or role change.
const sessionPrincipal=a=>a.sessionGeneration?a.id+'.'+a.sessionGeneration:a.id;
async function staffAccount(db,request){const token=authToken(request);if(!token||!/^[a-f0-9]{48}$/.test(token))return null;const r=await q(db,'SELECT account_id FROM pass_staff_sessions WHERE id=? AND expires_at>?',await hash(token),now()).first();if(!r)return null;const {state}=await authState(db);return state.accounts.find(a=>sessionPrincipal(a)===r.account_id&&!a.disabled)||null}
async function staffSession(db,request,env,a){const old=authToken(request);if(old&&/^[a-f0-9]{48}$/.test(old))await q(db,'DELETE FROM pass_staff_sessions WHERE id=?',await hash(old)).run();const token=random(24);await q(db,'INSERT INTO pass_staff_sessions(id,account_id,expires_at) VALUES(?,?,?)',await hash(token),sessionPrincipal(a),now()+14*86400000).run();return json({account:safeAccount(a)},200,{'Set-Cookie':authCookie(token,env.PASS_LOCAL==='1')})}
async function authLimit(db,env,request,label){const ip=request.headers.get('CF-Connecting-IP')||'local';await limitBucket(db,env,'staff|'+label+'|'+ip,8,'Too many attempts. Try again in a minute.')}
async function accountFields(b,db,env){const user=username(b.username),name=clean(b.name,100),email=emailValue(b.email);need(/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(user)&&name&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),400,'Enter a name, email and username (3–32 letters, numbers or . _ -).');need(typeof b.password==='string'&&b.password.length>=12&&b.password.length<=128,400,'Use a password of 12–128 characters.');const salt=random(16);return {id:random(12),name,username:user,email,salt,passwordHash:await storedPassword(db,env,b.password,salt),disabled:false}}
const staffAccess=makeStaffPasskeys({need,json,q,authState,authSave,staffAccount,staffSession,sessionPrincipal,authToken,verifyPassword,sign,same,hash,random,now,recoveryLimit});
async function authHandle(db,request,env,action,b){
 if(["security","staff-stepup","staff-passkey-options","staff-passkey-verify","staff-passkey-register-options","staff-passkey-register-verify","staff-passkey-remove","staff-revoke-sessions"].includes(action))return staffAccess.handler(db,request,env,action,b);
 const method=request.method;if(action==='status'&&method==='GET'){const {state}=await authState(db);return json({setup:state.accounts.length===0,account:((a)=>a?safeAccount(a):null)(await staffAccount(db,request))})}
 if(action==='events'&&method==='GET'){
  need(await staffAccount(db,request),401,'Sign in first');
  // Select schedule metadata only; derive phase using the same clock and rule as the workspace.
  const sql=env.PASS_LOCAL==='1'?`SELECT json_group_array(json_object('slug',slug,'title',json_extract(state,'$.title'),'edition',json_extract(state,'$.edition'),'eventDate',json_extract(state,'$.eventDate'),'venue',json_extract(state,'$.venue'),'completedAt',json_extract(state,'$.completedAt'),'pilot',json_extract(state,'$.pilot'),'opensAt',json_extract(state,'$.opensAt'),'endsAt',json_extract(state,'$.endsAt'),'pilotMode',json_type(state,'$.pilotBaseline')='object','rehearsalEnd',json_extract(state,'$.rehearsalEnd')=1)) AS items FROM (SELECT slug,state FROM pass_events ORDER BY slug LIMIT 200)`
   :`SELECT COALESCE(json_agg(json_build_object('slug',slug,'title',state::json->>'title','edition',state::json->>'edition','eventDate',state::json->>'eventDate','venue',state::json->>'venue','completedAt',state::json->>'completedAt','pilot',state::json->>'pilot','opensAt',state::json->>'opensAt','endsAt',state::json->>'endsAt','pilotMode',json_typeof(state::json->'pilotBaseline')='object','rehearsalEnd',state::json->>'rehearsalEnd'='true'))::text,'[]') AS items FROM (SELECT slug,state FROM pass_events ORDER BY slug LIMIT 200) e`;
  const r=await q(db,sql).first(),serverTime=now();
  const events=JSON.parse(r.items||'[]').map(({rehearsalEnd,pilotMode,...e})=>{
   const opensAt=Number(e.opensAt)||null,endsAt=Number(e.endsAt)||null;
   const phase=eventPhase({...e,completedAt:Number(e.completedAt)||null,opensAt,endsAt,rehearsalEnd:!!rehearsalEnd,pilotBaseline:!!pilotMode},serverTime);
   return {...e,opensAt,endsAt,pilotMode:!!pilotMode,phase};
  });
  return json({events,serverTime})
 }
 if(action==='team'&&method==='GET'){const a=await staffAccount(db,request);need(a?.owner,403,'Owner access required');const {state}=await authState(db);return json({accounts:state.accounts.map(safeAccount),invites:state.invites.filter(i=>!i.used&&i.expires>now()).map(({id,email,role,roleName,permissions,expires})=>({id,email,role,roleName,permissions,expires}))})}
 need(method==='POST',405,'Method not allowed');
 if(action==='logout'){const token=authToken(request);if(token&&/^[a-f0-9]{48}$/.test(token))await q(db,'DELETE FROM pass_staff_sessions WHERE id=?',await hash(token)).run();return json({signedOut:true},200,{'Set-Cookie':authCookie('',env.PASS_LOCAL==='1',0)})}
 if(action==='login'){await authLimit(db,env,request,'login');const {state}=await authState(db),a=state.accounts.find(x=>x.username===username(b.username)&&!x.disabled);need(typeof b.password==='string'&&b.password.length<=128,401,'Incorrect username or password');const valid=await verifyPassword(db,env,b.password,a);need(a&&valid,401,'Incorrect username or password');return staffSession(db,request,env,a)}
 if(action==='bootstrap'){await authLimit(db,env,request,'setup');const row=await authState(db);need(!row.state.accounts.length,409,'Owner account already exists');need(env.PASS_ADMIN_KEY&&same(b.key,env.PASS_ADMIN_KEY),403,'Owner setup key is incorrect');const a={...await accountFields(b,db,env),owner:true,role:'admin'};row.state.accounts.push(a);await authSave(db,row);return staffSession(db,request,env,a)}
 if(action==='recover-owner'){await authLimit(db,env,request,'recover-owner');const row=await authState(db);const a=row.state.accounts.find(x=>x.owner&&x.username===username(b.username));need(a&&env.PASS_ADMIN_KEY&&same(b.key,env.PASS_ADMIN_KEY),403,'Owner recovery details are incorrect');need(typeof b.password==='string'&&b.password.length>=12&&b.password.length<=128,400,'Use a password of 12–128 characters.');const oldPrincipal=sessionPrincipal(a);a.sessionGeneration=random(12);a.staffPasskeys=[];a.staffSecurityHistory=[{kind:"owner recovery",at:now()},...(a.staffSecurityHistory||[])].slice(0,30);a.salt=random(16);a.passwordHash=await storedPassword(db,env,b.password,a.salt);await authSave(db,row);await q(db,'DELETE FROM pass_staff_sessions WHERE account_id=?',oldPrincipal).run();return staffSession(db,request,env,a)}
 if(action==='accept'){await authLimit(db,env,request,'accept');const row=await authState(db);need(typeof b.token==='string'&&/^[a-f0-9]{64}$/.test(b.token),400,'Invalid invitation');const h=await hash(b.token),i=row.state.invites.find(i=>!i.used&&i.expires>now()&&same(i.hash,h));need(i,403,'Invitation expired or already used');const a={...await accountFields({...b,email:i.email},db,env),owner:false,role:i.role,roleName:i.roleName,permissions:i.permissions};need(!row.state.accounts.some(x=>x.username===a.username||x.email===a.email),409,'Username or email already registered');i.used=true;row.state.accounts.push(a);await authSave(db,row);return staffSession(db,request,env,a)}
 const a=await staffAccount(db,request);need(a?.owner,403,'Owner access required');if(['invite','cancel-invite','update-role','disable','enable'].includes(action))await staffAccess.requireFresh(db,env,request,a);const row=await authState(db);
 if(action==='invite'){const email=emailValue(b.email),spec=roleSpec(b);need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),400,'Enter a valid email');need(row.state.accounts.length<100&&!row.state.accounts.some(x=>x.email===email),409,'Account already exists or team is full');row.state.invites=row.state.invites.filter(i=>!i.used&&i.expires>now()&&i.email!==email);need(row.state.invites.length<100,409,'Too many pending invitations');const token=random(32),id=random(12);row.state.invites.push({id,email,...spec,hash:await hash(token),expires:now()+48*3600000,used:false});await authSave(db,row);return json({token,email,...spec,expires:now()+48*3600000},201)}
 if(action==='cancel-invite'){row.state.invites=row.state.invites.filter(i=>i.id!==b.id);await authSave(db,row);return json({cancelled:true})}
 if(action==='update-role'){const target=row.state.accounts.find(x=>x.id===b.id&&!x.owner);need(target,404,'Staff account not found');const oldPrincipal=sessionPrincipal(target);target.sessionGeneration=random(12);const spec=roleSpec(b);target.role=spec.role;target.roleName=spec.roleName||null;target.permissions=spec.permissions||null;await authSave(db,row);await q(db,'DELETE FROM pass_staff_sessions WHERE account_id=?',oldPrincipal).run();return json({account:safeAccount(target)})}
 if(action==='disable'){const target=row.state.accounts.find(x=>x.id===b.id&&!x.owner);need(target,404,'Staff account not found');const oldPrincipal=sessionPrincipal(target);target.sessionGeneration=random(12);target.staffPasskeys=[];target.disabled=true;await authSave(db,row);await q(db,'DELETE FROM pass_staff_sessions WHERE account_id=?',oldPrincipal).run();return json({disabled:true})}
 if(action==='enable'){const target=row.state.accounts.find(x=>x.id===b.id&&!x.owner);need(target,404,'Staff account not found');target.disabled=false;await authSave(db,row);return json({enabled:true})}
 throw new Fault(404,'Not found')
}

async function requestBody(request){
 const limit=24000;
 need(Number(request.headers.get('Content-Length')||0)<=limit,413,'Request too large');
 const reader=request.body?.getReader();
 need(reader,400,'Invalid request');
 const decoder=new TextDecoder();
 let length=0,raw='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   length+=value.byteLength;
   if(length>limit){await reader.cancel();throw new Fault(413,'Request too large')}
   raw+=decoder.decode(value,{stream:true});
  }
 }finally{reader.releaseLock()}
 let body;
 try{body=JSON.parse(raw+decoder.decode())}catch{throw new Fault(400,'Invalid request')}
 need(body&&typeof body==='object'&&!Array.isArray(body),400,'Invalid request');
 return body;
}
export function createPassWorker(assets={}){
 return {async fetch(request,env,ctx){
 try{const u=new URL(request.url),path=u.pathname;if(path==='/pass'||path==='/pass/team')return Response.redirect(u.origin+path+'/'+u.search,308);
 if((path==='/pass/classic'||path==='/pass/classic/')&&assets['/pass/guest.mjs'])return Response.redirect(u.origin+'/pass/'+u.search,302);
 if(!path.startsWith('/api/pass/')){const asset=assets[path];if(!asset)return new Response('Not found',{status:404});const etag=asset[2];
 const cached=!!etag&&['GET','HEAD'].includes(request.method)&&request.headers.get('If-None-Match')?.split(',').some(value=>value.trim()==='*'||value.trim().replace(/^W\//,'')===etag);
 return new Response(cached||request.method==='HEAD'?null:asset[0],{status:cached?304:200,headers:{'Content-Type':asset[1],'Cache-Control':etag?'public, no-cache':'no-store',...(etag?{ETag:etag}:{}),'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; frame-src https://docs.google.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}})}

 const parts=path.match(/^\/api\/pass\/([a-z0-9][a-z0-9-]{0,39})\/([a-z-]+)$/);need(parts,404,'Not found');const [,slug,action]=parts;
 need(env.PASS_SECRET&&env.PASS_SECRET.length>=32&&(env.PASS_DB||env.DATABASE_URL),503,'Pass is not configured');const db=env.PASS_DB||neonRoomDb(env.DATABASE_URL),legacyRole=roleFor(request,env);let role=null,staffId=null,staffRole=null;
 need(['GET','POST'].includes(request.method),405,'Method not allowed');let b={};if(request.method==='POST'){need(request.headers.get('Origin')===u.origin,403,'Request origin rejected');need(request.headers.get('Content-Type')?.startsWith('application/json'),415,'Use JSON');b=await requestBody(request)}
 if(slug==='staff-auth')return await authHandle(db,request,env,action,b);
 if(slug==='recovery'&&['request','verify'].includes(action))return await recoveryHandle(db,env,request,action,b,ctx);
 if(slug==='access'&&action==='open')return await keyHandle(db,env,request,b);
 if(['passkey-list','passkey-options','passkey-verify','passkey-register-options','passkey-register-verify','passkey-remove'].includes(action))return await passkeyHandle(db,env,request,slug,action,b);
 if(request.headers.get('X-OffScript-Staff')==='1'||action==='seat-model'&&request.method==='GET'&&(slug==='demo-001'||slug==='demo-002')){const account=await staffAccount(db,request);staffRole=account;role=account?permissionsFor(account):null;staffId=account?.id||null;}else if(env.PASS_LOCAL==='1')role=legacyRole;
 if(action==='create'){need(request.method==='POST',405,'Method not allowed');authorize(role,'admin');const title=clean(b.title,100),edition=clean(b.edition,30);need(title&&edition,400,'Event title and edition required');if(b.lineup!==undefined&&!b.programme)b.programme=lineupText(cleanLineup(b.lineup));const s={title,edition,venue:clean(b.venue,200),programme:clean(b.programme,1000),...eventSchedule(b),...(b.features!==undefined?{features:cleanFeatures(b.features)}:{}),...(b.lineup!==undefined?{lineup:cleanLineup(b.lineup)}:{}),tickets:[],payments:[],blocks:[],signals:[],plan:null,round:0,poll:null,audit:[]};audit(s,staffId?role+'#'+staffId:role,'create',slug);const r=await q(db,'INSERT INTO pass_events(slug,version,state) VALUES(?,0,?) ON CONFLICT(slug) DO NOTHING',slug,JSON.stringify(s)).run();need(r.meta.changes===1,409,'Event already exists');return json({event:publicEvent(s)},201)}
 if(action==='claim'){need(request.method==='POST',405,'Method not allowed');await throttle(db,env,request,slug,b)}
 const retryDeadline=performance.now()+8000,maxAttempts=action==='profile'?24:16;
 for(let tries=0;tries<maxAttempts&&(tries===0||performance.now()<retryDeadline);tries++){
   const row=await q(db,'SELECT version,state FROM pass_events WHERE slug=?',slug).first();need(row,role?404:401,role?'Event not found':'Open your private pass link or ask the team for help');const s=JSON.parse(row.state);applyEnd(s);const seatRevision=s.seating?.revision??0;let out={},status=200,headers={};let changed=true;
  if(request.method==='GET'){
   if(action==='workspace'){authorize(role,'issuer','scanner','host');const list=active(s);return json({event:publicEvent(s),role:staffRole?.role||role,roleName:staffRole?.roleName||null,permissions:staffRole?permissionsFor(staffRole):[role],scheduleHistory:!!(s.tickets.some(t=>t.checkedIn)||s.round||allPolls(s).length||s.activity),seatAvailability:seatAvailability(s),booked:list.length,checkedIn:list.filter(t=>t.checkedIn).length,profiled:list.filter(t=>t.consent).length,round:s.round,director:direct(s,role)})}
   if(action==='dashboard'){const t=await sessionGuest(s,request,slug),asOf=now(),tag=await dashboardTag(s,t,slug,row.version,asOf);const headers={'ETag':tag};if(request.headers.get('If-None-Match')===tag)return new Response(null,{status:304,headers:{...headers,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});return json(await guestView(s,t,env,slug,asOf),200,headers)}
   if(action==='passport'){const t=await sessionGuest(s,request,slug);const followUps=eventEnded(s)&&!s.rehearsalEnd&&!s.pilotBaseline?passportOago9(t,s.tickets,s.blocks,s.signals).map(id=>({alias:socialAlias(s.tickets.find(x=>x.id===id),s.tickets.findIndex(x=>x.id===id))})):[];return json({...await passportRead(db,request,slug),eligible:stampEligible(s,t),eventCompleted:!!s.completedAt,rehearsal:!!s.rehearsalEnd,pilot:!!s.pilotBaseline,followUps})}
   if(action==='adaptive-preview'){authorize(role,'host');return json(adaptivePreview(s,Number(row.version)))}
   if(action==='play-preview'){authorize(role,'host');need(eventPhase(s)==='open'&&!roundActive(s)&&!(s.activity?.endsAt>now()),409,'Finish the current activity or group round first');const r=playOago9(s.tickets,s.blocks,180,s.publishedHistory||[],seatNeighborPairs(s.seating,active(s)));return json({...r,revision:Number(row.version)})}
   if(action==='host'){authorize(role,'host');return json(hostView(s))}
   if(action==='seat-model'){need(slug==='demo-001'||slug==='demo-002',404,'Preview not available');need(staffId,401,'Sign in first');authorize(role,'host');need(features(s).seating&&assets['seat-model'],404,'Preview not available');return new Response(assets['seat-model'][0],{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})}
   if(action==='seat-preview'){need(slug==='demo-001'||slug==='demo-002',404,'Preview not available');need(staffId,401,'Sign in first');authorize(role,'host');need(features(s).seating,404,'Preview not available');return json({model:'los-barbados-v1',rows:s.seating?.rows??6,perRow:s.seating?.perRow??8})}
   if(action==='seating'){authorize(role,'host');return json({seating:seatView(s),guests:active(s).map(t=>({id:t.id,code:t.code,name:t.name,checkedIn:!!t.checkedIn})),availability:seatAvailability(s)})}
   if(action==='insights'){authorize(role,'admin');return json(summarize(s))}
   if(action==='report'){authorize(role,'admin');return json(eventReport(s))}
   if(action==='signal'){authorize(role,'admin');const valid=active(s),checked=valid.filter(t=>t.checkedIn).length,paid=valid.filter(t=>t.type==='paid').length,receipts=s.payments.reduce((sum,p)=>sum+p.amount,0),revoked=s.tickets.filter(t=>t.revoked).length;return json({booked:valid.length,checked,paid,complimentary:valid.length-paid,revoked,receipts,transactions:s.payments.length,profiled:valid.filter(t=>t.consent).length,rounds:s.round,polls:allPolls(s).length,finance:financeView(s)})}
   if(action==='door-roster'){authorize(role,'scanner');return json({tickets:active(s).map(t=>({id:t.id,name:t.name,code:t.code,checkedIn:!!t.checkedIn,revoked:false}))})}
   if(action==='records'){authorize(role,'issuer');return json({event:publicEvent(s),tickets:s.tickets.map(t=>({...viewTicket(t),phone:t.phone,reference:t.reference})),payments:s.payments.map(p=>({...p})),auditCount:s.audit.length})}
   throw new Fault(404,'Not found')
  }
  if(action==='adaptive-preview')throw new Fault(404,'Not found');
  if(['issue','walk-in','scan','scan-preview','plan','repair-plan','publish','poll','poll-add','vote','activity','poll-delete'].includes(action))need(!eventEnded(s)&&!s.rehearsalEnd,409,'Event completed or temporarily paused for rehearsal');
   if(['walk-in','scan','scan-preview','repair-plan','publish','poll','poll-add','vote','activity'].includes(action)||(action==='plan'&&b.mode==='checked-in'))need(eventPhase(s)!=='upcoming',409,'This action opens at the scheduled doors-open time. You can prepare bookings and seating now.');
  if(action==='passport-stamp'||action==='passport-delete'){const t=await sessionGuest(s,request,slug);return await passportChange(db,request,env,slug,s,t,action,b)}
  if(action==='seat-options'){authorize(role,'host');need(!eventEnded(s)&&!s.rehearsalEnd,409,'Event closed');return json(seatOptions(s,b))}
  if(action==='seat-policy'){authorize(role,'host');need(!eventEnded(s)&&!s.rehearsalEnd,409,'Event closed');need(Number.isInteger(b.graceMinutes)&&b.graceMinutes>=0&&b.graceMinutes<=180,400,'Choose a grace period from 0 to 180 minutes');s.seatGraceMinutes=b.graceMinutes;audit(s,staffId?role+'#'+staffId:role,'seat-policy',String(b.graceMinutes));out={availability:seatAvailability(s)}
  }else if(action==='seat-refresh'){authorize(role,'host');need(!eventEnded(s)&&!s.rehearsalEnd&&s.seating,409,'Prepare a seating layout first');s.seating=seatingPlan(s,{rows:s.seating.rows,perRow:s.seating.perRow,seed:s.seating.seed??42});audit(s,staffId?role+'#'+staffId:role,'seat-refresh',String(s.seating.slots.filter(Boolean).length));out={seating:seatView(s)}
  }else if(action==='seat-plan'){authorize(role,'host');need(features(s).seating,409,'Assigned seating is switched off for this event. Turn it on in Event settings.');need(!eventEnded(s)&&!s.rehearsalEnd,409,'Event closed');s.seating=seatingPlan(s,b);audit(s,staffId?role+'#'+staffId:role,'seat-plan',String(s.seating.slots.filter(Boolean).length));out={seating:seatView(s)}
  }else if(action==='seat-publish'){authorize(role,'host');need(!eventEnded(s)&&!s.rehearsalEnd&&s.seating,409,'Generate seating for an open event');const previous=s.seating;
    if(previous.published)return json({seating:seatView(s)});
    need(Number.isSafeInteger(b.expectedRevision)&&b.expectedRevision===(previous.revision??0),409,'Seating has changed. Refresh and review the latest draft before publishing.');
    const x=seatView(s);need(x.assigned>0&&x.waiting===0&&!x.dirty,409,'Refresh the draft before publishing all seats');
    s.seating.published=true;s.seating.updated=now();audit(s,staffId?role+'#'+staffId:role,'seat-publish',String(x.assigned));out={seating:seatView(s)}
  }else if(action==='seat-move'){authorize(role,'host');need(!eventEnded(s)&&!s.rehearsalEnd,409,'Event closed');out={seating:moveSeat(s,b)};audit(s,staffId?role+'#'+staffId:role,'seat-move',clean(b.code,12))
  }else if(action==='finance-entry'){authorize(role,'admin');await staffAccess.requireFresh(db,env,request,staffRole);out={finance:recordFinance(s,b,staffId||'local-admin')};audit(s,staffId?role+'#'+staffId:role,'finance-entry',out.finance.entries.at(-1).reference);status=201
  }else if(action==='announce'){authorize(role,'host');const text=clean(b.text,160);s.announcement=text?{text,at:now()}:null;audit(s,staffId?role+'#'+staffId:role,'announce',text?'set':'clear');out={event:publicEvent(s)}
  }else if(action==='now'){authorize(role,'host');need(b.index===null||Number.isInteger(b.index)&&b.index>=0&&b.index<(s.lineup||[]).length,400,'Choose a lineup item');s.lineupNow=b.index;audit(s,staffId?role+'#'+staffId:role,'lineup-now',String(b.index));out={event:publicEvent(s)}
  }else if(action==='pilot-mode'){
   authorize(role,'admin');await staffAccess.requireFresh(db,env,request,staffRole);
   need(typeof b.on==='boolean'&&b.confirmed===true,400,'Confirm the event mode change');
   if(b.on){
    need(!s.pilotBaseline,409,'Pilot mode is already on');
    need(/^(demo|test|pilot|practice)(-|$)/i.test(slug)||!s.tickets.length&&!s.round&&!allPolls(s).length,409,'Use a demo, test or pilot event for practice. Events with real bookings stay protected.');
    const baseline=structuredClone(s);s.pilotBaseline=baseline;s.completedAt=null;s.rehearsalEnd=false;
    audit(s,staffId?role+'#'+staffId:role,'pilot-start',slug);
   }else{
    need(s.pilotBaseline,409,'Pilot mode is not on');const original=s.pilotBaseline;
    for(const k of Object.keys(s))delete s[k];Object.assign(s,original);
    audit(s,staffId?role+'#'+staffId:role,'pilot-exit-restored',slug);
   }out={event:publicEvent(s)};
  }else if(action==='rehearse-end'){authorize(role,'admin');need(!eventEnded(s),409,'Actual completed events cannot be reopened');need(typeof b.on==='boolean',400,'Choose a rehearsal state');s.rehearsalEnd=b.on;audit(s,staffId?role+'#'+staffId:role,'rehearse-end',String(b.on));out={event:publicEvent(s)}
  }else if(action==='activity'){authorize(role,'host');need(!eventEnded(s)&&!s.rehearsalEnd,409,'Event is completed or in rehearsal-end mode');need(b.kind==='conversation'||b.kind==='off',400,'Choose an activity');if(b.kind==='conversation')need(b.useOago===true?features(s).bonus:features(s).phones,409,'This activity is switched off for this event.');if(b.kind==='conversation'&&b.useOago===true){need(!roundActive(s)&&!(s.activity?.endsAt>now()),409,'Finish the current round or activity first');need(Number.isSafeInteger(b.expectedRevision)&&b.expectedRevision===Number(row.version),409,'Roster changed. Review a fresh activity draft.');const r=playOago9(s.tickets,s.blocks,180,s.publishedHistory||[],seatNeighborPairs(s.seating,active(s)));need(r.ok,409,r.reason);s.activity={kind:'conversation',startedAt:now(),endsAt:now()+180000,oagoGroups:r.groups,engine:'oago9'}}else {need(b.kind==='off'||!s.activity?.oagoGroups||s.activity.endsAt<=now(),409,'End the conversation groups first');s.activity=b.kind==='off'?null:{kind:'conversation',startedAt:now(),endsAt:now()+Math.max(60,Math.min(900,Number(b.seconds)||180))*1000}};audit(s,staffId?role+'#'+staffId:role,'activity',b.kind);out={activity:s.activity}
  }else if(action==='complete-event'){authorize(role,'admin');need(s.pilotBaseline||s.eventDate&&s.endsAt&&now()>=s.endsAt,409,'Set the event date and wait until its scheduled end');if(s.completedAt)return json({event:publicEvent(s)});s.rehearsalEnd=false;for(const p of allPolls(s))if(!pollClosed(p))p.closedAt=now();s.polls=allPolls(s);s.roundEndsAt=null;s.roundPaused=!!s.round;s.completedAt=now();audit(s,staffId?role+'#'+staffId:role,'complete-event',slug);out={event:publicEvent(s)}
  }else if(action==='edit-event'){authorize(role,'admin');const title=clean(b.title,100),edition=clean(b.edition,30);need(title&&edition,400,'Event title and edition required');s.title=title;s.edition=edition;s.venue=clean(b.venue,200);s.programme=clean(b.programme,1000);if(b.features!==undefined)s.features=cleanFeatures(b.features);if(b.lineup!==undefined){s.lineup=cleanLineup(b.lineup);if(!b.programme)s.programme=lineupText(s.lineup);if(Number.isInteger(s.lineupNow)&&s.lineupNow>=s.lineup.length)s.lineupNow=null}if('eventDate' in b||'endsAt' in b||'opensAt' in b){const next=eventSchedule({...b,opensAt:b.opensAt??(b.eventDate===s.eventDate&&s.opensAt?new Date(s.opensAt).toISOString().slice(0,16):'')});const different=next.eventDate!==s.eventDate||next.endsAt!==s.endsAt||next.opensAt!==(s.opensAt??null);
 const attendance=s.tickets.filter(t=>t.checkedIn);
 if(different&&!s.pilotBaseline){
  // An empty event can be rescheduled even if its old scheduled end has elapsed.
  const empty=!attendance.length&&!s.round&&!allPolls(s).length&&!s.activity;
  need(!s.completedAt||empty&&b.confirmSchedule===true,409,'Completed events with attendance or live history cannot be rescheduled');
  if(attendance.length){
   need(b.confirmSchedule===true,409,'Confirm the schedule correction; recorded attendance will be preserved');
   const first=openingTime(next);
   need(first!==null&&next.endsAt&&attendance.every(t=>t.checkedIn>=first&&t.checkedIn<=next.endsAt),409,'The corrected schedule must contain every recorded check-in. No attendance will be erased.');
  }
  if(s.completedAt&&empty){s.completedAt=null;s.rehearsalEnd=false}
  audit(s,staffId?role+'#'+staffId:role,'schedule-correction',JSON.stringify({from:{eventDate:s.eventDate,opensAt:s.opensAt,endsAt:s.endsAt},to:next}));
 }
 Object.assign(s,next)}audit(s,staffId?role+'#'+staffId:role,'edit-event',slug);out={event:publicEvent(s)}
  }else if(action==='guest-detail'){authorize(role,'admin');const t=ticketByCode(s,b.code);need(t,404,'Guest not found');return json({ticket:{...viewTicket(t),phone:t.phone,email:t.email,reference:t.reference,claimed:!!t.claimedAt||!!t.sessionHash,checkedInAt:t.checkedIn||null},profile:{consent:t.consent===true,saved:!!t.profileSavedAt,interests:[]},payment:s.payments.find(p=>p.reference===t.reference)||null})
  }else if(action==='issue'||action==='walk-in'){authorize(role,'issuer');const walk=action==='walk-in';if(walk){authorize(role,'scanner');need(b.capacityConfirmed===true,400,'Confirm space in the room before taking payment');need(Array.isArray(b.guests)&&b.guests.length===1,400,'Issue one walk-in at a time');if(features(s).seating&&s.seating)need(seatAvailability(s).remaining>=1,409,'All seats are reserved. Do not take payment until a real space is available.')}const ref=clean(b.reference,100).toUpperCase();need(ref&&b.verified===true&&Array.isArray(b.guests)&&b.guests.length>=1&&b.guests.length<=12&&Number.isSafeInteger(b.amount)&&b.amount>=0&&b.amount<=100000000,400,'Verified reference, amount and 1–12 guests required');need(!s.payments.some(p=>p.reference===ref)&&!(s.financeEntries||[]).some(e=>e.reference===ref),409,'Reference already recorded');need(s.tickets.length+b.guests.length<=200,409,'Pilot capacity is 200 tickets');
    const passes=[];for(const g of b.guests){need(g&&typeof g==='object'&&!Array.isArray(g),400,'Enter guest details for each pass');const name=clean(g.name,120),phone=normalizePhone(g.phone),email=clean(g.email,160);need(name&&phone&&(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),400,'Valid name and phone required for each guest');let c;do{c=code()}while(ticketByCode(s,c));const claim=random(24),id=random(8);const t={id,code:c,name,phone,email,reference:ref,type:b.amount===0?'complimentary':'paid',claimHash:await hash(claim),claimExpires:now()+30*86400000,sessionHash:null,sessionExpires:0,generation:1,revoked:false,checkedIn:null,consent:false,nickname:'',interests:[],goal:'',participation:''};const key=await newPrivateKey(env,t);s.tickets.push(t);passes.push({id,code:c,name,phone,email,claim,key})}
    s.payments.push({reference:ref,amount:b.amount,quantity:passes.length,verifiedAt:now()});if(s.seating&&!s.seating.published)s.seating.dirty=true;else if(s.seating?.published){try{s.seating=seatingPlan(s,{rows:s.seating.rows,perRow:s.seating.perRow,seed:s.seating.seed??42})}catch(e){if(!(e instanceof Fault)||e.status!==409)throw e}}if(walk){const t=s.tickets.find(x=>x.id===passes[0].id);if(features(s).seating&&s.seating){if(!s.seating.published)s.seating=seatingPlan(s,{rows:s.seating.rows,perRow:s.seating.perRow,seed:s.seating.seed??42});need(s.seating.slots.includes(t.id),409,'No safe seat available. Payment not recorded.')}t.checkedIn=now();audit(s,staffId?role+'#'+staffId:role,'scan',t.id);out={passes,ticket:viewTicket(t),seat:guestSeat(s,t)}}else out={passes};if(!s.round)invalidate(s);audit(s,staffId?role+'#'+staffId:role,action,ref);status=201
  }else if(action==='claim'){const t=ticketByCode(s,b.code);if(t&&!t.revoked&&cookieValue(request,slug)){try{const current=await sessionGuest(s,request,slug);if(current.id===t.id)return json({claimed:true,reopened:true})}catch{}}need(t&&!t.revoked&&t.claimHash&&t.claimExpires>now()&&typeof b.token==='string'&&/^[a-f0-9]{48}$/.test(b.token)&&same(t.claimHash,await hash(b.token)),401,'Invalid or expired private link; ask the team for help');const session=random(24),sessionHash=await hash(session);if(!await saveClaim(db,env,slug,s,t,sessionHash,now()))continue;return json({claimed:true},200,{'Set-Cookie':sessionCookie(slug,session,env.PASS_LOCAL==='1')})
  }else if(action==='assist'){authorize(role,'issuer');need(b.confirmed===true,400,'Verify the guest identity before issuing a temporary code');const t=ticketByCode(s,b.code);need(t&&!t.revoked,404,'Active pass not found');const key=privateKey();t.assistHash=await privateDigest(env,key);t.assistExpires=now()+ASSIST_TTL;out={key,expiresAt:t.assistExpires};audit(s,staffId?role+'#'+staffId:role,'assist-issue',t.id)
  }else if(action==='recover'||action==='revoke'){authorize(role,action==='recover'?'issuer':'admin');const t=ticketByCode(s,b.code);need(t&&!t.revoked,404,'Active pass not found');t.generation++;t.sessionHash=null;t.sessionExpires=0;t.claimHash=null;t.claimExpires=0;t.recovery=null;clearPrivateKey(t);removeSignals(s,t.id);
    if(action==='revoke'){t.revoked=true;if(s.seating){if(!s.seating.published)s.seating.dirty=true;else{const i=s.seating.slots.indexOf(t.id);if(i>=0)s.seating.slots[i]=null;s.seating.metrics=null}}t.consent=false;t.playConsent=false;t.followUpConsent=false;t.helpConsent=false;t.helpNeed='';t.helpOffer='';t.interests=[];t.nickname='';t.goal='';t.participation='';for(const p of allPolls(s))delete p.votes[t.id];if(s.poll)delete s.poll.votes[t.id];if(s.round&&s.plan)trimFuture(s);else invalidate(s);out={revoked:true}}else{let replacement;do{replacement=code()}while(ticketByCode(s,replacement));t.code=replacement;const claim=random(24);t.claimHash=await hash(claim);t.claimExpires=now()+30*86400000;const key=await newPrivateKey(env,t);out={pass:{id:t.id,code:t.code,name:t.name,phone:t.phone,email:t.email,claim,key}}}audit(s,staffId?role+'#'+staffId:role,action,t.id)
  }else if(action==='scan-preview'){authorize(role,'scanner');const a=clean(b.admission,120),short=!a.includes('.'),t=short?ticketByCode(s,a):s.tickets.find(t=>t.id===a.split('.')[0]&&!t.revoked);need(t&&!t.revoked&&(short||same(a,await admission(env,slug,t))),404,'Invalid or wrong-event admission pass');need(!t.checkedIn,409,'Already checked in');return json({ticket:viewTicket(t),seat:guestSeat(s,t)})
  }else if(action==='scan'){authorize(role,'scanner');const a=clean(b.admission,120);const short=!a.includes('.');const id=a.split('.')[0],t=short?ticketByCode(s,a):s.tickets.find(t=>t.id===id&&!t.revoked);need(t&&!t.revoked&&(short||same(a,await admission(env,slug,t))),404,'Invalid or wrong-event admission pass');if(short)need(b.confirmed===true,400,'Confirm the guest identity before check-in');need(!t.checkedIn,409,'Already checked in');need(!s.completedAt,409,'Event is completed');t.checkedIn=now();if(!s.round&&s.plan?.mode==='checked-in')invalidate(s);audit(s,staffId?role+'#'+staffId:role,'scan',t.id);out={ticket:viewTicket(t),seat:guestSeat(s,t)}
  }else if(action==='plan'){authorize(role,'host');need(features(s).groups,409,'Groups are switched off for this event. Turn them on in Event settings.');need(['booked','checked-in'].includes(b.mode)&&Number.isInteger(b.size)&&b.size>=2&&b.size<=12&&Number.isInteger(b.rounds)&&b.rounds>=1&&b.rounds<=12,400,'Choose valid group size and rounds');need(!s.round,409,'Published rounds are locked; schedule changes require a later Flow release');const guests=active(s).filter(t=>b.mode==='booked'||t.checkedIn).map(t=>({id:t.id,optIn:t.consent,interests:t.interests,goal:t.goal,participation:t.participation}));need(guests.length>=2,409,'At least two eligible guests required');const ids=new Set(guests.map(t=>t.id)),avoid=s.blocks.filter(p=>p.every(x=>ids.has(x)));need(b.engine===undefined||['legacy','oago9'].includes(b.engine),400,'Choose a valid planner');const selected=guests.map(g=>{const t=s.tickets.find(t=>t.id===g.id);return {...g,helpConsent:t.helpConsent===true,helpNeed:t.helpNeed,helpOffer:t.helpOffer}});const result=b.engine==='oago9'?planOago10(selected,avoid,b.size,b.rounds,42,[],s.plan?.mode===b.mode&&s.groupDefaults?.size===b.size?s.plan.schedule:[],b.mode==='checked-in'?seatNeighborPairs(s.seating,guests):[]):interestPlan(guests,avoid,b.size,b.rounds,42,[],[],b.mode==='checked-in'?seatNeighborPairs(s.seating,guests):[],true);need(result.ok,409,result.error);s.groupDefaults={...s.groupDefaults,size:b.size,rounds:b.rounds};s.planRevision=(s.planRevision??s.plan?.revision??0)+1;s.plan={...result,mode:b.mode,revision:s.planRevision};out={plan:s.plan};audit(s,staffId?role+'#'+staffId:role,'plan',b.mode)
  }else if(action==='repair-plan'){authorize(role,'host');need(features(s).groups,409,'Groups are switched off for this event.');const prefix=s.publishedHistory||s.plan?.schedule.slice(0,s.round)||[];need(s.round>0&&prefix.length===s.round,409,'No published round history available');need(Number.isInteger(b.size)&&b.size>=2&&b.size<=12&&Number.isInteger(b.rounds)&&b.rounds>=1&&b.rounds+s.round<=12,400,'Choose remaining rounds (12 total maximum)');const guests=active(s).filter(t=>t.checkedIn).map(t=>({id:t.id,optIn:t.consent,interests:t.interests,goal:t.goal,participation:t.participation}));need(guests.length>=2,409,'At least two checked-in guests required');const ids=new Set(guests.map(t=>t.id));need(b.engine===undefined||['legacy','oago9'].includes(b.engine),400,'Choose a valid planner');const avoid=s.blocks.filter(p=>p.every(x=>ids.has(x))),selected=guests.map(g=>{const t=s.tickets.find(t=>t.id===g.id);return {...g,helpConsent:t.helpConsent===true,helpNeed:t.helpNeed,helpOffer:t.helpOffer}});const result=b.engine==='oago9'?planOago10(selected,avoid,b.size,b.rounds,42,prefix,s.plan?.schedule.slice(s.round)||[],seatNeighborPairs(s.seating,guests)):interestPlan(guests,avoid,b.size,b.rounds,42,prefix,s.plan?.schedule.slice(s.round)||[],seatNeighborPairs(s.seating,guests),true);need(result.ok,409,result.error);s.groupDefaults={...s.groupDefaults,size:b.size,rounds:s.round+b.rounds};s.planRevision=(s.planRevision??s.plan?.revision??0)+1;s.plan={...result,schedule:[...prefix,...result.schedule],mode:'checked-in',repaired:true,revision:s.planRevision};s.roundEndsAt=null;s.roundPaused=true;out={plan:s.plan};audit(s,staffId?role+'#'+staffId:role,'repair-plan',String(s.round))
  }else if(action==='publish'){authorize(role,'host');need(!s.activity?.oagoGroups||s.activity.endsAt<=now(),409,'End the conversation activity first');need(s.plan?.mode==='checked-in'&&Number.isInteger(b.round)&&b.round===s.round+1&&b.round<=s.plan.schedule.length,409,'Generate a checked-in plan and publish the next round');need(Number.isSafeInteger(b.expectedRevision)&&b.expectedRevision===(s.plan.revision??0),409,'Groups have changed. Refresh and review the latest plan.');const minutes=b.minutes===undefined?5:b.minutes;need(Number.isInteger(minutes)&&minutes>=1&&minutes<=60,400,'Choose a round duration from 1 to 60 minutes');s.groupDefaults={...s.groupDefaults,minutes};s.round=b.round;s.roundPaused=false;s.roundEndsAt=now()+minutes*60000;s.publishedHistory=structuredClone(s.plan.schedule.slice(0,s.round));out={round:s.round,endsAt:s.roundEndsAt};audit(s,staffId?role+'#'+staffId:role,'publish',String(s.round))
  }else if(action==='poll-delete'){authorize(role,'host');need(b.confirmed===true,400,'Confirm permanent question deletion');const polls=allPolls(s),p=polls.find(p=>p.id===b.pollId);need(p,404,'Poll not found');s.polls=polls.filter(x=>x.id!==p.id);if(s.poll?.id===p.id)s.poll=s.polls.at(-1)||null;audit(s,staffId?role+'#'+staffId:role,'poll-delete',p.id);out={deleted:true}
  }else if(action==='poll-close'){authorize(role,'host');const p=allPolls(s).find(p=>p.id===b.pollId);need(p,404,'Poll not found');p.closedAt=now();s.polls=allPolls(s);if(s.poll?.id===p.id)s.poll=p;audit(s,staffId?role+'#'+staffId:role,'poll-close',p.id);out={poll:questionView(p)}
  }else if(action==='poll'||action==='poll-add'){authorize(role,'host');need(features(s).questions,409,'Live questions are switched off for this event.');const question=clean(b.question,160),options=Array.isArray(b.options)?b.options.map(x=>clean(x,80)):[];need(question&&options.length>=2&&options.length<=6&&options.every(Boolean)&&new Set(options).size===options.length,400,'Question and 2–6 distinct choices required');const duration=b.duration===undefined?300:b.duration;need(Number.isInteger(duration)&&duration>=10&&duration<=86400,400,'Choose a voting duration from 10 seconds to 24 hours');const previous=allPolls(s);if(action==='poll-add')need(previous.filter(p=>!pollClosed(p)).length<6,409,'Close an active question before publishing another (maximum six open)');need(previous.length<100,409,'Maximum 100 questions per test event');need(!s.completedAt,409,'Event is completed');if(action==='poll')for(const p of previous)if(!pollClosed(p))p.closedAt=now();s.poll={id:random(8),question,options,votes:{},closesAt:now()+duration*1000};s.polls=[...previous,s.poll];out={poll:pollView(s)};audit(s,staffId?role+'#'+staffId:role,'poll',s.poll.id)
  }else{
    const t=await sessionGuest(s,request,slug);
    if(tries===0&&['profile','block','private-key'].includes(action))await limitBucket(db,env,'guest-write|'+slug+'|'+t.id+'|'+action,action==='private-key'?6:30,'Too many updates. Please try again shortly.');
    if(action==='profile'){need(typeof b.consent==='boolean',400,'Choose whether to share interests');const was={consent:t.consent===true,help:t.helpConsent===true,helpNeed:t.helpNeed||'',helpOffer:t.helpOffer||'',interests:[...(t.interests||[])]};if(!b.consent){t.consent=false;t.playConsent=false;t.followUpConsent=false;t.helpConsent=false;t.helpNeed='';t.helpOffer='';t.interests=[];t.nickname='';t.goal='';t.participation='';removeSignals(s,t.id);if(s.plan?.mode==='booked')invalidate(s)}else{need(Array.isArray(b.interests)&&b.interests.length<=12&&b.interests.every(x=>TAGS.has(x)),400,'Use the available interest choices');need(!b.goal||GOALS.has(b.goal),400,'Invalid goal');need(!b.participation||PREFS.has(b.participation),400,'Invalid participation choice');t.consent=true;t.nickname=clean(b.nickname,40);t.interests=[...new Set([...b.interests,...customTags(b.customInterests)])];t.goal=b.goal||'';t.participation=b.participation||'';for(const k of ['playConsent','followUpConsent']){need(b[k]===undefined||typeof b[k]==='boolean',400,'Choose your optional activity preferences');if(b[k]!==undefined)t[k]=b[k]}need(b.helpConsent===undefined||typeof b.helpConsent==='boolean',400,'Choose whether to share help preferences');need(!b.helpConsent||[b.helpNeed||'',b.helpOffer||''].every(x=>x===''||HELP_TOPICS.includes(x)),400,'Choose an available help topic');if(b.helpConsent!==undefined){t.helpConsent=b.helpConsent===true;t.helpNeed=t.helpConsent?b.helpNeed||'':'';t.helpOffer=t.helpConsent?b.helpOffer||'':''}}t.profileSavedAt=now();if(s.seating&&!s.seating.published)s.seating.dirty=true;if(s.plan){if(!s.round)invalidate(s);else if(s.plan.engine==='oago9'&&(was.consent&&!t.consent||was.help&&(t.helpConsent!==true||was.helpNeed!==(t.helpNeed||'')||was.helpOffer!==(t.helpOffer||''))||was.interests.some(x=>!t.interests.includes(x))))trimFuture(s)}out={profile:profile(t)};audit(s,'guest','profile',t.id)
    }else if(action==='interest'){const other=s.tickets.find(x=>x.id===b.target);need(canConnect(s,t,other)&&typeof b.on==='boolean',403,'Introduction not available');s.signals=s.signals.filter(p=>!(p[0]===t.id&&p[1]===other.id));if(b.on)s.signals.push([t.id,other.id]);out={saved:true}
    }else if(action==='block'){const other=s.tickets.find(x=>x.id===b.target&&!x.revoked);need(other&&other.id!==t.id,400,'Invalid guest');if(s.blocks.some(p=>pair(...p)===pair(t.id,other.id)))return json({saved:true});s.blocks.push([t.id,other.id]);s.signals=s.signals.filter(p=>pair(...p)!==pair(t.id,other.id));if(s.seating){const x=s.seating,a=x.slots.indexOf(t.id),b=x.slots.indexOf(other.id);if(a>=0&&b>=0&&Math.floor(a/x.perRow)===Math.floor(b/x.perRow)){x.slots[a]=null;x.slots[b]=null;x.metrics=null;x.dirty=!x.published;x.updated=now()}}const together=r=>r?.some(g=>g.includes(t.id)&&g.includes(other.id));if(s.round&&together(s.plan?.schedule?.[s.round-1]))invalidate(s);else if(s.plan?.schedule?.slice(s.round).some(together)){if(s.round)trimFuture(s);else invalidate(s)}out={saved:true};audit(s,'guest','block',t.id)
    }else if(action==='vote'){const p=allPolls(s).find(p=>p.id===b.pollId);need(features(s).questions&&t.checkedIn&&p&&!pollClosed(p)&&Number.isInteger(b.option)&&b.option>=0&&b.option<p.options.length,409,'Voting is closed or unavailable');if(s.pilotBaseline){p.votes[t.id]=b.option;if(s.poll?.id===p.id)s.poll=p;const ack=questionView(p,t);delete ack.counts;out={poll:ack}}else{if(!await saveVote(db,env,slug,s,t,p,b.option))continue;p.votes[t.id]=b.option;const ack=questionView(p,t);delete ack.counts;return json({poll:ack})}
    }else if(action==='private-key'){need(b.confirmed===true,400,'Confirm creating a new private code');const key=await newPrivateKey(env,t);t.passkeys=null;t.assistHash=null;t.assistExpires=0;t.claimHash=null;t.claimExpires=0;t.recovery=null;const session=random(24);t.sessionHash=await hash(session);t.sessionExpires=now()+30*86400000;t.generation++;headers['Set-Cookie']=sessionCookie(slug,session,env.PASS_LOCAL==='1');out={key,expiresAt:t.privateKeyExpires};audit(s,'guest','key-rotate',t.id)
    }else if(action==='logout'){t.sessionHash=null;t.sessionExpires=0;headers['Set-Cookie']=sessionCookie(slug,'',env.PASS_LOCAL==='1',0);out={signedOut:true}}
    else throw new Fault(404,'Not found')
  }
  // A private choice can end the affected bonus chat. Never reseat anyone
  // or cancel unrelated conversations because a guest edited a profile.
  if(s.activity?.oagoGroups&&['profile','revoke','block'].includes(action)){
   const allowed=new Set(active(s).filter(t=>t.checkedIn&&t.consent===true&&t.playConsent===true).map(t=>t.id));
   const blocked=new Set(s.blocks.map(p=>pair(...p)));
   const groups=s.activity.oagoGroups.filter(g=>g.every((id,i)=>allowed.has(id)&&!g.slice(0,i).some(other=>blocked.has(pair(id,other)))));
   s.activity=groups.length?{...s.activity,oagoGroups:groups}:null;
  }
  if(s.seating&&['issue','walk-in','scan','profile','revoke','block','seat-plan','seat-refresh','seat-publish','seat-move','seat-policy'].includes(action)){
   s.seating.revision=seatRevision+1;
   if(out.seating)out.seating.revision=s.seating.revision;
  }
  if(changed){const result=await q(db,'UPDATE pass_events SET state=?,version=version+1 WHERE slug=? AND version=?',JSON.stringify(s),slug,Number(row.version)).run();if(result.meta.changes!==1){await new Promise(resolve=>setTimeout(resolve,Math.min(100,2**tries)+Math.floor(Math.random()*65)));continue}}return json(out,status,headers)
 }throw new Fault(409,'Another change was saved; please retry');
 }catch(e){return json({error:e instanceof Fault?e.message:'The service could not complete the request'},e instanceof Fault?e.status:500)}
 },async scheduled(_controller,env,ctx){const db=env.PASS_DB||(env.DATABASE_URL?neonRoomDb(env.DATABASE_URL):null);if(db)ctx.waitUntil(Promise.all([q(db,'DELETE FROM pass_claim_limits WHERE expires_at<=?',now()).run(),q(db,'DELETE FROM pass_passports WHERE expires_at<=?',now()).run(),q(db,'DELETE FROM pass_staff_sessions WHERE expires_at<=?',now()).run()]))}}
}
