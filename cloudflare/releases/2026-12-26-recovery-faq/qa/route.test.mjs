import test from 'node:test';import assert from 'node:assert/strict';
import {createProductionBridge} from '../pass/bridge.mjs';
import * as ui from '../pass/pilot-ui.mjs';
const id='pilot-'+'d'.repeat(24), name='demo-001',url='https://offscriptgh.com/pass/e/'+name+'/recover/';
let nativeReads=0, guestReads=0;
const native={async fetch(){nativeReads++;return new Response('native fallback',{status:404})}};
const actor=createProductionBridge({native,ui});
const env={PILOT_BRIDGE_ENABLED:'1',PILOT_SERVICE:{async fetch(){return Response.json({id,name})}},PILOT_GUEST_SERVICE:{async fetch(){guestReads++;throw Error('wrong guest data path')}}};
test('mapped event returns standalone 200, no PII/ticket payload/private key or native dashboard request, private no-store/no-referrer',async()=>{
 const r=await actor.fetch(new Request(url),env,{});assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);const html=await r.text();assert.match(html,/data-code-only/);assert.match(html,/data-return-form/);assert.match(html,/src="\/pass\/rehearsal-return\.mjs"/);assert.doesNotMatch(html,/guest-dashboard|type=.hidden.*token|#claim=|guest\.mjs|guest-experience\.mjs/);assert.equal(nativeReads,0);assert.equal(guestReads,0);
});test('HEAD includes no body',async()=>{const r=await actor.fetch(new Request(url,{method:'HEAD'}),env,{});assert.equal(r.status,200);assert.equal(await r.text(),'')});
test('unmapped or mismatched lookup returns neutral 404 + help without revealing a guest, event metadata or another form',async()=>{for(const data of [{id,name:'another'},{id:'wrong',name},{}]){const r=await actor.fetch(new Request(url),{...env,PILOT_SERVICE:{fetch:()=>Response.json(data)}},{});assert.equal(r.status,404);const html=await r.text();assert.match(html,/href="\/find-my-pass\/"/);assert.doesNotMatch(html,/data-return-form|pilot-dddd/)}});
test('handler never treats URL parameters as a private code',async()=>{const r=await actor.fetch(new Request(url+'?code=123'),env,{});assert.equal(r.status,404);assert.doesNotMatch(await r.text(),/123/)});
test('closure of bridge or missing private service does not open the form',async()=>{for(const e of [{...env,PILOT_BRIDGE_ENABLED:'0'},{...env,PILOT_GUEST_SERVICE:null}]){const r=await actor.fetch(new Request(url),e,{});assert.equal(r.status,404);assert.doesNotMatch(await r.text(),/data-return-form/)}});
test('supported code-only route does not intercept native guest/address and respects owned origins',async()=>{const bad=await actor.fetch(new Request('https://example.org/pass/e/demo-001/recover/'),env,{});assert.equal(bad.status,404);assert.doesNotMatch(await bad.text(),/data-return-form/)});
test('finder form does not run native claim, last-guest selection, or private-key calls on page load',async()=>{const resp=await actor.fetch(new Request(url),env,{}),html=await resp.text();assert.doesNotMatch(html,/private-key|guest-dashboard|checkout\.paystack|window\.location|\/api\/pass\//)});
