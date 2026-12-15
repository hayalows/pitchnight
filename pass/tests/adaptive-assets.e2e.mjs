import assert from 'node:assert/strict';
import before from '../releases/v2.4.2-worker.mjs';
import after from '../edge.generated.mjs';
import {patchOagoAssets} from '../oago-release-assets.mjs';
const origin='https://offscriptgh.com';
const paths=['/pass/','/pass/team/','/pass/pass.css','/pass/experience.mjs','/pass/brand.css','/pass/site.js','/pass/webauthn.mjs','/pass/qr.js','/pass/client.mjs'];
// The Night UI owns /pass/ and /pass/team/; the classic pages (archive + OAGO patch) move to */classic/.
const archived={};for(const p of paths){const r=await before.fetch(new Request(origin+p),{});archived[p]=[await r.text(),r.headers.get('content-type')]}
const patched=patchOagoAssets(structuredClone(archived)),served={'/pass/':'/pass/classic/','/pass/team/':'/pass/team/classic/'};
for(const path of paths.filter(p=>p!=='/pass/')){
 const a=await before.fetch(new Request(origin+path),{}),b=await after.fetch(new Request(origin+(served[path]||path)),{});
 assert.equal(a.status,200,path);assert.equal(b.status,200,path);
 const x=patched[path]?.[0]??await a.text(),y=await b.text();
 if(path.endsWith('/client.mjs')){assert(y.includes('help-consent'));assert(y.includes('Preview adaptive groups'));assert.equal(y.split('// BEGIN ADAPT PREVIEW').length,2)}
 else assert.equal(y,x,path);
 for(const k of ['content-type','content-security-policy','referrer-policy','x-content-type-options','cache-control'])assert.equal(b.headers.get(k),a.headers.get(k),path+' '+k);
}
const redirect=await after.fetch(new Request(origin+'/pass/classic/?event=demo-001&tab=passport'),{});assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),origin+'/pass/?event=demo-001&tab=passport');
const guest=await (await after.fetch(new Request(origin+'/pass/'),{})).text();assert(guest.includes('px-ticket')&&guest.includes('guest-pilot')&&guest.includes('/pass/guest.mjs'));
for(const p of ['/pass/guest.mjs','/pass/guest-experience.mjs','/pass/guest.css','/pass/','/pass/team/','/pass/nx.css','/pass/nx-common.mjs','/pass/nx-guest.mjs','/pass/nx-team.mjs','/pass/nx-jsqr.mjs']){const r=await after.fetch(new Request(origin+p),{});assert.equal(r.status,200,p);assert.match(r.headers.get('content-security-policy'),/script-src 'self';/);assert(r.headers.get('etag'),p)}
console.log('PASS canonical merged guest, legacy redirect, staff archive and shared asset invariants, CSP preserved');
