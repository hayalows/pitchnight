// Only reached from the private Pilot binding. Never export pass codes or buyer data.
import {roomSQL} from './roster.mjs';
export async function room(req,e){
 const u=new URL(req.url),slug=u.pathname.split('/').pop();
 if(u.origin!=='https://offscript-pilot.internal'||req.method!=='GET'||u.search||!/^(?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39}$/.test(slug)||e.DATABASE_URL||!e.PASS_DB||!e.PAYSTACK_SECRET_KEY?.startsWith('sk_test_'))return new Response(null,{status:403});
 const row=await e.PASS_DB.prepare(roomSQL).bind(slug,'PRIVATE PAYSTACK PILOT; NO REAL ADMISSION').first();
 if(!row)return Response.json({guests:[]});
 if(!row.valid||!row.isolated||!/^pilot-[a-f0-9]{24}$/.test(row.pilot_slug))return new Response(null,{status:409});
 const guests=JSON.parse(row.guests).map(t=>{
  const consent=t.consent===true;
  return {id:t.id,name:String(t.name||'Guest').slice(0,80),pendingChoice:t.needsChoice===1&&!t.profileSavedAt&&!consent,checkedIn:t.checkedIn||null,consent,profileSavedAt:t.profileSavedAt||null,playConsent:consent&&!!t.playConsent,helpConsent:consent&&t.helpConsent===true,
   helpNeed:consent&&t.helpConsent===true?t.helpNeed||'':'',helpOffer:consent&&t.helpConsent===true?t.helpOffer||'':'',
   nickname:consent?t.nickname||'':'',interests:consent?t.interests||[]:[],goal:consent?t.goal||'':'',participation:consent?t.participation||'':''}
 });
 return Response.json({slug:row.pilot_slug,guests});
}
