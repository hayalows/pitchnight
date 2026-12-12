import assert from 'node:assert/strict';
import before from '../releases/v2.4.2-worker.mjs';
import after from '../edge.generated.mjs';
const origin='https://offscriptgh.com';
const paths=['/pass/','/pass/team/','/pass/pass.css','/pass/experience.mjs','/pass/brand.css','/pass/site.js','/pass/webauthn.mjs','/pass/qr.js','/pass/client.mjs'];
for(const path of paths){
 const a=await before.fetch(new Request(origin+path),{}),b=await after.fetch(new Request(origin+path),{});
 assert.equal(a.status,200,path);assert.equal(b.status,200,path);
 const x=await a.text(),y=await b.text();
 if(path.endsWith('/client.mjs')){assert(y.startsWith(x+'\n'));assert(y.includes('Preview adaptive groups'));assert.equal(y.split('// BEGIN ADAPT PREVIEW').length,2)}
 else assert.equal(y,x,path);
 for(const k of ['content-type','content-security-policy','referrer-policy','x-content-type-options','cache-control'])assert.equal(b.headers.get(k),a.headers.get(k),path+' '+k);
}
console.log('PASS eight byte-identical assets; client append only; security headers preserved');
