import {D1FlyerStore,MemoryFlyerStore,FlyerFault,SHARED_IMAGE,unlistedImagePath,FLYER_PREFIX,FLYER_FILE,isStoredFlyer,handleUpload,imageResponse} from './flyer-store.mjs';
import {refreshEventsIndex,classifyEvent} from './index-design.mjs';
import {renderEventDetail} from './detail-template.mjs';
// Deliberately has no access to orders, customers, guest data, test keys, QR or Stage.
// Core only accepts native identity/metadata already resolved by trusted server code.
import {testListing,testBadge,homeGuide} from './public-ux.mjs';
const VIS=new Set(['draft','unlisted','scheduled','public','archived']);
const ID=/^[a-z0-9][a-z0-9-]{0,39}$/;
const isId=s=>typeof s==='string'&&ID.test(s)&&!/^pilot-[a-f0-9]{24}$/.test(s);
const TOKEN=/^[a-f0-9]{48}$/;
const routeId=s=>'/events/e/'+s+'/';
const unlistedPath=s=>'/events/u/'+s+'/';
const str=(s,n,required=false)=>{if(typeof s!=='string'||s.length>n||/[\u0000-\u001f\u007f]/.test(s)||required&&!s.trim())throw new Fault(400,'Check the publication details.');return s.trim()};
const LIMIT=8192;
class Fault extends Error {constructor(status,message){super(message);this.status=status}}
const clone=o=>structuredClone(o);
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
const time=x=>{if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(x)||Number.isNaN(Date.parse(x)))throw new Fault(400,'Choose a valid publication time with its timezone.');return Date.parse(x)};
const visible=(r,now)=>r.visibility==='public'||(r.visibility==='scheduled'&&r.publishMs<=now);
const daySort=r=>r.approved.eventDate||'9999';
const order=(a,b)=>daySort(a).localeCompare(daySort(b))||a.eventId.localeCompare(b.eventId);
const htmlEscape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const fail=()=>{throw new Fault(404,'Not found')};
const safeFlyer=s=>{
 if(s==null||s==='')return null;
 if(typeof s!=='string'||s.length>250||!/^\/assets\/(?:[a-zA-Z0-9][a-zA-Z0-9_-]*\/)*[a-zA-Z0-9][a-zA-Z0-9_-]*\.(?:png|jpg|jpeg|webp|avif)$/i.test(s))throw new Fault(400,'Choose an existing public image under /assets/.');
 return s;
};
const base=slug=>({slug,visibility:'draft',featured:false,publishAt:null,revision:0,summary:'',flyer:null,publicPath:null,unlistedPath:null});
export class MemoryCatalogStore{
 #rows=new Map();
 constructor(){this.flyers=new MemoryFlyerStore(this)}
 async get(id){return clone(this.#rows.get(id)??null)}
 async getUnlisted(t){return clone([...this.#rows.values()].find(r=>r.visibility==='unlisted'&&r.unlistedToken===t)??null)}
 async list(now,home){return [...this.#rows.values()].filter(r=>visible(r,now)&&(!home||r.featured)).map(clone)}
 async cas(row,expected){if(isStoredFlyer(row.approved?.flyer)&&this.flyers.rows.get(row.approved.flyer)?.slug!==row.eventId)return false;if((this.#rows.get(row.eventId)?.revision??0)!==expected)return false;this.#rows.set(row.eventId,clone(row));return true}
}
function dbRow(r){return r&&{eventId:r.event_id,revision:r.revision,visibility:r.visibility,publishMs:r.publish_ms,featured:r.featured===1,unlistedToken:r.unlisted_token,approved:JSON.parse(r.approved_json),updatedMs:r.updated_ms}}
export class D1CatalogStore{
 constructor(db){if(!db?.prepare)throw new Error('Dedicated catalog binding missing');this.db=db;this.flyers=new D1FlyerStore(db)}
 async get(id){return dbRow(await this.db.prepare('SELECT * FROM event_publications WHERE event_id=?').bind(id).first())}
 async getUnlisted(t){return dbRow(await this.db.prepare("SELECT * FROM event_publications WHERE visibility='unlisted' AND unlisted_token=?").bind(t).first())}
 async list(now,home){let x=await this.db.prepare("SELECT * FROM event_publications WHERE (visibility='public' OR (visibility='scheduled' AND publish_ms<=?)) AND (?=0 OR featured=1)").bind(now,home?1:0).all();return x.results.map(dbRow)}
 async cas(r,expected){const args=[r.revision,r.visibility,r.publishMs,+r.featured,r.unlistedToken,JSON.stringify(r.approved),r.updatedMs],usesUpload=isStoredFlyer(r.approved.flyer),guard='EXISTS(SELECT 1 FROM event_flyers WHERE event_id=? AND path=?)',guardArgs=usesUpload?[r.eventId,r.approved.flyer]:[];let q=expected===0?
 this.db.prepare('INSERT INTO event_publications(event_id,revision,visibility,publish_ms,featured,unlisted_token,approved_json,updated_ms) '+(usesUpload?'SELECT ?,?,?,?,?,?,?,? WHERE '+guard:'VALUES(?,?,?,?,?,?,?,?)')+' ON CONFLICT(event_id) DO NOTHING').bind(r.eventId,...args,...guardArgs):
 this.db.prepare('UPDATE event_publications SET revision=?,visibility=?,publish_ms=?,featured=?,unlisted_token=?,approved_json=?,updated_ms=? WHERE event_id=? AND revision=?'+(usesUpload?' AND '+guard:'')).bind(...args,r.eventId,expected,...guardArgs);let w=await q.run();return w.meta?.changes===1}
}
function nativeSource(source,slug){
 if(!isId(slug)||!source||source.slug!==slug||source.synthetic===true||source.source==='paystack-sandbox')fail();
 return {slug,...(typeof source.rehearsal==='boolean'?{rehearsal:source.rehearsal}:{}),title:str(source.title,150,true),edition:str(String(source.edition??''),60),venue:str(source.venue??'',200),eventDate:str(source.eventDate??'',150),opensAt:str(source.opensAt??'',55),endsAt:str(source.endsAt??'',55)};
}
function project(r){const {slug,title,edition,venue,eventDate,opensAt,endsAt,summary,flyer}=r.approved;return {slug,...(r.approved.rehearsal===false?{rehearsal:false}:testListing(r.approved)?{rehearsal:true}:{}),title,edition,venue,eventDate,opensAt,endsAt,summary,flyer,path:r.visibility==='unlisted'?unlistedPath(r.unlistedToken):routeId(slug)}}
const meta=(r,now)=>({slug:r.eventId,visibility:r.visibility,featured:r.featured,publishAt:r.publishMs==null?null:new Date(r.publishMs).toISOString(),revision:r.revision,summary:r.approved.summary,flyer:r.approved.flyer,publicPath:visible(r,now)?routeId(r.eventId):null,unlistedPath:r.visibility==='unlisted'?unlistedPath(r.unlistedToken):null});
export async function savePublication(store,source,input,now=Date.now()){
 const native=nativeSource(source,source?.slug);
 if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).some(k=>!['visibility','featured','publishAt','summary','flyer','expectedRevision','publishRehearsalListing'].includes(k)))throw new Fault(400,'Use only the publication fields.');
 const {expectedRevision,visibility,featured=false}=input;if(input.publishRehearsalListing!==undefined&&typeof input.publishRehearsalListing!=='boolean')throw new Fault(400,'Confirm the listing choice.');if(source.rehearsal===true&&!['draft','archived'].includes(visibility)&&input.publishRehearsalListing!==true)throw new Fault(409,'Confirm publishing these event details while rehearsal continues. Test payments and guests stay private.');if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!VIS.has(visibility)||typeof featured!=='boolean')throw new Fault(400,'Check the revision, visibility and homepage selection.');
 const summary=str(input.summary??'',600),flyer=safeFlyer(input.flyer);
 if(flyer?.startsWith(FLYER_PREFIX)&&(!isStoredFlyer(flyer)||!store.flyers||!await store.flyers.owns(native.slug,flyer)))throw new Fault(400,'Choose a flyer uploaded for this event.');
 let when=null;if(visibility==='scheduled'){when=time(input.publishAt);if(when<=now)throw new Fault(400,'Choose a future publication time or Publish now.')}else if(input.publishAt!=null&&input.publishAt!=='')throw new Fault(400,'Only scheduled listings use a publication time.');
 const old=await store.get(native.slug);
 if((old?.revision??0)!==expectedRevision)throw new Fault(409,'Publication changed elsewhere. Refresh before saving.');
 const row={eventId:native.slug,revision:expectedRevision+1,visibility,publishMs:when,featured:featured&&['public','scheduled'].includes(visibility),unlistedToken:visibility==='unlisted'?(old?.unlistedToken||token()):null,approved:{...native,summary,flyer},updatedMs:now};
 if(!await store.cas(row,expectedRevision))throw new Fault(409,'Publication changed elsewhere. Refresh before saving.');
 return meta(row,now);
}
export async function publicList(store,now=Date.now(),home=false){return (await store.list(now,home)).filter(r=>visible(r,now)&&(!home||r.featured)).sort(order).map(project).filter(item=>!home||classifyEvent(item,now)==='upcoming')}
export async function publicDetail(store,slug,now=Date.now()){if(!isId(slug))return null;let r=await store.get(slug);return r&&visible(r,now)?project(r):null}
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
function json(x,s=200){return Response.json(x,{status:s,headers:{...headers,'X-Robots-Tag':'noindex, nofollow, noarchive'}})}
function html(x,status=200,privateView=false){return new Response(x,{status,headers:{'Content-Type':'text/html; charset=utf-8',...headers,...(privateView?{'X-Robots-Tag':'noindex, nofollow, noarchive'}:{})}})}
async function input(req){if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new Fault(415,'JSON required');if(Number(req.headers.get('content-length')??0)>LIMIT)throw new Fault(413,'Request too large');if(!req.body)throw new Fault(400,'Missing publication details');let rd=req.body.getReader(),bytes=[],len=0;for(;;){let ch=await rd.read();if(ch.done)break;len+=ch.value.length;if(len>LIMIT){await rd.cancel();throw new Fault(413,'Request too large')}bytes.push(ch.value)}const out=new Uint8Array(len);let i=0;for(let v of bytes){out.set(v,i);i+=v.length}try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(out))}catch{throw new Fault(400,'Invalid publication details')}}
function escapeFault(e){const known=e instanceof Fault||e instanceof FlyerFault;return json({error:known?e.message:'Publication unavailable'},known?e.status:503)}
// Native login/role checks belong to the caller. No public route calls either authority.
export function createCatalog({store,now=Date.now,getNativeEvent,staffAuthority,getRehearsal,detailModal}){
 const staffRoute=async req=>{try{
  const u=new URL(req.url),m=u.pathname.match(/^\/api\/pass\/catalog\/events\/([a-z0-9-]{1,40})(?:\/(flyers)(?:\/([a-z0-9.]+))?)?\/?$/);if(!m||!isId(m[1])||m[3]&&!FLYER_FILE.test(m[3]))return json({error:'Not found'},404);
  const mutation=req.method==='POST';if(m[2]?m[3]?!['GET','HEAD'].includes(req.method):!mutation:!mutation&&req.method!=='GET')return json({error:'Method not allowed'},405);
  if(mutation&&req.headers.get('Origin')!==u.origin)return json({error:'Origin not permitted'},403);
  if(!store||typeof staffAuthority!=='function'||typeof getNativeEvent!=='function')throw new Error('Missing configuration');
  const permit=await staffAuthority(req,{mutation,slug:m[1]});if(permit instanceof Response)return permit;if(permit!==true)return json({error:'Not found'},404);
  const source=await getNativeEvent(req,m[1]);nativeSource(source,m[1]);
  if(m[2]){if(!store.flyers)throw new Error('Flyer storage unavailable');return m[3]?await imageResponse(store.flyers,req,m[1],FLYER_PREFIX+m[3],now(),false):json(await handleUpload(store.flyers,req,m[1],now()),201)}
  if(mutation)return json({publication:await savePublication(store,source,await input(req),now())});
  const r=await store.get(m[1]);return json({publication:r?meta(r,now()):base(m[1])});
 }catch(e){return escapeFault(e)}};
 const publicRoute=async req=>{try{
  const url=new URL(req.url),p=url.pathname,isApi=p==='/api/events/catalog'||p==='/api/events/catalog/';
  let detail=p.match(/^\/events\/e\/([a-z0-9-]{1,40})\/?$/),unlisted=p.match(/^\/events\/u\/([a-f0-9]{48})\/?$/);
  if(p.startsWith(FLYER_PREFIX)){if(!isStoredFlyer(p)&&!SHARED_IMAGE.test(p))return json({error:'Not found'},404);if(!store?.flyers)throw new Error('Flyer storage unavailable');return await imageResponse(store.flyers,req,null,p,now(),true)}
  if(!isApi&&!detail&&!unlisted)return null;
  if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Method not allowed'},405);
  let out;if(isApi){out=json({events:await publicList(store,now(),url.searchParams.get('surface')==='home')});}
  else{let item;if(detail)item=await publicDetail(store,detail[1],now());else{let r=await store.getUnlisted(unlisted[1]);item=r?.visibility==='unlisted'&&r.unlistedToken===unlisted[1]?project(r):null;if(item&&isStoredFlyer(item.flyer))item.flyer=await unlistedImagePath(item.flyer,r.unlistedToken);}
   if(!item)out=html('<!doctype html><title>Not found</title><main><h1>Event not found.</h1><a href="/events/">Back to events</a></main>',404,true);
   else {let checkout=null;
    // Public data is a separate affirmative capability. An unlisted bearer is not permission to expose checkout.
    if(detail && req.method==='GET' && typeof getRehearsal==='function')checkout=await readPublicRehearsal(getRehearsal,req,item.slug);
    if(checkout?.availabilityUnknown){item={...item,availabilityUnknown:true};checkout=null;}
    out=html(renderEventDetail(item,checkout,now(),detailModal),200,!!unlisted||testListing(item));
   }}
  return req.method==='HEAD'?new Response(null,out):out;
 }catch(e){return escapeFault(e)}};
 const marketingRoute=async(req,originalHtml)=>{
  const path=new URL(req.url).pathname;if(!['/','/events/','/events'].includes(path)||!['GET','HEAD'].includes(req.method))return null;
  const timestamp=now(),eligible=(await store.list(timestamp,false)).filter(r=>visible(r,timestamp)).sort(order),list=eligible.map(project);
  if(path==='/events/'||path==='/events')return html(req.method==='HEAD'?null:refreshEventsIndex(originalHtml,{items:list,now:timestamp}));
  const upcoming=list.filter(x=>classifyEvent(x,timestamp)==='upcoming'),guide=homeGuide(originalHtml,{all:upcoming});
  // Homepage feature opt-in remains authoritative. All public dates above come from the public catalogue, not only featured cards.
  const featured=eligible.filter(r=>r.featured).map(project).filter(x=>classifyEvent(x,timestamp)==='upcoming');if(!featured.length)return html(req.method==='HEAD'?null:guide);
  const tag=/<section\b[^>]*\bid=["']story["'][^>]*>/i;if(!tag.test(guide))return html(req.method==='HEAD'?null:guide);
  return html(req.method==='HEAD'?null:guide.replace(tag,m=>catalogSection(featured,true)+'\n'+m));
 };
 return {staffRoute,publicRoute,marketingRoute};
}
function replaceEditionTwoPlaceholder(doc,isHome){
 if(isHome){return doc.replace(/(<h2[^>]*id=["']next-title["'][^>]*>)Edition\s*002(?:\s|<br\s*\/?\s*>)*is\s*on\s*the\s*way\.(<\/h2>)/i,'$1The next night is announced.$2').replace(/Be first to hear the date, the venue and the format\./i,'See the event details below, or join the list for updates.').replace(/Events in Ghana for shared ideas, good company and real connection\. Edition 002 is on the way\./gi,'Events in Ghana for shared ideas, good company and real connection.');}
 return doc.replace(/<aside\b[^>]*class=["']archive-soon["'][^>]*>[\s\S]*?<\/aside>/i,m=>/No date or format has been announced yet\./i.test(m)?'':m);
}
const humanDate=value=>{if(!value)return '';if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(value+'T12:00:00Z');return Number.isNaN(+d)?value:new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Accra'}).format(d)};
const localTime=v=>{if(!v||!/(?:Z|[+-]\d{2}:\d{2})$/.test(v))return '';const d=new Date(v);if(Number.isNaN(+d))return '';return new Intl.DateTimeFormat('en-GB',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'Africa/Accra'}).format(d)};
const CATALOG_STYLE='<style>.osc{padding:clamp(2.4rem,6vw,5rem) 0;background:#faf4e7;color:#141414}.osc .osc-kicker{font:700 .76rem/1.4 Space,system-ui,sans-serif;color:#1036af;letter-spacing:.12em;text-transform:uppercase;margin:0 0 .5rem}.osc h2,.osc h3{font-family:Anton,Impact,sans-serif;font-weight:400;line-height:1.03;text-transform:uppercase;margin:0;overflow-wrap:anywhere}.osc h2{font-size:clamp(2.4rem,6vw,5rem);margin:0 0 1.3rem}.osc h3{font-size:clamp(1.8rem,3.5vw,3rem);margin:0 0 .55rem}.osc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,23rem),1fr));gap:1rem}.osc-card{background:#fffdf5;border:2px solid #141414;box-shadow:4px 4px #141414;margin:0;overflow:hidden}.osc-body{padding:clamp(1.2rem,3vw,2rem);min-width:0}.osc-body p{max-width:54ch;overflow-wrap:anywhere}.osc-meta{font-size:.85rem;font-weight:700;line-height:1.45;margin:0 0 .8rem}.osc-link{display:inline-flex;align-items:center;min-height:44px;padding:9px 15px;margin-top:.55rem;font-weight:700;text-decoration:none;border:2px solid #141414;background:#ffd63b;color:#141414;line-height:1.3;overflow-wrap:anywhere}.osc-link:focus-visible{outline:3px solid #1036af;outline-offset:3px}.osc-img{display:block;width:100%;max-height:18rem;object-fit:contain;background:#f1ebdb}.osc .wrap{max-width:75rem;width:min(calc(100% - 40px),75rem);margin:auto}</style>';
function catalogSection(items,home){return CATALOG_STYLE+'<section class="osc" data-offscript-public-listing aria-labelledby="published-event-title"><div class="wrap"><p class="osc-kicker">OFFSCRIPT / GHANA</p><h2 id="published-event-title">'+(items.every(testListing)?'Try a test event.':home?'Featured events.':'Upcoming events.')+'</h2><div class="osc-grid">'+items.map(item=>'<article class="osc-card">'+(item.flyer?'<img class="osc-img" src="'+htmlEscape(item.flyer)+'" alt="" loading="lazy"/>':'')+'<div class="osc-body">'+(testListing(item)?testBadge:'')+'<p class="osc-meta">'+htmlEscape([humanDate(item.eventDate),item.venue].filter(Boolean).join(' · '))+'</p><h3>'+htmlEscape(item.title)+'</h3>'+(item.summary?'<p>'+htmlEscape(item.summary)+'</p>':'')+'<a class="osc-link" href="'+htmlEscape(item.path)+'" aria-label="Event details: '+htmlEscape(item.title)+'">Event details →</a></div></article>').join('')+'</div></div></section>'}
// Render only a positive, strictly matching, finite public TEST projection. No provider/invite link is accepted.
// Don't call a temporarily held seat, a paused sale, or a future tier 'sold out'.
export function publicTierView(t,salesOpen){
 const available=salesOpen===true&&t?.available===true;
 const soldOut=salesOpen===true&&t?.available===false&&Number.isSafeInteger(t.capacity)&&t.capacity>0&&t.sold===t.capacity&&t.held===0&&t.remaining===0;
 return {name:t?.name,amount:t?.amount,available,...(soldOut?{soldOut:true}:{})};
}
export function safeRehearsalView(value,expectedSlug){
 if(!isId(expectedSlug)||!value||value.nativeSlug!==expectedSlug||value.mode!=='test'||value.publicCheckout!==true||value.currency!=='GHS'||!Array.isArray(value.tiers)||!value.tiers.length||value.tiers.length>8)return null;
 let seen=new Set(),tiers=[];
 for(const t of value.tiers){
  if(!t||typeof t.name!=='string'||!t.name.trim()||t.name.length>70||/[\u0000-\u001f\u007f]/.test(t.name)||!Number.isSafeInteger(t.amount)||t.amount<10||t.amount>10000000||typeof t.available!=='boolean')return null;
  const name=t.name.trim();if(seen.has(name.toLowerCase()))return null;seen.add(name.toLowerCase());tiers.push({name,amount:t.amount,available:t.available,...(t.soldOut===true&&!t.available?{soldOut:true}:{})});
 }
 // Optional short-lived display quote. All fields are identical to the public preview;
 // no provider URL, invite, token, guest or receipt enters this projection.
 const q=value.quote;let quote=null;
 if(q&&typeof q.slug==='string'&&/^pilot-[a-f0-9]{24}$/.test(q.slug)&&Number.isSafeInteger(q.generatedAt)&&q.generatedAt>0&&Array.isArray(q.tiers)&&q.tiers.length===tiers.length){
  const seenIds=new Set();let good=true;const qt=[];
  for(let i=0;i<tiers.length;i++){const t=q.tiers[i],v=tiers[i];if(!t||typeof t.id!=='string'||!/^tier-[a-f0-9]{16}$/.test(t.id)||seenIds.has(t.id)||t.name!==v.name||t.amount!==v.amount||t.available!==v.available||!Number.isInteger(t.capacity)||t.capacity<1||t.capacity>200||!Number.isInteger(t.sold)||t.sold<0||!Number.isInteger(t.held)||t.held<0||t.sold+t.held>t.capacity||t.available&&t.capacity===t.sold+t.held){good=false;break}seenIds.add(t.id);qt.push({id:t.id,name:v.name,amount:v.amount,capacity:t.capacity,sold:t.sold,held:t.held,available:v.available});}
  if(good){quote={slug:q.slug,generatedAt:q.generatedAt,tiers:qt};const v=q.discounts;if(v&&typeof v.promoEnabled==='boolean'){const g=v.group;quote.discounts={promoEnabled:v.promoEnabled,group:g&&Number.isInteger(g.minQuantity)&&g.minQuantity>=2&&g.minQuantity<=12&&Number.isInteger(g.percentOff)&&g.percentOff>=1&&g.percentOff<=50?{minQuantity:g.minQuantity,percentOff:g.percentOff}:null};}}
 }
 return {nativeSlug:expectedSlug,tiers,...(quote?{quote}:{})};
}
async function readPublicRehearsal(fn,request,slug){
 let timer;
 try{
  const value=await Promise.race([Promise.resolve().then(()=>fn(request,slug)),new Promise(resolve=>{timer=setTimeout(()=>resolve({availabilityUnknown:true}),1400)})]);
  if(value?.availabilityUnknown===true)return {availabilityUnknown:true};
  const view=safeRehearsalView(value,slug);return value!=null&&!view?{availabilityUnknown:true}:view;
 }catch{return {availabilityUnknown:true}}finally{clearTimeout(timer)}
}
const publicMoney=n=>'GH₵'+(n/100).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2});
function rehearsalSection(view){
 if(!view)return '<h2>Tickets</h2><p class="ticket">Online ticket sales are not open.</p>';
 const hasPlace=view.tiers.some(x=>x.available),summary='<p class="test-warn"><strong>No real money. No real registration.</strong> This is a practice checkout. Use test payment details only. It will not reserve a place at the event.</p>';
 return '<section class="test-check" aria-labelledby="test-check-title"><span class="eyebrow tag">TEST ONLY</span><h2 id="test-check-title">Try the ticketing experience.</h2>'+summary+'<ul class="test-tiers" aria-label="Test ticket prices">'+view.tiers.map(t=>'<li><div><strong>'+htmlEscape(t.name)+'</strong><span>'+(t.available?'Available to test':'Not available to test')+'</span></div><b>'+htmlEscape(publicMoney(t.amount))+'</b></li>').join('')+'</ul>'+(hasPlace?'<a class="test-cta" href="/pass/pilot/#public='+encodeURIComponent(view.nativeSlug)+'">Try test checkout <span aria-hidden="true">→</span></a>':'<p>No test tickets are available right now.</p>')+'</section>';
}
function detailHtml(i,checkout){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+htmlEscape(i.title)+' | Offscript Ghana</title><style>@font-face{font-family:Anton;src:url(/assets/fonts/anton-props.woff2)}@font-face{font-family:Space;src:url(/assets/fonts/space-grotesk-props.woff2);font-weight:300 700}*{box-sizing:border-box}body{margin:0;background:#faf4e7;color:#141414;font:1rem/1.5 Space,system-ui,sans-serif}header,main,footer{width:min(calc(100% - 40px),52rem);margin:auto}header{padding:1.2rem 0;border-bottom:2px solid #141414}a{color:#1036af;font-weight:bold}main{padding:clamp(1.75rem,5vw,5rem) 0}h1{font:clamp(2.8rem,9vw,6rem)/1.04 Anton,Impact,sans-serif;text-transform:uppercase;margin:1rem 0;overflow-wrap:anywhere}h2{font:2rem Anton,Impact,sans-serif;margin:1.8rem 0 .3rem}.ticket{background:#ffd63b;padding:1rem 1.25rem;border:2px solid #141414;max-width:35rem}.eyebrow{font-weight:700;font-size:.77rem;letter-spacing:.11em}.meta{font-weight:700}img{max-width:100%;height:auto}footer{border-top:1px solid #141414;padding:1rem 0;color:#5a554e}p{overflow-wrap:anywhere}.test-check{max-width:39rem;border-top:2px solid #141414;margin-top:2rem;padding-top:1.2rem}.test-check .tag{display:inline-block;background:#ffd63b;color:#141414;border:1px solid;padding:.16rem .5rem}.test-check h2{margin:.65rem 0}.test-warn{max-width:54ch}.test-warn strong{display:block}.test-tiers{padding:0;margin:1rem 0;list-style:none;border-top:1px solid #5a554e}.test-tiers li{display:flex;justify-content:space-between;gap:.7rem;align-items:flex-start;border-bottom:1px solid #c2b9a8;padding:.75rem 0}.test-tiers li>*{min-width:0;overflow-wrap:anywhere}.test-tiers li span{display:block;font-size:.82rem;color:#554e46}.test-cta{display:inline-flex;min-height:44px;align-items:center;gap:.8rem;background:#ffd63b;border:2px solid #141414;box-shadow:3px 3px #141414;color:#141414;padding:.65rem 1.1rem;text-decoration:none}.test-cta:focus-visible{outline:3px solid #1036af;outline-offset:4px}.lead{font-size:1.15rem;max-width:42rem}</style></head><body><header><a href="/events/">← Offscript events</a></header><main><p class="eyebrow">OFFSCRIPT GHANA'+(i.edition?' / EDITION '+htmlEscape(i.edition):'')+'</p><h1>'+htmlEscape(i.title)+'</h1>'+(i.summary?'<p class="lead">'+htmlEscape(i.summary)+'</p>':'')+'<p class="meta">'+htmlEscape([humanDate(i.eventDate),i.venue].filter(Boolean).join(' · ')||'Event details to be confirmed.')+'</p>'+(i.flyer?'<img src="'+htmlEscape(i.flyer)+'" alt="Event flyer for '+htmlEscape(i.title)+'"/>':'')+(localTime(i.opensAt)?'<p>Doors open at '+htmlEscape(localTime(i.opensAt))+' GMT.</p>':'')+rehearsalSection(checkout)+'</main><footer>Offscript Ghana</footer></body></html>'}
