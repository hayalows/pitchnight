import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash,generateKeyPairSync,randomBytes,sign as nodeSign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {encodeCBOR} from '@levischuck/tiny-cbor';
import worker from '../edge.generated.mjs';
const schema=fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
const secret='fictional-v241-disposable-test-secret-ONLY';
const sha=b=>createHash('sha256').update(b).digest(),b64=b=>Buffer.from(b).toString('base64url');
const password='Fictional staff passphrase 2026',newPassword='New fictional owner password 2026';
function credential(options,rp,origin){
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk=publicKey.export({format:'jwk'}),id=randomBytes(32);
 const cose=encodeCBOR(new Map([[1,2],[3,-7],[-1,1],[-2,Uint8Array.from(Buffer.from(jwk.x,'base64url'))],[-3,Uint8Array.from(Buffer.from(jwk.y,'base64url'))]]));
 const len=Buffer.alloc(2);len.writeUInt16BE(id.length);
 const auth=Buffer.concat([sha(rp),Buffer.from([0x45]),Buffer.alloc(4),Buffer.alloc(16),len,id,Buffer.from(cose)]);
 const att=encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',Uint8Array.from(auth)]]));
 const client=Buffer.from(JSON.stringify({type:'webauthn.create',challenge:options.challenge,origin,crossOrigin:false}));
 return {id:b64(id),privateKey,userHandle:options.user.id,counter:0,registration:{id:b64(id),rawId:b64(id),type:'public-key',response:{clientDataJSON:b64(client),attestationObject:b64(att),transports:['internal']},clientExtensionResults:{}}}
}
function assertion(k,options,rp,origin,{flags=5,wrongSignature=false,wrongChallenge=false,userHandle=k.userHandle,signedOrigin=origin}={}){
 const counter=Buffer.alloc(4);counter.writeUInt32BE(++k.counter);
 const auth=Buffer.concat([sha(rp),Buffer.from([flags]),counter]),client=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:wrongChallenge?b64(randomBytes(32)):options.challenge,origin:signedOrigin,crossOrigin:false}));
 const signature=wrongSignature?randomBytes(64):nodeSign('sha256',Buffer.concat([auth,sha(client)]),k.privateKey);
 return {id:k.id,rawId:k.id,type:'public-key',response:{clientDataJSON:b64(client),authenticatorData:b64(auth),signature:b64(signature),userHandle},clientExtensionResults:{}}
}
async function database(local){
 if(local){const db=new DatabaseSync(':memory:');db.exec(schema);return {close:()=>db.close(),store:{prepare(sql){return{bind(...args){return{first:async()=>db.prepare(sql).get(...args)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}}}}}}
 const pg=new PGlite({extensions:{pgcrypto}});await pg.exec('CREATE EXTENSION IF NOT EXISTS pgcrypto;');await pg.exec(schema);
 return {close:()=>pg.close(),store:{prepare(sql){return{bind(...args){let i=0;const q=sql.replace(/\?/g,()=>'$'+(++i)),run=()=>pg.query(q,args.map(v=>v===null?null:String(v)));return{first:async()=>(await run()).rows[0]??null,run:async()=>({meta:{changes:(await run()).affectedRows}})}}}}}}
}
const ok=(r,n=200)=>{assert.equal(r.status,n,JSON.stringify(r.data));return r},join=(...v)=>v.filter(Boolean).join('; ');
async function suite(local){
 const {store,close}=await database(local),origin=local?'http://localhost:8799':'https://offscriptgh.com',rp=new URL(origin).hostname;
 const env={PASS_LOCAL:local?'1':'0',PASS_DB:store,PASS_SECRET:secret,PASS_ADMIN_KEY:'fictional-owner-key'};
 let count=0;const request=async(path,body,cookie='',extra={})=>{const r=await worker.fetch(new Request(origin+'/api/pass/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,'CF-Connecting-IP':'192.0.2.'+(++count%250+1),...extra},body:body===undefined?undefined:JSON.stringify(body)}),env,{});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],header:r.headers.get('set-cookie')}};
 const a=(action,b,c,e)=>request('staff-auth/'+action,b,c,e),opts=()=>a('staff-passkey-options',{}),verify=(o,k,variant={})=>a('staff-passkey-verify',{response:assertion(k,o.data.options,rp,origin,variant)},o.cookie);
 const owner={username:'fictional-owner',name:'Fictional Owner',email:'owner@example.invalid',password,key:env.PASS_ADMIN_KEY};
 try{
  const boot=ok(await a('bootstrap',owner)),oc=boot.cookie;assert.equal(boot.data.account.owner,true);
  ok(await a('security'),401);ok(await a('staff-passkey-register-options',{password}),401);
  ok(await a('staff-passkey-options',{},'',{Origin:'https://wrong.example'}),403);
  ok(await a('staff-passkey-register-options',{password:'wrong'},oc),401);
  const reg=ok(await a('staff-passkey-register-options',{password},oc)),k=credential(reg.data.options,rp,origin);
  assert.equal(reg.data.options.authenticatorSelection.userVerification,'required');
  const added=ok(await a('staff-passkey-register-verify',{response:k.registration},join(oc,reg.cookie)));
  assert.equal(added.data.passkeys.length,1);assert.ok(!JSON.stringify(added.data).includes('publicKey'));
  ok(await a('staff-passkey-register-verify',{response:k.registration},join(oc,reg.cookie)),401);
  const list=ok(await a('security',undefined,oc));assert.equal(list.data.passkeys.length,1);assert.ok(list.data.sessions.some(s=>s.current));assert.ok(!JSON.stringify(list.data).includes(oc.split('=')[1]));
  console.log('PASS '+(local?'SQLite':'PostgreSQL')+': staff registration, password, session, origin, privacy and replay');
  for(const variant of [{wrongSignature:true},{wrongChallenge:true},{flags:1},{userHandle:b64(randomBytes(32))},{signedOrigin:'https://wrong.example'}]){const o=ok(await opts());ok(await verify(o,k,variant),401)}
  let o=ok(await opts());assert.equal(o.data.options.userVerification,'required');assert.equal(o.data.options.rpId,rp);
  if(!local)assert.match(o.header,/__Host-os_staff_pk=.*; Path=\/; HttpOnly; SameSite=Strict; Max-Age=120; Secure/);
  const body={response:assertion(k,o.data.options,rp,origin)},r=await Promise.all([a('staff-passkey-verify',body,o.cookie),a('staff-passkey-verify',body,o.cookie)]);
  assert.equal(r.filter(v=>v.status===200).length,1);assert.equal(r.filter(v=>v.status===401).length,1);let current=r.find(v=>v.status===200).cookie;
  assert.equal(ok(await a('status',undefined,current)).data.account.owner,true);
  // Guest authentication must not accept a staff credential.
  let g=ok(await request('access/passkey-options',{}));ok(await request('access/passkey-verify',{response:assertion(k,g.data.options,rp,origin)},g.cookie),401);
  let invite={email:'scanner@example.invalid',role:'scanner'};
  ok(await a('invite',invite,current),428);
  const step=ok(await a('staff-stepup',{password},current));ok(await a('invite',invite,join(oc,step.cookie)),428);
  const inv=ok(await a('invite',invite,join(current,step.cookie)),201);
  const scanner=ok(await a('accept',{token:inv.data.token,name:'Fictional Scanner',username:'scanner-test',password}),200);
  ok(await a('invite',{email:'no@example.invalid',role:'admin'},scanner.cookie),403);
  console.log('PASS staff-only authentication, bad assertions, concurrent one-use, step-up bound to session, role protection');
  let old=ok(await a('login',{username:owner.username,password}));
  let removed=ok(await a('staff-revoke-sessions',{password},current));current=removed.cookie;
  assert.equal(ok(await a('status',undefined,old.cookie)).data.account,null);
  assert.equal(ok(await a('status',undefined,oc)).data.account,null);
  assert.equal(ok(await a('security',undefined,current)).data.sessions.length,1);
  // After revoking sessions, the passkey still works, but the old step-up cookie does not.
  ok(await a('invite',{email:'another@example.invalid',role:'host'},join(current,step.cookie)),428);
  const fresh=ok(await opts()),signed=ok(await verify(fresh,k));current=signed.cookie;
  const remove=ok(await a('staff-passkey-remove',{id:k.id,password},current));current=remove.cookie;
  const rejected=ok(await opts());ok(await verify(rejected,k),401);assert.equal(ok(await a('security',undefined,current)).data.passkeys.length,0);
  console.log('PASS session revocation, credential removal, old step-up invalidation');
  // Owner recovery invalidates both prior sessions and credentials.
  const reg2=ok(await a('staff-passkey-register-options',{password},current)),k2=credential(reg2.data.options,rp,origin);
  ok(await a('staff-passkey-register-verify',{response:k2.registration},join(current,reg2.cookie)));
  const recovered=ok(await a('recover-owner',{username:owner.username,key:owner.key,password:newPassword}));
  assert.equal(ok(await a('status',undefined,current)).data.account,null);
  assert.equal(ok(await a('security',undefined,recovered.cookie)).data.passkeys.length,0);
  o=ok(await opts());ok(await verify(o,k2),401);ok(await a('login',{username:owner.username,password:newPassword}));
  console.log('PASS owner recovery retires passkeys and sessions; password fallback remains');
 }finally{await close()}
}
await suite(true);await suite(false);console.log('PASS: staff passkey cryptographic tests in both SQL dialects, synthetic data only');
