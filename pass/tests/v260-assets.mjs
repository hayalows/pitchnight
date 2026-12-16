import fs from 'node:fs';
const repo=process.argv[2];
const dest=process.argv[3];
const base=(await import(repo+'/pass/releases/v2.4.2-worker.mjs')).default;
const {patchOagoAssets}=await import(repo+'/pass/oago-release-assets.mjs');
const {mergeGuestAssets}=await import(repo+'/pass/guest-merge-assets.mjs');
let assets={};for(const path of ['/pass/','/pass/team/','/pass/client.mjs','/pass/experience.mjs','/pass/brand.css','/pass/pass.css','/pass/site.js','/pass/qr.js','/pass/webauthn.mjs']){
 const r=await base.fetch(new Request('https://offscriptgh.com'+path),{});if(!r.ok)throw Error(path+': '+r.status);
 assets[path]=[await r.text(),r.headers.get('content-type')];
}
assets=patchOagoAssets(assets);
const classic=assets['/pass/'];
assets=mergeGuestAssets(assets,classic);
const read=s=>fs.readFileSync(repo+'/pass/nx/'+s,'utf8');
const logo=classic[0].match(/<symbol id="os-logo"[\s\S]*?<\/symbol>/)?.[0]??'';
assets['/pass/team/']=[read('team.html').replace('{{LOGO}}',logo).replace('{{STICKERS}}','').replace('{{FAVICON}}',''),'text/html'];
assets['/pass/nx.css']=[read('nx.css')+'\n'+read('craft.css'),'text/css'];
assets['/pass/nx-team.mjs']=[read('team.mjs'),'text/javascript'];
assets['/pass/nx-common.mjs']=[read('common.mjs'),'text/javascript'];
fs.writeFileSync(dest,JSON.stringify(assets));
