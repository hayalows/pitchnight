// OffScript design guard. Run: node site/check-design.mjs   (also runs in `npm run check`)
// Fails when new work drifts from the brand system described in /DESIGN.md.
//
// 1. Strict CSS files may not use raw colours or font names. They must use the tokens in
//    site/src/foundation.css (var(--ink), var(--display) ...). Every CSS file is strict unless it is a
//    legacy file listed below. New CSS files are strict automatically.
// 2. The namespaced copies of the tokens (--os-* in shared.css) must equal the foundation values.
// 3. Every page source in site/src/*.html must use the shared header and footer.
// 4. The Connection page must not carry inline scripts (its CSP blocks them).
import {readFileSync,readdirSync,existsSync} from "node:fs";
import {join,dirname,relative} from "node:path";
import {fileURLToPath} from "node:url";

const root=join(dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>readFileSync(join(root,p),"utf8");
const problems=[];

// Files written before the system was written down. Do not add to this list; fix new files instead.
const LEGACY=new Set(["site/src/foundation.css","site/src/experience.css","site/src/pages.css","site/src/shared.css","site/src/bridge/bridge.css"]);
// Tints with no token of their own (error field background, yellow hover). Anything else needs a token.
const APPROVED_TINTS=new Set(["#fff0ee","#ffe27a"]);

function cssFiles(dir){
  if(!existsSync(join(root,dir)))return [];
  return readdirSync(join(root,dir),{withFileTypes:true}).flatMap(e=>{
    const p=dir+"/"+e.name;
    if(e.isDirectory())return cssFiles(p);
    return e.name.endsWith(".css")?[p]:[];
  });
}
const strict=[...cssFiles("site/src"),"connection/lab.css","pass/pass.css"].filter(p=>!LEGACY.has(p));
for(const file of strict){
  const lines=read(file).replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g," ")).split("\n");
  lines.forEach((line,i)=>{
    for(const hex of line.match(/#[0-9a-fA-F]{3,8}\b/g)||[])
      if(!APPROVED_TINTS.has(hex.toLowerCase()))problems.push(`${file}:${i+1} raw colour ${hex}. Use a token: var(--ink|paper|chalk|smoke|rule|blue|yellow|red|red-text|mint).`);
    for(const m of line.matchAll(/rgba?\(|hsla?\(/g))problems.push(`${file}:${i+1} raw colour function. Use a token.`);
    if(/font-family\s*:/.test(line)&&!/var\(--(display|body|serif)\)/.test(line))problems.push(`${file}:${i+1} font-family without a token. Use var(--display), var(--body) or var(--serif).`);
    for(const m of line.matchAll(/font:[^;}]*/g)){
      const v=m[0];
      if(!/var\(--(display|body|serif)\)|inherit|ui-monospace|monospace/.test(v))problems.push(`${file}:${i+1} font shorthand without a font token: ${v}`);
    }
  });
}

// 2. Token mirrors
const tokens=Object.fromEntries([...read("site/src/foundation.css").matchAll(/--([a-z-]+):(#[0-9a-fA-F]{3,8})/g)].map(m=>[m[1],m[2].toLowerCase()]));
for(const m of read("site/src/shared.css").matchAll(/--os-([a-z-]+):(#[0-9a-fA-F]{3,8})/g)){
  if(tokens[m[1]]&&tokens[m[1]]!==m[2].toLowerCase())problems.push(`shared.css --os-${m[1]} is ${m[2]} but foundation --${m[1]} is ${tokens[m[1]]}. Keep them equal.`);
}

// 3. Shared chrome on every page source
// The 404 page is deliberately minimal (header, no footer).
const FOOTER_EXEMPT=new Set(["404.html"]);
for(const f of readdirSync(join(root,"site/src")).filter(f=>f.endsWith(".html")&&!f.startsWith("_"))){
  const src=read("site/src/"+f);
  if(!src.includes("{{HEADER}}"))problems.push(`site/src/${f} is missing {{HEADER}}. Every page uses the one shared header.`);
  if(!FOOTER_EXEMPT.has(f)&&!src.includes("{{FOOTER}}"))problems.push(`site/src/${f} is missing {{FOOTER}}. Every page uses the one shared footer.`);
}

// 4. Connection CSP
if(/<script(?![^>]*\bsrc=)[^>]*>/i.test(read("site/src/connection.html")))problems.push("site/src/connection.html has an inline <script>. The /connection CSP blocks it; ship a file instead.");

if(problems.length){console.error("Design check failed:\n- "+problems.join("\n- "));process.exit(1)}
console.log(`Design check passed: ${strict.length} strict CSS file(s), token mirrors equal, shared header and footer on every page.`);
