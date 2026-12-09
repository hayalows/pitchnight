// Connection pilot: separate, optional D1 binding. Never use subscriber or analytics DB.
const CONNECT_TTL=48*60*60*1000;
const connectResponse=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const connectRandom=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("");
const connectHash=async(t)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))),b=>b.toString(16).padStart(2,"0")).join("");
const connectEqual=(a,b)=>{if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
const connectFail=(message,status=400)=>{const e=new Error(message);e.status=status;throw e};
const connectAssert=(x,m,s)=>{if(!x)connectFail(m,s)};
const connectGuest=(s,id)=>s.guests.find(g=>g.id===id&&!g.withdrawn);
const connectPair=(a,b)=>a<b?a+"|"+b:b+"|"+a;
const connectPairs=(s)=>s.blocks.map(p=>p.split("|"));
const connectInputs=s=>({guests:s.guests.filter(g=>g.joined&&!g.withdrawn).map(g=>({id:g.id,optIn:g.optIn,interests:g.interests})),avoid:connectPairs(s).filter(p=>p.every(id=>s.guests.some(g=>g.id===id&&g.joined&&!g.withdrawn))),signals:s.signals.map(p=>p.split("|")).filter(p=>p.every(id=>s.guests.some(g=>g.id===id&&g.joined&&!g.withdrawn)))});
function connectPoll(s,guest){if(!s.poll)return null;const counts=s.poll.options.map((_,i)=>Object.values(s.poll.votes).filter(v=>v===i).length);return {question:s.poll.question,options:s.poll.options,counts,...(guest?{myVote:s.poll.votes[guest.id]??null}:{})}}
function connectView(s,role,g){
  if(role==="host")return {role,room:s.room,expiresAt:s.expiresAt,guests:s.guests.filter(x=>!x.withdrawn).map(x=>({id:x.id,joined:x.joined})),plan:s.plan,round:s.round,poll:connectPoll(s)};
  const base={role,room:s.room,id:g.id,joined:g.joined,optIn:g.optIn,interests:g.interests,round:s.round,group:[],matches:[],recommendations:[],eligible:[],blockable:[],selected:[],poll:connectPoll(s,g)};
  if(!g.joined)return base;
  base.blockable=s.guests.filter(x=>x.joined&&!x.withdrawn&&x.id!==g.id&&!s.blocks.includes(connectPair(g.id,x.id))).map(x=>x.id);
  if(s.plan&&s.round>0)base.group=s.plan.schedule[s.round-1].find(group=>group.includes(g.id))||[];
  if(g.optIn){const inputs=connectInputs(s);base.matches=connectionExecute({action:"connections",...inputs}).pairs?.filter(p=>p.includes(g.id)).map(p=>p.find(x=>x!==g.id))||[];base.recommendations=connectionExecute({action:"recommend",...inputs,actor:g.id}).recommendations||[];base.eligible=s.guests.filter(x=>x.joined&&x.optIn&&!x.withdrawn&&x.id!==g.id&&!s.blocks.includes(connectPair(g.id,x.id))).map(x=>x.id);base.selected=s.signals.filter(p=>p.startsWith(g.id+"|")).map(p=>p.split("|")[1]).filter(id=>base.eligible.includes(id));}
  return base;
}
async function connectRead(request){
  connectAssert((request.headers.get("content-type")||"").includes("application/json"),"Use JSON",415);
  const reader=request.body?.getReader();connectAssert(reader,"Request body required");const decoder=new TextDecoder();let size=0,txt="";
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();connectFail("Request too large",413)}txt+=decoder.decode(value,{stream:true})}
  txt+=decoder.decode();let b;try{b=JSON.parse(txt)}catch{connectFail("Invalid JSON")};connectAssert(b&&typeof b==="object"&&!Array.isArray(b),"Invalid JSON object");return b;
}
async function connectionHandle(request,env){
 try{
  const db=env.OFFSCRIPT_CONNECTION_DB, key=env.OFFSCRIPT_CONNECTION_HOST_KEY;
  if(!db||!key)return connectResponse({error:"Live pilot is not configured. The local lab is available without a room."},503);
  const url=new URL(request.url),path=url.pathname,method=request.method;
  if(!["GET","POST"].includes(method))return connectResponse({error:"Method not allowed"},405);
  if(method==="POST"&&request.headers.get("origin")!==url.origin)return connectResponse({error:"Origin refused"},403);
  const token=request.headers.get("authorization")?.match(/^Bearer ([^\s]{1,256})$/)?.[1];
  if(!token)return connectResponse({error:"Room access token required"},401);
  const hash=await connectHash(token);
  if(path==="/api/connection/rooms"){
    if(method!=="POST")return connectResponse({error:"Method not allowed"},405);
    if(!connectEqual(hash,await connectHash(key)))return connectResponse({error:"Host authorization required"},403);
    const b=await connectRead(request),count=b.count;connectAssert(Number.isInteger(count)&&count>=2&&count<=200,"Use 2–200 invite codes");
    const room=connectRandom().slice(0,16),hostToken=connectRandom(),expiresAt=Date.now()+CONNECT_TTL,invites=Array.from({length:count},(_,i)=>({id:"P"+String(i+1).padStart(3,"0"),token:connectRandom()}));
    const guests=await Promise.all(invites.map(async g=>({id:g.id,tokenHash:await connectHash(g.token),joined:false,optIn:false,interests:[],withdrawn:false})));
    const s={room,hostHash:await connectHash(hostToken),expiresAt,guests,blocks:[],signals:[],plan:null,round:0,poll:null};
    await db.prepare("DELETE FROM connection_rooms WHERE expires_at <= ?").bind(Date.now()).run();
    await db.prepare("INSERT INTO connection_rooms (room, version, expires_at, state) VALUES (?, 0, ?, ?)").bind(room,expiresAt,JSON.stringify(s)).run();
    return connectResponse({room,hostToken,invites,expiresAt},201);
  }
  const room=path.match(/^\/api\/connection\/rooms\/([0-9a-f]{16})$/)?.[1];if(!room)return connectResponse({error:"Unknown room route"},404);
  const body=method==="POST"?await connectRead(request):null;
  for(let attempt=0;attempt<16;attempt++){
    const row=await db.prepare("SELECT version, state FROM connection_rooms WHERE room = ? AND expires_at > ?").bind(room,Date.now()).first();
    if(!row)return connectResponse({error:"Room not available"},404);
    const s=JSON.parse(row.state);const role=connectEqual(hash,s.hostHash)?"host":"guest";const g=role==="guest"?s.guests.find(x=>!x.withdrawn&&connectEqual(hash,x.tokenHash)):null;
    if(role==="guest"&&!g)return connectResponse({error:"Invalid room token"},401);
    if(method==="GET")return connectResponse(connectView(s,role,g));
    let close=false;
    const action=body.action;
    if(role==="host"){
      if(action==="plan"){const inputs=connectInputs(s);const result=connectionExecute({action:"plan",...inputs,size:body.size,rounds:body.rounds,seed:body.seed??42});connectAssert(result.ok,result.error||"Unable to plan");s.plan=result;s.round=0}
      else if(action==="round"){connectAssert(s.plan&&Number.isInteger(body.round)&&body.round>=1&&body.round<=s.plan.schedule.length,"Generate a valid schedule first");s.round=body.round}
      else if(action==="poll"){const q=body.question,o=body.options;connectAssert(typeof q==="string"&&q.trim().length>0&&q.length<=160&&Array.isArray(o)&&o.length>=2&&o.length<=6&&o.every(x=>typeof x==="string"&&x.trim().length>0&&x.length<=60)&&new Set(o.map(x=>x.trim())).size===o.length,"Use one question and 2–6 unique options");s.poll={question:q.trim(),options:o.map(x=>x.trim()),votes:{}}}
      else if(action==="close"){close=true}
      else connectFail("Host action not allowed",403);
    }else{
      if(action==="join"){connectAssert(Array.isArray(body.interests)&&body.interests.length<=8&&body.interests.every(x=>typeof x==="string"&&x.length<=32),"Use up to eight interests");connectAssert(typeof body.optIn==="boolean","Choose introduction preference");if(!g.joined){s.plan=null;s.round=0}g.joined=true;g.optIn=body.optIn;g.interests=[...new Set(body.interests.map(x=>x.trim().toLowerCase()).filter(Boolean))];if(!g.optIn)s.signals=s.signals.filter(p=>!p.split("|").includes(g.id))}
      else if(action==="withdraw"){g.withdrawn=true;g.tokenHash="";g.interests=[];g.optIn=false;s.signals=s.signals.filter(p=>!p.split("|").includes(g.id));s.blocks=s.blocks.filter(p=>!p.split("|").includes(g.id));if(s.poll)delete s.poll.votes[g.id];s.plan=null;s.round=0}
      else{
        connectAssert(g.joined,"Join first",403);
        if(action==="interest"){const target=connectGuest(s,body.target);connectAssert(g.optIn&&target?.joined&&target.optIn&&target.id!==g.id&&!s.blocks.includes(connectPair(g.id,target.id))&&typeof body.on==="boolean","Connection not available");const edge=g.id+"|"+target.id;s.signals=s.signals.filter(p=>p!==edge);if(body.on)s.signals.push(edge)}
        else if(action==="block"){const target=connectGuest(s,body.target);connectAssert(target?.joined&&target.id!==g.id,"Invalid participant");const edge=connectPair(g.id,target.id);if(!s.blocks.includes(edge)){s.blocks.push(edge);s.signals=s.signals.filter(p=>connectPair(...p.split("|"))!==edge);s.plan=null;s.round=0}}
        else if(action==="vote"){connectAssert(s.poll&&Number.isInteger(body.option)&&body.option>=0&&body.option<s.poll.options.length,"Vote not available");s.poll.votes[g.id]=body.option}
        else connectFail("Participant action not allowed",403);
      }
    }
    if(close){const result=await db.prepare("DELETE FROM connection_rooms WHERE room = ? AND version = ?").bind(room,row.version).run();if(result.meta.changes===1)return connectResponse({closed:true});continue}
    const result=await db.prepare("UPDATE connection_rooms SET state = ?, version = version + 1 WHERE room = ? AND version = ? AND expires_at > ?").bind(JSON.stringify(s),room,row.version,Date.now()).run();
    if(result.meta.changes===1)return connectResponse(action==="withdraw"?{withdrawn:true}:connectView(s,role,g));
  }
  return connectResponse({error:"Room changed during your request. Please retry."},409);
 }catch(e){return connectResponse({error:e.status?e.message:"Room temporarily unavailable"},e.status||500)}
}
