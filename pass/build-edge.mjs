import fs from 'node:fs';
import {createHash} from 'node:crypto';
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const files={'/pass/':['index.html','text/html; charset=utf-8'],'/pass/team/':['team.html','text/html; charset=utf-8'],'/pass/pass.css':['pass.css','text/css; charset=utf-8'],'/pass/client.mjs':['client.mjs','text/javascript; charset=utf-8'],'/pass/experience.mjs':['experience.mjs','text/javascript; charset=utf-8'],'/pass/brand.css':['../connection/brand.css','text/css; charset=utf-8'],'/pass/site.js':['../connection/site.js','text/javascript; charset=utf-8'],'/pass/qr.js':['node_modules/qrcode-generator/qrcode.js','text/javascript; charset=utf-8']};
const assets=Object.fromEntries(Object.entries(files).map(([path,[file,type]])=>{
 const body=read(file);
 const etag='"'+createHash('sha256').update(body).digest('hex')+'"';
 return [path,[body,type,etag]];
}));
const strip=s=>s.replace(/^import .*;\r?\n/gm,'').replace(/export function /g,'function ');
const source='const assets='+JSON.stringify(assets)+';\nconst {plan}=(()=>{'+strip(read('../connection/engine.mjs'))+'\nreturn {plan};})();\nconst {neonRoomDb}=(()=>{'+strip(read('../connection/neon-adapter.mjs'))+'\nreturn {neonRoomDb};})();\nconst {interestPlan:legacyPlan}=(()=>{'+strip(read('intelligence-fast.mjs'))+'\nreturn {interestPlan};})();\nconst {compatibilityGraph}=(()=>{'+strip(read('compatibility.mjs'))+'\nreturn {compatibilityGraph};})();\nconst graph=compatibilityGraph;\nconst {optimizeSeats,seatNeighborPairs}=(()=>{'+strip(read('seating-engine.mjs'))+'\nreturn {optimizeSeats,seatNeighborPairs};})();\nconst {interestPlan,suggest}=(()=>{'+strip(read('intelligence-v095.mjs'))+'\nreturn {interestPlan,suggest};})();\n'+strip(read('worker.mjs'))+'\nexport default createPassWorker(assets);\n';
fs.writeFileSync(new URL('edge.generated.mjs',import.meta.url),source);console.log('Pass Worker candidate built:',Buffer.byteLength(source),'bytes');
