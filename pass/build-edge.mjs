import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {preserveLiveAssets} from './release-v24-assets.mjs';
import {preserveCommandAssets} from './release-v241-assets.mjs';
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
await build({stdin:{contents:"export {startRegistration,startAuthentication} from '@simplewebauthn/browser';",resolveDir:fileURLToPath(new URL('.',import.meta.url))},bundle:true,format:'esm',platform:'browser',minify:true,outfile:fileURLToPath(new URL('webauthn.generated.mjs',import.meta.url))});
const files={'/pass/webauthn.mjs':['webauthn.generated.mjs','text/javascript; charset=utf-8'],'/pass/':['index.html','text/html; charset=utf-8'],'/pass/team/':['team.html','text/html; charset=utf-8'],'/pass/pass.css':['pass.css','text/css; charset=utf-8'],'/pass/client.mjs':['client.mjs','text/javascript; charset=utf-8'],'/pass/experience.mjs':['experience.mjs','text/javascript; charset=utf-8'],'/pass/brand.css':['../connection/brand.css','text/css; charset=utf-8'],'/pass/site.js':['../connection/site.js','text/javascript; charset=utf-8'],'/pass/qr.js':['node_modules/qrcode-generator/qrcode.js','text/javascript; charset=utf-8']};
let assets=Object.fromEntries(Object.entries(files).map(([path,[file,type]])=>{
 const body=read(file);
 const etag='"'+createHash('sha256').update(body).digest('hex')+'"';
 return [path,[body,type,etag]];
}));
if(process.env.PASS_COMMAND_ASSET_BASE)assets=preserveCommandAssets(process.env.PASS_COMMAND_ASSET_BASE,assets,read('../site/src/pass-team.html'),read('pass.css'));
else if(process.env.PASS_RELEASE_ASSET_BASE)assets=preserveLiveAssets(process.env.PASS_RELEASE_ASSET_BASE,assets,read('../site/src/pass.html'),read('pass.css'));
const strip=s=>s.replace(/^import .*;\r?\n/gm,'').replace(/export function /g,'function ');
const source="import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';\n"+'const assets='+JSON.stringify(assets)+';\nconst {plan}=(()=>{'+strip(read('../connection/engine.mjs'))+'\nreturn {plan};})();\nconst {neonRoomDb}=(()=>{'+strip(read('../connection/neon-adapter.mjs'))+'\nreturn {neonRoomDb};})();\nconst {interestPlan:legacyPlan}=(()=>{'+strip(read('intelligence-fast.mjs'))+'\nreturn {interestPlan};})();\nconst {compatibilityGraph}=(()=>{'+strip(read('compatibility.mjs'))+'\nreturn {compatibilityGraph};})();\nconst graph=compatibilityGraph;\nconst {optimizeSeats,seatNeighborPairs}=(()=>{'+strip(read('seating-engine.mjs'))+'\nreturn {optimizeSeats,seatNeighborPairs};})();\nconst {interestPlan,suggest}=(()=>{'+strip(read('intelligence-v095.mjs'))+'\nreturn {interestPlan,suggest};})();\n' +strip(read('passkey.mjs'))+'\n' +strip(read('staff-passkey.mjs'))+'\n'+strip(read('worker.mjs'))+'\nexport default createPassWorker(assets);\n';
await build({stdin:{contents:source,resolveDir:fileURLToPath(new URL('.',import.meta.url)),sourcefile:'pass-edge.mjs'},bundle:true,format:'esm',platform:'browser',minify:true,legalComments:'eof',outfile:fileURLToPath(new URL('edge.generated.mjs',import.meta.url))});console.log('Pass Worker candidate built:',fs.statSync(new URL('edge.generated.mjs',import.meta.url)).size,'bytes');
