// Server-only research adapter. No public route, credentials or database access.
// Accept an already authorized snapshot, never raw guest records from the browser.
const scopes=new Set(['group','seat','play','connection','passport','pulse','feedback'])
export async function shadow(service,snapshot,purpose,options,readVersion){
  if(snapshot.staffAuthorized!==true||!scopes.has(purpose)||!snapshot.event||
    !Number.isSafeInteger(snapshot.version))throw Error('Invalid preview context')
  const {version,event}=snapshot
  const people=snapshot.people.map(p=>{
    const enabled=p.permissions?.[purpose]===true&&p.active===true&&!p.revoked
    const out={id:p.id,active:enabled,permissions:{[purpose]:enabled}}
    if(!enabled)return out
    out.personalize=p.personalize===true
    for(const k of ['blocks','declined','allow','met','requires'])if(p[k]!==undefined)out[k]=p[k]
    if(out.personalize)for(const k of ['interests','goals','needs','offers'])if(p[k]!==undefined)out[k]=p[k]
    if(purpose==='feedback'||purpose==='play')out.activities=p.activities
    if(purpose==='feedback'){out.role=p.role;out.openFeedback=p.openFeedback===true}
    if(purpose==='passport')out.followUp=p.followUp
    if(purpose==='connection'){out.likes=p.likes;out.openRound=p.openRound===true}
    return out
  })
  const result=await service.draft(structuredClone(people),purpose,structuredClone(options))
  if(await readVersion(event)!==version)return {ok:false,reason:'stale'}
  return {ok:true,previewOnly:true,result}
}
