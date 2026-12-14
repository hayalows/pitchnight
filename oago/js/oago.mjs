// OAGO — Offscript Adaptive Graph Optimizer (Unified Production JS ES Module)
// Zero-dependency, CPU-only, Cloudflare Workers / Vercel / Node.js ESM compatible.
// 1. PRNG, HASHING, PAIR MAP & CANONICAL PRIVACY GATE
function makeRng(seed=42){let s=(seed>>>0)||0x9e3779b9;return()=>{s=(s+0x6d2b79f5)>>>0;let t=imul(s^(s>>>15),1|s);t=(t+imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}
function hash32(str,seed=2166136261){let h=seed>>>0;for(let i=0;i<str.length;i++)h=imul(h^str.charCodeAt(i),16777619);return h>>>0}
const isA=Array.isArray,isI=Number.isInteger,pairKey=(a,b)=>a<b?`${a}|${b}`:`${b}|${a}`,mkA=(n,f)=>Array.from({length:n},f),I32=Int32Array,F32=Float32Array,U8=Uint8Array,{floor:flr,min,max,abs,round:rnd,sqrt,log,exp,imul}=Math;
export function isEligible(g){return Boolean(g&&g.consent===true&&!g.revoked&&!g.withdrawn&&g.active!==false)}
class PairMap{
constructor(minCap=64,isFloat=false){
let cap=64;while(cap<minCap)cap<<=1;
this.cap=cap;this.mask=cap-1;this.isFloat=isFloat;this.size=0;
this.kLo=new I32(cap).fill(-1);this.kHi=new I32(cap);
this.val=isFloat?new F32(cap):new I32(cap);
}
_h(lo,hi){let h=imul(lo^0x9e3779b9,0x85ebca6b)^imul(hi^0xc2b2ae35,0x27d4eb2d);return(h^(h>>>15))&this.mask}
_grow(){
const oL=this.kLo,oH=this.kHi,oV=this.val;
this.cap<<=1;this.mask=this.cap-1;this.size=0;
this.kLo=new I32(this.cap).fill(-1);this.kHi=new I32(this.cap);
this.val=this.isFloat?new F32(this.cap):new I32(this.cap);
for(let i=0;i<oL.length;i++)if(oL[i]!==-1&&oV[i]!==0)this.add(oL[i],oH[i],oV[i]);
}
get(a,b){
const lo=a<b?a:b,hi=a<b?b:a,kL=this.kLo,kH=this.kHi,m=this.mask;
for(let i=this._h(lo,hi);;i=(i+1)&m){const c=kL[i];if(c===-1)return 0;if(c===lo&&kH[i]===hi)return this.val[i]}
}
add(a,b,d,rep=false){
if((this.size+1)*10>=this.cap*7)this._grow();
const lo=a<b?a:b,hi=a<b?b:a,kL=this.kLo,kH=this.kHi,v=this.val,m=this.mask;
for(let i=this._h(lo,hi);;i=(i+1)&m){
const c=kL[i];
if(c===-1){kL[i]=lo;kH[i]=hi;v[i]=d;this.size++;return d}
if(c===lo&&kH[i]===hi){v[i]=rep?d:v[i]+d;return v[i]}
}
}
set(a,b,v){this.add(a,b,v,true)}
byteLength(){return this.kLo.byteLength+this.kHi.byteLength+this.val.byteLength}
}
// 2. DYNAMIC SEMANTIC & COMPLEMENTARITY ENGINE (ZERO-RETRAIN)
const ONTOLOGY='finance,accounting,investment banking,actuarial science,economics,financial planning,fintech,mobile money,momo,microfinance,banking,investing,venture capital,insurance|technology,software engineering,coding,web development,programming,ai research,machine learning,data science,cloud,devops,cybersecurity,mobile apps,open source,web3,saas|design,graphic design,typography,illustration,brand identity,branding,ui/ux,product design,ux research,motion design,3d design,art direction|business,entrepreneurship,startups,small business,sme,strategy,consulting,operations,ecommerce,retail,b2b,bootstrapping,scaling,growth|music,songwriting,music production,singing,djing,afrobeats,highlife,hiplife,gospel,jazz,hip hop,audio engineering,live music,concerts|movies,filmmaking,cinema,screenwriting,video production,documentary,directing,cinematography,editing,animation,nollywood,ghallywood,acting,theatre|fashion,clothing design,streetwear,styling,textiles,kente,tailoring,menswear,womenswear,sneakers,jewelry,beauty,skincare|food,cooking,baking,culinary arts,jollof,restaurants,coffee,wine,mixology,street food,pastry,vegan,nutrition,catering|sports,football,basketball,running,fitness,gym,cycling,tennis,swimming,yoga,boxing,athletics,hiking,wellness|books,reading,fiction,literature,poetry,nonfiction,writing,journalism,publishing,essays,storytelling,philosophy,history|photography,portrait photography,photo editing,photojournalism,street photography,videography,visual arts,painting,sculpture|board games,chess,strategy games,tabletop games,gaming,esports,video games,trivia,puzzles,oware,ludo,game design|travel,tourism,hospitality,sightseeing,backpacking,aviation,road trips,ecotourism,culture,heritage,accra,kumasi,diaspora|climate tech,sustainability,renewable energy,solar,clean energy,agritech,agriculture,farming,cocoa,circular economy,esg|health,healthcare,medtech,healthtech,mental health,therapy,public health,medicine,pharmacy,biotech,wellbeing|education,edtech,teaching,learning,mentoring,coaching,academic research,universities,skills training,stem|media,podcasts,podcasting,content creation,creator economy,youtube,newsletter,copywriting,public relations,communications,radio|marketing,digital marketing,growth marketing,seo,social media,advertising,community building,brand strategy,sales|product management,product strategy,agile,scrum,user research,analytics,roadmapping,customer success|real estate,proptech,architecture,interior design,urban planning,construction,civil engineering,property|law,legal,legaltech,compliance,intellectual property,contracts,governance,policy,civic tech|logistics,supply chain,transport,mobility,delivery,freight,trade,warehousing,procurement|hardware,robotics,iot,electronics,embedded systems,drones,3d printing,manufacturing,ev|social impact,ngo,nonprofit,philanthropy,community,volunteering,youth empowerment,inclusion|human resources,recruiting,talent,people ops,leadership,management,team building|events,event planning,curating,festivals,nightlife,networking,hosting,speaking|craft,diy,woodworking,ceramics,pottery,gardening,plants,minimalism|science,physics,chemistry,biology,mathematics,astronomy,space,neuroscience|faith,spirituality,mindfulness,meditation,ethics,service,family|languages,twi,french,spanish,translation,linguistics,african history|comedy,standup,improv,memes,satire,entertainment|dance,afrodance,salsa,choreography,performing arts'.split('|');
const TAG_DOM=new Map;
ONTOLOGY.forEach((l,d)=>{for(const t of l.split(',')){const k=t.trim();if(k&&!TAG_DOM.has(k))TAG_DOM.set(k,d)}});
const ALIAS=new Map('ui ux:ui/ux|film:movies|soccer:football|start-ups:startups|momo:mobile money|vc:venture capital|ml:machine learning|ai:ai research|ux:ui/ux|pr:public relations|hr:human resources|e-commerce:ecommerce|b2b saas:saas|eco tourism:ecotourism|software:software engineering'.split('|').map(x=>x.split(':')));
const COMP_ROLES=new Map;
for(const[a,b,w]of[['founder','investor',.95],['mentor','mentee',.95],['designer','engineer',.85],['founder','engineer',.8],['founder','designer',.75],['introvert','connector',.8],['creator','producer',.9],['product','engineer',.8],['product','designer',.8],['recruiter','candidate',.9],['hiring','jobseeker',.9],['speaker','organizer',.7],['sales','founder',.72],['marketer','creator',.75]]){COMP_ROLES.set(`${a}|${b}`,w);COMP_ROLES.set(`${b}|${a}`,w)}
const ROLE_ALIAS=new Map('developer:engineer|dev:engineer|swe:engineer|cto:engineer|coder:engineer|ux:designer|ui:designer|creative:designer|vc:investor|angel:investor|ceo:founder|entrepreneur:founder|pm:product|host:connector|facilitator:connector|extrovert:connector|filmmaker:creator|artist:creator|writer:creator|musician:creator'.split('|').map(x=>x.split(':')));
function normRole(r){if(typeof r!=='string')return'';const t=r.trim().toLowerCase().replace(/[^a-z]/g,'');return ROLE_ALIAS.get(t)||t}
export function normTag(raw){if(typeof raw!=='string')return'';const t=raw.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');return(!t||t.length>64)?'':(ALIAS.get(t)||t)}
export function sanitizeTags(raw,max=12){
if(!isA(raw))return[];
const out=[],seen=new Set;
for(let i=0;i<raw.length&&out.length<max;i++){const t=normTag(raw[i]);if(t&&!seen.has(t)){seen.add(t);out.push(t)}}
return out;
}
const EMB_DIM=64;
function baseTagVec(tag,domId){
const v=new F32(EMB_DIM),p=`^${tag}$`;
for(let i=0;i<=p.length-3;i++){const h=hash32(p.slice(i,i+3),0x811c9dc5);v[h&63]+=(h&64)?1:-1}
for(let i=0;i<=p.length-4;i++){const h=hash32(p.slice(i,i+4),0x9e3779b1);v[h&63]+=(h&128)?.8:-.8}
const cl=tag.replace(/[^a-z0-9]/g,''),ph=cl?cl[0]+cl.slice(1).replace(/[aeiouyh]/g,'').replace(/(.)\1+/g,'$1'):'';
if(ph.length>=2){const hp=hash32('ph:'+ph,0x517cc1b7);v[hp&63]+=1.4;v[(hp>>>6)&63]+=1}
if(domId>=0){const hd=hash32('dom:'+domId,0x27d4eb2d);v[domId&63]+=2.2;v[hd&63]+=1.6}
let nm=0;for(let i=0;i<EMB_DIM;i++)nm+=v[i]*v[i];nm=sqrt(nm)||1;
for(let i=0;i<EMB_DIM;i++)v[i]/=nm;
return v;
}
const dot64=(a,b)=>{let s=0;for(let i=0;i<EMB_DIM;i++)s+=a[i]*b[i];return s};
export function buildSemanticModel(guests){
const n=guests.length,eligible=new U8(n);
const tagMap=new Map,tagNames=[],tagFreq=[],tagDom=[];
const gTags=new Array(n),gDoms=new Array(n),gRoles=new Array(n),gSeek=new Array(n),gOffer=new Array(n);
let nElig=0;
for(let i=0;i<n;i++){
const g=guests[i];
if(!isEligible(g)){gTags[i]=[];gDoms[i]=[];gRoles[i]='';gSeek[i]=[];gOffer[i]=[];continue}
eligible[i]=1;nElig++;
const tIds=[],dIds=[],seenD=new Set;
for(const t of sanitizeTags(g.interests,12)){
let tid=tagMap.get(t);
if(tid==null){
tid=tagNames.length;tagMap.set(t,tid);tagNames.push(t);tagFreq.push(0);
let dom=TAG_DOM.get(t);
if(dom==null)for(const tok of t.split(/[\s/_-]+/))if(TAG_DOM.has(tok)){dom=TAG_DOM.get(tok);break}
tagDom.push(dom==null?-1:dom);
}
tagFreq[tid]++;tIds.push(tid);
if(tagDom[tid]>=0&&!seenD.has(tagDom[tid])){seenD.add(tagDom[tid]);dIds.push(tagDom[tid])}
}
gTags[i]=tIds;gDoms[i]=dIds;gRoles[i]=normRole(g.role||g.persona||'');
gSeek[i]=sanitizeTags(g.seeking,6);gOffer[i]=sanitizeTags(g.offering,6);
}
const numTags=tagNames.length,idf=new F32(numTags);
for(let t=0;t<numTags;t++)idf[t]=1+log((nElig+2)/(tagFreq[t]+1.5));
const gTagW=new Array(n),gNorm=new F32(n);
for(let i=0;i<n;i++){
const tids=gTags[i];if(!tids.length){gTagW[i]=[];continue}
let l2=0;for(let k=0;k<tids.length;k++)l2+=idf[tids[k]]**2;l2=sqrt(l2)||1;
const ws=new F32(tids.length);let sum=0;
for(let k=0;k<tids.length;k++){ws[k]=idf[tids[k]]/l2;sum+=ws[k]}
gTagW[i]=ws;gNorm[i]=sum;
}
const tagVecs=mkA(numTags,(_,t)=>baseTagVec(tagNames[t],tagDom[t]));
const gVecs=new Array(n).fill(null);
const buildGVecs=()=>{
for(let i=0;i<n;i++){
const tids=gTags[i];if(!tids.length)continue
const v=gVecs[i]||(gVecs[i]=new F32(EMB_DIM));v.fill(0);
const ws=gTagW[i];
for(let k=0;k<tids.length;k++){const tv=tagVecs[tids[k]],w=ws[k];for(let d=0;d<EMB_DIM;d++)v[d]+=tv[d]*w}
let nm=0;for(let d=0;d<EMB_DIM;d++)nm+=v[d]*v[d];nm=sqrt(nm)||1;
for(let d=0;d<EMB_DIM;d++)v[d]/=nm;
}
};
if(numTags>0&&nElig>0){
buildGVecs();
const acc=mkA(numTags,()=>new F32(EMB_DIM)),cnt=new F32(numTags);
for(let i=0;i<n;i++){const gv=gVecs[i];if(!gv)continue;for(const tid of gTags[i]){const a=acc[tid];for(let d=0;d<EMB_DIM;d++)a[d]+=gv[d];cnt[tid]++}}
for(let t=0;t<numTags;t++){
if(cnt[t]<=0)continue
const al=tagDom[t]<0?.62:.32,tv=tagVecs[t],a=acc[t],inv=1/cnt[t];let nm=0;
for(let d=0;d<EMB_DIM;d++){tv[d]=(1-al)*tv[d]+al*a[d]*inv;nm+=tv[d]*tv[d]}
nm=sqrt(nm)||1;for(let d=0;d<EMB_DIM;d++)tv[d]/=nm;
}
buildGVecs();
}
const gClust=new Int16Array(n).fill(-1);
for(let i=0;i<n;i++)gClust[i]=gDoms[i].length?gDoms[i][0]:(gTags[i].length?100+(gTags[i][0]%16):-1);
function complementarity(i,j){
if(!eligible[i]||!eligible[j])return{score:0,reason:''};
let score=0,reason='';
const ri=gRoles[i],rj=gRoles[j];
if(ri&&rj){const rc=COMP_ROLES.get(`${ri}|${rj}`)||0;if(rc>0){score=rc*.45;reason=`Complementary roles: ${ri} ↔ ${rj}`}}
const hits=[];
const scan=(sk,of)=>{for(const s of sk)for(const o of of)if(s===o||(TAG_DOM.has(s)&&TAG_DOM.get(s)===TAG_DOM.get(o))){if(!hits.includes(s))hits.push(s);break}};
if(gSeek[i].length&&gOffer[j].length)scan(gSeek[i],gOffer[j]);
if(gSeek[j].length&&gOffer[i].length)scan(gSeek[j],gOffer[i]);
if(hits.length){score=min(.75,score+min(.45,.22*hits.length));reason=reason||`Seeking/offering match: ${hits.slice(0,2).join(', ')}`}
return{score,reason};
}
function _match(i,j,detailed){
const A=gTags[i],B=gTags[j],wA=gTagW[i],wB=gTagW[j];
let common=0,uA=0,uB=0;const shared=detailed?[]:null,related=detailed?[]:null;
if(A.length&&B.length){
for(let a=0;a<A.length;a++)for(let b=0;b<B.length;b++)if((uB&(1<<b))===0&&A[a]===B[b]){
uA|=1<<a;uB|=1<<b;common+=wA[a]<wB[b]?wA[a]:wB[b];if(detailed)shared.push(tagNames[A[a]]);break
}
for(let a=0;a<A.length;a++){
if(uA&(1<<a))continue;const da=tagDom[A[a]];if(da<0)continue
let bB=-1,bW=0;
for(let b=0;b<B.length;b++)if((uB&(1<<b))===0&&tagDom[B[b]]===da){const w=(wA[a]<wB[b]?wA[a]:wB[b])*.62;if(w>bW){bW=w;bB=b}}
if(bB>=0){uA|=1<<a;uB|=1<<bB;common+=bW;if(detailed)related.push([tagNames[A[a]],tagNames[B[bB]]])}
}
}
const den=gNorm[i]+gNorm[j]-common,jac=den>0?common/den:0;
return{jac,shared,related};
}
function pairScore(i,j){
if(!eligible[i]||!eligible[j])return 0;
let sem=_match(i,j,false).jac;
if(sem===0&&gVecs[i]&&gVecs[j]){const cos=dot64(gVecs[i],gVecs[j]);if(cos>.26)sem=(cos-.26)*.65}
const ri=gRoles[i],rj=gRoles[j];
return sem+((ri&&rj)?(COMP_ROLES.get(`${ri}|${rj}`)||0)*.45:0);
}
function pairDetail(i,j){
if(!eligible[i]||!eligible[j])return{score:0,semantic:0,comp:0,shared:[],related:[],compReason:''};
const{jac,shared,related}=_match(i,j,true);
let emb=0;if(gVecs[i]&&gVecs[j]){const cos=dot64(gVecs[i],gVecs[j]);if(cos>.22)emb=(cos-.22)/.78}
const sem=min(1,max(jac,jac*.72+emb*.38)),comp=complementarity(i,j),gi=guests[i],gj=guests[j];
const gB=(gi.goal&&gi.goal===gj.goal?.08:0)+(gi.participation&&gi.participation===gj.participation?.05:0);
return{score:min(1.5,sem+comp.score+(sem>0||comp.score>0?gB:0)),semantic:sem,comp:comp.score,shared,related,compReason:comp.reason};
}
return{n,nElig,eligible,tagNames,tagDom,guestTags:gTags,guestDoms:gDoms,guestRoles:gRoles,guestCluster:gClust,guestVecs:gVecs,idf,pairScore,pairDetail,complementarity};
}
function buildSparseCSR(model,K=48,seed=42){
const{n,eligible,guestTags:gTags,guestDoms:gDoms,tagNames,pairScore}=model;
const tPost=mkA(tagNames.length,()=>[]),dPost=mkA(ONTOLOGY.length,()=>[]);
for(let i=0;i<n;i++)if(eligible[i]){for(const t of gTags[i])tPost[t].push(i);for(const d of gDoms[i])dPost[d].push(i)}
const indptr=new I32(n+1),allI=[],allW=[],mark=new I32(n),maxC=min(n,K*6),cBuf=new I32(maxC),sBuf=new F32(maxC);
let stamp=0,rng=(seed^0x517cc1b7)>>>0;
const rand=m=>{rng=(imul(rng,1664525)+1013904223)>>>0;return flr((rng/4294967296)*m)},maxS=max(K*2,64);
for(let i=0;i<n;i++){
if(!eligible[i]){indptr[i+1]=allI.length;continue}
stamp++;let cL=0;
const scan=list=>{const L=list.length,st=L<=maxS?1:max(1,flr(L/maxS));for(let q=st>1?rand(st):0;q<L&&cL<maxC;q+=st){const j=list[q];if(j!==i&&eligible[j]&&mark[j]!==stamp){mark[j]=stamp;cBuf[cL++]=j}}};
for(const t of gTags[i]){if(cL>=maxC)break;scan(tPost[t])}
for(const d of gDoms[i]){if(cL>=maxC)break;scan(dPost[d])}
if(n<=120&&cL<maxC)for(let j=0;j<n&&cL<maxC;j++)if(j!==i&&eligible[j]&&mark[j]!==stamp){mark[j]=stamp;cBuf[cL++]=j}
let val=0;
for(let c=0;c<cL;c++){const j=cBuf[c],sc=pairScore(i,j);if(sc>0){cBuf[val]=j;sBuf[val]=sc;val++}}
const take=min(val,K),ps=new Array(val);
for(let c=0;c<val;c++)ps[c]=[cBuf[c],sBuf[c]];
if(val>K){ps.sort((a,b)=>b[1]-a[1]);ps.length=take}
ps.sort((a,b)=>a[0]-b[0]);
for(let c=0;c<take;c++){allI.push(ps[c][0]);allW.push(ps[c][1])}
indptr[i+1]=allI.length;
}
const indices=I32.from(allI),weights=F32.from(allW);
return{indptr,indices,weights,csrBytes:indptr.byteLength+indices.byteLength+weights.byteLength};
}
function csrGet(indptr,indices,weights,a,b){
let lo=indptr[a],hi=indptr[a+1]-1;
while(lo<=hi){const m=(lo+hi)>>1,v=indices[m];if(v===b)return weights[m];if(v<b)lo=m+1;else hi=m-1}
return 0;
}
// 3. FINITE FIELDS GF(q) & GENERALIZED PUNCTURED AG(2, q)
const GF_IRRED={4:[2,2,[1,1,1]],8:[2,3,[1,1,0,1]],9:[3,2,[2,1,1]],16:[2,4,[1,1,0,0,1]],25:[5,2,[2,1,1]],27:[3,3,[1,2,0,1]],32:[2,5,[1,0,1,0,0,1]]};
const isPrime=n=>{if(n<2)return false;for(let i=2;i*i<=n;i++)if(n%i===0)return false;return true};
function makeGF(q){
if(isPrime(q))return{q,add:(a,b)=>(a+b)%q,mul:(a,b)=>(a*b)%q};
const sp=GF_IRRED[q];if(!sp)return null;
const[p,k,poly]=sp;
const toP=x=>{const c=new I32(k);for(let i=0;i<k;i++){c[i]=x%p;x=flr(x/p)}return c};
const frP=c=>{let x=0,b=1;for(let i=0;i<k;i++){x+=((c[i]%p+p)%p)*b;b*=p}return x};
const aT=new I32(q*q),mT=new I32(q*q),ps=mkA(q,(_,i)=>toP(i));
for(let a=0;a<q;a++)for(let b=0;b<q;b++){
const s=new I32(k);for(let i=0;i<k;i++)s[i]=(ps[a][i]+ps[b][i])%p;aT[a*q+b]=frP(s);
const pr=new I32(2*k);
for(let i=0;i<k;i++)for(let j=0;j<k;j++)pr[i+j]=(pr[i+j]+ps[a][i]*ps[b][j])%p;
for(let i=2*k-2;i>=k;i--){const cf=pr[i]%p;if(cf)for(let j=0;j<=k;j++)pr[i-k+j]=(pr[i-k+j]-cf*poly[j]+p*p)%p}
mT[a*q+b]=frP(pr);
}
return{q,add:(a,b)=>aT[a*q+b],mul:(a,b)=>mT[a*q+b]};
}
const nextPrimePower=minQ=>{for(let q=max(2,minQ);q<=64;q++)if(isPrime(q)||GF_IRRED[q])return q;return-1};
// 4. SUBSYSTEM 6: PASSPORT DECAY
export function passportDecay(history=[],eventIndex=0,opts={}){
const halfLife=opts.halfLife??2,basePen=opts.baseRepeatPenalty??1,reunionBonus=opts.reunionBonus??.6;
const decayRate=opts.decayRate??(Math.LN2/max(.1,halfLife));
const pairPenalty=new Map,pairReunion=new Map,mutuals=new Set;
for(const ev of history){
if(!ev)continue
const dec=exp(-decayRate*max(0,eventIndex-(ev.eventIndex??0)));
for(const p of(ev.mutuals||[]))if(isA(p)&&p.length===2&&p[0]!==p[1]){
const k=pairKey(p[0],p[1]);mutuals.add(k);
pairReunion.set(k,max(pairReunion.get(k)||0,+(reunionBonus*(1-.5*dec)).toFixed(4)));
}
for(const rd of(ev.rounds||ev.schedule||[]))for(const g of rd)for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++){
if(!g[i]||!g[j]||g[i]===g[j])continue
const k=pairKey(g[i],g[j]);pairPenalty.set(k,+((pairPenalty.get(k)||0)+basePen*dec).toFixed(4));
}
}
return{eventIndex,halfLife,pairPenalty,pairReunion,mutualCount:mutuals.size,getNetWeight:(a,b)=>{const k=pairKey(a,b);return(pairReunion.get(k)||0)-(pairPenalty.get(k)||0)}};
}
// 5. SUBSYSTEM 1: GROUPING — planGroups(input)
export function planGroups(input){
const guests=isA(input.guests)?input.guests:[],n=guests.length;
if(n<2)return{ok:false,error:'At least 2 guests required for grouping'};
const size=max(2,min(n,flr(input.size??6))),rounds=max(1,min(24,flr(input.rounds??4)));
const seed=(input.seed??42)>>>0,avoid=input.avoid||input.blocks||[],history=input.history||[],draft=input.draft||[],seatPairs=input.seatPairs||[];
const K=input.K??(n>1000?32:48),ids=guests.map(g=>g&&typeof g.id==='string'?g.id:''),id2i=new Map(ids.map((id,i)=>[id,i]));
if(id2i.size!==n||ids.some(id=>!id))return{ok:false,error:'Duplicate or invalid guest ID'};
const nG=Math.ceil(n/size),gSz=new I32(nG),gOff=new I32(nG+1);
for(let g=0;g<nG;g++){gSz[g]=flr(n/nG)+(g<n%nG?1:0);gOff[g+1]=gOff[g]+gSz[g]}
const model=buildSemanticModel(guests),{indptr,indices,weights,csrBytes}=buildSparseCSR(model,K,seed);
const loadP=(arr,ht)=>{for(const p of arr)if(isA(p)&&p.length===2){const a=id2i.get(p[0]),b=id2i.get(p[1]);if(a!=null&&b!=null&&a!==b)ht.set(a,b,1)}};
const avoidHT=new PairMap(avoid.length*4+64);loadP(avoid,avoidHT);const hasAvoid=avoidHT.size>0;
const pMap=new Map;for(let i=0;i<n;i++)if(guests[i].party!=null&&guests[i].party!==''){if(!pMap.has(guests[i].party))pMap.set(guests[i].party,[]);pMap.get(guests[i].party).push(i)}
const units=[],inParty=new U8(n);
for(const[,ms]of pMap){
if(ms.length>size)return{ok:false,error:`Party size (${ms.length}) > group size (${size})`,mus:{type:'PARTY_EXCEEDS_GROUP',conflictingGuests:ms.map(i=>ids[i])}};
for(let i=0;i<ms.length;i++)for(let j=i+1;j<ms.length;j++)if(hasAvoid&&avoidHT.get(ms[i],ms[j])>0)return{ok:false,error:'Party exclusion conflict',mus:{type:'PARTY_BLOCK_CONFLICT',conflictingGuests:[ids[ms[i]],ids[ms[j]]]}};
units.push(ms);for(const m of ms)inParty[m]=1;
}
const hasParties=units.length>0;for(let i=0;i<n;i++)if(!inParty[i])units.push([i]);
const seatHT=new PairMap(seatPairs.length*4+32);loadP(seatPairs,seatHT);const hasSeat=seatHT.size>0;
const passport=input.passportHistory?.length?passportDecay(input.passportHistory,input.eventIndex??input.passportHistory.length,input.passportOpts):null;
const passHT=new PairMap((passport?(passport.pairPenalty.size+passport.pairReunion.size)*4:0)+32,true);
if(passport){
for(const[k,pen]of passport.pairPenalty){const[sa,sb]=k.split('|'),a=id2i.get(sa),b=id2i.get(sb);if(a!=null&&b!=null)passHT.add(a,b,-pen)}
for(const[k,bon]of passport.pairReunion){const[sa,sb]=k.split('|'),a=id2i.get(sa),b=id2i.get(sb);if(a!=null&&b!=null)passHT.add(a,b,bon)}
}
const hasPass=passHT.size>0;
const draftHTs=draft.map(rd=>{const ht=new PairMap(n*size*2+32);for(const grp of rd)for(let i=0;i<grp.length;i++){const a=id2i.get(grp[i]);if(a==null)continue;for(let j=i+1;j<grp.length;j++){const b=id2i.get(grp[j]);if(b!=null&&a!==b)ht.set(a,b,1)}}return ht});
const multHT=new PairMap(rounds*n*size*3+256),contacts=new I32(n);
let histSlots=0;
const seedHist=()=>{histSlots=0;for(const rd of history)for(const grp of rd)for(let i=0;i<grp.length;i++){const a=id2i.get(grp[i]);if(a==null)continue;for(let j=i+1;j<grp.length;j++){const b=id2i.get(grp[j]);if(b!=null&&a!==b){histSlots++;if(multHT.add(a,b,1)===1){contacts[a]++;contacts[b]++}}}}};
seedHist();
const sched=new I32(rounds*n);let rng=(seed||42)>>>0;
const rand=m=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return(rng>>>0)%m};
let algorithm='OAGO sparse-CSR + incremental tabu + 3-cycle',usedAG=false;
const qC=nextPrimePower(max(gSz[0],nG));
if(!hasParties&&qC>0&&rounds<=qC+1&&n<=qC*qC&&n<=400&&nG>=2){
const gf=makeGF(qC);
if(gf){
const grid=new I32(qC*qC).fill(-1),cFill=new I32(qC),perm=I32.from({length:n},(_,i)=>i);
for(let i=n-1;i>0;i--){const j=rand(i+1),t=perm[i];perm[i]=perm[j];perm[j]=t}
if(hasAvoid){const deg=new I32(n);for(const p of avoid){const a=id2i.get(p[0]),b=id2i.get(p[1]);if(a!=null&&b!=null){deg[a]++;deg[b]++}}perm.sort((a,b)=>deg[b]-deg[a])}
let agOk=true;
for(let idx=0;idx<n;idx++){
const u=perm[idx];let bC=-1,bR=-1,bS=-1e18;
for(let x=0;x<qC;x++){
if(cFill[x]>=qC)continue;const y=cFill[x];let bad=false;
if(hasAvoid){for(let yy=0;yy<y&&!bad;yy++)if(avoidHT.get(u,grid[x*qC+yy])>0)bad=true;for(let xx=0;xx<qC&&!bad;xx++){const v=grid[xx*qC+y];if(v>=0&&avoidHT.get(u,v)>0)bad=true}}
if(!bad){const sc=-cFill[x]*10+rand(5);if(sc>bS){bS=sc;bC=x;bR=y}}
}
if(bC<0){agOk=false;break}
grid[bC*qC+bR]=u;cFill[bC]++;
}
if(agOk){
const bks=mkA(qC,()=>[]);let viols=0;
for(let r=0;r<rounds;r++){
for(let b=0;b<qC;b++)bks[b].length=0;
for(let x=0;x<qC;x++)for(let y=0;y<qC;y++){const u=grid[x*qC+y];if(u>=0)bks[r===qC?x:gf.add(y,gf.mul(r,x))].push(u)}
const grps=mkA(nG,()=>[]),ov=[];bks.sort((a,b)=>b.length-a.length);
for(let b=0;b<qC;b++)for(const u of bks[b])if(b<nG&&grps[b].length<gSz[b])grps[b].push(u);else ov.push(u);
for(const u of ov){
let pk=-1,bS=-1e18;
for(let g=0;g<nG;g++)if(grps[g].length<gSz[g]){
let bad=false,reps=0,aff=0;
for(const v of grps[g]){if(hasAvoid&&avoidHT.get(u,v)>0){bad=true;break}if(multHT.get(u,v)>0)reps++;aff+=csrGet(indptr,indices,weights,u,v)}
const sc=(bad?-1e6:0)-reps*500+aff*20;if(sc>bS){bS=sc;pk=g}
}
grps[pk].push(u);
}
const rOff=r*n;
for(let g=0;g<nG;g++){
const off=rOff+gOff[g];
for(let i=0;i<grps[g].length;i++){
const a=grps[g][i];sched[off+i]=a;
for(let j=0;j<i;j++){const b=grps[g][j];if(hasAvoid&&avoidHT.get(a,b)>0)viols++;if(multHT.add(a,b,1)===1){contacts[a]++;contacts[b]++}}
}
}
}
if(viols===0||!hasAvoid){usedAG=true;algorithm=`OAGO punctured AG(2,${qC}) + incremental tabu + 3-cycle`}
else{multHT.kLo.fill(-1);multHT.val.fill(0);multHT.size=0;contacts.fill(0);seedHist()}
}
}
}
if(!usedAG){
const gFill=new I32(nG),pLim=min(nG,24),uOrd=I32.from({length:units.length},(_,i)=>i);
for(let r=0;r<rounds;r++){
const rOff=r*n;gFill.fill(0);
for(let i=uOrd.length-1;i>0;i--){const j=rand(i+1),t=uOrd[i];uOrd[i]=uOrd[j];uOrd[j]=t}
if(hasParties)uOrd.sort((a,b)=>units[b].length-units[a].length);
for(let idx=0;idx<uOrd.length;idx++){
const ms=units[uOrd[idx]],mL=ms.length;let bG=-1,bS=-1e18,chk=0;const stG=rand(nG);
for(let step=0;step<nG;step++){
const g=(stG+step)%nG,fill=gFill[g];if(fill+mL>gSz[g])continue
const off=rOff+gOff[g];let bad=false,reps=0,aff=0,pAdj=0,sPen=0;
for(let k=0;k<mL&&!bad;k++){const u=ms[k];for(let m=0;m<fill;m++){const v=sched[off+m];if(hasAvoid&&avoidHT.get(u,v)>0){bad=true;break}if(multHT.get(u,v)>0)reps++;aff+=csrGet(indptr,indices,weights,u,v);if(hasPass)pAdj+=passHT.get(u,v);if(hasSeat&&seatHT.get(u,v)>0)sPen++}}
if(bad)continue
const sc=-1000*reps+25*aff+18*pAdj-8*sPen-1.5*(fill/gSz[g]);
if(sc>bS){bS=sc;bG=g}
if(++chk>=pLim&&bG>=0&&reps===0&&aff>0)break;if(chk>=pLim*2&&bG>=0)break
}
if(bG<0)for(let g=0;g<nG;g++)if(gFill[g]+mL<=gSz[g]){bG=g;break}
if(bG<0)return{ok:false,error:'Infeasible group packing under party/exclusion constraints'};
for(let k=0;k<mL;k++)sched[rOff+gOff[bG]+gFill[bG]++]=ms[k];
}
for(let g=0;g<nG;g++){const off=rOff+gOff[g],sz=gSz[g];for(let i=0;i<sz;i++)for(let j=i+1;j<sz;j++)if(multHT.add(sched[off+i],sched[off+j],1)===1){contacts[sched[off+i]]++;contacts[sched[off+j]]++}}
}
}
const swBdg=input.maxSwaps??(input.bounded?min(2000,max(600,n*rounds*2)):n>500?min(22000,n*rounds):min(12000,max(2000,n*rounds*8)));
const logT=new F32(n+4);for(let i=0;i<logT.length;i++)logT[i]=log(1+i);
const tabu=new I32(n),tenure=max(3,min(12,flr(n/6)));let swapsAcc=0,cyclesAcc=0;
if(nG>=2&&!hasParties){
const gAnc=(off,sz)=>{let a=0;for(let i=0;i<sz;i++){const u=sched[off+i];for(let j=0;j<sz;j++)if(i!==j&&csrGet(indptr,indices,weights,u,sched[off+j])>0){a++;break}}return a};
const commitM=(off,sz,sk,oU,nU)=>{for(let k=0;k<sz;k++)if(k!==sk){const v=sched[off+k];if(multHT.add(oU,v,-1)===0){contacts[oU]--;contacts[v]--}if(multHT.add(nU,v,1)===1){contacts[nU]++;contacts[v]++}}};
for(let t=0;t<swBdg;t++){
const r=rand(rounds),rOff=r*n,gi=rand(nG);let gj=rand(nG-1);if(gj>=gi)gj++;
const oA=rOff+gOff[gi],sA=gSz[gi],oB=rOff+gOff[gj],sB=gSz[gj];
let ia=rand(sA),ib=rand(sB);
if((t&3)===0){let wI=ia,wS=1e9;for(let i=0;i<sA;i++){const u=sched[oA+i];if(tabu[u]>t)continue;let rp=0;for(let j=0;j<sA;j++)if(i!==j&&multHT.get(u,sched[oA+j])>1)rp++;const sc=contacts[u]-rp*10;if(sc<wS){wS=sc;wI=i}}ia=wI}
const x=sched[oA+ia],y=sched[oB+ib],dHT=draftHTs[r];
let vD=0,uD=0,aD=0,pD=0,sD=0,drD=0,dxC=0,dyC=0,nD=0;
const scanG=(off,sz,sk,oU,nU,isA)=>{
for(let k=0;k<sz;k++)if(k!==sk){
const v=sched[off+k];
if(hasAvoid)vD+=avoidHT.get(nU,v)-avoidHT.get(oU,v);
const rem=multHT.get(oU,v)===1?1:0,add=multHT.get(nU,v)===0?1:0;
uD+=add-rem;if(isA){dxC-=rem;dyC+=add}else{dyC-=rem;dxC+=add}
if(add!==rem)nD+=logT[contacts[v]+add-rem]-logT[contacts[v]];
aD+=csrGet(indptr,indices,weights,nU,v)-csrGet(indptr,indices,weights,oU,v);
if(hasPass)pD+=passHT.get(nU,v)-passHT.get(oU,v);
if(hasSeat)sD+=seatHT.get(nU,v)-seatHT.get(oU,v);
if(dHT)drD+=dHT.get(nU,v)-dHT.get(oU,v);
}
};
scanG(oA,sA,ia,x,y,true);scanG(oB,sB,ib,y,x,false);
if(vD>0||(vD===0&&uD<0)||(tabu[x]>t&&tabu[y]>t&&vD>=0&&uD<=0))continue
if(dxC)nD+=logT[contacts[x]+dxC]-logT[contacts[x]];
if(dyC)nD+=logT[contacts[y]+dyC]-logT[contacts[y]];
const ancB=gAnc(oA,sA)+gAnc(oB,sB);sched[oA+ia]=y;sched[oB+ib]=x;
const sec=(gAnc(oA,sA)+gAnc(oB,sB)-ancB)*2.5+aD*2+pD*1.5+nD*.8-sD*.6+drD*.3;
if(vD<0||uD>0||(uD===0&&sec>1e-6)){swapsAcc++;tabu[x]=tabu[y]=t+tenure;commitM(oA,sA,ia,x,y);commitM(oB,sB,ib,y,x)}
else{sched[oA+ia]=x;sched[oB+ib]=y}
if((t&15)===15&&nG>=3&&n<=400){
const g1=rand(nG);let g2=rand(nG-1);if(g2>=g1)g2++;
let g3=rand(nG-2);if(g3>=min(g1,g2))g3++;if(g3>=max(g1,g2))g3++;
const o1=rOff+gOff[g1],s1=gSz[g1],i1=rand(s1),o2=rOff+gOff[g2],s2=gSz[g2],i2=rand(s2),o3=rOff+gOff[g3],s3=gSz[g3],i3=rand(s3);
const a=sched[o1+i1],b=sched[o2+i2],c=sched[o3+i3];let cv=0,cu=0,ca=0;
const evM=(off,sz,sk,oU,nU)=>{for(let k=0;k<sz;k++)if(k!==sk){const v=sched[off+k];if(hasAvoid)cv+=avoidHT.get(nU,v)-avoidHT.get(oU,v);cu+=(multHT.get(nU,v)===0?1:0)-(multHT.get(oU,v)===1?1:0);ca+=csrGet(indptr,indices,weights,nU,v)-csrGet(indptr,indices,weights,oU,v)}};
evM(o1,s1,i1,a,c);evM(o2,s2,i2,b,a);evM(o3,s3,i3,c,b);
if(cv<=0&&(cv<0||cu>0||(cu===0&&ca>.05))){sched[o1+i1]=c;sched[o2+i2]=a;sched[o3+i3]=b;commitM(o1,s1,i1,a,c);commitM(o2,s2,i2,b,a);commitM(o3,s3,i3,c,b);cyclesAcc++}
}
}
}
const schedule=[],covCnt=new I32(n);let totalSlots=0,violations=0,semAnchors=0,semAff=0,seatRep=0,retained=0;
for(let r=0;r<rounds;r++){
const rOff=r*n,rdOut=[],dHT=draftHTs[r];
for(let g=0;g<nG;g++){
const off=rOff+gOff[g],sz=gSz[g],gIds=new Array(sz),lAnc=new U8(sz);
for(let i=0;i<sz;i++){
const a=sched[off+i];gIds[i]=ids[a];
for(let j=i+1;j<sz;j++){
const b=sched[off+j];totalSlots++;
if(hasAvoid&&avoidHT.get(a,b)>0)violations++;
if(hasSeat&&seatHT.get(a,b)>0)seatRep++;
if(dHT&&dHT.get(a,b)>0)retained++;
const sc=model.pairScore(a,b);if(sc>0){semAff+=sc;lAnc[i]=lAnc[j]=1}
}
}
for(let i=0;i<sz;i++)if(lAnc[i]){semAnchors++;covCnt[sched[off+i]]++}
rdOut.push(gIds);
}
schedule.push(rdOut);
}
let uniquePairs=0;for(let i=0;i<multHT.cap;i++)if(multHT.kLo[i]!==-1&&multHT.val[i]>0)uniquePairs++;
let minC=contacts[0],maxC=contacts[0],semCov=0,nash=0;
for(let i=0;i<n;i++){if(contacts[i]<minC)minC=contacts[i];if(contacts[i]>maxC)maxC=contacts[i];if(covCnt[i]>0)semCov++;nash+=logT[contacts[i]]}
const allSlots=totalSlots+histSlots,ub=min(allSlots,(n*(n-1))/2),mem=csrBytes+multHT.byteLength()+avoidHT.byteLength()+sched.byteLength;
return{
ok:violations===0,algorithm,schedule:violations===0?schedule:null,groupSizes:Array.from(gSz),seed,optimalUniquePairs:uniquePairs>=ub&&violations===0,
metrics:{uniquePairs,repeatPairs:max(0,allSlots-uniquePairs),upperBound:ub,totalPairSlots:allSlots,currentRoundSlots:totalSlots,minContacts:minC,maxContacts:maxC,meanContacts:+(2*uniquePairs/n).toFixed(3),nashWelfare:+nash.toFixed(3),violations,semanticAnchors:semAnchors,semanticCoveredGuests:semCov,semanticAffinity:rnd(semAff*1000)/1000,seatedNeighborRepeats:seatRep,retainedDraftPairs:retained,swapsEval:swBdg,swapsAccepted:swapsAcc,cyclesAccepted:cyclesAcc,memoryMb:+(mem/1048576).toFixed(4)},
...(violations>0?{mus:{type:'EXCLUSION_UNSAT',reason:`Exclusions unsatisfied`,violations}}:{})
};
}
// 6. SUBSYSTEM 2: 2D SEATING + FAIL-CLOSED MUS — planSeats(input)
function findCliqueMUS(n,ids,adj,maxZ){
const deg=mkA(n,(_,i)=>[i,adj[i].size]).sort((a,b)=>b[1]-a[1]);
for(const[st]of deg){
if(adj[st].size<maxZ)break;const cl=[st];
for(const[c]of deg)if(c!==st&&cl.every(u=>adj[u].has(c))){cl.push(c);if(cl.length>maxZ)return{type:'EXCLUSION_CLIQUE_EXCEEDS_ZONES',reason:`Exclusion clique (${cl.length}) > zones (${maxZ})`,conflictingGuests:cl.map(i=>ids[i]),minimalCore:cl.slice(0,maxZ+1).map(i=>ids[i])}}
}
return null;
}
export function planSeats(input){
const people=input.people||input.guests||[],blocks=input.blocks||input.avoid||[];
const topology=input.topology||'rows',rows=input.tables??input.rows??4,perRow=input.tableSize??input.perRow??6;
const seed=(input.seed??42)>>>0,prev=input.previous||null,locked=Boolean(prev?.published);
const clSet=new Set(input.closedSeats||input.closed||[]),acSet=new Set(input.accessibleSeats||input.accessible||[]);
const n=people.length,cap=rows*perRow,ids=people.map(p=>p&&typeof p.id==='string'?p.id:''),id2i=new Map(ids.map((id,i)=>[id,i]));
if(id2i.size!==n||ids.some(id=>!id))return{ok:false,error:'Duplicate or invalid guest ID'};
const zOf=new Int16Array(cap),zStart=new Int16Array(rows),adjS=mkA(cap,()=>[]);
for(let z=0;z<rows;z++){
zStart[z]=z*perRow;
for(let k=0;k<perRow;k++){
const s=z*perRow+k;zOf[s]=z;
if(topology==='rows'){if(k>0)adjS[s].push(s-1);if(k<perRow-1)adjS[s].push(s+1)}
else if(topology==='circular_tables'){if(perRow>=2)adjS[s].push(z*perRow+((k+perRow-1)%perRow));if(perRow>=3)adjS[s].push(z*perRow+((k+1)%perRow))}
else if(topology==='banquet_2d'){const h=Math.ceil(perRow/2),sd=k<h?0:1,p=sd?k-h:k,sL=sd?perRow-h:h;if(p>0)adjS[s].push(s-1);if(p<sL-1)adjS[s].push(s+1);const opp=sd?z*perRow+p:z*perRow+h+p;if(opp<(z+1)*perRow&&opp!==s)adjS[s].push(opp)}
}
}
let openS=0,openA=0;for(let s=0;s<cap;s++)if(!clSet.has(s)){openS++;if(acSet.has(s))openA++}
if(n>openS)return{ok:false,error:`Insufficient open seats`,mus:{type:'INSUFFICIENT_CAPACITY',minimalCore:[`guests=${n}`,`openSeats=${openS}`]}};
const accG=[];for(let i=0;i<n;i++)if(people[i].access===true)accG.push(i);
if(accG.length>openA)return{ok:false,error:`Accessible seat scarcity`,mus:{type:'ACCESSIBILITY_SCARCITY',conflictingGuests:accG.map(i=>ids[i]),minimalCore:accG.map(i=>ids[i])}};
const empty=new I32(cap).fill(-1),fSlot=new U8(cap),fGuest=new U8(n),fMap=input.fixedSeats||{};
const setF=(g,s)=>{
if(s<0||s>=cap||clSet.has(s))return{ok:false,error:`Fixed seat ${s} closed`,mus:{type:'FIXED_SEAT_CLOSED',conflictingGuests:[ids[g]],minimalCore:[`${ids[g]}@seat${s}`]}};
if(people[g].access===true&&!acSet.has(s))return{ok:false,error:`Fixed seat inaccessible`,mus:{type:'FIXED_SEAT_INACCESSIBLE',conflictingGuests:[ids[g]],minimalCore:[`${ids[g]}@seat${s}`]}};
if(empty[s]>=0&&empty[s]!==g)return{ok:false,error:`Seat ${s} double-locked`,mus:{type:'FIXED_SEAT_COLLISION',conflictingGuests:[ids[empty[s]],ids[g]],minimalCore:[ids[empty[s]],ids[g]]}};
empty[s]=g;fSlot[s]=1;fGuest[g]=1;return null;
};
if(locked&&isA(prev.slots))for(let s=0;s<min(cap,prev.slots.length);s++){const g=id2i.get(prev.slots[s]);if(g!=null){const e=setF(g,s);if(e)return e}}
for(let i=0;i<n;i++){const fs=people[i].fixed??fMap[ids[i]];if(fs!=null&&isI(fs)){const e=setF(i,fs);if(e)return e}}
const bHT=new PairMap(blocks.length*4+32),bAdj=mkA(n,()=>new Set);
for(const p of blocks)if(isA(p)&&p.length===2){const a=id2i.get(p[0]),b=id2i.get(p[1]);if(a!=null&&b!=null&&a!==b){bHT.set(a,b,1);bAdj[a].add(b);bAdj[b].add(a)}}
for(let z=0;z<rows;z++){const st=zStart[z];for(let a=st;a<st+perRow;a++)if(empty[a]>=0)for(let b=a+1;b<st+perRow;b++)if(empty[b]>=0&&bHT.get(empty[a],empty[b])>0)return{ok:false,error:`Locked guests conflict in zone ${z}`,mus:{type:'FIXED_EXCLUSION_CONFLICT',conflictingGuests:[ids[empty[a]],ids[empty[b]]],minimalCore:[ids[empty[a]],ids[empty[b]]]}}}
let actZ=0;for(let z=0;z<rows;z++)for(let k=0;k<perRow;k++)if(!clSet.has(z*perRow+k)){actZ++;break}
const cMUS=findCliqueMUS(n,ids,bAdj,actZ);if(cMUS)return{ok:false,error:cMUS.reason,mus:cMUS};
const pGrps=new Map;for(let i=0;i<n;i++)if(people[i].party!=null&&people[i].party!==''){if(!pGrps.has(people[i].party))pGrps.set(people[i].party,[]);pGrps.get(people[i].party).push(i)}
const units=[],inP=new U8(n);
for(const[,ms]of pGrps){
for(let i=0;i<ms.length;i++)for(let j=i+1;j<ms.length;j++)if(bHT.get(ms[i],ms[j])>0)return{ok:false,error:'Party exclusion conflict',mus:{type:'PARTY_BLOCK_CONFLICT',conflictingGuests:[ids[ms[i]],ids[ms[j]]],minimalCore:[ids[ms[i]],ids[ms[j]]]}};
const fM=ms.filter(m=>fGuest[m]);
if(fM.length>0&&ms.length>1){
const fS=empty.indexOf(fM[0]),st=zStart[zOf[fS]];let lo=fS,hi=fS;
while(lo>st&&!clSet.has(lo-1)&&(empty[lo-1]<0||ms.includes(empty[lo-1])))lo--;
while(hi<st+perRow-1&&!clSet.has(hi+1)&&(empty[hi+1]<0||ms.includes(empty[hi+1])))hi++;
if(hi-lo+1<ms.length)return{ok:false,error:`Fixed party lacks contiguous seats`,mus:{type:'FIXED_PARTY_CLOSED_CONFLICT',conflictingGuests:ms.map(i=>ids[i]),minimalCore:[...ms.map(i=>ids[i]),`fixedSeat=${fS}`]}};
}
if(ms.length>perRow)return{ok:false,error:`Party (${ms.length}) > zone (${perRow})`,mus:{type:'PARTY_EXCEEDS_ZONE',conflictingGuests:ms.map(i=>ids[i]),minimalCore:ms.map(i=>ids[i])}};
units.push(ms);for(const m of ms)inP[m]=1;
}
const hasP=units.length>0;for(let i=0;i<n;i++)if(!inP[i]&&!fGuest[i])units.push([i]);
const model=buildSemanticModel(people),useD=n<=300,wD=useD?new I32(n*n):null,fD=useD?new U8(n*n):null;
const csrS=buildSparseCSR(model,min(48,n),seed);
if(useD){
for(const p of blocks)if(isA(p)&&p.length===2){const a=id2i.get(p[0]),b=id2i.get(p[1]);if(a!=null&&b!=null&&a!==b)fD[a*n+b]=fD[b*n+a]=1}
for(let i=0;i<n;i++)for(let e=csrS.indptr[i];e<csrS.indptr[i+1];e++){const j=csrS.indices[e];if(!fD[i*n+j]){const sm=people[i].reference&&people[i].reference===people[j].reference;wD[i*n+j]=wD[j*n+i]=max(1,rnd(csrS.weights[e]*10000*(sm?.15:1)))}}
}
const getW=useD?(a,b)=>a<0||b<0?0:wD[a*n+b]:(a,b)=>{if(a<0||b<0||a===b||bHT.get(a,b)>0)return 0;const sc=csrGet(csrS.indptr,csrS.indices,csrS.weights,a,b);return sc<=0?0:max(1,rnd(sc*10000*(people[a].reference&&people[a].reference===people[b].reference?.15:1)))};
const sElig=(g,s)=>!clSet.has(s)&&(!people[g].access||acSet.has(s));
const zValid=(v,s,g)=>{if(g<0)return true;const st=zStart[zOf[s]];if(useD){const r=g*n;for(let j=st;j<st+perRow;j++)if(j!==s&&v[j]>=0&&fD[r+v[j]])return false}else for(let j=st;j<st+perRow;j++)if(j!==s&&v[j]>=0&&bHT.get(g,v[j])>0)return false;return true};
const C=cap*10000+1,E=cap+1,ancW=C*E;
const sCont=(v,s)=>{const a=v[s];if(a<0)return 0;let hA=0,eW=0,oc=0;for(const nb of adjS[s]){const b=v[nb];if(b<0)continue;const w=getW(a,b);if(w>0)hA=1;if(nb>s){eW+=w;oc++}}return hA*ancW+eW*E+oc};
const evalV=v=>{let anc=0,val=0,ps=0;for(let s=0;s<cap;s++){const a=v[s];if(a<0)continue;let hA=0;for(const nb of adjS[s]){const b=v[nb];if(b<0)continue;const w=getW(a,b);if(w>0)hA=1;if(nb>s){ps++;val+=w}}if(hA)anc++}return{anchors:anc,pairs:ps,value:rnd(val)/10000,objective:anc*ancW+val*E+ps}};
const mov=[];for(let s=0;s<cap;s++)if(!fSlot[s]&&!clSet.has(s))mov.push(s);
let rng=seed,best=null,bestM=null,base=null,att=0,acc=0;
const rand=m=>{rng=(imul(rng,1664525)+1013904223)>>>0;return flr((rng/4294967296)*m)};
const trials=locked?3:n<=30?12:min(8,max(4,flr(200/n)));
for(let tr=0;tr<trials;tr++){
const v=empty.slice(),uOrd=units.slice().sort((a,b)=>(b.length-a.length)||(Number(b.some(i=>people[i].access))-Number(a.some(i=>people[i].access)))||(b.reduce((s,i)=>s+bAdj[i].size,0)-a.reduce((s,i)=>s+bAdj[i].size,0))||(rand(3)-1));
let fail=false;
for(const ms of uOrd){
if(ms.length===1){
const a=ms[0];if(fGuest[a])continue;let pk=-1,bS=-1e18;
for(const s of mov){if(v[s]>=0||!sElig(a,s)||!zValid(v,s,a))continue;let wS=0,hA=0,hN=0;for(const nb of adjS[s])if(v[nb]>=0){hN=1;const w=getW(a,v[nb]);if(w>0){wS+=w;hA=1}}const sc=rand(1000)+hN*1000+(!people[a].access&&acSet.has(s)?-50000:0)+(tr>0?wS*10+hA*200000:0);if(sc>bS){bS=sc;pk=s}}
if(pk<0){fail=true;break}v[pk]=a;
}else{
const unp=ms.filter(m=>!fGuest[m]),fM=ms.filter(m=>fGuest[m]);let pl=false;
for(const z of(fM.length?[zOf[empty.indexOf(fM[0])]]:mkA(rows,(_,z)=>z))){
const st=zStart[z];
for(let off=0;off<=perRow-ms.length&&!pl;off++){
const seg=[];let ok=true;for(let k=0;k<ms.length;k++){const s=st+off+k;if(clSet.has(s)||(v[s]>=0&&!ms.includes(v[s]))){ok=false;break}seg.push(s)}
if(!ok||fM.some(fm=>!seg.includes(empty.indexOf(fm)))||unp.some(u=>!zValid(v,seg[0],u)))continue
const fr=seg.filter(s=>v[s]<0),aM=unp.filter(m=>people[m].access),rM=unp.filter(m=>!people[m].access),aS=fr.filter(s=>acSet.has(s));
if(aM.length>aS.length)continue;const uS=new Set;
for(let k=0;k<aM.length;k++){v[aS[k]]=aM[k];uS.add(aS[k])}
const rm=fr.filter(s=>!uS.has(s));for(let k=0;k<rM.length;k++)v[rm[k]]=rM[k];pl=true;
}
if(pl)break
}
if(!pl){fail=true;break}
}
}
if(fail)continue;let m=evalV(v);if(!base)base=m;
const sM=hasP?mov.filter(s=>v[s]<0||!inP[v[s]]):mov;
if(sM.length>1){
const bdg=n<=30?1500:min(6000,max(600,n*24)),aB=new I32(12);
for(let t=0;t<bdg;t++){
const i=sM[rand(sM.length)],j=sM[rand(sM.length)];if(i===j||v[i]===v[j])continue
const a=v[i],b=v[j];if((b>=0&&!sElig(b,i))||(a>=0&&!sElig(a,j)))continue;att++;
let cnt=0;const addA=s=>{for(let x=0;x<cnt;x++)if(aB[x]===s)return;aB[cnt++]=s};
addA(i);addA(j);for(const nb of adjS[i])addA(nb);for(const nb of adjS[j])addA(nb);
let bef=0;for(let x=0;x<cnt;x++)bef+=sCont(v,aB[x]);
v[i]=b;v[j]=a;
if(zValid(v,i,b)&&zValid(v,j,a)){let aft=0;for(let x=0;x<cnt;x++)aft+=sCont(v,aB[x]);if(aft>bef||(n<=30&&aft===bef&&rand(100)<6)){if(aft>bef)acc++;continue}}
v[i]=a;v[j]=b;
}
}
m=evalV(v);if(!bestM||m.objective>bestM.objective){best=v;bestM=m}
}
if(!best)return{ok:false,error:'No feasible seating found',mus:{type:'SEARCH_INFEASIBLE',minimalCore:[`guests=${n}`,`openSeats=${openS}`,`blocks=${blocks.length}`]}};
const seen=new Set;
for(let s=0;s<cap;s++){const a=best[s];if(a>=0){if(clSet.has(s)||!sElig(a,s)||!zValid(best,s,a)||seen.has(a))return{ok:false,error:'Verification failed',mus:{type:'VERIFICATION_FAILED',conflictingGuests:[ids[a]]}};seen.add(a)}if(fSlot[s]&&best[s]!==empty[s])return{ok:false,error:'Lock violated',mus:{type:'LOCK_VIOLATED'}}}
if(seen.size!==n)return{ok:false,error:'Unseated guests',mus:{type:'UNSEATED_GUESTS'}};
const neighborPairs=[];for(let s=0;s<cap;s++)if(best[s]>=0)for(const nb of adjS[s])if(nb>s&&best[nb]>=0)neighborPairs.push([ids[best[s]],ids[best[nb]]]);
return{ok:true,topology,rows,perRow,slots:Array.from(best,i=>i<0?null:ids[i]),neighborPairs,metrics:{anchors:bestM.anchors,pairs:bestM.pairs,value:bestM.value,baseline:{anchors:base.anchors,pairs:base.pairs,value:base.value},eligible:model.nElig,attempts:att,accepted:acc,algorithm:`OAGO 2D (${topology}) + MUS`}};
}
// 7. SUBSYSTEM 3: CONNECTION — recommend, recommendAll & mutualConnections
export function mutualConnections(input){
const guests=input.guests||[],blk=new Set((input.blocks||input.avoid||[]).map(p=>pairKey(p[0],p[1])));
const decl=new Set((input.declined||[]).map(p=>`${p[0]}|${p[1]}`)),sig=new Set((input.signals||[]).map(p=>`${p[0]}|${p[1]}`));
const ids=[...new Set(guests.filter(isEligible).map(g=>g.id))].sort(),pairs=[];
for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const a=ids[i],b=ids[j];if(!blk.has(pairKey(a,b))&&!decl.has(`${a}|${b}`)&&!decl.has(`${b}|${a}`)&&sig.has(`${a}|${b}`)&&sig.has(`${b}|${a}`))pairs.push([a,b])}
return{ok:true,pairs};
}
export function recommend(input){
const guests=input.guests||[],blocks=input.blocks||input.avoid||[],signals=input.signals||[];
const enc=input.encounters instanceof Set?input.encounters:new Set(input.encounters||[]);
const limit=max(1,min(20,input.limit??8)),seed=(input.seed??42)>>>0;
const impMap=input.impressionCounts||null,maxImp=input.maxImpressions??max(limit+2,Math.ceil(limit*1.4));
const aId=typeof input.actor==='string'?input.actor:input.actor?.id,aIdx=guests.findIndex(g=>g.id===aId);
if(aIdx<0)return{ok:false,error:'Actor not found',recommendations:[]};
const actor=guests[aIdx];if(!isEligible(actor))return{ok:true,recommendations:[],reason:'Consent required'};
const blk=new Set(blocks.map(p=>pairKey(p[0],p[1]))),decl=new Set((input.declined||[]).map(p=>`${p[0]}|${p[1]}`));
const outS=new Set(signals.filter(p=>p[0]===actor.id).map(p=>p[1])),inS=new Set(signals.filter(p=>p[1]===actor.id).map(p=>p[0]));
const model=input._model||buildSemanticModel(guests),aCl=model.guestCluster[aIdx],pool=[];
for(let j=0;j<guests.length;j++){
if(j===aIdx)continue;const b=guests[j];if(!isEligible(b))continue
const pk=pairKey(actor.id,b.id);
if(blk.has(pk)||decl.has(`${actor.id}|${b.id}`)||decl.has(`${b.id}|${actor.id}`)||(outS.has(b.id)&&inS.has(b.id)))continue
const det=model.pairDetail(aIdx,j),isCross=aCl>=0&&model.guestCluster[j]>=0&&model.guestCluster[j]!==aCl;
const nov=enc.has(pk)?0:.03,imp=impMap?(impMap.get(b.id)||0):0,impPen=impMap?imp*.045:0;
const tie=(hash32(`${seed}:${actor.id}:${b.id}`)/4294967296)*1e-4;
const reason=det.shared.length?`Shared interests: ${det.shared.slice(0,3).join(', ')}`:det.compReason?det.compReason:det.related.length?`Related interests: ${det.related.slice(0,2).map(e=>`${e[0]} / ${e[1]}`).join('; ')}`:isCross?'Cross-cluster bridge: fresh perspective':(actor.goal&&actor.goal===b.goal)?`Shared goal: ${actor.goal}`:'Meet someone new in the room';
pool.push({id:b.id,alias:b.nickname||b.code||b.id,shared:det.shared,sharedInterests:det.shared,reason,requested:outS.has(b.id),score:+(det.score+nov).toFixed(4),rankScore:det.score+nov-impPen+tie,bridgeScore:det.comp*1.4+det.semantic*.4+nov-impPen+tie,isCrossCluster:isCross,overCap:Boolean(impMap&&imp>=maxImp),topics:[...det.shared,...det.related.map(e=>e[0])]});
}
const active=pool.filter(x=>!x.overCap),work=active.length>=limit?active:pool;
const bTgt=min(max(1,rnd(limit*(input.bridgeRatio??.25))),work.filter(x=>x.isCrossCluster).length);
const cTgt=max(0,limit-bTgt),res=[],picked=new Set,cov=new Set,cPool=work.slice();
while(res.length<cTgt&&cPool.length>0){
cPool.sort((a,b)=>(b.rankScore+.04*(b.topics.length?b.topics.filter(t=>!cov.has(t)).length/b.topics.length:0))-(a.rankScore+.04*(a.topics.length?a.topics.filter(t=>!cov.has(t)).length/a.topics.length:0)));
const p=cPool.shift();if(picked.has(p.id))continue;picked.add(p.id);for(const t of p.topics)cov.add(t);res.push(p);
}
const bPool=work.filter(x=>x.isCrossCluster&&!picked.has(x.id)).sort((a,b)=>b.bridgeScore-a.bridgeScore);
for(let k=0;k<bTgt&&k<bPool.length&&res.length<limit;k++){const p=bPool[k];if(!p.reason.startsWith('Cross-cluster')&&!p.reason.startsWith('Complementary'))p.reason=`Cross-cluster bridge: ${p.reason}`;picked.add(p.id);res.push(p)}
for(const c of cPool){if(res.length>=limit)break;if(!picked.has(c.id)){picked.add(c.id);res.push(c)}}
if(impMap)for(const r of res)impMap.set(r.id,(impMap.get(r.id)||0)+1);
return{ok:true,recommendations:res.map(({id,alias,shared,sharedInterests,reason,requested,score,isCrossCluster})=>({id,alias,shared,sharedInterests,reason,requested,score,isCrossCluster}))};
}
export function recommendAll(input){
const guests=input.guests||[],limit=input.limit??8,seed=(input.seed??42)>>>0,model=buildSemanticModel(guests),elig=[];
for(let i=0;i<guests.length;i++)if(isEligible(guests[i]))elig.push(i);
const rng=makeRng(seed);for(let i=elig.length-1;i>0;i--){const j=flr(rng()*(i+1));[elig[i],elig[j]]=[elig[j],elig[i]]}
const impressionCounts=new Map(elig.map(i=>[guests[i].id,0])),maxImpressions=input.maxImpressions??max(limit+1,Math.ceil(limit*1.25)),byActor={};
for(const idx of elig)byActor[guests[idx].id]=recommend({...input,actor:guests[idx].id,limit,seed,impressionCounts,maxImpressions,_model:model}).recommendations;
return{ok:true,byActor,impressionCounts:Object.fromEntries(impressionCounts)};
}
// 8. SUBSYSTEM 4: PULSE & LIVE ADAPTATION — updatePulse, timetable & adaptLive
export function updatePulse(state={},feedback=[]){
const profiles={...(state.profiles||{})},pairResiduals={...(state.pairResiduals||{})},oN=state.obsNoise??.35,pN=state.procNoise??.08;
const kf=(mu,v,obs)=>{if(typeof obs!=='number'||!Number.isFinite(obs))return[mu,v];const vp=v+pN,K=vp/(vp+oN);return[+(mu+K*(obs-mu)).toFixed(4),+((1-K)*vp).toFixed(4)]};
for(const fb of feedback){
if(!fb?.guestId)continue
const p=profiles[fb.guestId]||{energy:.5,energyVar:.25,mood:.5,moodVar:.25,satisfaction:.5,satVar:.25,roundsObserved:0};
const[energy,energyVar]=kf(p.energy,p.energyVar,fb.energy),[mood,moodVar]=kf(p.mood,p.moodVar,fb.mood);
const nR=typeof fb.rating==='number'?(fb.rating>1?(fb.rating-1)/4:fb.rating):undefined;
const[satisfaction,satVar]=kf(p.satisfaction,p.satVar,nR);
profiles[fb.guestId]={energy,energyVar,mood,moodVar,satisfaction,satVar,roundsObserved:p.roundsObserved+1};
if(isA(fb.partnerIds)&&nR!=null)for(const pid of fb.partnerIds)if(pid&&pid!==fb.guestId){const k=pairKey(fb.guestId,pid);pairResiduals[k]=+((pairResiduals[k]||0)*.7+(nR-.5)*.3).toFixed(4)}
}
return{...state,profiles,pairResiduals,updatedAt:Date.now()};
}
export function timetable({now=0,end=240,activities=[]}){
if(!isI(now)||!isI(end)||end<now||end-now>1440)return null;
let st=new Map([[now,{value:0,slots:[]}]]);
for(const{id,start=now,min:minDur=1,duration=minDur,weight=1,fixed=false,optional=false}of activities){
const nx=new Map;
for(const[tm,p]of st){
const at=max(tm,start),add=(f,v,sl)=>{if(v>(nx.get(f)?.value??-Infinity))nx.set(f,{value:v,slots:[...p.slots,sl]})};
if(optional)add(tm,p.value,{id,skipped:true});if(fixed&&at!==start)continue
for(let d=Math.min(duration,end-at);d>=minDur;d--)add(at+d,p.value+d*weight-(at!==start?1:0),{id,start:at,duration:d});
}
st=nx;
}
let best=null;for(const s of st.values())if(!best||s.value>best.value)best=s;return best;
}
export function adaptLive(snap){
const rev=snap.revision??0,actG=(snap.guests||[]).filter(g=>g&&!g.revoked&&!g.withdrawn&&g.active!==false);
const actSet=new Set(actG.map(g=>g.id)),byId=new Map(actG.map(g=>[g.id,g]));
const blocks=snap.blocks||snap.avoid||[],bSet=new Set(blocks.map(p=>pairKey(p[0],p[1]))),pProf=snap.pulse?.profiles||{},actions=[];
let clock=null;
if(isA(snap.activities)&&snap.activities.length&&snap.end!=null){
clock=timetable({now:snap.now??0,end:snap.end,activities:snap.activities});
if(!clock)return{ok:false,status:'hold',revision:rev,reason:'Timetable infeasible',mus:{type:'TIMETABLE_UNSAT'},actions:['Review timetable.']};
}
let rowsOut=null,seatChanges={moves:0,arrivals:0,departures:0};
if(isA(snap.rows)&&snap.rows.length>0){
const oR=snap.rows,nR=oR.length,pR=max(...oR.map(r=>r.length)),clS=new Set(snap.closed||snap.closedSeats||[]),acS=new Set(snap.accessible||snap.accessibleSeats||[]);
const oldP=new Map;let idx=0;for(let r=0;r<nR;r++)for(let c=0;c<oR[r].length;c++){if(oR[r][c])oldP.set(oR[r][c],{r,c,idx});idx++}
if(actG.length>idx-clS.size)return{ok:false,status:'hold',revision:rev,reason:'Open seats < active guests',mus:{type:'INSUFFICIENT_CAPACITY'},actions:['Open more seats.']};
const cap=nR*pR,slots=new Array(cap).fill(null),pl=new Set,rOf=s=>flr(s/pR),sOk=(g,s)=>!clS.has(s)&&(!g.access||acS.has(s));
const rOk=(id,s)=>{const r0=rOf(s)*pR;for(let j=r0;j<r0+pR;j++)if(j!==s&&slots[j]&&bSet.has(pairKey(id,slots[j])))return false;return true};
for(const g of actG)if(g.fixed!=null&&sOk(g,g.fixed)&&!slots[g.fixed]){slots[g.fixed]=g.id;pl.add(g.id)}
for(const g of actG)if(!pl.has(g.id)){const op=oldP.get(g.id);if(op&&sOk(g,op.idx)&&!slots[op.idx]&&rOk(g.id,op.idx)){slots[op.idx]=g.id;pl.add(g.id)}}
let sFail=false;
for(const g of actG.filter(g=>!pl.has(g.id)).sort((a,b)=>Number(!!b.access)-Number(!!a.access))){
let pk=-1,bS=-1e9;for(let s=0;s<cap;s++)if(!slots[s]&&sOk(g,s)&&rOk(g.id,s)){const op=oldP.get(g.id),sc=(op&&rOf(s)===op.r?50:0)+(!g.access&&acS.has(s)?-100:0)-s*.01;if(sc>bS){bS=sc;pk=s}}
if(pk<0){sFail=true;break}slots[pk]=g.id;pl.add(g.id);
}
if(sFail){
const full=planSeats({people:actG,blocks,topology:'rows',rows:nR,perRow:pR,closedSeats:[...clS],accessibleSeats:[...acS],seed:snap.seed??42});
if(!full.ok)return{ok:false,status:'hold',revision:rev,reason:full.error,mus:full.mus,actions:[full.error]};
for(let s=0;s<cap;s++)slots[s]=full.slots[s];
}
rowsOut=mkA(nR,(_,r)=>slots.slice(r*pR,(r+1)*pR));
let mv=0,ar=0;for(let s=0;s<cap;s++)if(slots[s]){const op=oldP.get(slots[s]);if(!op)ar++;else if(op.idx!==s)mv++}
seatChanges={moves:mv,arrivals:ar,departures:[...oldP.keys()].filter(id=>!actSet.has(id)).length};
if(slots.filter((a,i)=>!a&&acS.has(i)&&!clS.has(i)).length<(snap.expectedAccess??0))actions.push('Confirm accessible seating.');
}
const roundsOut=[],acts=snap.activities||[],actActs=clock?acts.filter(a=>clock.slots.some(s=>s.id===a.id&&!s.skipped)&&a.groups):acts.filter(a=>a.groups);
const seenP=new Set;for(const r of(snap.history||[]))for(const g of r)for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)if(g[i]&&g[j])seenP.add(pairKey(g[i],g[j]));
let tMv=0,tInc=0;
for(const act of actActs){
const oG=act.groups,caps=act.capacities||oG.map(g=>max(g.length,Math.ceil(actG.length/max(1,oG.length))));
if(caps.reduce((s,c)=>s+c,0)<actG.length)return{ok:false,status:'hold',revision:rev,reason:`Group capacity < active guests in ${act.id}`,mus:{type:'GROUP_CAPACITY_UNSAT',minimalCore:[act.id]},actions:[`Increase capacity for ${act.id}`]};
const oMap=new Map;oG.forEach((g,gi)=>g.forEach(id=>{if(id)oMap.set(id,gi)}));
const nG=caps.map(()=>[]),asgn=new Set;
for(let gi=0;gi<oG.length&&gi<nG.length;gi++)for(const id of oG[gi])if(id&&actSet.has(id)&&!asgn.has(id)&&nG[gi].length<caps[gi]&&!nG[gi].some(v=>bSet.has(pairKey(id,v)))){nG[gi].push(id);asgn.add(id)}
for(const id of actG.map(g=>g.id).filter(id=>!asgn.has(id))){
let bG=-1,bS=-1e9;
for(let gi=0;gi<nG.length;gi++)if(nG[gi].length<caps[gi]&&!nG[gi].some(v=>bSet.has(pairKey(id,v)))){let rp=0;for(const v of nG[gi])if(seenP.has(pairKey(id,v)))rp++;const sc=-rp*500-nG[gi].length*20;if(sc>bS){bS=sc;bG=gi}}
if(bG<0)return{ok:false,status:'hold',revision:rev,reason:`Cannot place ${id} in ${act.id}`,mus:{type:'GROUP_EXCLUSION_UNSAT',conflictingGuests:[id]},actions:[`Review exclusions for ${act.id}`]};
nG[bG].push(id);asgn.add(id);
}
for(let gi=0;gi<nG.length;gi++)if(nG[gi].length===1){const sl=nG[gi][0];for(let gj=0;gj<nG.length;gj++)if(gj!==gi&&nG[gj].length>=1&&nG[gj].length<caps[gj]&&!nG[gj].some(v=>bSet.has(pairKey(sl,v)))){nG[gj].push(sl);nG[gi].length=0;break}}
const cG=nG.filter(g=>g.length>0);
if((Object.keys(pProf).length>0||actG.some(g=>typeof g.energy==='number'))&&cG.length>=2){
const gE=id=>pProf[id]?.energy??byId.get(id)?.energy??.5,mE=g=>g.reduce((s,id)=>s+gE(id),0)/g.length;
for(let sw=0;sw<max(1,flr(actG.length*.12));sw++){
let hi=0,lo=0;for(let g=1;g<cG.length;g++){if(mE(cG[g])>mE(cG[hi]))hi=g;if(mE(cG[g])<mE(cG[lo]))lo=g}
if(mE(cG[hi])-mE(cG[lo])<.18)break
const A=cG[hi],B=cG[lo],cD=abs(mE(A)-mE(B));let bI=-1,bJ=-1,bGn=0;
for(let i=0;i<A.length;i++)for(let j=0;j<B.length;j++){
const a=A[i],b=B[j];if(A.some((v,k)=>k!==i&&bSet.has(pairKey(b,v)))||B.some((v,k)=>k!==j&&bSet.has(pairKey(a,v))))continue
const gn=cD-abs((mE(A)*A.length-gE(a)+gE(b))/A.length-(mE(B)*B.length-gE(b)+gE(a))/B.length);
if(gn>bGn+.02){bGn=gn;bI=i;bJ=j}
}
if(bI<0)break;[A[bI],B[bJ]]=[B[bJ],A[bI]];
}
}
let mv=0,ar=0,inc=0;cG.forEach((g,gi)=>{for(let i=0;i<g.length;i++){const id=g[i];if(!oMap.has(id))ar++;else{inc++;if(oMap.get(id)!==gi)mv++}for(let j=i+1;j<g.length;j++)seenP.add(pairKey(id,g[j]))}});
tMv+=mv;tInc+=inc;roundsOut.push({id:act.id,groups:cG,changes:{moves:mv,arrivals:ar}});
}
return{ok:true,status:'review',strategy:'oago-min-disruption-repair',revision:rev,rows:rowsOut,rounds:roundsOut,slots:clock?.slots||[],seatChanges,groupChanges:{totalMoves:tMv,totalIncumbents:tInc,disruptionRate:tInc>0?+(tMv/tInc).toFixed(4):0},actions};
}
// 9. SUBSYSTEM 5: PLAY TEAM FORMATION — planPlayTeams(input)
export function planPlayTeams(input){
const guests=input.guests||[],n=guests.length;if(n<2)return{ok:false,error:'At least 2 guests required'};
const tC=input.teamCount??max(2,Math.ceil(n/(input.teamSize??4))),bSet=new Set((input.blocks||input.avoid||[]).map(p=>pairKey(p[0],p[1]))),rng=makeRng(input.seed??42);
const cap=mkA(tC,(_,i)=>flr(n/tC)+(i<n%tC?1:0));
const skOf=g=>typeof g.skill==='number'?g.skill:(typeof g.level==='number'?g.level:5),enOf=g=>typeof g.energy==='number'?g.energy:.5,rlOf=g=>normRole(g.role||g.persona||'general');
const sorted=guests.slice().sort((a,b)=>skOf(b)-skOf(a)||(rng()-.5)),teams=mkA(tC,()=>[]);
for(let idx=0;idx<sorted.length;idx++){
const g=sorted[idx],rw=flr(idx/tC),pr=rw%2===0?idx%tC:tC-1-(idx%tC);let pk=-1,bS=-1e9;
for(let st=0;st<tC;st++){const t=(pr+st)%tC;if(teams[t].length>=cap[t])continue;const vl=teams[t].filter(m=>bSet.has(pairKey(g.id,m.id))).length;const sc=-vl*10000-(teams[t].some(m=>rlOf(m)===rlOf(g))?5:0)-teams[t].length*2-(t===pr?0:1);if(sc>bS){bS=sc;pk=t}}
teams[pk].push(g);
}
const scoreAll=()=>{
const st=teams.map(t=>{let sS=0,eS=0,vl=0;const rs=new Set;for(let i=0;i<t.length;i++){sS+=skOf(t[i]);eS+=enOf(t[i]);rs.add(rlOf(t[i]));for(let j=i+1;j<t.length;j++)if(bSet.has(pairKey(t[i].id,t[j].id)))vl++}return{sM:sS/t.length,eM:eS/t.length,rs:rs.size,vl}});
const sMs=st.map(x=>x.sM),eMs=st.map(x=>x.eM),sA=sMs.reduce((a,b)=>a+b,0)/tC,eA=eMs.reduce((a,b)=>a+b,0)/tC;
const sV=sMs.reduce((a,x)=>a+(x-sA)**2,0)/tC,eV=eMs.reduce((a,x)=>a+(x-eA)**2,0)/tC,vl=st.reduce((a,x)=>a+x.vl,0),rS=st.reduce((a,x)=>a+x.rs,0);
return{cost:vl*1e6+sV*40+eV*25-rS*1.8,vl,teamSkillSpread:+(max(...sMs)-min(...sMs)).toFixed(4),teamSkillStd:+sqrt(sV).toFixed(4),teamEnergyStd:+sqrt(eV).toFixed(4),meanRoleCoverage:+(rS/tC).toFixed(3),minRoleCoverage:min(...st.map(x=>x.rs))};
};
let cur=scoreAll();
for(let it=0;it<min(2500,max(300,n*30));it++){
const t1=flr(rng()*tC);let t2=flr(rng()*(tC-1));if(t2>=t1)t2++;
const i1=flr(rng()*teams[t1].length),i2=flr(rng()*teams[t2].length);
[teams[t1][i1],teams[t2][i2]]=[teams[t2][i2],teams[t1][i1]];
const nx=scoreAll();if(nx.cost<cur.cost-1e-9)cur=nx;else[teams[t1][i1],teams[t2][i2]]=[teams[t2][i2],teams[t1][i1]];
}
return{ok:cur.vl===0,teams:teams.map(t=>t.map(g=>g.id)),metrics:{teamSkillSpread:cur.teamSkillSpread,teamSkillStd:cur.teamSkillStd,teamEnergyStd:cur.teamEnergyStd,meanRoleCoverage:cur.meanRoleCoverage,minRoleCoverage:cur.minRoleCoverage,violations:cur.vl}};
}
export default{isEligible,normTag,sanitizeTags,buildSemanticModel,planGroups,planSeats,recommend,recommendAll,mutualConnections,updatePulse,adaptLive,timetable,planPlayTeams,passportDecay};
