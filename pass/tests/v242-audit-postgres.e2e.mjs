import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash,createHmac,generateKeyPairSync,randomBytes,sign as nodeSign} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {encodeCBOR} from '@levischuck/tiny-cbor';
import worker from '../edge.generated.mjs';
const origin='https://offscriptgh.com',rp='offscriptgh.com',secret='fictional-v24-test-only-secret-32bytes';
const pg=new PGlite();await pg.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
await pg.exec(fs.readFileSync(new URL('../schema-v14-postgres.sql',import.meta.url),'utf8'));
const store={prepare(sql){return{bind(...args){const stmt=sql.replace(/\?/g,(()=>{let i=0;return()=>'$'+(++i)})());const query=()=>pg.query(stmt,args.map(v=>v===null?null:String(v)));return{first:async()=>(await query()).rows[0]??null,run:async()=>({meta:{changes:(await query()).affectedRows}})}}}}};
const env={PASS_DB:store,PASS_SECRET:secret,PASS_LOCAL:'0'},b64=b=>Buffer.from(b).toString('base64url'),sha=b=>createHash('sha256').update(b).digest(),digest=key=>createHmac('sha256',secret).update('offscript-private-key-v1|'+key.replaceAll('-','')).digest('hex');
const keyA='0123-4567-89AB-CDEF',keyB='1234-5678-9ABC-DEFG',assist='2345-6789-ABCD-EFGH';
const makeTicket=(id,code,key)=>({id,code,name:'Fictional',phone:'+233205550101',email:'',reference:'TEST',type:'complimentary',generation:1,revoked:false,checkedIn:null,consent:false,nickname:'',interests:[],goal:'',participation:'',claimHash:null,claimExpires:0,sessionHash:null,sessionExpires:0,privateKeyHash:digest(key),privateKeyExpires:Date.now()+86400000});
const state={title:'Disposable PG rehearsal',edition:'TEST',venue:'',programme:'',tickets:[makeTicket('0000000000000001','ABCD-0001',keyA),makeTicket('0000000000000002','ABCD-0002',keyB)],payments:[],blocks:[],signals:[],plan:null,round:0,poll:null,audit:Array.from({length:10000},(_,i)=>({at:i,role:'fixture',action:'historical'}))};
await pg.query('INSERT INTO pass_events(slug,version,state) VALUES($1,0,$2)',['pg-test',JSON.stringify(state)]);
let count=0;
async function req(path,body,cookie='',originHeader=origin){
 const r=await worker.fetch(new Request(origin+'/api/pass/'+path,{method:body===undefined?'GET':'POST',headers:{Origin:originHeader,'Content-Type':'application/json','Cookie':cookie,'CF-Connecting-IP':'192.0.2.'+(++count%250+1)},body:body===undefined?undefined:JSON.stringify(body)}),env,{});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],header:r.headers.get('set-cookie')};
}
function ok(r,status=200){assert.equal(r.status,status,JSON.stringify(r.data));return r}
const join=(...cookies)=>cookies.filter(Boolean).join('; ');
function credential(options){
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk=publicKey.export({format:'jwk'}),id=randomBytes(32);
 const cose=encodeCBOR(new Map([[1,2],[3,-7],[-1,1],[-2,Uint8Array.from(Buffer.from(jwk.x,'base64url'))],[-3,Uint8Array.from(Buffer.from(jwk.y,'base64url'))]]));
 const len=Buffer.alloc(2);len.writeUInt16BE(id.length);
 const authData=Buffer.concat([sha(rp),Buffer.from([0x45]),Buffer.alloc(4),Buffer.alloc(16),len,id,Buffer.from(cose)]);
 const att=encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',Uint8Array.from(authData)]]));
 const client=Buffer.from(JSON.stringify({type:'webauthn.create',challenge:options.challenge,origin,crossOrigin:false}));
 const c={id:b64(id),rawId:b64(id),type:'public-key',response:{clientDataJSON:b64(client),attestationObject:b64(att),transports:['internal']},clientExtensionResults:{}};
 return {registration:c,privateKey,id:b64(id),userHandle:options.user.id,counter:0};
}
function assertion(k,options,{flags=5,claimedOrigin=origin,userHandle=k.userHandle,wrongSignature=false,wrongChallenge=false}={}){
 const counter=Buffer.alloc(4);counter.writeUInt32BE(++k.counter);
 const authData=Buffer.concat([sha(rp),Buffer.from([flags]),counter]);
 const client=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:wrongChallenge?b64(randomBytes(32)):options.challenge,origin:claimedOrigin,crossOrigin:false}));
 const signature=wrongSignature?randomBytes(64):nodeSign('sha256',Buffer.concat([authData,sha(client)]),k.privateKey);
 return {id:k.id,rawId:k.id,type:'public-key',response:{clientDataJSON:b64(client),authenticatorData:b64(authData),signature:b64(signature),userHandle},clientExtensionResults:{}};
}
const options=()=>req('access/passkey-options',{}),verify=(o,response)=>req('access/passkey-verify',{response},o.cookie);
async function enroll(session,key){const o=ok(await req('pg-test/passkey-register-options',{key},session));const k=credential(o.data.options);const response=ok(await req('pg-test/passkey-register-verify',{response:k.registration},join(session,o.cookie)));assert.equal(response.data.passkeys.length,1);assert.ok(!JSON.stringify(response.data).includes('publicKey'));ok(await req('pg-test/passkey-register-verify',{response:k.registration},join(session,o.cookie)),401);return k}
try{
 const a=ok(await req('access/open',{key:keyA})),b=ok(await req('access/open',{key:keyB}));
 assert.match(a.header,/Secure/);assert.match(a.header,/HttpOnly/);assert.match(a.header,/SameSite=Strict/);
 ok(await req('pg-test/passkey-register-options',{key:keyA}),401);
 ok(await req('pg-test/passkey-register-options',{key:keyB},a.cookie),401);
 ok(await req('access/passkey-options',{},'','https://wrong.example'),403);
 const wrong=ok(await req('pg-test/passkey-register-options',{key:keyA},a.cookie)),wrongK=credential(wrong.data.options);
 ok(await req('pg-test/passkey-register-verify',{response:wrongK.registration},join(b.cookie,wrong.cookie)),401);
 const k=await enroll(a.cookie,keyA);
 console.log('PASS: PostgreSQL registration; unauthorized, wrong-key, foreign-origin, cross-ticket and replay denial');
 let o=ok(await options());assert.match(o.header,/__Host-os_pk=/);assert.match(o.header,/Path=\/; HttpOnly; SameSite=Strict; Max-Age=120; Secure/);
 for(const variant of [{wrongSignature:true},{wrongChallenge:true},{claimedOrigin:'https://wrong.example'},{flags:1},{userHandle:b64(randomBytes(32))}]){o=ok(await options());ok(await verify(o,assertion(k,o.data.options,variant)),401)}
 o=ok(await options());const signed=assertion(k,o.data.options),result=await Promise.all([verify(o,signed),verify(o,signed)]);
 assert.deepEqual(result.map(x=>x.status).sort((x,y)=>x-y),[200,401]);const current=result.find(x=>x.status===200);
 ok(await req('pg-test/dashboard',undefined,a.cookie),401);const dashboard=ok(await req('pg-test/dashboard',undefined,current.cookie));assert.equal(dashboard.data.ticket.id,state.tickets[0].id);assert.ok(!JSON.stringify(dashboard.data).includes('publicKey'));
 console.log('PASS: PostgreSQL signature/challenge/origin/UV/user-handle checks; concurrent one-use, session rotation and privacy');
 o=ok(await options());const expired=assertion(k,o.data.options);const originalNow=Date.now;try{Date.now=()=>originalNow()+121000;ok(await verify(o,expired),401)}finally{Date.now=originalNow}
 const pending=ok(await req('pg-test/passkey-register-options',{key:keyA},current.cookie)),pendingK=credential(pending.data.options);
 const rotate=ok(await req('pg-test/private-key',{confirmed:true},current.cookie)),newKey=rotate.data.key;
 ok(await req('pg-test/passkey-register-verify',{response:pendingK.registration},join(current.cookie,pending.cookie)),401);
 o=ok(await options());ok(await verify(o,assertion(k,o.data.options)),401);ok(await req('access/open',{key:keyA}),401);const fresh=ok(await req('access/open',{key:newKey}));
 const k2=await enroll(fresh.cookie,newKey);
 let stored=JSON.parse((await pg.query('SELECT state FROM pass_events WHERE slug=$1',['pg-test'])).rows[0].state);
 stored.tickets[0].assistHash=digest(assist);stored.tickets[0].assistExpires=Date.now()+300000;
 await pg.query('UPDATE pass_events SET state=$1,version=version+1 WHERE slug=$2',[JSON.stringify(stored),'pg-test']);
 const assisted=ok(await req('access/open',{key:assist}));assert.equal(assisted.data.assisted,true);
 o=ok(await options());ok(await verify(o,assertion(k2,o.data.options)),401);ok(await req('access/open',{key:assist}),401);
 const ls=ok(await req('pg-test/passkey-list',undefined,assisted.cookie));assert.deepEqual(ls.data.passkeys,[]);
 console.log('PASS: PostgreSQL expiry, private-code rotation (including stale enrollment), staff assistance invalidates old passkeys and single-use assistance');
 console.log('PASS: V2.4 production-dialect cryptographic API rehearsal, synthetic data only');
}finally{await pg.close()}
