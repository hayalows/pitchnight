// Build the OffScript site and Cloudflare Worker. Run: node site/build.mjs
//
// Sources (edit these):
//   site/src/index.html, about.html, events.html, join.html, privacy.html   pages
//   site/src/partials/header.html, footer.html                              shared header + footer
//   site/src/pages.css, experience.css                                       shared styles (home inlines them)
//   site/src/site.js                                                         shared behaviour
//   site/src/props/prop-01..10.svg                                           Edition 001 props (vector)
//   site/src/bridge/                                                         family layer for event pages
//   cloudflare/subscriptions.js                                              email backend
// Outputs (generated, do not edit): site/*.html, site/offscript.css, favicon.svg, apple-touch-icon.png,
//   cloudflare/offscriptgh-site-worker.js (constants and backend block only; routing stays hand-written).
import {readFileSync,writeFileSync} from "node:fs";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";

const root=join(dirname(fileURLToPath(import.meta.url)),"..");
const read=(path,enc="utf8")=>readFileSync(join(root,path),enc);
const write=(path,txt)=>writeFileSync(join(root,path),txt);

const paths=JSON.parse(read("site/src/logo-paths.json"));
const fontSerif=readFileSync(join(root,"site/fonts/instrument-serif-italic-subset.woff2")).toString("base64");
const touchIcon=readFileSync(join(root,"site/src/apple-touch-icon.png"));

// The red flipped-f favicon, used on every OffScript and event page.
const favicon='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="60" r="60" fill="#e8382b"/><g transform="translate(60 60) scale(0.82) translate(-193.8 -108.4)"><path fill="#faf4e7" d="'+paths.flip+'"/></g></svg>\n';

// Props are defined once per page as <symbol>s and placed with <use>, so repeats cost almost nothing.
const props=Array.from({length:10},(_,i)=>read(`site/src/props/prop-${String(i+1).padStart(2,"0")}.svg`).trim());
const propNames=["Hear me out.","I'm the friend.","Who's pitching me?","My friend is a catch.","Show me the green flags.","I brought receipts.","Pitch accepted.","The jury is still out.","I rest my case.","Make your case."];
function propSymbol(i){
  const inner=props[i].replace(/^<svg[^>]*>/,"").replace(/<\/svg>$/,"");
  return `<symbol id="prop-${i+1}" viewBox="0 0 720 480">${inner}</symbol>`;
}
const prop=i=>`<svg class="prop-art" viewBox="0 0 720 480" aria-hidden="true" focusable="false"><use href="#prop-${i+1}"/></svg>`;
function propTiles(){
  const tilts=[-4,3,-2,5,-3,2,-5,4,-2,3];
  return propNames.map((name,i)=>`<li><a href="/events/pitch-night-001/props.html?prop=${i+1}" style="--r:${tilts[i]}deg" aria-label="${name.replace(/'/g,"&#39;")} Open this prop in the Prop Studio">${prop(i)}</a></li>`).join("");
}
const sharedJs=read("site/src/shared.js");
const analyticsCollector=read("site/src/analytics-collector.js");
const siteJs=sharedJs+"\n"+read("site/src/site.js");
const listSheet=read("site/src/partials/list-sheet.html");
// The footer logo as nine separate letters (O, f, flipped f, S, c, r, i, p, t), so each can react on its own.
// Each letter keeps its own holes, so the original even-odd shapes are unchanged.
const logoSubs=paths.stacked.split(/(?=M)/);
const glyphGroups=[[9,11],[10],[8],[1],[2],[4],[5,7],[0,6],[3]];
const logoGlyphs=glyphGroups.map((g,i)=>`<path class="osf-g${i===2?" osf-g--flip":""}" style="--i:${i}" fill-rule="evenodd" d="${g.map(n=>logoSubs[n]).join("")}"/>`).join("");
const header=read("site/src/partials/header.html");
const footer=read("site/src/partials/footer.html");
const baseTokens={"{{HEADER}}":header,"{{FOOTER}}":footer,"{{LIST_SHEET}}":listSheet,"{{SITE_JS}}":siteJs,"{{FAVICON}}":"/favicon.svg"};
const logoTokens={"{{LOGO_GLYPHS}}":logoGlyphs,"{{LOGO_STACKED}}":paths.stacked,"{{LOGO_OFF}}":paths.off,"{{LOGO_FLIP}}":paths.flip,"{{FONT_IS}}":fontSerif};

function render(src){
  let txt=src;
  for(const [a,b] of Object.entries(baseTokens))txt=txt.replaceAll(a,()=>b);
  txt=txt.replaceAll("{{PROP_TILES}}",()=>propTiles());
  const used=new Set();
  txt=txt.replace(/\{\{PROP_(\d\d)\}\}/g,(m,n)=>{used.add(Number(n)-1);return prop(Number(n)-1)});
  if(txt.includes("{{PROP_TILES}}")||/href="#prop-\d+"/.test(txt))propNames.forEach((_,i)=>{if(txt.includes(`href="#prop-${i+1}"`))used.add(i)});
  txt=txt.replace("{{PROP_SYMBOLS}}",()=>[...used].sort((a,b)=>a-b).map(propSymbol).join(""));
  for(const [a,b] of Object.entries(logoTokens))txt=txt.replaceAll(a,()=>b);
  const left=txt.match(/\{\{[A-Z_0-9]+\}\}/);
  if(left)throw Error("Unreplaced template token "+left[0]);
  return txt;
}

// Memories: /memories/ is the shelf of every night; /memories/<slug>/ is one night's own page.
// Add a night: put its photos under assets/<slug>/photos/, add it to site/src/memories/events.json
// and give it a parts file site/src/memories/<slug>.json (parts, captions and alt text).
const memEvents=JSON.parse(read("site/src/memories/events.json"));
memEvents.forEach(e=>{e.parts=JSON.parse(read(`site/src/memories/${e.slug}.json`));e.all=e.parts.flatMap(p=>p.photos)});
const memEsc=t=>String(t).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
const memCss=read("site/src/memories.css");
const memJs=read("site/src/memories.js");
const pad2=i=>String(i+1).padStart(2,"0");
function memEventTokens(e){
  let k=0;const all=e.all,B=e.base;
  const parts=e.parts.map((p,i)=>`<li><a href="#part-${p.id}"><b>${pad2(i)}</b>${memEsc(p.title.replace(/\.$/,""))}<small>${p.photos.length}</small></a></li>`).join("");
  const roll=e.parts.map((p,i)=>{
    const frames=p.photos.map((ph,j)=>{const idx=k++;return `<li class="mem-frame" data-k="${j}"><button type="button" data-i="${idx}" aria-label="Open photo ${idx+1} of ${all.length}: ${memEsc(ph.alt)}" style="aspect-ratio:${ph.w}/${ph.h};background:${ph.c}"><img src="${B}${ph.n}-sm.webp" alt="${memEsc(ph.alt)}" width="${ph.w}" height="${ph.h}" loading="lazy" decoding="async" draggable="false"></button><span class="mem-frame-meta"><span class="mem-fno">${String(idx+1).padStart(2,"0")}A</span><span class="mem-cap">${memEsc(ph.cap)}</span></span></li>`}).join("");
    return `<section class="mem-part" id="part-${p.id}" aria-labelledby="part-${p.id}-t"><div class="wrap mem-part-head"><span class="mem-part-n" aria-hidden="true">${pad2(i)}</span><div><h2 id="part-${p.id}-t">${memEsc(p.title)}</h2><p class="mem-part-line">${memEsc(p.line)}</p></div><div class="mem-part-side"><span class="mem-part-count">${p.photos.length} photos</span><button class="mem-part-play" type="button" data-play="${i}">Play this part</button></div></div><div class="mem-strip"><div class="mem-strip-scroll" tabindex="0" role="region" aria-label="${memEsc(p.title.replace(/\.$/,""))}, ${p.photos.length} photos. Scroll sideways."><ol>${frames}</ol></div><div class="wrap mem-strip-ctrl"><button type="button" data-dir="-1" aria-label="Scroll back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" data-dir="1" aria-label="Scroll on"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div></div></section>`;
  }).join("\n");
  const hero=e.pile.map(([n,l,t,r],z)=>{const ph=all.find(x=>x.n===n);return `<button type="button" class="mem-print" data-n="${n}" style="left:${l}%;top:${t}%;transform:rotate(${r}deg);z-index:${z+1}" aria-label="Open photo: ${memEsc(ph.alt)}"><img src="${B}${n}-sm.webp" alt="" width="${ph.w}" height="${ph.h}" draggable="false"><span>${memEsc(ph.cap)}</span></button>`}).join("");
  const others=memEvents.filter(x=>x!==e);
  const more=`<section class="mem-more" aria-labelledby="mem-more-t"><div class="wrap mem-more-in"><div><h2 id="mem-more-t">${others.length?"More nights.":"Every night, one shelf."}</h2><p class="mem-more-line">${others.length?"Step into another roll.":"This is the first roll. The shelf keeps every night we put together."}</p></div><div class="mem-more-links">${others.map(x=>`<a class="mem-more-card" href="/memories/${x.slug}/"><img src="${x.base}${x.cover[0]}-sm.webp" alt="" width="640" height="427" loading="lazy"><span><b>${memEsc(x.name)}</b><small>${memEsc(x.date)} · ${x.all.length} photos</small></span></a>`).join("")}<a class="btn btn--ghost" href="/memories/">All memories <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></div></div></section>`;
  const json=JSON.stringify({slug:e.slug,name:e.name,base:B,parts:e.parts.map(p=>({id:p.id,title:p.title,line:p.line,photos:p.photos.map(({n,cap,alt})=>({n,cap,alt}))}))}).replace(/</g,"\\u003c");
  const n=all.length;
  return {"{{MEM_CSS}}":memCss,"{{EV_CSS}}":"","{{MEM_PARTS}}":parts,"{{MEM_ROLL}}":roll,"{{MEM_HERO}}":hero,"{{MEM_DATA}}":json,"{{MEM_TOTAL}}":String(n),"{{MEM_PART_COUNT}}":String(e.parts.length),"{{MEM_NEXT}}":String(n+1),"{{MEM_JS}}":memJs,"{{EV_MORE}}":more,
    "{{EV_SLUG}}":e.slug,"{{EV_NAME}}":memEsc(e.name),"{{EV_BASE}}":B,"{{EV_OG}}":e.og,"{{EV_HEADLINE}}":e.headline,"{{EV_SERIF}}":memEsc(e.serif),"{{EV_LEDE}}":memEsc(e.lede.replace("{n}",n)),
    "{{EV_DESC}}":memEsc(`Memories from OffScript ${e.name}: ${n} photos from ${e.date} in ${e.place}. Play the night like a story or take your time with the roll.`),"{{EV_OGDESC}}":memEsc(`${n} photos from ${e.name}. Play the night like a story.`)};
}
function memHubTokens(){
  const total=memEvents.reduce((t,e)=>t+e.all.length,0);
  const shelf=memEvents.map((e,i)=>{
    const prints=e.cover.map((n,j)=>{const ph=e.all.find(x=>x.n===n);return `<img class="mh-p mh-p${j+1}" src="${e.base}${n}-sm.webp" alt="" width="${ph.w}" height="${ph.h}" loading="${i<2?"eager":"lazy"}">`}).join("");
    const chips=e.parts.map(p=>`<li>${memEsc(p.title.replace(/\.$/,""))}<small>${p.photos.length}</small></li>`).join("");
    return `<article class="mh-album" aria-labelledby="mh-${e.slug}"><a class="mh-cover" href="/memories/${e.slug}/" tabindex="-1" aria-hidden="true">${prints}<span class="mh-ed">${e.edition}</span></a><div class="mh-copy"><p class="mh-meta">${memEsc(e.date)} · ${memEsc(e.place)}</p><h2 id="mh-${e.slug}"><a href="/memories/${e.slug}/">${memEsc(e.name)}</a></h2><p class="mh-line">${memEsc(e.line)}</p><ul class="mh-chips" aria-label="Parts of the night">${chips}</ul><div class="mh-actions"><a class="btn" href="/memories/${e.slug}/#roll">Browse photos <span class="mh-count">${e.all.length}</span></a><a class="btn btn--ghost" href="/memories/${e.slug}/#play">Relive the night <svg class="icon-play" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1l9 5-9 5z"/></svg></a></div></div></article>`;
  }).join("");
  const nextEd=String(memEvents.length+1).padStart(3,"0");
  const redirect=JSON.stringify(Object.fromEntries(memEvents.flatMap(e=>e.all.map(p=>[p.n,e.slug]))));
  return {"{{MEM_CSS}}":memCss,"{{MH_SHELF}}":shelf,"{{MH_NEXT_ED}}":nextEd,"{{MH_NIGHTS}}":String(memEvents.length),"{{MH_PHOTOS}}":String(total),"{{MH_NIGHTS_WORD}}":memEvents.length===1?"night":"nights","{{MH_REDIRECT}}":redirect};
}
function fill(src,tokens){for(const [a,b] of Object.entries(tokens))src=src.replaceAll(a,()=>b);return render(src)}

const sharedCss=read("site/src/pages.css")+"\n"+read("site/src/experience.css")+"\n"+read("site/src/shared.css");
const home=render(read("site/src/index.html")).replace("</style>",()=>sharedCss+"</style>");
const css=home.match(/<style>([\s\S]*?)<\/style>/)?.[1];
if(!css)throw Error("CSS missing");
const pages={};
for(const p of ["about","events","join","privacy"]){pages[p]=render(read("site/src/"+p+".html"));write("site/"+p+".html",pages[p])}
pages.memories=fill(read("site/src/memories.html"),memHubTokens());write("site/memories.html",pages.memories);
const memoryPages=Object.fromEntries(memEvents.map(e=>[e.slug,fill(read("site/src/memories-event.html"),memEventTokens(e))]));
for(const [slug,html] of Object.entries(memoryPages))write(`site/memories-${slug}.html`,html);
const notFound=render(read("site/src/404.html"));
write("site/404.html",notFound);
write("site/index.html",home);
write("site/offscript.css",css);
write("favicon.svg",favicon);
writeFileSync(join(root,"apple-touch-icon.png"),touchIcon);

const bridgeCss=read("site/src/bridge/bridge.css")+"\n"+read("site/src/shared.css");
const bridgeBar=render(read("site/src/bridge/bar.html").replace("{{CRUMBS}}","%%CRUMBS%%")).replace("%%CRUMBS%%","{{CRUMBS}}").trim();
// Event pages get the very same footer and list sheet as the OffScript pages.
const bridgeFoot=render(footer+"\n"+listSheet).trim();

let worker=read("cloudflare/offscriptgh-site-worker.js");
const constants={HOME:home,BRAND_CSS:css,PAGE_ABOUT:pages.about,PAGE_EVENTS:pages.events,PAGE_JOIN:pages.join,PAGE_PRIVACY:pages.privacy,PAGE_MEMORIES:pages.memories,MEMORY_PAGES:memoryPages,PAGE_NOT_FOUND:notFound,
  BRIDGE_CSS:bridgeCss,BRIDGE_JS:sharedJs,BRIDGE_BAR:bridgeBar,BRIDGE_FOOT:bridgeFoot,FAVICON_SVG:favicon,TOUCH_ICON_B64:touchIcon.toString("base64"),FONT_SERIF_B64:fontSerif,OFFSCRIPT_ANALYTICS_JS:analyticsCollector};
for(const [name,value] of Object.entries(constants)){
  const regex=new RegExp("^const "+name+"=.*;\\n","m");
  if(!regex.test(worker))throw Error("Missing "+name);
  worker=worker.replace(regex,()=>"const "+name+"="+JSON.stringify(value)+";\n");
}
if(!worker.includes("// OFFSCRIPT_BACKEND_START")||!worker.includes("// OFFSCRIPT_BACKEND_END"))throw Error("Backend markers missing");
worker=worker.replace(/\/\/ OFFSCRIPT_BACKEND_START[\s\S]*?\/\/ OFFSCRIPT_BACKEND_END/,()=>"// OFFSCRIPT_BACKEND_START\n"+read("cloudflare/subscriptions.js")+"\n// OFFSCRIPT_BACKEND_END");
write("cloudflare/offscriptgh-site-worker.js",worker);
const kb=s=>(Buffer.byteLength(s)/1024).toFixed(1)+" KB";
console.log(`Built home ${kb(home)}, CSS ${kb(css)}, pages ${Object.keys(pages).join(", ")}, bridge, favicon and Worker ${kb(worker)}.`);
