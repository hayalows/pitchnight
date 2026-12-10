import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';

// No passwords, biometrics or device PINs are transmitted. Each credential belongs
// to one ticket. Browser-bound, signed challenges are consumed durably before use.
export function makePasskeyHandler({need,json,q,sessionGuest,sign,same,random,hash,privateDigest,normalize,recoveryLimit,sessionCookie,audit,now}){
 const TTL=120000, MAX_CREDENTIALS=5;
 const enc=new TextEncoder(),dec=new TextDecoder();
 const b64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
 const list=t=>Array.isArray(t.passkeys)?t.passkeys:[];
 const credentialID=s=>typeof s==='string'&&s.length>0&&s.length<=2048&&/^[A-Za-z0-9_-]+$/.test(s);
 const deny=()=>json({error:'Passkey could not be verified. Try again or use your private code.'},401);
 function config(request,env){
  const u=new URL(request.url),local=env.PASS_LOCAL==='1';
  need(local?(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)):u.origin==='https://offscriptgh.com',403,'Passkeys are available on the official OffScript website.');
  return {origin:u.origin,rpID:local?u.hostname:'offscriptgh.com',local,cookie:local?'os_pk_local':'__Host-os_pk'};
 }
 const keyEpoch=(env,t)=>sign(env.PASS_SECRET,'offscript-passkey-key-epoch|'+(t.privateKeyHash||''));
 const handleFor=async(slug,t)=>Uint8Array.from((await hash('offscript-passkey-user-v1|'+slug+'|'+t.id)).match(/../g),v=>parseInt(v,16));
 async function makeChallenge(env,cfg,mode,challenge,extra={}){
  const p=b64(enc.encode(JSON.stringify({mode,challenge,nonce:random(16),expires:now()+TTL,...extra})));
  const sig=await sign(env.PASS_SECRET,'offscript-webauthn-v1|'+p);
  return cfg.cookie+'='+p+'.'+sig+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=120'+(cfg.local?'':'; Secure');
 }
 async function consume(db,env,request,cfg,mode){
  const cookies=(request.headers.get('Cookie')||'').split(/;\s*/).filter(x=>x.startsWith(cfg.cookie+'='));
  need(cookies.length===1,401,'Passkey request expired. Please try again.');
  const value=cookies[0].slice(cfg.cookie.length+1),parts=value.split('.');
  need(parts.length===2&&value.length<=4096,401,'Passkey request expired. Please try again.');
  const [p,sig]=parts;need(same(sig,await sign(env.PASS_SECRET,'offscript-webauthn-v1|'+p)),401,'Passkey request expired. Please try again.');
  let data;try{data=JSON.parse(dec.decode(unb64(p)))}catch{need(false,401,'Passkey request expired. Please try again.')}
  need(data.mode===mode&&Number.isSafeInteger(data.expires)&&data.expires>now()&&data.expires<=now()+TTL&&/^[a-f0-9]{32}$/.test(data.nonce)&&credentialID(data.challenge),401,'Passkey request expired. Please try again.');
  const bucket=await sign(env.PASS_SECRET,'offscript-webauthn-once|'+data.nonce);
  const inserted=await q(db,'INSERT INTO pass_claim_limits(bucket,attempts,expires_at) VALUES(?,?,?) ON CONFLICT(bucket) DO NOTHING',bucket,1,data.expires+60000).run();
  need(inserted.meta.changes===1,401,'Passkey request was already used. Please try again.');
  return data;
 }
 async function getTicket(db,request,slug){
  const row=await q(db,'SELECT version,state FROM pass_events WHERE slug=?',slug).first();
  need(row,401,'Open your private pass first.');
  const state=JSON.parse(row.state),ticket=await sessionGuest(state,request,slug);
  return {row,state,ticket};
 }
 async function confirmKey(db,env,request,slug,t,b){
  const ip=request.headers.get('CF-Connecting-IP')||'local';
  need(await recoveryLimit(db,env,'pk-manage-ip|'+ip,120,60000),429,'Too many attempts. Try again in a minute.');
  need(await recoveryLimit(db,env,'pk-manage-ticket|'+slug+'|'+t.id,12,300000),429,'Too many attempts. Try again in five minutes.');
  const key=typeof b.key==='string'&&b.key.length<=40?normalize(b.key):'';
  need(/^[0-9A-HJKMNP-TV-Z]{16}$/.test(key)&&t.privateKeyExpires>now()&&same(t.privateKeyHash,await privateDigest(env,key)),401,'Enter your current private OffScript code.');
 }
 async function save(db,slug,row,s){
  return (await q(db,'UPDATE pass_events SET state=?,version=version+1 WHERE slug=? AND version=?',JSON.stringify(s),slug,Number(row.version)).run()).meta.changes===1;
 }
 async function lookup(db,env,id){
  const local=env.PASS_LOCAL==='1';
  const predicate=local?"EXISTS (SELECT 1 FROM json_each(pass_events.state,'$.tickets') t, json_each(t.value,'$.passkeys') k WHERE json_extract(k.value,'$.id')=?)":"(jsonb_path_query_array(state::jsonb,'$.tickets[*].passkeys[*].id') @> CAST(? AS jsonb))";
  return q(db,'WITH matches AS (SELECT slug,version,state FROM pass_events WHERE '+predicate+' LIMIT 2) SELECT slug,version,state FROM matches WHERE (SELECT COUNT(*) FROM matches)=1',local?id:JSON.stringify([id])).first();
 }
 function checkResponse(b){
  const response=b.response;
  need(response&&credentialID(response.id)&&response.id===response.rawId&&response.type==='public-key'&&response.response&&typeof response.response.clientDataJSON==='string',401,'Passkey could not be verified.');
  let client;try{client=JSON.parse(dec.decode(unb64(response.response.clientDataJSON)))}catch{need(false,401,'Passkey could not be verified.')}
  need(client.crossOrigin!==true&&!client.topOrigin,401,'Cross-origin passkey requests are not allowed.');
  return response;
 }
 function view(t){return list(t).map((k,i)=>({id:k.id,label:'Passkey '+(i+1),createdAt:k.createdAt,lastUsedAt:k.lastUsedAt||null,backedUp:!!k.backedUp}));}
 return async function passkeyHandle(db,env,request,slug,action,b){
  const cfg=config(request,env);
  if(action==='passkey-list'&&slug!=='access'){need(request.method==='GET',405,'Method not allowed');const {ticket}=await getTicket(db,request,slug);return json({passkeys:view(ticket)});}
  need(request.method==='POST',405,'Method not allowed');
  const ip=request.headers.get('CF-Connecting-IP')||'local';
  need(await recoveryLimit(db,env,'pk-ip|'+action+'|'+ip,600,60000),429,'Too many requests. Try again in a minute.');
  if(slug==='access'&&action==='passkey-options'){
   const options=await generateAuthenticationOptions({rpID:cfg.rpID,allowCredentials:[],userVerification:'required',timeout:TTL});
   return json({options},200,{'Set-Cookie':await makeChallenge(env,cfg,'authenticate',options.challenge)});
  }
  if(slug==='access'&&action==='passkey-verify'){
   const challenge=await consume(db,env,request,cfg,'authenticate'),response=checkResponse(b);
   for(let tries=0;tries<4;tries++){
    const row=await lookup(db,env,response.id);if(!row)return deny();
    const s=JSON.parse(row.state),matches=s.tickets.filter(t=>!t.revoked&&list(t).some(k=>k.id===response.id));
    if(matches.length!==1)return deny();const t=matches[0],ks=list(t).filter(k=>k.id===response.id);if(ks.length!==1)return deny();const k=ks[0];
    const handle=response.response.userHandle;
    if(typeof handle!=='string'||!same(handle,b64(await handleFor(row.slug,t))))return deny();
    let verification;try{verification=await verifyAuthenticationResponse({response,expectedChallenge:challenge.challenge,expectedOrigin:cfg.origin,expectedRPID:cfg.rpID,requireUserVerification:true,credential:{id:k.id,publicKey:unb64(k.publicKey),counter:k.counter,transports:k.transports||[]}})}catch{return deny()}
    if(!verification.verified||now()>=challenge.expires)return deny();
    k.counter=verification.authenticationInfo.newCounter;k.lastUsedAt=now();k.backedUp=!!verification.authenticationInfo.credentialBackedUp;
    const session=random(24),at=now();Object.assign(t,{sessionHash:await hash(session),sessionExpires:at+30*86400000,claimedAt:at,claimHash:null,claimExpires:0,generation:t.generation+1,recovery:null,assistHash:null,assistExpires:0});
    audit(s,'guest','passkey-open',t.id);
    if(await save(db,row.slug,row,s))return json({opened:true,event:row.slug},200,{'Set-Cookie':sessionCookie(row.slug,session,cfg.local)});
   }
   return deny();
  }
  need(slug!=='access',404,'Not found');
  if(action==='passkey-register-options'){
   const {state,ticket:t}=await getTicket(db,request,slug);await confirmKey(db,env,request,slug,t,b);
   need(list(t).length<MAX_CREDENTIALS,409,'Remove an old passkey before adding another.');
   const options=await generateRegistrationOptions({rpName:'OffScript',rpID:cfg.rpID,userID:await handleFor(slug,t),userName:'OffScript '+slug+' '+t.id.slice(-6),userDisplayName:'OffScript '+String(state.edition||'Pass').slice(0,30),timeout:TTL,attestationType:'none',excludeCredentials:list(t).map(k=>({id:k.id,transports:k.transports||[]})),authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'},supportedAlgorithmIDs:[-7,-257]});
   return json({options},200,{'Set-Cookie':await makeChallenge(env,cfg,'register',options.challenge,{slug,ticket:t.id,session:t.sessionHash,generation:t.generation,keyEpoch:await keyEpoch(env,t)})});
  }
  if(action==='passkey-register-verify'){
   // Check session before consuming a ceremony; binding prevents cross-ticket enrollment.
   const challenge=await consume(db,env,request,cfg,'register'),response=checkResponse(b);
   need(challenge.slug===slug,401,'Passkey request expired. Please try again.');
   const first=await getTicket(db,request,slug);
   need(first.ticket.id===challenge.ticket&&same(first.ticket.sessionHash,challenge.session)&&first.ticket.generation===challenge.generation&&first.ticket.privateKeyExpires>now()&&same(challenge.keyEpoch,await keyEpoch(env,first.ticket)),401,'Passkey request expired. Please try again.');
   let verification;try{verification=await verifyRegistrationResponse({response,expectedChallenge:challenge.challenge,expectedOrigin:cfg.origin,expectedRPID:cfg.rpID,requireUserVerification:true,requireUserPresence:true,supportedAlgorithmIDs:[-7,-257]})}catch{return deny()}
   if(!verification.verified)return deny();
   const info=verification.registrationInfo,cred=info.credential;need(credentialID(cred.id)&&cred.id===response.id&&cred.publicKey?.length>0&&cred.publicKey.length<=2048,401,'Passkey could not be verified.');
   need(!await lookup(db,env,cred.id),409,'This passkey is already registered.');
   for(let tries=0;tries<4;tries++){
    const {row,state,ticket:t}=await getTicket(db,request,slug);
    need(t.id===challenge.ticket&&same(t.sessionHash,challenge.session)&&t.generation===challenge.generation&&t.privateKeyExpires>now()&&same(challenge.keyEpoch,await keyEpoch(env,t))&&now()<challenge.expires,401,'Passkey request expired. Please try again.');
    need(list(t).length<MAX_CREDENTIALS&&!list(t).some(k=>k.id===cred.id),409,'This passkey cannot be added.');
    t.passkeys=[...list(t),{id:cred.id,publicKey:b64(cred.publicKey),counter:cred.counter,transports:(cred.transports||[]).filter(x=>['usb','nfc','ble','internal','hybrid','smart-card'].includes(x)),createdAt:now(),backedUp:!!info.credentialBackedUp}];
    audit(state,'guest','passkey-add',t.id);if(await save(db,slug,row,state))return json({passkeys:view(t)});
   }
   throw new Error('Concurrent passkey registration');
  }
  if(action==='passkey-remove'){
   need(credentialID(b.id),400,'Choose a passkey.');
   let authorized=null;
   for(let tries=0;tries<4;tries++){
    const {row,state,ticket:t}=await getTicket(db,request,slug);
    if(!authorized){await confirmKey(db,env,request,slug,t,b);authorized={id:t.id,session:t.sessionHash,generation:t.generation,keyEpoch:await keyEpoch(env,t)}}
    need(t.id===authorized.id&&same(t.sessionHash,authorized.session)&&t.generation===authorized.generation&&t.privateKeyExpires>now()&&same(authorized.keyEpoch,await keyEpoch(env,t)),401,'Open your pass again.');
    need(list(t).some(k=>k.id===b.id),404,'Passkey not found.');
    t.passkeys=list(t).filter(k=>k.id!==b.id);audit(state,'guest','passkey-remove',t.id);
    if(await save(db,slug,row,state))return json({passkeys:view(t)});
   }
   throw new Error('Concurrent passkey removal');
  }
  return json({error:'Not found'},404);
 };
}
