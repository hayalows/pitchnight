// Adds the "Night" Pass UI to a Worker asset map. The classic pages move to /pass/classic/ and
// /pass/team/classic/ unchanged, so every existing tool stays reachable. Server rules are untouched.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {mergeGuestAssets} from './guest-merge-assets.mjs';
const here=new URL('.',import.meta.url),read=f=>fs.readFileSync(new URL(f,here),'utf8');
const etag=b=>'"'+createHash('sha256').update(b).digest('hex')+'"';
const one=(s,re,what)=>{const m=s.match(re);if(!m)throw Error('Night assets: missing '+what+' in classic page');return m[0]};
function stickers(){
 const dir=new URL('../site/src/stickers/',here);
 return fs.readdirSync(dir).filter(f=>/^sticker-\d\d\.svg$/.test(f)).sort().map(f=>{
  const svg=fs.readFileSync(new URL(f,dir),'utf8'),vb=svg.match(/viewBox="([^"]+)"/)[1],inner=svg.replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'');
  return `<symbol id="${f.replace('.svg','')}" viewBox="${vb}">${inner}</symbol>`}).join('');
}
export async function addNightAssets(assets){
 const guestClassic=assets['/pass/'],teamClassic=assets['/pass/team/'];
 if(!guestClassic||!teamClassic)throw Error('Night assets: classic pages missing');
 const logo=one(guestClassic[0],/<symbol id="os-logo"[\s\S]*?<\/symbol>/,'logo symbol');
 const fav=(guestClassic[0].match(/<link rel="icon"[^>]*>/)||[''])[0];
 const page=f=>read(f).replace('{{LOGO}}',logo).replace('{{STICKERS}}',stickers()).replace('{{FAVICON}}',fav);
 const jsqr=(await build({stdin:{contents:"export {default} from 'jsqr';",resolveDir:fileURLToPath(here)},bundle:true,format:'esm',platform:'browser',minify:true,write:false})).outputFiles[0].text;
 const out={...assets,
  '/pass/classic/':guestClassic,'/pass/team/classic/':teamClassic,
  '/pass/':[page('nx/guest.html'),'text/html; charset=utf-8'],
  '/pass/team/':[page('nx/team.html'),'text/html; charset=utf-8'],
  '/pass/nx.css':[read('nx/nx.css')+'\n'+read('nx/craft.css'),'text/css; charset=utf-8'],
  '/pass/nx-common.mjs':[read('nx/common.mjs'),'text/javascript; charset=utf-8'],
  '/pass/nx-guest.mjs':[read('nx/guest.mjs'),'text/javascript; charset=utf-8'],
  '/pass/nx-team.mjs':[read('nx/team.mjs'),'text/javascript; charset=utf-8'],
  'seat-model':[read('nx/venue-preview.mjs'),'text/javascript; charset=utf-8'],
  '/pass/nx-jsqr.mjs':[jsqr,'text/javascript; charset=utf-8']};
 for(const k of ['/pass/','/pass/team/','/pass/nx.css','/pass/nx-common.mjs','/pass/nx-guest.mjs','/pass/nx-team.mjs','/pass/nx-jsqr.mjs'])out[k]=[out[k][0],out[k][1],etag(out[k][0])];
 return mergeGuestAssets(out,guestClassic);
}
