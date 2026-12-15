// OffScript Pass "Night" UI: shared helpers. Presentation and API calls only; every rule stays on the server.
export const $=id=>document.getElementById(id);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const cleanSlug=x=>/^[a-z0-9][a-z0-9-]{0,39}$/.test(x||'')?x:null;
export const local=['localhost','127.0.0.1'].includes(location.hostname);
export const TAGS='music finance technology design business photography travel movies books sports fashion food'.split(' ');
export const HELP=['graphic design','web development','digital marketing','accounting','public speaking','photography','video editing','data analysis','entrepreneurship','music production'];
export const GOALS=[['meet','Meet new people'],['professional','Grow my network'],['fun','Have fun'],['try','Try something new'],['present','Share my idea']];
export const PREFS=[['conversation','Small-group chats'],['games','Games'],['observe','Watching first'],['present','Speaking up']];
export const cap=s=>s?s[0].toUpperCase()+s.slice(1):'';
export const first=a=>String(a||'').split('/').pop().replace(/[()]/g,'').replace(/^You\s*/,'').trim()||'Guest';

let clockOffset=0;
export const syncClock=serverTime=>{if(Number.isFinite(serverTime))clockOffset=serverTime-Date.now()};
export const now=()=>Date.now()+clockOffset;
export const mmss=ms=>{ms=Math.max(0,ms);const m=Math.floor(ms/60000),s=Math.floor(ms%60000/1000);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')};
const TZ='Africa/Accra';
export const fmtDate=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'Date to be confirmed';
export const fmtShortDate=d=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}):'Date soon';
export const fmtTime=ms=>ms?new Date(ms).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:TZ}):'';

export class ApiError extends Error{constructor(msg,status,data){super(msg);this.status=status;this.data=data}}
export async function call(path,body,{headers={},validator}={}){
 const h={...headers};if(body!==undefined)h['Content-Type']='application/json';if(validator)h['If-None-Match']=validator;
 let r;try{r=await fetch(path,{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store'})}
 catch{throw new ApiError('No connection. Check your internet and try again.',0)}
 if(r.status===304)return {unchanged:true};
 let d={};try{d=await r.json()}catch{if(!r.ok)throw new ApiError('The service is busy. Try again in a moment.',r.status)}
 if(!r.ok)throw new ApiError(d.error||'Something went wrong. Try again.',r.status,d);
 return {data:d,tag:r.headers.get('ETag')};
}

let toastTimer;
export function toast(msg,err=false){let t=$('nx-toast');if(!t){t=document.createElement('div');t.id='nx-toast';document.body.append(t)}t.setAttribute('role',err?'alert':'status');t.className='nx-toast'+(err?' err':'');t.innerHTML=`<svg aria-hidden="true"><use href="#${err?'i-alert':'i-check'}"/></svg><span></span>`;t.querySelector('span').textContent=msg;t.hidden=false;t.classList.remove('nx-toast-out');void t.offsetWidth;t.classList.add('nx-toast-in');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.classList.add('nx-toast-out');toastTimer=setTimeout(()=>{t.hidden=true},reduced()?0:220)},err?6000:3200)}
export const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
// Route changes animate through the View Transitions API where it exists; soft refreshes never animate.
export const swap=fn=>{if(!document.startViewTransition||reduced()||document.hidden)return fn();try{return document.startViewTransition(fn)}catch{return fn()}};
export const busy=async(btn,fn)=>{if(btn?.disabled)return;const label=btn?.innerHTML;if(btn){btn.disabled=true;btn.setAttribute('aria-busy','true')}try{return await fn()}catch(e){toast(e.message||String(e),true)}finally{if(btn){btn.disabled=false;btn.removeAttribute('aria-busy');if(label!==undefined&&btn.isConnected&&btn.dataset.keep!=='1')btn.innerHTML=label}}};

// Overlay with focus trap; Escape closes.
export function overlay(html,cls='',onClose){
 const prev=document.activeElement,o=document.createElement('div');o.className='nx-over '+cls;o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.innerHTML=html;document.body.append(o);o.addEventListener('input',e=>{const f=e.target.closest('form');if(f)f.dataset.dirty='true'});o.addEventListener('change',e=>{const f=e.target.closest('form');if(f)f.dataset.dirty='true'});
 const close=()=>{if(!o.isConnected||o.dataset.closing)return;o.dataset.closing='1';document.removeEventListener('keydown',key);o.remove();onClose?.();prev?.focus?.({preventScroll:true});if(!reduced()&&/guest-pop|seat-pop|walk-pop/.test(cls)){const g=document.createElement('div');g.className='nx-dim-out';g.setAttribute('aria-hidden','true');document.body.append(g);setTimeout(()=>g.remove(),220)}};
 const key=e=>{if([...document.querySelectorAll('.nx-over')].at(-1)!==o)return;if(e.key==='Escape')close();if(e.key==='Tab'){const f=[...o.querySelectorAll('button,a,input,select,textarea')].filter(x=>!x.disabled&&x.tabIndex>=0&&x.getClientRects().length);if(!f.length)return;if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}};
 document.addEventListener('keydown',key);if(/guest-pop|seat-pop|walk-pop/.test(cls))o.addEventListener('click',e=>{if(e.target===o&&!o.querySelector('form[data-dirty=true]'))close()});o.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',close));setTimeout(()=>(o.querySelector('[autofocus]')||o.querySelector('button'))?.focus(),30);
 return {el:o,close};
}

// QR as inline SVG, from the qrcode-generator script loaded by the page (window.qrcode).
export function qrSVG(text){const q=window.qrcode(0,'M');q.addData(text);q.make();const n=q.getModuleCount();let p='';for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))p+='M'+c+' '+r+'h1v1h-1z';return `<svg viewBox="-2 -2 ${n+4} ${n+4}" shape-rendering="crispEdges" role="img" aria-label="Pass QR code"><rect x="-2" y="-2" width="${n+4}" height="${n+4}" fill="var(--chalk)"/><path fill="var(--ink)" d="${p}"/></svg>`}

export const logo='<svg class="nx-logo" viewBox="0 0 202.2 185.4" role="img" aria-label="OffScript"><use href="#os-logo"/></svg>';
export const sticker=(n,size=96,style='')=>`<svg class="nx-sticker" aria-hidden="true" width="${size}" height="${size}" style="${style}"><use href="#sticker-${String(n).padStart(2,'0')}"/></svg>`;
export const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
export function normalizePhone(raw){let n=String(raw||'').trim().replace(/[\s().-]/g,'');if(/^0[0-9]{9}$/.test(n))n='+233'+n.slice(1);else if(/^233[0-9]{9}$/.test(n))n='+'+n;return n}
export const waLink=(phone,text)=>'https://wa.me/'+normalizePhone(phone).replace('+','')+'?text='+encodeURIComponent(text);
