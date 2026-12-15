// Disposable simulation server: the real bundled Pass Worker on a controllable clock and in-memory SQLite.
import http from 'node:http';import fs from 'node:fs';import {DatabaseSync} from 'node:sqlite';
const root=(await import('node:url')).fileURLToPath(new URL('../../',import.meta.url));
let offset=0;const realNow=Date.now.bind(Date);Date.now=()=>realNow()+offset;
const RealDate=Date;
const worker=(await import(process.env.PASS_SIM_WORKER?(await import('node:url')).pathToFileURL(process.env.PASS_SIM_WORKER).href:new URL('../../edge.generated.mjs',import.meta.url))).default;
const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(root+'schema.sql','utf8'));
const store={prepare(sql){return{bind(...a){return{first:async()=>db.prepare(sql).get(...a)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...a).changes)}})}}}}};
const env={PASS_DB:store,PASS_SECRET:'fictional-local-only-32-bytes-long',PASS_ADMIN_KEY:'fictional-admin',PASS_ISSUER_KEY:'fictional-issuer',PASS_SCANNER_KEY:'fictional-scanner',PASS_HOST_KEY:'fictional-host',PASS_LOCAL:'1'};
const port=Number(process.env.PORT||18800),origin='http://localhost:'+port;
http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,origin);
 if(url.pathname==='/__clock'){if(url.searchParams.get('set'))offset=Date.parse(url.searchParams.get('set'))-realNow();if(url.searchParams.get('add'))offset+=Number(url.searchParams.get('add'));res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({now:Date.now(),iso:new RealDate(Date.now()).toISOString()}));return}
 const chunks=[];for await(const c of req)chunks.push(c);
 const r=await worker.fetch(new Request(url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),env,{});
 const h=Object.fromEntries(r.headers);const sc=r.headers.getSetCookie?.();res.writeHead(r.status,sc?.length?{...h,'set-cookie':sc}:h);res.end(Buffer.from(await r.arrayBuffer()))
}catch(e){console.error(e);res.writeHead(500);res.end('sim error')}}).listen(port,'127.0.0.1',()=>console.log('sim on',origin));
