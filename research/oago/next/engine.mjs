import {fast} from './fast.mjs'
import {graph} from '../core.mjs'
import {propose,addOpenRound} from '../index.mjs'
import {variants} from './pairs.mjs'
import {best} from './best.mjs'
import {design} from './design.mjs'
import {recover} from './venue.mjs'

// This entry point accepts trusted application snapshots, not arbitrary guest
// submissions. Reject features whose meaning the selected planner cannot honor.
export function draft(people,purpose,opts={}){
  opts={...opts,wordHints:false}
  if(!['seat','group','connection','play','passport','pulse'].includes(purpose))throw TypeError()
  if(opts.locked!==undefined||opts.near!==undefined||opts.previous!==undefined||opts.slots!==undefined)
    throw Error('Use venue for geometry or locks')
  if(opts.venue!==undefined){
    if(purpose!=='seat'||!opts.venue||opts.features||opts.capacity!==undefined||opts.history||opts.rounds>1)
      throw Error('Conflicting venue options')
    return recover(people,opts.venue)
  }
  if(purpose==='passport'){
    // The platform must supply separate current mutual follow-up confirmations.
    return propose(people.map(p=>({...p,likes:p.followUp??[]})),purpose,opts)
  }
  if(purpose==='pulse')return propose(people,purpose,opts)
  if(purpose==='connection'){
    const g=graph(people,{...opts,purpose})
    const result=variants(g).guarded
    return opts.openRound===true?addOpenRound(g,people,result):result
  }
  if(purpose==='group'&&opts.rounds===3&&opts.capacity==null&&people.length<=40){
    const candidate=design(people,opts)
    if(candidate.ok)return candidate
  }
  if(purpose==='play'){
    if(!Number.isInteger(opts.minutes)||!Number.isInteger(opts.duration)||opts.duration<1||
      opts.minutes<opts.duration*(opts.rounds??1))return {ok:false,reason:'time'}
    people=people.filter(p=>p.activities?.includes?.(opts.activity)&&Array.isArray(p.activities)&&
      typeof opts.activity==='string'&&opts.activity.trim().length)
  }
  if(purpose==='seat'&&people.length>=500&&opts.restarts!==true)return fast(people,{budget:10,...opts,purpose})
  return best(people,{budget:people.length>=500?10:32,rescue:true,...opts,purpose})
}

// Keep drafts private. The revision must change on any event or consent edit.
// Recompute against the new snapshot rather than trusting a caller's old result.
export function review(snapshot,purpose,options={}){
  if(!Number.isSafeInteger(snapshot.version)||typeof snapshot.event!=='string'||!snapshot.event)throw TypeError()
  const {event,version}=snapshot,params=structuredClone(options)
  const plan=draft(snapshot.people,purpose,params)
  return {plan,recheck(current){
    if(current.event!==event||current.version!==version)return {ok:false,reason:'stale'}
    return draft(current.people,purpose,params)
  }}
}
