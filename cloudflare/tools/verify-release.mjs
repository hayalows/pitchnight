// Read-only; no packages, provider credentials or network connection required.
// node cloudflare/tools/verify-release.mjs cloudflare/releases/<release>/manifest.json
import assert from 'node:assert/strict';
import {lstatSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,basename,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const manifest=process.argv[2];if(!manifest){console.error('Usage: node cloudflare/tools/verify-release.mjs <manifest.json>');process.exit(2)}
const root=dirname(resolve(manifest)),m=JSON.parse(readFileSync(manifest,'utf8'));assert.equal(m.format,'offscript-worker-sources/v1');assert.equal(m.release,basename(root));assert.deepEqual(Object.keys(m.workers).sort(),['pass','site','stage']);
let count=0,bytes=0;
for(const [worker,v] of Object.entries(m.workers)){
 const dir=resolve(root,worker);assert(!lstatSync(dir).isSymbolicLink());const listed=Object.keys(v.modules).sort();
 assert.deepEqual(readdirSync(dir).sort(),listed,worker+': file missing or unrecorded');assert(listed.includes(v.entry));
 for(const file of listed){assert(/^[A-Za-z0-9._-]+\.(?:m?js)$/.test(file));const f=resolve(dir,file);assert(lstatSync(f).isFile());const data=readFileSync(f),expected=v.modules[file];assert.equal(data.length,expected.bytes,worker+'/'+file+': byte count');assert.equal(createHash('sha256').update(data).digest('hex'),expected.sha256,worker+'/'+file+': content');count++;bytes+=data.length}
 console.log(worker+' v'+v.versionNumber+': '+listed.length+' modules, '+v.entry);
}
console.log('Matched '+count+' recorded source modules ('+bytes.toLocaleString('en-US')+' bytes). This does not deploy, check live configuration, or collect payment.');
