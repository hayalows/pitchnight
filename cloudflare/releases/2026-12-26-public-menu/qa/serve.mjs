import {createServer} from 'node:http';

const source=process.argv[2]==='base'?'../../2026-12-26-commercial-audit/site/':'../site/';
const {savePublication,MemoryCatalogStore}=await import(source+'catalog.mjs');
const {attachCatalogToMarketing}=await import(source+'marketing-worker.mjs');
const {default:original}=await import(source+'original-marketing.js');
const origin='https://offscriptgh.com';const s=new MemoryCatalogStore();await savePublication(s,{title:'Demo-001',slug:'demo-001',eventDate:'2027-02-14',rehearsal:true},{expectedRevision:0,visibility:'public',featured:true,summary:'Nav test fixture',publishRehearsalListing:true});const worker=attachCatalogToMarketing(original,{getStore:()=>s});const env={EVENT_CATALOG_ENABLED:'1',PUBLIC_REHEARSAL_SERVICE:{fetch:()=>Response.json({event:{slug:'pilot-'+'a'.repeat(24),enabled:true,testOnly:true,visibility:'public-preview',salesOpen:true,tiers:[{id:'tier-'+'a'.repeat(16),name:'Regular',amount:5000,capacity:10,sold:0,held:0,available:true}]}})}};
const server=createServer(async(req,res)=>{try{if(req.url.startsWith('/assets/')||req.url.startsWith('/api/analytics')){res.writeHead(204);res.end();return;}if(req.url.startsWith('/events/pitch-night-001/')){res.writeHead(404);res.end();return;}const r=await worker.fetch(new Request(origin+req.url),env,{});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(new Uint8Array(await r.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e))}});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
