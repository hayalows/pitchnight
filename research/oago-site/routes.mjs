import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../../',import.meta.url))
globalThis.fetch=async input=>{
  const u=new URL(input.url??input)
  assert.equal(u.origin,'https://makeyourcase.vercel.app')
  const file=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''))
  assert(file.startsWith(resolve(root)+sep))
  return new Response(await readFile(file),{headers:{'content-type':'text/html; charset=UTF-8'}})
}
const worker=(await import('../../cloudflare/offscriptgh-site-worker.js')).default
for(const path of ['/','/about/','/events/','/events/pitch-night-001/','/join/','/no-such-event-oago']){
  const r=await worker.fetch(new Request('https://offscriptgh.com'+path),{},{waitUntil(){}})
  const html=await r.text()
  assert.equal(r.status,path.includes("no-such")?404:200)
  assert.match(html,/<title>[^<]+<\/title>/i)
  console.log(path,r.status,html.match(/<title>(.*?)<\/title>/i)?.[1])
}
