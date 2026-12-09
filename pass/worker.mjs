import {neonRoomDb} from '../connection/neon-adapter.mjs';
import {interestPlan,suggest} from './intelligence.mjs';
const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ', encoder=new TextEncoder();
const TAGS=new Set('music finance technology design business photography travel movies books sports fashion food'.split(' ')),GOALS=new Set(['meet','fun','professional','try','present']),PREFS=new Set(['present','observe','games','conversation']);
const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async x=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(x)));
const sign=async(k,x)=>hex(await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',encoder.encode(k),{name:'HMAC',hash:'SHA-256'},false,['sign']),encoder.encode(x)));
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
const audit=(s,role,action,detail)=>{s.audit.push({at:now(),role,action,detail});need(s.audit.length<=10000,507,'Audit capacity reached; archive before continuing')};
const roleFor=(request,env)=>{const k=request.headers.get('Authorization')?.replace(/^Bearer /,'');if(!k)return null;for(const r of ['admin','issuer','scanner','host'])if(env['PASS_'+r.toUpperCase()+'_KEY']&&same(k,env['PASS_'+r.toUpperCase()+'_KEY']))return r;return null};
const authorize=(role,...roles)=>need(role&&(role==='admin'||roles.includes(role)),403,'Staff access required');
const sessionCookie=(slug,token,local,maxAge=604800)=>'os_pass_'+slug.replace(/-/g,'_')+'='+token+'; Path=/api/pass/'+slug+'/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(local?'':'; Secure');
const cookieValue=(request,slug)=>request.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith('os_pass_'+slug.replace(/-/g,'_')+'='))?.split('=')[1];
const sessionGuest=async(s,request,slug)=>{const token=cookieValue(request,slug);need(token&&/^[a-f0-9]{48}$/.test(token),401,'Open your private pass link or ask the team for help');const h=await hash(token);const t=s.tickets.find(t=>!t.revoked&&t.sessionHash&&t.sessionExpires>now()&&same(t.sessionHash,h));need(t,401,'Open your private pass link or ask the team for help');return t};
const ticketByCode=(s,c)=>s.tickets.find(t=>normalize(t.code)===normalize(c));
const publicEvent=s=>({title:s.title,edition:s.edition,venue:s.venue,programme:s.programme});
const active=s=>s.tickets.filter(t=>!t.revoked);
const viewTicket=t=>({id:t.id,code:t.code,name:t.name,checkedIn:!!t.checkedIn,revoked:!!t.revoked,type:t.type});
const pollView=(s,t)=>s.poll?{id:s.poll.id,question:s.poll.question,options:s.poll.options,counts:s.poll.options.map((_,i)=>Object.values(s.poll.votes).filter(v=>v===i).length),...(t?{myVote:s.poll.votes[t.id]??null}:{})}:null;
const profile=t=>({consent:t.consent,nickname:t.nickname,interests:t.interests,goal:t.goal,participation:t.participation});
const admission=async(env,slug,t)=>t.id+'.'+(await sign(env.PASS_SECRET,slug+'|admission|'+t.id+'|'+t.generation)).slice(0,40);
function invalidate(s){s.plan=null;}
function removeSignals(s,id){s.signals=s.signals.filter(p=>!p.includes(id))}
function canConnect(s,a,b){return a&&b&&a.id!==b.id&&!a.revoked&&!b.revoked&&a.checkedIn&&b.checkedIn&&a.consent&&b.consent&&!s.blocks.some(p=>pair(...p)===pair(a.id,b.id))}
async function guestView(s,t,env,slug){
 const group=s.plan?.mode==='checked-in'&&s.round>0?s.plan.schedule[s.round-1]?.find(g=>g.includes(t.id))||[]:[];
 const matches=s.tickets.filter(b=>canConnect(s,t,b)&&s.signals.some(p=>p[0]===t.id&&p[1]===b.id)&&s.signals.some(p=>p[0]===b.id&&p[1]===t.id)).map(b=>({id:b.id,alias:b.nickname||b.code}));
 return {event:publicEvent(s),ticket:viewTicket(t),profile:profile(t),admission:await admission(env,slug,t),round:group.length?s.round:0,paused:!!s.round&&!s.plan,group:group.map(id=>({id,alias:id===t.id?'You':s.tickets.find(x=>x.id===id)?.code||id})),recommendations:suggest(t,s.tickets,s.blocks,s.signals),matches,poll:t.checkedIn?pollView(s,t):null};
}
const hostView=s=>({event:publicEvent(s),booked:active(s).length,checkedIn:active(s).filter(t=>t.checkedIn).length,profiled:active(s).filter(t=>t.consent).length,plan:s.plan,round:s.round,paused:!!s.round&&!s.plan,pendingLate:s.plan?.mode==='checked-in'&&s.round?active(s).filter(t=>t.checkedIn&&!s.plan.schedule[0].flat().includes(t.id)).length:0,poll:pollView(s),guests:active(s).map(t=>({id:t.id,code:t.code,checkedIn:!!t.checkedIn}))});
async function throttle(db,env,request,slug){const minute=Math.floor(now()/60000),ip=request.headers.get('CF-Connecting-IP')||'local';const bucket=await sign(env.PASS_SECRET,slug+'|claim|'+ip+'|'+minute);
 await q(db,'INSERT INTO pass_claim_limits(bucket,attempts,expires_at) VALUES(?,?,?) ON CONFLICT(bucket) DO UPDATE SET attempts=pass_claim_limits.attempts+1',bucket,1,now()+120000).run();const row=await q(db,'SELECT attempts FROM pass_claim_limits WHERE bucket=?',bucket).first();need(Number(row.attempts)<=12,429,'Too many attempts; try again later');
}
export function createPassWorker(assets={}){
 return {async fetch(request,env){
 try{const u=new URL(request.url),path=u.pathname;if(path==='/pass'||path==='/pass/team')return Response.redirect(u.origin+path+'/'+u.search,308);
 if(!path.startsWith('/api/pass/')){const asset=assets[path];if(!asset)return new Response('Not found',{status:404});return new Response(request.method==='HEAD'?null:asset[0],{headers:{'Content-Type':asset[1],'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}})}
 const parts=path.match(/^\/api\/pass\/([a-z0-9][a-z0-9-]{0,39})\/([a-z-]+)$/);need(parts,404,'Not found');const [,slug,action]=parts;
 need(env.PASS_SECRET&&env.PASS_SECRET.length>=32&&(env.PASS_DB||env.DATABASE_URL),503,'Pass is not configured');const db=env.PASS_DB||neonRoomDb(env.DATABASE_URL),role=roleFor(request,env);
 need(['GET','POST'].includes(request.method),405,'Method not allowed');let b={};if(request.method==='POST'){need(request.headers.get('Origin')===u.origin,403,'Request origin rejected');need(request.headers.get('Content-Type')?.startsWith('application/json'),415,'Use JSON');const raw=await request.text();need(raw.length<=24000,413,'Request too large');try{b=JSON.parse(raw)}catch{throw new Fault(400,'Invalid request')};need(b&&typeof b==='object'&&!Array.isArray(b),400,'Invalid request')}
 if(action==='create'){need(request.method==='POST',405,'Method not allowed');authorize(role,'admin');const title=clean(b.title,100),edition=clean(b.edition,30);need(title&&edition,400,'Event title and edition required');const s={title,edition,venue:clean(b.venue,200),programme:clean(b.programme,1000),tickets:[],payments:[],blocks:[],signals:[],plan:null,round:0,poll:null,audit:[]};audit(s,role,'create',slug);const r=await q(db,'INSERT INTO pass_events(slug,version,state) VALUES(?,0,?) ON CONFLICT(slug) DO NOTHING',slug,JSON.stringify(s)).run();need(r.meta.changes===1,409,'Event already exists');return json({event:publicEvent(s)},201)}
 if(action==='claim'){need(request.method==='POST',405,'Method not allowed');await throttle(db,env,request,slug)}
 for(let tries=0;tries<12;tries++){
  const row=await q(db,'SELECT version,state FROM pass_events WHERE slug=?',slug).first();need(row,role?404:401,role?'Event not found':'Open your private pass link or ask the team for help');const s=JSON.parse(row.state);let out={},status=200,headers={};let changed=true;
  if(request.method==='GET'){
   if(action==='workspace'){authorize(role,'issuer','scanner','host');const list=active(s);return json({event:publicEvent(s),role,booked:list.length,checkedIn:list.filter(t=>t.checkedIn).length,profiled:list.filter(t=>t.consent).length,round:s.round})}
   if(action==='dashboard'){const t=await sessionGuest(s,request,slug);return json(await guestView(s,t,env,slug))}
   if(action==='host'){authorize(role,'host');return json(hostView(s))}
   if(action==='records'){authorize(role,'issuer');return json({event:publicEvent(s),tickets:s.tickets.map(t=>({...viewTicket(t),phone:t.phone,reference:t.reference})),payments:s.payments.map(p=>({...p})),auditCount:s.audit.length})}
   throw new Fault(404,'Not found')
  }
  if(action==='issue'){authorize(role,'issuer');const ref=clean(b.reference,100).toUpperCase();need(ref&&b.verified===true&&Array.isArray(b.guests)&&b.guests.length>=1&&b.guests.length<=12&&Number.isSafeInteger(b.amount)&&b.amount>=0&&b.amount<=100000000,400,'Verified reference, amount and 1–12 guests required');need(!s.payments.some(p=>p.reference===ref),409,'Payment reference already issued; find the existing pass');need(s.tickets.length+b.guests.length<=200,409,'Pilot capacity is 200 tickets');
    const passes=[];for(const g of b.guests){const name=clean(g.name,120),phone=normalizePhone(g.phone),email=clean(g.email,160);need(name&&phone&&(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),400,'Valid name and phone required for each guest');let c;do{c=code()}while(ticketByCode(s,c));const claim=random(24),id=random(8);const t={id,code:c,name,phone,email,reference:ref,type:b.amount===0?'complimentary':'paid',claimHash:await hash(claim),claimExpires:now()+7*86400000,sessionHash:null,sessionExpires:0,generation:1,revoked:false,checkedIn:null,consent:false,nickname:'',interests:[],goal:'',participation:''};s.tickets.push(t);passes.push({id,code:c,name,phone,email,claim})}
    s.payments.push({reference:ref,amount:b.amount,quantity:passes.length,verifiedAt:now()});if(!s.round)invalidate(s);audit(s,role,'issue',ref);out={passes};status=201
  }else if(action==='claim'){const t=ticketByCode(s,b.code);need(t&&!t.revoked&&t.claimHash&&t.claimExpires>now()&&typeof b.token==='string'&&/^[a-f0-9]{48}$/.test(b.token)&&same(t.claimHash,await hash(b.token)),401,'Invalid or expired private link; ask the team for help');const session=random(24);t.sessionHash=await hash(session);t.sessionExpires=now()+7*86400000;t.claimHash=null;t.claimExpires=0;headers['Set-Cookie']=sessionCookie(slug,session,env.PASS_LOCAL==='1');out={claimed:true};audit(s,'guest','claim',t.id)
  }else if(action==='recover'||action==='revoke'){authorize(role,action==='recover'?'issuer':'admin');const t=ticketByCode(s,b.code);need(t&&!t.revoked,404,'Active pass not found');t.generation++;t.sessionHash=null;t.sessionExpires=0;t.claimHash=null;t.claimExpires=0;removeSignals(s,t.id);
    if(action==='revoke'){t.revoked=true;t.consent=false;t.interests=[];t.nickname='';t.goal='';t.participation='';if(s.poll)delete s.poll.votes[t.id];invalidate(s);out={revoked:true}}else{const claim=random(24);t.claimHash=await hash(claim);t.claimExpires=now()+7*86400000;out={pass:{id:t.id,code:t.code,name:t.name,phone:t.phone,email:t.email,claim}}}audit(s,role,action,t.id)
  }else if(action==='scan'){authorize(role,'scanner');const a=clean(b.admission,120);const id=a.split('.')[0],t=s.tickets.find(t=>t.id===id&&!t.revoked);need(t&&same(a,await admission(env,slug,t)),404,'Invalid or wrong-event admission pass');need(!t.checkedIn,409,'Already checked in');t.checkedIn=now();if(!s.round&&s.plan?.mode==='checked-in')invalidate(s);audit(s,role,'scan',t.id);out={ticket:viewTicket(t)}
  }else if(action==='plan'){authorize(role,'host');need(['booked','checked-in'].includes(b.mode)&&Number.isInteger(b.size)&&b.size>=2&&b.size<=12&&Number.isInteger(b.rounds)&&b.rounds>=1&&b.rounds<=12,400,'Choose valid group size and rounds');need(!s.round,409,'Published rounds are locked; schedule changes require a later Flow release');const guests=active(s).filter(t=>b.mode==='booked'||t.checkedIn).map(t=>({id:t.id,optIn:t.consent,interests:t.interests}));need(guests.length>=2,409,'At least two eligible guests required');const ids=new Set(guests.map(t=>t.id)),avoid=s.blocks.filter(p=>p.every(x=>ids.has(x)));const result=interestPlan(guests,avoid,b.size,b.rounds,42);need(result.ok,409,result.error);s.plan={...result,mode:b.mode};out={plan:s.plan};audit(s,role,'plan',b.mode)
  }else if(action==='publish'){authorize(role,'host');need(s.plan?.mode==='checked-in'&&Number.isInteger(b.round)&&b.round===s.round+1&&b.round<=s.plan.schedule.length,409,'Generate a checked-in plan and publish the next round');s.round=b.round;out={round:s.round};audit(s,role,'publish',String(s.round))
  }else if(action==='poll'){authorize(role,'host');const question=clean(b.question,160),options=Array.isArray(b.options)?b.options.map(x=>clean(x,80)):[];need(question&&options.length>=2&&options.length<=6&&options.every(Boolean)&&new Set(options).size===options.length,400,'Question and 2–6 distinct choices required');s.poll={id:random(8),question,options,votes:{}};out={poll:pollView(s)};audit(s,role,'poll',s.poll.id)
  }else{
    const t=await sessionGuest(s,request,slug);
    if(action==='profile'){need(typeof b.consent==='boolean',400,'Choose whether to share interests');if(!b.consent){t.consent=false;t.interests=[];t.nickname='';t.goal='';t.participation='';removeSignals(s,t.id);if(s.plan?.mode==='booked')invalidate(s)}else{need(Array.isArray(b.interests)&&b.interests.length<=12&&b.interests.every(x=>TAGS.has(x)),400,'Use the available interest choices');need(!b.goal||GOALS.has(b.goal),400,'Invalid goal');need(!b.participation||PREFS.has(b.participation),400,'Invalid participation choice');t.consent=true;t.nickname=clean(b.nickname,40);t.interests=[...new Set(b.interests)];t.goal=b.goal||'';t.participation=b.participation||''}if(!s.round&&s.plan)invalidate(s);out={profile:profile(t)};audit(s,'guest','profile',t.id)
    }else if(action==='interest'){const other=s.tickets.find(x=>x.id===b.target);need(canConnect(s,t,other)&&typeof b.on==='boolean',403,'Introduction not available');s.signals=s.signals.filter(p=>!(p[0]===t.id&&p[1]===other.id));if(b.on)s.signals.push([t.id,other.id]);out={saved:true}
    }else if(action==='block'){const other=s.tickets.find(x=>x.id===b.target&&!x.revoked);need(other&&other.id!==t.id,400,'Invalid guest');if(!s.blocks.some(p=>pair(...p)===pair(t.id,other.id)))s.blocks.push([t.id,other.id]);s.signals=s.signals.filter(p=>pair(...p)!==pair(t.id,other.id));invalidate(s);out={saved:true};audit(s,'guest','block',t.id)
    }else if(action==='vote'){need(t.checkedIn&&s.poll&&b.pollId===s.poll.id&&Number.isInteger(b.option)&&b.option>=0&&b.option<s.poll.options.length,409,'This poll is not available');s.poll.votes[t.id]=b.option;out={poll:pollView(s,t)}
    }else if(action==='logout'){t.sessionHash=null;t.sessionExpires=0;headers['Set-Cookie']=sessionCookie(slug,'',env.PASS_LOCAL==='1',0);out={signedOut:true}}
    else throw new Fault(404,'Not found')
  }
  if(changed){const result=await q(db,'UPDATE pass_events SET state=?,version=version+1 WHERE slug=? AND version=?',JSON.stringify(s),slug,Number(row.version)).run();if(result.meta.changes!==1)continue}return json(out,status,headers)
 }throw new Fault(409,'Another change was saved; please retry');
 }catch(e){return json({error:e instanceof Fault?e.message:'The service could not complete the request'},e instanceof Fault?e.status:500)}
 },async scheduled(_controller,env,ctx){const db=env.PASS_DB||(env.DATABASE_URL?neonRoomDb(env.DATABASE_URL):null);if(db)ctx.waitUntil(q(db,'DELETE FROM pass_claim_limits WHERE expires_at<=?',now()).run())}}
}
