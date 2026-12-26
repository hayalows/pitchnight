import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
const variant=process.argv[2]==='base',sdir=variant?'../../2026-12-26-public-menu/site':'../site',pdir=variant?'../../2026-12-26-commercial-audit/pass':'../pass';
const {default:original}=await import(sdir+'/original-marketing.js');
const {finder}=await import(sdir+'/public-ux.mjs');
const {recoveryPage,returnJs}=await import(pdir+'/rehearsal-return.mjs');
const recoveryJs=variant?'':(await import('../site/recovery-shell.mjs')).recoveryJs;
const recoveryCss=variant?'':(await import('../site/recovery-shell.mjs')).recoveryCss;
const origin='https://offscriptgh.com', slug='pilot-'+'d'.repeat(24), rows=[{slug:'demo-001',path:'/events/e/demo-001/',title:'DEMO-001',rehearsal:true}];
const CSP="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
const server=createServer(async(req,res)=>{const p=new URL(req.url,origin).pathname;let r;
 const page=(s,head={})=>new Response(s,{headers:{'Content-Type':'text/html; charset=utf-8',...head}});
 try{
 if(p==='/find-my-pass/')r=page(finder(rows,true));
 else if(p==='/empty/')r=page(finder([],true));
 else if(p==='/unavailable/')r=page(finder([],false));
 else if(p==='/multi/')r=page(finder([...rows,{slug:'demo-002',path:'/events/e/demo-002/',title:'Demo-002: unusually long synthetic test event for layout validation',rehearsal:true}],true));
 else if(p==='/pass/e/demo-001/recover/')r=page(recoveryPage(slug,'demo-001'),{'Content-Security-Policy':CSP,'Cache-Control':'private,no-store'});
 else if(p==='/pass/rehearsal-return.mjs')r=new Response(returnJs,{headers:{'Content-Type':'text/javascript'}});
 else if(p==='/offscript-recovery.js')r=new Response(recoveryJs,{headers:{'Content-Type':'text/javascript'}});
 else if(p==='/offscript-recovery.css')r=new Response(recoveryCss,{headers:{'Content-Type':'text/css'}});
 else if(p==='/pass/brand.css'||p==='/pass/pilot/pilot.css')r=await original.fetch(new Request(origin+'/offscript.css'),{},{});
 else if(/^\/assets\/fonts\/(?:anton-props|space-grotesk-props)\.woff2$/.test(p))r=new Response(await readFile(new URL('../../../../'+p.slice(1),import.meta.url)),{headers:{'content-type':'font/woff2'}});
 else if(p.startsWith('/assets/')||p.startsWith('/api/'))r=new Response(null,{status:404});
 else r=await original.fetch(new Request(origin+req.url),{},{});
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(new Uint8Array(await r.arrayBuffer()));
 }catch(e){res.writeHead(500);res.end(String(e))}
});server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
