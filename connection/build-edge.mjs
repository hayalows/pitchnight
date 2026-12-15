import fs from 'node:fs';import {execFileSync} from 'node:child_process';import {fileURLToPath} from 'node:url';const read=x=>fs.readFileSync(new URL(x,import.meta.url),'utf8');
const types={'/connection/':['index.html','text/html; charset=utf-8'],'/connection/lab.css':['lab.css','text/css; charset=utf-8'],'/connection/brand.css':['brand.css','text/css; charset=utf-8'],'/connection/site.js':['site.js','text/javascript; charset=utf-8'],'/connection/lab.mjs':['lab.mjs','text/javascript; charset=utf-8'],'/connection/engine.mjs':['engine.mjs','text/javascript; charset=utf-8'],'/connection/scheduler.mjs':['scheduler.mjs','text/javascript; charset=utf-8']};
const assets=Object.fromEntries(Object.entries(types).map(([path,[f,t]])=>[path,[read(f),t]]));
let out='const assets='+JSON.stringify(assets)+';\nconst connectionExecute=(()=>{\n'+read('engine.mjs').replace(/export function /g,'function ')+'\nreturn execute;})();\n'+read('room-worker.js')+'\n'+read('neon-adapter.mjs').replace('export function','function')+'\n'+read('edge-worker.mjs').replace('export function','function')+'\nexport default createConnectionWorker(assets,connectionHandle,neonRoomDb);\n';
if(process.env.OAGO_CORE_PATH){
 const core=process.env.OAGO_CORE_PATH;
 if(execFileSync('git',['-C',core,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!=='022f11756acc5f4ffbcbdcac4447e9706248a3e3'||execFileSync('git',['-C',core,'status','--porcelain'],{encoding:'utf8'}).trim())throw Error('OAGO checkout must match the clean pinned revision');
 const {build}=await import('../pass/node_modules/esbuild/lib/main.js');
 await build({stdin:{contents:"export {draft,standard} from './frontier/index.mjs'; export {graph} from './research/oago/core.mjs';",resolveDir:core,sourcefile:'private-oago-entry.mjs'},bundle:true,format:'esm',platform:'browser',minify:true,outfile:fileURLToPath(new URL('../pass/oago-runtime.generated.mjs',import.meta.url))});
 const bundle=await build({entryPoints:[fileURLToPath(new URL('oago-lab-adapter.mjs',import.meta.url))],bundle:true,format:'iife',globalName:'oagoLab',platform:'browser',minify:true,write:false});
 const marker='const connectionExecute=(()=>{';
 if(out.split(marker).length!==2||out.split('return execute;})();').length!==2)throw Error('Connection source drift');
 out=out.replace(marker,()=>'// OAGO_LAB_SERVER_START\n'+bundle.outputFiles[0].text+'\nconst connectionLegacyExecute=(()=>{').replace('return execute;})();','return execute;})();\nconst connectionExecute=input=>oagoLab.executeOagoLab(input,connectionLegacyExecute);');
}
if(process.argv.includes('--stdout'))process.stdout.write(out);
else {fs.writeFileSync(new URL('edge.generated.mjs',import.meta.url),out);console.log('Built connection worker',Buffer.byteLength(out),'bytes');}
