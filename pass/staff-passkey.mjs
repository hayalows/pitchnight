import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';

// Separate staff identity, signed one-use ceremonies, existing durable CAS.
export function makeStaffPasskeys({need,json,q,authState,authSave,staffAccount,staffSession,sessionPrincipal,authToken,verifyPassword,sign,same,hash,random,now,recoveryLimit}){
 const TTL=120000,MAX=5,encoder=new TextEncoder(),decoder=new TextDecoder();
 const b64=b=>btoa(Array.from(b,x=>String.fromCharCode(x)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),x=>x.charCodeAt(0));
 const idOK=x=>typeof x==='string'&&x.length>0&&x.length<=2048&&/^[A-Za-z0-9_-]+$/.test(x);
 const keys=a=>Array.isArray(a.staffPasskeys)?a.staffPasskeys:[];
 function config(req,env){const u=new URL(req.url),local=env.PASS_LOCAL==='1';need(local?(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)):u.origin==='https://offscriptgh.com',403,'Use the official OffScript website.');return {rpID:u.hostname,origin:u.origin,local,challenge:local?'os_staff_pk_local':'__Host-os_staff_pk',step:local?'os_staff_step_local':'__Host-os_staff_step'}}
 async function signedCookie(env,c,name,data,age){const p=b64(encoder.encode(JSON.stringify(data)));return name+'='+p+'.'+await sign(env.PASS_SECRET,'staff-access-v241|'+name+'|'+p)+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(c.local?'':'; Secure')}
 async function readCookie(env,req,name){const m=(req.headers.get('Cookie')||'').split(/;\s*/).filter(x=>x.startsWith(name+'='));if(m.length!==1)return null;const raw=m[0].slice(name.length+1),[p,s,...extra]=raw.split('.');if(extra.length||!p||!s||raw.length>4096||!same(s,await sign(env.PASS_SECRET,'staff-access-v241|'+name+'|'+p)))return null;try{const d=JSON.parse(decoder.decode(bytes(p)));return Number.isSafeInteger(d.expires)&&d.expires>now()?d:null}catch{return null}}
 const ceremony=(env,c,mode,challenge,extra={})=>signedCookie(env,c,c.challenge,{mode,challenge,nonce:random(16),expires:now()+TTL,...extra},120);
 async function consume(db,env,req,c,mode){const d=await readCookie(env,req,c.challenge);need(d&&d.mode===mode&&d.expires<=now()+TTL&&idOK(d.challenge)&&/^[a-f0-9]{32}$/.test(d.nonce),401,'Request expired. Start again.');const marker=await sign(env.PASS_SECRET,'staff-passkey-once|'+d.nonce),r=await q(db,'INSERT INTO pass_claim_limits(bucket,attempts,expires_at) VALUES(?,?,?) ON CONFLICT(bucket) DO NOTHING',marker,1,d.expires+60000).run();need(r.meta.changes===1,401,'Request already used. Start again.');return d}
 async function account(db,req){const a=await staffAccount(db,req);need(a&&!a.disabled,401,'Sign in to your staff account.');return a}
 const sessionID=async req=>hash(authToken(req)||'');
 const handle=async a=>Uint8Array.from((await hash('offscript-staff-user-v241|'+a.id)).match(/../g),x=>parseInt(x,16));
 const record=(a,kind)=>{a.staffSecurityHistory=[{kind,at:now()},...(a.staffSecurityHistory||[])].slice(0,30)};
 const view=a=>keys(a).map((k,i)=>({id:k.id,label:'Passkey '+(i+1),createdAt:k.createdAt,lastUsedAt:k.lastUsedAt||null}));
 async function password(db,env,req,a,b){const ip=req.headers.get('CF-Connecting-IP')||'local';need(await recoveryLimit(db,env,'staff-pk-password-ip|'+ip,30,60000)&&await recoveryLimit(db,env,'staff-pk-password-account|'+a.id,6,300000),429,'Too many attempts. Try again in five minutes.');need(typeof b.password==='string'&&b.password.length>0&&b.password.length<=128&&await verifyPassword(db,env,b.password,a),401,'Incorrect staff password.')}
 function response(b){const r=b.response;need(r&&idOK(r.id)&&r.id===r.rawId&&r.type==='public-key'&&typeof r.response?.clientDataJSON==='string',401,'Passkey could not be verified.');let d;try{d=JSON.parse(decoder.decode(bytes(r.response.clientDataJSON)))}catch{need(false,401,'Passkey could not be verified.')}need(d.crossOrigin!==true&&!d.topOrigin,401,'Cross-origin request rejected.');return r}
 const deny=()=>json({error:'Staff passkey could not be verified. Try again or use your password.'},401);
 async function currentRow(db,req){const a=await account(db,req),row=await authState(db),target=row.state.accounts.find(x=>x.id===a.id&&!x.disabled&&sessionPrincipal(x)===sessionPrincipal(a));need(target,401,'Sign in again.');return {row,a:target}}
 async function sessionList(db,env,a,req){const sql=env.PASS_LOCAL==='1'?"SELECT COALESCE(json_group_array(json_object('id',id,'expiresAt',expires_at)),'[]') AS items FROM pass_staff_sessions WHERE account_id=? AND expires_at>?":"SELECT COALESCE(json_agg(json_build_object('id',id,'expiresAt',expires_at))::text,'[]') AS items FROM pass_staff_sessions WHERE account_id=? AND expires_at>?";const r=await q(db,sql,sessionPrincipal(a),now()).first(),current=await sessionID(req);return JSON.parse(r.items||'[]').map(s=>({current:same(s.id,current),expiresAt:Number(s.expiresAt)}))}
 async function requireFresh(db,env,req,a){if(!a||!keys(a).length)return;const c=config(req,env),proof=await readCookie(env,req,c.step);need(proof&&proof.principal===sessionPrincipal(a)&&same(proof.session,await sessionID(req))&&proof.expires<=now()+300000,428,'Confirm your staff password to continue.')}
 async function handler(db,req,env,action,b){
  const c=config(req,env);
  if(action==='security'){need(req.method==='GET',405,'Method not allowed');const a=await account(db,req);return json({passkeys:view(a),sessions:await sessionList(db,env,a,req),history:a.staffSecurityHistory||[]})}
  need(req.method==='POST',405,'Method not allowed');const ip=req.headers.get('CF-Connecting-IP')||'local';need(await recoveryLimit(db,env,'staff-pk|'+action+'|'+ip,60,60000),429,'Too many requests. Try again in a minute.');
  if(action==='staff-passkey-options'){const options=await generateAuthenticationOptions({rpID:c.rpID,allowCredentials:[],userVerification:'required',timeout:TTL});return json({options},200,{'Set-Cookie':await ceremony(env,c,'login',options.challenge)})}
  if(action==='staff-passkey-verify'){
   const challenge=await consume(db,env,req,c,'login'),r=response(b),row=await authState(db),matches=row.state.accounts.filter(a=>!a.disabled&&keys(a).some(k=>k.id===r.id));if(matches.length!==1)return deny();const a=matches[0],k=keys(a).find(k=>k.id===r.id);
   if(typeof r.response.userHandle!=='string'||!same(r.response.userHandle,b64(await handle(a))))return deny();
   let result;try{result=await verifyAuthenticationResponse({response:r,expectedChallenge:challenge.challenge,expectedOrigin:c.origin,expectedRPID:c.rpID,requireUserVerification:true,credential:{id:k.id,publicKey:bytes(k.publicKey),counter:k.counter,transports:k.transports||[]}})}catch{return deny()}
   if(!result.verified||now()>=challenge.expires)return deny();k.counter=result.authenticationInfo.newCounter;k.lastUsedAt=now();record(a,'passkey sign-in');await authSave(db,row);return staffSession(db,req,env,a);
  }
  const {row,a}=await currentRow(db,req);
  if(action==='staff-stepup'){await password(db,env,req,a,b);return json({confirmed:true},200,{'Set-Cookie':await signedCookie(env,c,c.step,{principal:sessionPrincipal(a),session:await sessionID(req),expires:now()+300000},300)})}
  if(action==='staff-passkey-register-options'){
   await password(db,env,req,a,b);need(keys(a).length<MAX,409,'Remove an old passkey before adding another.');
   const options=await generateRegistrationOptions({rpName:'OffScript Team',rpID:c.rpID,userID:await handle(a),userName:'Team: '+a.username,userDisplayName:'OffScript Team · '+a.name,timeout:TTL,attestationType:'none',excludeCredentials:keys(a).map(k=>({id:k.id,transports:k.transports||[]})),authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'},supportedAlgorithmIDs:[-7,-257]});
   return json({options},200,{'Set-Cookie':await ceremony(env,c,'register',options.challenge,{principal:sessionPrincipal(a),session:await sessionID(req)})})
  }
  if(action==='staff-passkey-register-verify'){
   const challenge=await consume(db,env,req,c,'register'),r=response(b);need(challenge.principal===sessionPrincipal(a)&&same(challenge.session,await sessionID(req)),401,'Request expired. Start again.');
   let result;try{result=await verifyRegistrationResponse({response:r,expectedChallenge:challenge.challenge,expectedOrigin:c.origin,expectedRPID:c.rpID,requireUserVerification:true,requireUserPresence:true,supportedAlgorithmIDs:[-7,-257]})}catch{return deny()}
   if(!result.verified||now()>=challenge.expires)return deny();const cred=result.registrationInfo.credential;need(idOK(cred.id)&&cred.id===r.id&&cred.publicKey?.length>0&&cred.publicKey.length<=2048,401,'Invalid credential.');
   need(keys(a).length<MAX&&!row.state.accounts.some(x=>keys(x).some(k=>k.id===cred.id)),409,'Passkey already saved or limit reached.');const fresh=await account(db,req);need(sessionPrincipal(fresh)===challenge.principal,401,'Sign in again.');
   a.staffPasskeys=[...keys(a),{id:cred.id,publicKey:b64(cred.publicKey),counter:cred.counter,transports:(cred.transports||[]).filter(x=>['usb','nfc','ble','internal','hybrid','smart-card'].includes(x)),createdAt:now()}];record(a,'passkey added');await authSave(db,row);return json({passkeys:view(a)});
  }
  if(action==='staff-passkey-remove'){
   await password(db,env,req,a,b);need(idOK(b.id)&&keys(a).some(k=>k.id===b.id),404,'Passkey not found.');const principal=sessionPrincipal(a);a.staffPasskeys=keys(a).filter(k=>k.id!==b.id);a.sessionGeneration=random(12);record(a,'passkey removed');await authSave(db,row);await q(db,'DELETE FROM pass_staff_sessions WHERE account_id=?',principal).run();return staffSession(db,req,env,a);
  }
  if(action==='staff-revoke-sessions'){await password(db,env,req,a,b);const principal=sessionPrincipal(a);a.sessionGeneration=random(12);record(a,'other sessions revoked');await authSave(db,row);await q(db,'DELETE FROM pass_staff_sessions WHERE account_id=?',principal).run();return staffSession(db,req,env,a)}
  return json({error:'Not found'},404)
 }
 return {handler,requireFresh};
}
