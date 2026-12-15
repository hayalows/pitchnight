// Server-only bridge: preserve the browser's local demo and exact mutual-consent logic.
import {planOago9,suggestOago9} from '../pass/oago-adapter.mjs';
export function executeOagoLab(input,legacy){
 const original=legacy({...input,bounded:true});
 if(!original.ok||input.action==='connections')return original;
 try{
 const withdrawn=new Set(input.withdrawn||[]);
 const guests=input.guests.filter(g=>!withdrawn.has(g.id)).map(g=>({id:g.id,consent:g.optIn===true,checkedIn:true,revoked:false,interests:Array.isArray(g.interests)?g.interests.filter(t=>typeof t==='string').slice(0,12).map(t=>t.trim().toLowerCase()):[]}));
 const active=new Set(guests.map(t=>t.id)),avoid=(input.avoid||[]).filter(p=>p.every(id=>active.has(id)));
 if(input.action==='plan'){
  // Lab opt-in is for introductions, not personalized group planning.
  const candidate=planOago9(guests.map(t=>({id:t.id,optIn:false,interests:[]})),avoid,input.size,input.rounds,input.seed??42);
  if(!candidate.ok||candidate.metrics.violations||candidate.metrics.uniquePairs<original.metrics.uniquePairs||candidate.metrics.minContacts<original.metrics.minContacts||candidate.metrics.repeatPairs>original.metrics.repeatPairs)return {...original,engine:'guarded-existing'};
  return {...candidate,baseline:original.baseline,seed:input.seed??42,optimalUniquePairs:candidate.metrics.uniquePairs===candidate.metrics.upperBound};
 }
 if(input.action==='recommend'){
  const actor=guests.find(t=>t.id===input.actor);
  const blocked=[...avoid,...(input.declined||[]).filter(p=>p.every(id=>active.has(id)))];
  const old=()=>original.recommendations.map(x=>({id:x.id,reason:'Shared interests',shared:x.sharedInterests}));
  const ranked=suggestOago9(actor,guests,blocked,[],new Set(),old);
  return {ok:true,recommendations:ranked.map(({id})=>{const other=guests.find(t=>t.id===id),sharedInterests=actor.interests.filter(t=>other.interests.includes(t)),total=new Set([...actor.interests,...other.interests]).size;return {id,sharedInterests,score:total?sharedInterests.length/total:0}})};
 }
 return original;
 }catch{return original}
}
