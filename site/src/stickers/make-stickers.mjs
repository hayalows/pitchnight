// OffScript Pass sticker pack (V2). Run: node site/src/stickers/make-stickers.mjs
// Writes sticker-01.svg ... sticker-NN.svg next to this file and stickers.json (names, use).
// Every sticker uses the brand palette and Anton, a white die-cut edge and a hard ink offset shadow,
// so it sits with the Edition 001 props without copying them. Edit the list below, then rerun.
import {writeFileSync} from "node:fs";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";

const here=dirname(fileURLToPath(import.meta.url));
const C={paper:"#faf4e7",chalk:"#fffdf5",ink:"#141414",blue:"#1036af",yellow:"#ffd63b",red:"#e8382b",mint:"#aeef9d"};
const DISPLAY="Anton,Impact,'Arial Narrow',sans-serif";
const BODY="'Space Grotesk',Arial,sans-serif";

// Text helper. Anton capitals are close to half an em wide, so textLength only nudges, never squashes hard.
function t(str,x,y,size,fill,{w,anchor="middle",skew=0,rot=0,font=DISPLAY,weight=400,ls=0}={}){
  const est=str.length*size*(font===DISPLAY?.47:.62);
  const len=w?Math.min(w,Math.max(w*.86,est)):null;
  const fit=len&&Math.abs(len-est)/est>.04?` textLength="${len.toFixed(0)}" lengthAdjust="spacingAndGlyphs"`:"";
  const tf=[x||y?`translate(${x} ${y})`:"",rot?`rotate(${rot})`:"",skew?`skewX(${skew})`:""].filter(Boolean).join(" ");
  return `<text transform="${tf}" text-anchor="${anchor}" font-family="${font}" font-size="${size}" font-weight="${weight}"${ls?` letter-spacing="${ls}"`:""} fill="${fill}"${fit}>${str.replace(/&/g,"&amp;")}</text>`;
}
const pen=(d,color=C.red,w=10)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
function star(cx,cy,ro,ri,n){let d="";for(let i=0;i<n*2;i++){const r=i%2?ri:ro,a=Math.PI*i/n-Math.PI/2;d+=(i?"L":"M")+(cx+r*Math.cos(a)).toFixed(1)+" "+(cy+r*Math.sin(a)).toFixed(1)}return d+"Z"}
function scallop(cx,cy,r,n,b){let d="";for(let i=0;i<=n*4;i++){const a=2*Math.PI*i/(n*4),rr=r+b*Math.cos(n*a);d+=(i?"L":"M")+(cx+rr*Math.cos(a)).toFixed(1)+" "+(cy+rr*Math.sin(a)).toFixed(1)}return d+"Z"}

// silhouette: the shapes that make the die-cut; art: everything drawn on top.
function sticker({silhouette,art,label,rot=0}){
  const sil=silhouette.join("");
  const body=`<g fill="${C.ink}" stroke="${C.ink}" stroke-width="26" stroke-linejoin="round" transform="translate(9 11)">${sil}</g>`+
    `<g fill="#ffffff" stroke="#ffffff" stroke-width="26" stroke-linejoin="round">${sil}</g>`+
    `<g fill="none" stroke="${C.ink}" stroke-opacity=".14" stroke-width="2" stroke-linejoin="round" transform="scale(1)">${sil.replace(/fill="[^"]*"/g,"")}</g>`+art;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 480" width="480" height="480" role="img" aria-label="${label}">`+
    `<g transform="rotate(${rot} 240 240)">${body}</g></svg>\n`;
}
const P=(d,fill)=>`<path d="${d}"${fill?` fill="${fill}"`:""}/>`;
const R=(x,y,w,h,rx=0,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"${fill?` fill="${fill}"`:""}/>`;
const O=(cx,cy,r,fill)=>`<circle cx="${cx}" cy="${cy}" r="${r}"${fill?` fill="${fill}"`:""}/>`;
const small=(s,x,y,fill=C.ink,anchor="middle",size=15)=>t(s,x,y,size,fill,{font:BODY,weight:700,ls:3,anchor});

const ticket="M60 120 H420 V200 A40 40 0 0 0 420 280 V360 H60 V280 A40 40 0 0 0 60 200 Z";
const bubble="M86 64 H394 C428 64 450 86 450 120 V286 C450 320 428 342 394 342 H214 L124 424 L142 342 H86 C52 342 30 320 30 286 V120 C30 86 52 64 86 64 Z";
const tag="M150 70 H430 V410 H150 L50 240 Z";
const arrow="M40 140 H330 L440 240 L330 340 H40 Z";
const ribbon="M20 170 H90 V140 H390 V170 H460 L420 240 L460 310 H390 V340 H90 V310 H20 L60 240 Z";
const flag="M120 60 C220 30 330 90 440 60 L400 190 L440 320 C330 350 220 290 120 320 Z";

export const STICKERS=[
 {name:"On the list.",use:"Pass entry",s:sticker({label:"ON THE LIST. sticker",rot:-5,
  silhouette:[R(70,70,340,360,18),R(170,36,140,70,16)],
  art:R(70,70,340,360,18,C.yellow)+R(96,104,288,300,6,C.chalk)+R(170,36,140,70,16,C.ink)+O(240,62,12,C.yellow)+
   pen("M126 160 l14 16 l26 -34",C.red,8)+R(182,152,170,10,5,C.ink)+pen("M126 214 l14 16 l26 -34",C.red,8)+R(182,206,130,10,5,C.ink)+
   t("ON THE",240,300,64,C.ink,{w:240})+t("LIST.",240,388,104,C.blue,{w:236,skew:-9})})},
 {name:"Doors open.",use:"Countdown, before the event",s:sticker({label:"DOORS OPEN. sticker",rot:-7,
  silhouette:[P(ticket)],
  art:P(ticket,C.yellow)+pen("M320 132 V348",C.ink,4).replace('stroke-linecap="round"','stroke-dasharray="10 12" stroke-linecap="butt"')+
   t("DOORS",188,232,92,C.ink,{w:212})+t("OPEN.",188,326,96,C.red,{w:208,skew:-8})+t("ADMIT ONE",372,240,24,C.ink,{font:BODY,weight:700,ls:3,rot:90})})},
 {name:"Phones down.",use:"Phones-down activity",s:sticker({label:"PHONES DOWN. sticker",rot:4,
  silhouette:[R(160,40,170,300,34),R(40,262,400,150,8)],
  art:R(160,40,170,300,34,C.blue)+R(178,74,134,226,10,C.ink)+O(245,320,10,C.chalk)+pen("M196 120 L292 250",C.red,14)+pen("M292 120 L196 250",C.red,14)+
   R(40,262,400,150,8,C.yellow)+t("PHONES",240,330,76,C.ink,{w:300})+t("DOWN.",240,396,64,C.red,{w:200,skew:-8})})},
 {name:"Say hi first.",use:"Conversation starters",s:sticker({label:"SAY HI FIRST. sticker",rot:-3,
  silhouette:[P(bubble)],
  art:P(bubble,C.red)+t("SAY HI",240,190,110,C.chalk,{w:300})+t("FIRST.",240,306,110,C.yellow,{w:300,skew:-9})})},
 {name:"Checked in.",use:"After admission",s:sticker({label:"CHECKED IN. stamp sticker",rot:-12,
  silhouette:[O(240,240,200)],
  art:O(240,240,200,C.chalk)+`<circle cx="240" cy="240" r="178" fill="none" stroke="${C.red}" stroke-width="12"/><circle cx="240" cy="240" r="156" fill="none" stroke="${C.red}" stroke-width="3"/>`+
   t("CHECKED",240,214,74,C.red,{w:218})+t("IN.",240,346,150,C.red,{w:150,skew:-6})+O(110,240,7,C.red)+O(370,240,7,C.red)})},
 {name:"Good company.",use:"Your group",s:sticker({label:"GOOD COMPANY. sticker",rot:6,
  silhouette:[P(star(240,240,220,176,22))],
  art:P(star(240,240,220,176,22),C.yellow)+t("GOOD",240,228,108,C.ink,{w:212})+t("COMPANY.",240,312,70,C.blue,{w:244,skew:-8})})},
 {name:"New face.",use:"Recommendations",s:sticker({label:"NEW FACE. sticker",rot:-8,
  silhouette:[P(tag)],
  art:P(tag,C.blue)+O(122,240,20,C.paper)+`<circle cx="122" cy="240" r="20" fill="none" stroke="${C.ink}" stroke-width="4"/>`+
   t("NEW",292,218,108,C.chalk,{w:190})+t("FACE.",292,330,112,C.yellow,{w:230,skew:-8})+small("WHO DIS?",292,372,C.chalk)})},
 {name:"Seat saved.",use:"Seat published",s:sticker({label:"SEAT SAVED. sticker",rot:3,
  silhouette:[P(arrow)],
  art:P(arrow,C.mint)+t("SEAT",200,226,96,C.ink,{w:200})+t("SAVED.",200,316,84,C.blue,{w:246,skew:-8})})},
 {name:"Round two.",use:"Live rounds",s:sticker({label:"ROUND TWO. sticker",rot:-4,
  silhouette:[R(70,60,340,360,10)],
  art:R(70,60,340,360,10,C.ink)+t("ROUND",240,168,78,C.chalk,{w:220})+t("TWO.",240,350,180,C.yellow,{w:260,skew:-8})+pen("M120 376 C200 366 280 382 360 370",C.red,9)})},
 {name:"Mutual.",use:"Mutual introductions",s:sticker({label:"MUTUAL. sticker",rot:5,
  silhouette:[O(170,220,140),O(310,220,140),R(50,300,380,110,6)],
  art:O(170,220,140,C.red)+O(310,220,140,C.blue)+`<path d="M240 98.8 A140 140 0 0 1 240 341.2 A140 140 0 0 1 240 98.8 Z" fill="${C.ink}"/>`+
   R(50,300,380,110,6,C.yellow)+t("MUTUAL.",240,384,92,C.ink,{w:330,skew:-8})})},
 {name:"Ask me about.",use:"Personal interest (template)",s:sticker({label:"ASK ME ABOUT sticker",rot:-4,
  silhouette:[R(40,100,400,280,22)],
  art:R(40,100,400,280,22,C.chalk)+`<path d="M62 100 H418 A22 22 0 0 1 440 122 V196 H40 V122 A22 22 0 0 1 62 100 Z" fill="${C.red}"/>`+
   t("ASK ME ABOUT",240,166,54,C.chalk,{w:330})+`<text data-slot="interest" x="240" y="318" text-anchor="middle" font-family="${DISPLAY}" font-size="92" fill="${C.blue}" transform="rotate(-3 240 300)">MUSIC.</text>`+pen("M96 342 C180 332 300 350 384 336",C.ink,5)})},
 {name:"Table talk.",use:"Group number",s:sticker({label:"TABLE TALK. sticker",rot:0,
  silhouette:[O(240,240,150),O(240,62,36),O(410,190,36),O(350,392,36),O(130,392,36),O(70,190,36)],
  art:[O(240,62,36),O(410,190,36),O(350,392,36),O(130,392,36),O(70,190,36)].map(c=>c.replace("/>",` fill="${C.yellow}" stroke="${C.ink}" stroke-width="4"/>`)).join("")+
   O(240,240,150,C.ink)+t("TABLE",240,232,84,C.chalk,{w:200})+t("TALK.",240,318,84,C.yellow,{w:190,skew:-8})})},
 {name:"Plus one?",use:"Group bookings",s:sticker({label:"PLUS ONE? sticker",rot:7,
  silhouette:[P(scallop(240,240,190,14,14))],
  art:P(scallop(240,240,190,14,14),C.blue)+t("+1",240,300,210,C.yellow,{w:190})+small("PLUS ONE?",240,352,C.chalk,"middle",20)})},
 {name:"Off script tonight.",use:"Event day",s:sticker({label:"OFF SCRIPT TONIGHT. tape sticker",rot:-9,
  silhouette:[P("M30 170 L52 160 L40 150 L450 150 L432 166 L452 180 L440 330 L452 340 L30 340 L44 326 L28 312 Z")],
  art:P("M30 170 L52 160 L40 150 L450 150 L432 166 L452 180 L440 330 L452 340 L30 340 L44 326 L28 312 Z",C.yellow)+
   t("OFF SCRIPT",240,236,84,C.ink,{w:350})+t("TONIGHT.",240,316,72,C.red,{w:290,skew:-8})})},
 {name:"Run the night.",use:"Team workspace",s:sticker({label:"RUN THE NIGHT. sticker",rot:-6,
  silhouette:[P("M70 150 L250 80 V300 L70 230 Z"),R(30,150,48,80,8),R(250,130,60,120,10),R(40,300,400,120,8)],
  art:P("M70 150 L250 80 V300 L70 230 Z",C.red)+R(30,150,48,80,8,C.ink)+R(250,130,60,120,10,C.ink)+pen("M340 140 q24 50 0 100",C.ink,8)+pen("M376 110 q44 80 0 160",C.ink,8)+
   R(40,300,400,120,8,C.ink)+t("RUN THE NIGHT.",240,386,70,C.yellow,{w:350,skew:-6})})},
 {name:"Door crew.",use:"Check-in staff",s:sticker({label:"DOOR CREW. badge sticker",rot:5,
  silhouette:[P("M150 20 L210 150 H270 L330 20 H360 L290 160 H190 L120 20 Z"),R(100,140,280,320,16)],
  art:P("M150 20 L210 150 H270 L330 20 H360 L290 160 H190 L120 20 Z",C.blue)+R(100,140,280,320,16,C.yellow)+R(196,166,88,20,10,C.paper)+
   small("STAFF",240,240,C.ink,"middle",20)+t("DOOR",240,330,96,C.ink,{w:200})+t("CREW.",240,424,90,C.red,{w:210,skew:-8})})},
 {name:"Host mode.",use:"Live room host",s:sticker({label:"HOST MODE. sticker",rot:-5,
  silhouette:[O(240,120,90),R(222,200,36,120,10),R(40,300,400,130,8)],
  art:R(222,200,36,120,10,C.ink)+O(240,120,90,C.ink)+O(240,120,72,C.chalk)+
   [0,1,2,3,4].map(i=>pen(`M${176+i*32} 60 V180`,C.ink,4)).join("")+R(40,300,400,130,8,C.red)+t("HOST MODE.",240,392,88,C.chalk,{w:340,skew:-6})})},
 {name:"Beyond the usual.",use:"Brand line",s:sticker({label:"BEYOND THE USUAL. ribbon sticker",rot:-4,
  silhouette:[P(ribbon)],
  art:P(ribbon,C.blue)+P("M20 170 H90 V310 H20 L60 240 Z",C.ink)+P("M460 170 H390 V310 H460 L420 240 Z",C.ink)+
   t("BEYOND THE",240,214,58,C.chalk,{w:260})+t("USUAL.",240,306,92,C.yellow,{w:236,skew:-8})+pen("M118 270 C200 258 290 280 366 262",C.red,10)})},
 {name:"Attended.",use:"Passport stamp (template)",s:sticker({label:"ATTENDED passport stamp sticker",rot:8,
  silhouette:[R(50,90,380,300,14)],
  art:R(50,90,380,300,14,C.chalk)+`<rect x="72" y="112" width="336" height="256" rx="6" fill="none" stroke="${C.blue}" stroke-width="8" stroke-dasharray="2 0"/>`+
   small("OFFSCRIPT · GHANA",240,166,C.blue,"middle",18)+t("ATTENDED",240,262,92,C.blue,{w:290})+`<text data-slot="edition" x="240" y="334" text-anchor="middle" font-family="${BODY}" font-weight="700" font-size="26" letter-spacing="4" fill="${C.red}">EDITION 001</text>`})},
 {name:"Green flag.",use:"Preferences saved",s:sticker({label:"GREEN FLAG. sticker",rot:3,
  silhouette:[R(92,40,24,420,10),P(flag)],
  art:R(92,40,24,420,10,C.ink)+P(flag,C.mint)+t("GREEN",280,186,86,C.ink,{w:210})+t("FLAG.",280,276,96,C.blue,{w:200,skew:-8})+pen("M330 300 l18 18 l40 -48",C.red,9)})},
];

STICKERS.forEach((s,i)=>writeFileSync(join(here,`sticker-${String(i+1).padStart(2,"0")}.svg`),s.s));
writeFileSync(join(here,"stickers.json"),JSON.stringify(STICKERS.map((s,i)=>({id:i+1,name:s.name,use:s.use})),null,1)+"\n");
console.log("Wrote",STICKERS.length,"stickers");
