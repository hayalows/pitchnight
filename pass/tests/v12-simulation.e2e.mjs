import assert from 'node:assert/strict';
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {execFileSync} from 'node:child_process';
import {posix} from 'node:path';
const baseline='80ed55475cb44e6d8a832ca3adea1ef2cbb937ee',modules=new Map();
function pinned(path){
 if(modules.has(path))return modules.get(path);
 let source=execFileSync('git',['show',baseline+':'+path],{encoding:'utf8'});
 source=source.replace(/(from )['"](\.{1,2}\/[^'"]+)['"]/g,(_,prefix,relative)=>prefix+JSON.stringify(pinned(posix.normalize(posix.join(posix.dirname(path),relative)))));
 const uri='data:text/javascript;base64,'+Buffer.from(source).toString('base64');modules.set(path,uri);return uri
}
const {optimizeSeats:oldSeat,seatNeighborPairs}=await import(pinned('pass/seating-engine.mjs'));
const {interestPlan:oldPlan}=await import(pinned('pass/intelligence-v095.mjs'));
import {optimizeSeats} from '../seating-engine.mjs';
import {interestPlan,suggest} from '../intelligence-v095.mjs';
const families=[['music','songwriting','singing'],['finance','accounting','actuarial science'],['design','graphic design','typography'],['technology','coding','web development'],['sports','football','fitness'],['books','reading','fiction'],['business','entrepreneurship','startups'],['food','cooking','baking'],['photography','photo editing','portrait photography'],['movies','filmmaking','cinema'],['travel','tourism','hospitality'],['fashion','styling','streetwear'],['chess','board games','strategy games']];
let seed=Number(process.env.V12_SEED||918263);const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
const edge=(a,b)=>[a,b].sort().join('|');
const records=[];let improvedSeat=0,improvedGroup=0,seatGains=0,groupGains=0,lateCases=0,lateAssigned=0,repairCases=0;
function fixture(n,kind,trial){
 const people=Array.from({length:n},(_,i)=>{
 const consent=kind==='private'?false:rand(100)<(kind==='low-consent'?25:kind==='dense'?95:80);
 let tags=[];
 if(kind==='clustered')tags=[families[Math.floor(i/Math.max(1,Math.ceil(n/5)))%5][rand(3)]];
 else if(kind==='sparse')tags=[i%3===0?'specific interest '+Math.floor(i/3):'specific interest '+i];
 else if(kind==='rare')tags=[i<Math.floor(n*.7)?'music':families[1+rand(12)][rand(3)]];
 else if(kind==='custom')tags=[families[rand(13)][rand(3)],'custom '+rand(Math.ceil(n/5))];
 else tags=Array.from({length:kind==='dense'?4:1+rand(3)},()=>families[rand(13)][rand(3)]);
 return{id:'p'+i,consent,optIn:consent,interests:[...new Set(tags)],reference:'booking'+Math.floor(i/(kind==='companions'?4:1)),checkedIn:1,goal:['meet','fun','professional','try'][rand(4)],participation:['conversation','observe','games'][rand(3)]};
 });
 const blocks=[];if(kind==='blocks'||kind==='rare')for(let i=0;i<Math.floor(n/3);i++){const a=rand(n),b=rand(n);if(a!==b)blocks.push(['p'+a,'p'+b]);}
 return{people,blocks};
}
function checkSeat(x,people,blocks,w,previous=null){
 if(!x.ok)return;const ids=x.slots.filter(Boolean);assert.equal(ids.length,people.length);assert.equal(new Set(ids).size,ids.length);assert.ok(people.every(p=>ids.includes(p.id)));for(const [a,b] of blocks)assert.notEqual(Math.floor(x.slots.indexOf(a)/w),Math.floor(x.slots.indexOf(b)/w));if(previous)for(let i=0;i<previous.slots.length;i++)if(previous.slots[i])assert.equal(x.slots[i],previous.slots[i]);
}
function checkPlan(p,people,blocks,history=[]){if(!p.ok)return;const ban=new Set(blocks.map(x=>edge(...x))),seen=new Set();let repeat=0,slots=0;for(const round of history)for(const g of round)for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){const k=edge(g[i],g[j]);if(seen.has(k))repeat++;seen.add(k);slots++}
 for(const round of p.schedule){const flat=round.flat();assert.equal(flat.length,people.length);assert.equal(new Set(flat).size,flat.length);assert.ok(people.every(x=>flat.includes(x.id)));for(const g of round)for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){const k=edge(g[i],g[j]);assert.ok(!ban.has(k));if(seen.has(k))repeat++;seen.add(k);slots++}}
 assert.equal(p.metrics.uniquePairs,seen.size);assert.equal(p.metrics.repeatPairs,repeat);assert.equal(p.metrics.totalPairSlots,slots);
}
const cases=['clustered','sparse','rare','custom','dense','low-consent','private','blocks','companions'];
for(const n of (process.env.V12_HOLDOUT?[18,37,73,111,149,199]:[24,50,80,120,180,200]))for(const kind of cases){
 const {people,blocks}=fixture(n,kind,0),w=n>=199?10:6,rows=Math.ceil(n/w),cap=rows*w;
 const start=performance.now(),a=oldSeat(people,blocks,rows,w,null,42),t1=performance.now()-start;
 const st=performance.now(),b=optimizeSeats(people,blocks,rows,w,null,42),t2=performance.now()-st;
 checkSeat(a,people,blocks,w);checkSeat(b,people,blocks,w);
 assert.equal(b.ok,a.ok);if(!b.ok){records.push({n,kind,status:'infeasible'});continue}
 assert.ok(b.metrics.anchors>=a.metrics.anchors);if(b.metrics.anchors>a.metrics.anchors){improvedSeat++;seatGains+=b.metrics.anchors-a.metrics.anchors}
 const seats=seatNeighborPairs({published:true,slots:b.slots,perRow:w},people);
 const t3=performance.now(),g1=oldPlan(people,blocks,4,3,42,[],[],seats),gms1=performance.now()-t3;
 const t4=performance.now(),g2=interestPlan(people,blocks,4,3,42,[],[],seats),gms2=performance.now()-t4;
 checkPlan(g1,people,blocks);checkPlan(g2,people,blocks);assert.equal(g1.ok,g2.ok);
 let groupDelta=0;if(g2.ok){for(const k of ['uniquePairs','minContacts','semanticAnchors','semanticCoveredGuests','semanticMinRounds','interestAnchors','affinity','semanticAffinity','guestsWithAnchor','retainedDraftPairs'])assert.ok(g2.metrics[k]>=g1.metrics[k]-1e-9,k);assert.ok(g2.metrics.seatedNeighborRepeats<=g1.metrics.seatedNeighborRepeats);groupDelta=g2.metrics.semanticAnchors-g1.metrics.semanticAnchors;if(groupDelta>0||g2.metrics.semanticCoveredGuests>g1.metrics.semanticCoveredGuests||g2.metrics.semanticMinRounds>g1.metrics.semanticMinRounds){improvedGroup++;groupGains+=groupDelta}}
 // Pre-registration -> no-shows + late arrivals. Previously issued seats must never move.
 const retained=people.slice(0,Math.max(2,n-4)),added=people.slice(n-4),initial=optimizeSeats(retained,blocks.filter(([a,b])=>retained.some(p=>p.id===a)&&retained.some(p=>p.id===b)),rows,w,null,43);
 if(initial.ok){const locked={published:true,slots:initial.slots,perRow:w};const late=optimizeSeats([...retained,...added],blocks,rows,w,locked,43);lateCases++;if(late.ok)lateAssigned++;checkSeat(late,people,blocks,w,locked);if(!late.ok)assert.ok(late.error)}
 if(process.env.V12_HOLDOUT&&n>=18&&kind!=='private'){
  const pre=people.slice(0,n-4).filter((_,i)=>i%9!==0),preIds=new Set(pre.map(p=>p.id)),firstBlocks=blocks.filter(([a,b])=>preIds.has(a)&&preIds.has(b));
  const initialPlan=interestPlan(pre,firstBlocks,4,3,71,[],[],seatNeighborPairs({published:true,slots:b.slots,perRow:w},pre));
  if(initialPlan.ok){
   const arrivals=[...pre,...added],arrivalIds=new Set(arrivals.map(p=>p.id)),liveBlocks=blocks.filter(([a,b])=>arrivalIds.has(a)&&arrivalIds.has(b)),history=[initialPlan.schedule[0]],draft=initialPlan.schedule.slice(1),frozen=JSON.stringify(history);
   const historySeats=seatNeighborPairs({published:true,slots:b.slots,perRow:w},arrivals);
   const previous=oldPlan(arrivals,liveBlocks,4,2,71,history,draft,historySeats),next=interestPlan(arrivals,liveBlocks,4,2,71,history,draft,historySeats);
   assert.equal(JSON.stringify(history),frozen);assert.equal(next.ok,previous.ok);checkPlan(next,arrivals,liveBlocks,history);
   if(next.ok){repairCases++;for(const k of ['uniquePairs','minContacts','semanticAnchors','semanticCoveredGuests','semanticMinRounds','interestAnchors','affinity','semanticAffinity','retainedDraftPairs'])assert.ok(next.metrics[k]>=previous.metrics[k]-1e-9,'repair '+k);assert.ok(next.metrics.seatedNeighborRepeats<=previous.metrics.seatedNeighborRepeats)}
  }
 }
 // Recommendation privacy, explanation, blocked pair exclusion, unique output.
 for(const actor of people.slice(0,6)){const rec=suggest(actor,people,blocks,[],new Set(seats.map(x=>edge(...x))));if(!actor.consent)assert.equal(rec.length,0);assert.equal(new Set(rec.map(x=>x.id)).size,rec.length);for(const r of rec){assert.ok(people.find(x=>x.id===r.id).consent);assert.ok(!blocks.some(x=>edge(...x)===edge(actor.id,r.id)));assert.ok(r.id!==actor.id&&r.reason)}}
 records.push({n,kind,seatBefore:a.metrics.anchors,seatAfter:b.metrics.anchors,eligible:b.metrics.eligible,compatibleEligible:b.metrics.compatibleEligible,groupBefore:g1.metrics?.semanticAnchors,groupAfter:g2.metrics?.semanticAnchors,groupDelta,seatMs:[Math.round(t1),Math.round(t2)],groupMs:[Math.round(gms1),Math.round(gms2)]});
 console.log(JSON.stringify(records.at(-1)));
}
const summary={cases:records.length,lateCases,lateAssigned,repairCases,improvedSeat,seatGains,improvedGroup,groupGains,seatMs:records.reduce((a,r)=>a.map((v,i)=>v+(r.seatMs?.[i]||0)),[0,0]),groupMs:records.reduce((a,r)=>a.map((v,i)=>v+(r.groupMs?.[i]||0)),[0,0])};
fs.writeFileSync(process.env.V12_HOLDOUT?'v12-holdout-results.json':'v12-sim-results.json',JSON.stringify({summary,records},null,2));console.log('SUMMARY '+JSON.stringify(summary));
