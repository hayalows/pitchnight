// Per-request projection. Only the demo event's planning state is saved.
// No stage credentials, test ticket objects or simulated revenue enter the native database.
const actions=new Set('workspace dashboard seating host insights report adaptive-preview play-preview seat-model seat-preview seat-options seat-policy seat-refresh seat-plan seat-publish seat-move activity plan repair-plan publish interest block vote profile scan scan-preview poll poll-close poll-delete poll-add'.split(' '));
export async function joinRoom(env,slug,action,state,assert){
 const guest=env.roomIdentity;
 const eligible=/^(?!pilot-[a-f0-9]{24}(?:\/|$))[a-z0-9][a-z0-9-]{0,39}$/.test(slug)&&state.pilotBaseline&&env.PILOT_BRIDGE_ENABLED==='1'&&actions.has(action);
 if(guest)assert(eligible&&!state.completedAt&&!state.rehearsalEnd,403,'Rehearsal unavailable');
 if(!eligible)return null;
 let data;
 try{
  const r=await env.PILOT_SERVICE.fetch(new Request('https://offscript-pilot.internal/room/'+slug));
  if(r.ok)data=await r.json();
 }catch{}
 assert(Array.isArray(data?.guests),503,'Guest list unavailable. Please retry.');
 const ids=new Set(state.tickets.map(t=>t.id)),extra=new Set();
 for(const g of data.guests){
  assert(/^[a-f0-9]{16}$/.test(g.id)&&!ids.has(g.id)&&!extra.has(g.id),409,'Guest list needs review');
  extra.add(g.id);
  state.tickets.push({...g,revoked:false,code:'',type:'test',reference:'',phone:'',email:'',generation:1});
 }
 if(guest)assert(guest.slug===data.slug&&extra.has(guest.id),403,'Rehearsal pass unavailable');
 return extra;
}
export function saveRoom(c,ids){
 return JSON.stringify(ids?.size?{...c,tickets:c.tickets.filter(t=>!ids.has(t.id))}:c);
}
