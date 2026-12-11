import {readFileSync} from 'node:fs';
import {solve} from './frontier.mjs';
try {console.log(JSON.stringify(solve(JSON.parse(readFileSync(0,'utf8')))))}
catch(e){console.log(JSON.stringify({ok:false,error:e.message}));process.exitCode=1}
