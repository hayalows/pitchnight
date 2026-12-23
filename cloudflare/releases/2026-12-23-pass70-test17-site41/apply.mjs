import {upgrade} from './upgrade.mjs'
import fs from 'node:fs'
for (const folder of ['pass','stage']){
 const files=Object.fromEntries(fs.readdirSync(folder).map(k=>[k,fs.readFileSync(folder+'/'+k,'utf8')]))
 upgrade(files)
 for(const [k,v] of Object.entries(files))fs.writeFileSync(folder+'/'+k,v)
}