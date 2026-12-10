import fs from 'node:fs';
import {createHash} from 'node:crypto';
// Build the Pass-only release against the previously deployed PUBLIC asset snapshot.
// Retains Memories navigation, props, typography and every unrelated live asset.
export function preserveLiveAssets(basePath,generated,template,css){
 const base=JSON.parse(fs.readFileSync(basePath,'utf8'));
 const expected=['/pass/','/pass/team/','/pass/pass.css','/pass/client.mjs','/pass/experience.mjs','/pass/brand.css','/pass/site.js','/pass/qr.js'];
 if(Object.keys(base).length!==expected.length||expected.some(k=>!Array.isArray(base[k])||typeof base[k][0]!=='string'))throw Error('Invalid previous public asset snapshot');
 const insert=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Release anchor changed: '+a);return s.replace(a,()=>b)};
 const entry=template.slice(template.indexOf('<div id="passkey-entry"'),template.indexOf('<form id="key-form"'));
 const settings=template.slice(template.indexOf('<details id="passkey-settings"'),template.indexOf('<details id="key-settings"'));
 if(!entry.includes('passkey-open')||!settings.includes('passkey-confirm-key'))throw Error('Missing V2.4 source markup');
 let h=base['/pass/'][0];
 if(!h.includes('data-nav="memories"')||!base['/pass/team/'][0].includes('data-nav="memories"'))throw Error('Previous Memories navigation missing');
 h=insert(h,'<form id="key-form" class="px-key" novalidate>',entry+'<form id="key-form" class="px-key" novalidate>');
 h=insert(h,'<details id="key-settings"',settings+'<details id="key-settings"');
 h=insert(h,'Any previous private code or booking link will stop working.','Any previous private code, booking link and saved passkeys will stop working.');
 h=insert(h,'Recovering a pass replaces its old access code and signs out the previous session.','Recovering a pass replaces its old access code, signs out the previous session and removes its passkeys.');
 h=insert(h,'id="claim-panel" class="px-door"','id="claim-panel" class="px-door" data-access-version="2.4"');
 const marker='/* V2.4 optional device authentication;';
 if(!css.includes(marker))throw Error('Missing V2.4 styles');
 const result={...base,'/pass/':[h,base['/pass/'][1]],'/pass/pass.css':[base['/pass/pass.css'][0]+'\n'+css.slice(css.indexOf(marker)),base['/pass/pass.css'][1]],'/pass/client.mjs':generated['/pass/client.mjs'],'/pass/webauthn.mjs':generated['/pass/webauthn.mjs']};
 for(const [key,value] of Object.entries(result))result[key]=[value[0],value[1],'"'+createHash('sha256').update(value[0]).digest('hex')+'"'];
 for(const key of expected.filter(k=>!['/pass/','/pass/pass.css','/pass/client.mjs'].includes(k)))if(result[key][0]!==base[key][0])throw Error('Unexpected live asset change: '+key);
 console.log('Preserved 5 unchanged live assets, upgraded 3, added 1.');
 return result;
}
