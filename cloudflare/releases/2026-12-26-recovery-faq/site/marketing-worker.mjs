// Composition adapter only. Do not replace the marketing Worker with this module alone.
// import existingMarketing from <recovered or verified existing actual marketing module>;
// export default attachCatalogToMarketing(existingMarketing);
// Anonymous public code has no staff mutation route and never opens the ticketing database.
import {recoveryCss,recoveryJs} from './recovery-shell.mjs';
import {homeGuide,visitorCopy,finder,staticVisitorPath} from './public-ux.mjs';
import {createCatalog,D1CatalogStore,publicTierView,publicList} from './catalog.mjs';
const origin='https://offscriptgh.com';
const isPublic=p=>p.startsWith('/assets/events/uploads/')||/^\/api\/events\/catalog\/?$/.test(p)||/^\/events\/[eu]\//.test(p);
function close(status=404){return new Response(status===404?'Not found':'Event details temporarily unavailable.',{status,headers:{'Cache-Control':'private, no-store','Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}})}
function freshHeaders(res){let h=new Headers(res.headers);for(const k of ['etag','last-modified','content-encoding','content-length','age','expires','surrogate-control','cdn-cache-control','cloudflare-cdn-cache-control'])h.delete(k);h.set('Cache-Control','private, no-store');return h}
// Dedicated read-only service entrypoint. No private invite/credentials,
// browser headers, order tokens, staff roles or checkout URLs forwarded.
async function publicRehearsalSummary(env,req,slug){
 if(!/^[a-z0-9][a-z0-9-]{0,39}$/.test(slug))return null;
 if(typeof env.PUBLIC_REHEARSAL_SERVICE?.fetch!=='function')return {availabilityUnknown:true};
 try{
   const r=await env.PUBLIC_REHEARSAL_SERVICE.fetch(new Request('https://offscript-pilot.internal/pilot-api/native-events/'+slug+'/public-rehearsal/preview',{headers:{Accept:'application/json'},redirect:'manual'}));
   if(r.status===404||r.status===410)return null;
   if(r.status!==200)return {availabilityUnknown:true};const {event}=await r.json();
   if(!event||typeof event.enabled!=='boolean')return {availabilityUnknown:true};
   if(!event.enabled)return null;
   if(typeof event.testOnly!=='boolean'||!['draft','private','scheduled','public-preview'].includes(event.visibility))return {availabilityUnknown:true};
   if(!event.testOnly||event.visibility!=='public-preview')return null;
   if(typeof event.salesOpen!=='boolean'||!Array.isArray(event.tiers)||event.tiers.length>8||event.tiers.some(t=>typeof t?.available!=='boolean'))return {availabilityUnknown:true};
   return {nativeSlug:slug,publicCheckout:true,mode:'test',currency:'GHS',tiers:event.tiers.map(t=>publicTierView(t,event.salesOpen)),quote:{slug:event.slug,generatedAt:Date.now(),discounts:event.discounts,tiers:event.tiers.map(t=>({id:t.id,name:t.name,amount:t.amount,capacity:t.capacity,sold:t.sold,held:t.held,available:event.salesOpen===true&&t.available===true}))}};
 }catch{return {availabilityUnknown:true};}
}
export function attachCatalogToMarketing(original,{getStore=env=>env.EVENT_CATALOG_DB?.prepare?new D1CatalogStore(env.EVENT_CATALOG_DB):null,clock=Date.now}={}){
 if(!original||typeof original.fetch!=='function')throw Error('Existing marketing Worker is required.');
 return {async fetch(req,env,ctx){
  const url=new URL(req.url),p=url.pathname,core=p==='/'||p==='/events/'||p==='/events',publicPath=isPublic(p);
  if(url.origin!==origin)return original.fetch(req,env,ctx);
  if(p==='/offscript-recovery.css'||p==='/offscript-recovery.js'){
   const headers={'Content-Type':p.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'};
   if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
   return new Response(req.method==='HEAD'?null:p.endsWith('.js')?recoveryJs:recoveryCss,{headers});
  }
  if(p==='/find-my-pass/'||p==='/find-my-pass'){
   const hs={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
   if(!['GET','HEAD'].includes(req.method))return new Response(null,{status:405,headers:{...hs,Allow:'GET, HEAD'}});
   if(req.method==='HEAD')return new Response(null,{headers:hs});let rows=[],available=false;
   try{const st=env.EVENT_CATALOG_ENABLED==='1'&&getStore(env);if(st){rows=await publicList(st,clock(),false);available=true;}}catch{}
   return new Response(finder(rows,available),{headers:hs});
  }
  if(!publicPath&&!core){
   if(!staticVisitorPath(p)||!['GET','HEAD'].includes(req.method))return original.fetch(req,env,ctx);
   const incoming=new Headers(req.headers);for(const k of ['if-none-match','if-modified-since','if-match','if-unmodified-since','range','if-range'])incoming.delete(k);
   const rs=await original.fetch(new Request(req,{headers:incoming}),env,ctx);if(rs.status!==200||!rs.headers.get('content-type')?.includes('text/html'))return rs;
   const hs=new Headers(rs.headers);for(const k of ['etag','last-modified','content-encoding','content-length','content-md5','digest'])hs.delete(k);
   return new Response(req.method==='HEAD'?null:visitorCopy(await rs.text(),p),{status:rs.status,headers:hs});
  }
  if(env.EVENT_CATALOG_ENABLED!=='1')return publicPath?close():original.fetch(req,env,ctx);
  if(!['GET','HEAD'].includes(req.method))return publicPath?close(405):original.fetch(req,env,ctx);
  const store=getStore(env);
  if(publicPath){if(!store)return close(503);const r=await createCatalog({store,now:clock,getRehearsal:(request,slug)=>publicRehearsalSummary(env,request,slug)}).publicRoute(req);return r||close()}
  // Recompute from the current catalog snapshot even if the old static page's ETag was sent.
  let rh=new Headers(req.headers);for(const k of ['if-none-match','if-modified-since','if-match','if-unmodified-since','range','if-range'])rh.delete(k);
  const source=await original.fetch(new Request(req.url,{method:'GET',headers:rh,redirect:req.redirect}),env,ctx);
  if(source.status!==200||!source.headers.get('content-type')?.toLowerCase().includes('text/html'))return req.method==='HEAD'?new Response(null,source):source;
  const headers=freshHeaders(source);if(req.method==='HEAD')return new Response(null,{status:200,headers});
  const oldHtml=await source.text();if(!store)return new Response(visitorCopy(p==='/'?homeGuide(oldHtml,{available:false}):oldHtml,p),{headers});
  let markup=p==='/'?homeGuide(oldHtml,{available:false}):oldHtml;
  try{const merged=await createCatalog({store,now:clock}).marketingRoute(req,oldHtml);if(merged?.ok)markup=await merged.text()}catch{console.warn('Public event catalogue could not be rendered; original marketing page retained.');}
  return new Response(visitorCopy(markup,p),{headers});
 }};
}
