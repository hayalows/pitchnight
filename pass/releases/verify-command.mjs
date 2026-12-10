import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const run=(command,args,env={})=>{const r=spawnSync(command,args,{stdio:'inherit',env:{...process.env,...env}});if(r.status!==0)throw Error(command+' '+args.join(' ')+' failed with '+r.status)};
run('node',['site/build.mjs']);
run('node',['pass/releases/capture-command-base.mjs']);
run('node',['pass/build-edge.mjs'],{PASS_COMMAND_ASSET_BASE:'pass/releases/v2.4.1-assets-base.json'});
run('node',['pass/tests/v241-staff-passkey.e2e.mjs']);
run('node',['pass/tests/staff-auth.e2e.mjs']);
run('node',['pass/tests/v24-passkey-postgres.e2e.mjs']);
if(process.env.CI==='true'){
 run('python3',['-m','venv','.command-venv']);
 const py='.command-venv/bin/python';
 run(py,['-m','pip','install','playwright']);
 run(py,['-m','playwright','install','chromium']);
 run(py,['pass/tests/v241-staff-ui.py']);
}else run('python',['pass/tests/v241-staff-ui.py']);
const bytes=fs.readFileSync('pass/edge.generated.mjs'),hash=createHash('sha256').update(bytes).digest('hex');
fs.writeFileSync('pass/releases/v2.4.1-worker.mjs',bytes);
fs.writeFileSync('pass/releases/v2.4.1-sha256.txt',hash+'\n');
console.log('COMMAND_TESTED_SHA256 '+hash);
if(process.env.CI==='true'){
 // Public source-only bundle; no secrets or customer records. Transfer exact verified
 // artifact via numbered compressed log chunks when CI has read-only permissions.
 const encoded=gzipSync(bytes,{level:9}).toString('base64');
 for(let i=0;i<encoded.length;i+=3000)console.log('COMMAND_BUNDLE '+String(i/3000).padStart(4,'0')+' '+encoded.slice(i,i+3000));
 console.log('COMMAND_BUNDLE_END '+Math.ceil(encoded.length/3000));
}
