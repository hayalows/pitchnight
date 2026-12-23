// Immutable raster flyers, authorisation enforced by native staffRoute before these helpers.
// Public images are always re-authorized against the current approved listing, never just the URL.
export const MAX_FLYER_BYTES=600*1024, FLYER_PREFIX='/assets/events/uploads/';
export const FLYER_FILE=/^[a-f0-9]{32}\.(?:jpg|png|webp)$/;
const MIMES={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'},MAX_COUNT=24,TTL=7*86400000;
export class FlyerFault extends Error{constructor(status,message){super(message);this.status=status}}
const invalid=()=>{throw new FlyerFault(422,'Choose a valid, still JPG, PNG or WebP image.')};
const dimensions=(w,h)=>{if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>4096||h>4096||w*h>12000000)throw new FlyerFault(422,'Keep the flyer below 4096 pixels on each side and 12 megapixels.');return [w,h]};
const four=(a,i)=>String.fromCharCode(...a.subarray(i,i+4));
const u16=(a,i)=>(a[i]<<8)|a[i+1];
const u32=(a,i)=>(a[i]*16777216+a[i+1]*65536+a[i+2]*256+a[i+3]);
const le32=(a,i)=>a[i]+a[i+1]*256+a[i+2]*65536+a[i+3]*16777216;
const le24=(a,i)=>a[i]+a[i+1]*256+a[i+2]*65536;
const combine=parts=>{const out=new Uint8Array(parts.reduce((n,v)=>n+v.length,0));let j=0;for(const x of parts){out.set(x,j);j+=x.length}return out};
const crcTable=Uint32Array.from({length:256},(_,i)=>{let x=i;for(let k=0;k<8;k++)x=(x>>>1)^((x&1)?0xedb88320:0);return x>>>0});
function crc(a,l,r){let h=0xffffffff;for(let i=l;i<r;i++)h=(h>>>8)^crcTable[(h^a[i])&255];return (h^0xffffffff)>>>0}
function png(a){
 if(a.length<57||u32(a,0)!==0x89504e47||u32(a,4)!==0x0d0a1a0a)invalid();
 let i=8,dims,seenData=false,endedData=false,plte=false,ctype=-1;const keep=[a.subarray(0,8)];
 for(let n=0;i<a.length&&n++<16384;){
   let start=i;if(i+12>a.length)invalid();const len=u32(a,i),tag=four(a,i+4),d=i+8,end=d+len;
   if(end+4>a.length||crc(a,i+4,end)!==u32(a,end))invalid();i=end+4;
   if(!dims&&tag!=='IHDR')invalid();if(seenData&&tag!=='IDAT')endedData=true;
   if(tag==='IHDR'){if(dims||len!==13)invalid();dims=dimensions(u32(a,d),u32(a,d+4));ctype=a[d+9];const depths={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};if(!depths[ctype]?.includes(a[d+8])||a[d+10]||a[d+11]||a[d+12]>1)invalid()}
   else if(tag==='PLTE'){if(plte||seenData||len<3||len>768||len%3||[0,4].includes(ctype))invalid();plte=true}
   else if(tag==='IDAT'){if(endedData||(ctype===3&&!plte))invalid();seenData=true}
   else if(tag==='IEND'){if(!seenData||len||i!==a.length)invalid();keep.push(a.subarray(start,i));return {dims,bytes:combine(keep)}}
   else if(['acTL','fcTL','fdAT'].includes(tag)||!(tag.charCodeAt(0)&32))invalid();
   // Keep only image essentials; remove text, profiles, EXIF, and application metadata.
   if(['IHDR','PLTE','IDAT','tRNS','sRGB','gAMA','cHRM'].includes(tag))keep.push(a.subarray(start,i));
 }
 invalid();
}
function jpeg(a){
 if(a.length<20||u16(a,0)!==0xffd8)invalid();const keep=[a.subarray(0,2)];let i=2,dims,scans=0;
 for(let n=0;i<a.length&&n++<16384;){
   const start=i;if(a[i++]!==255)invalid();while(a[i]===255)i++;const mark=a[i++];
   if(mark===0xd9){if(i!==a.length||!dims||!scans)invalid();keep.push(a.subarray(start,i));return {dims,bytes:combine(keep)}}
   if(!mark||mark===0xd8||mark===0x01||(mark>=0xd0&&mark<=0xd7)||i+2>a.length)invalid();
   const length=u16(a,i);if(length<2||i+length>a.length)invalid();const end=i+length;
   if([0xc0,0xc1,0xc2].includes(mark)){if(dims||length<11||a[i+2]!==8||length!==8+3*a[i+7])invalid();dims=dimensions(u16(a,i+5),u16(a,i+3))}
   // Drop metadata including EXIF/location and comments. Canvas clients have applied orientation.
   if(!(mark>=0xe0&&mark<=0xef)&&mark!==0xfe)keep.push(a.subarray(start,end));
   i=end;
   if(mark===0xda){if(!dims||length<8)invalid();scans++;const b=i;while(i<a.length){if(a[i]!==255){i++;continue}let m=i+1;while(a[m]===255)m++;if(a[m]===0||(a[m]>=0xd0&&a[m]<=0xd7)){i=m+1;continue}break}if(i<=b)invalid();keep.push(a.subarray(b,i))}
 }
 invalid();
}
function webp(a){
 if(a.length<26||four(a,0)!=='RIFF'||four(a,8)!=='WEBP'||le32(a,4)!==a.length-8)invalid();
 const keep=[];let i=12,canvas,dims,alpha=false;
 for(let n=0;i<a.length&&n++<2048;){
  if(i+8>a.length)invalid();const tag=four(a,i),size=le32(a,i+4),d=i+8,end=d+size,pad=end+(size%2);if(pad>a.length||(size%2&&a[end]!==0))invalid();
  let chunk=a.subarray(i,pad);
  if(tag==='VP8X'){if(i!==12||size!==10||(a[d]&0xc3)||a[d+1]||a[d+2]||a[d+3])invalid();canvas=dimensions(1+le24(a,d+4),1+le24(a,d+7));chunk=chunk.slice();chunk[8]&=0x10;keep.push(chunk)}
  else if(tag==='VP8 '||tag==='VP8L'){
   if(dims)invalid();
   if(tag==='VP8 '){if(size<11||(a[d]&1)||a[d+3]!==0x9d||a[d+4]!==1||a[d+5]!==0x2a)invalid();dims=dimensions((a[d+6]+256*a[d+7])&16383,(a[d+8]+256*a[d+9])&16383)}
   else {if(size<6||a[d]!==0x2f||(a[d+4]>>>5)||alpha)invalid();let bits=le32(a,d+1);dims=dimensions((bits&16383)+1,((bits>>>14)&16383)+1)}
   keep.push(chunk);
  }else if(tag==='ALPH'){if(!canvas||alpha||dims||size<2)invalid();alpha=true;keep.push(chunk)}
  else if(!['ICCP','EXIF','XMP '].includes(tag)||!canvas)invalid();
  i=pad;
 }
 if(i!==a.length||!dims||canvas&&(canvas[0]!==dims[0]||canvas[1]!==dims[1]))invalid();
 const head=a.slice(0,12),bytes=combine([head,...keep]);new DataView(bytes.buffer).setUint32(4,bytes.length-8,true);return {dims,bytes};
}
export function imageInfo(a,mime){if(!(a instanceof Uint8Array)||!a.length)invalid();if(a.length>MAX_FLYER_BYTES)throw new FlyerFault(413,'The prepared flyer must be 600 KiB or smaller.');if(!Object.hasOwn(MIMES,mime))throw new FlyerFault(415,'Choose a JPG, PNG or WebP flyer.');const {dims:[width,height],bytes}=mime==='image/jpeg'?jpeg(a):mime==='image/png'?png(a):webp(a);return {width,height,bytes,mime}}
export const SHARED_IMAGE=/^\/assets\/events\/uploads\/shared\/([a-f0-9]{64})\/([a-f0-9]{32}\.(?:jpg|png|webp))$/;
export async function unlistedImagePath(path,token){
 if(!isStoredFlyer(path)||!/^([a-f0-9]{48})$/.test(token||''))return null;
 const h=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('offscript-unlisted-flyer-v1:'+token+':'+path))));
 return FLYER_PREFIX+'shared/'+h+'/'+path.slice(FLYER_PREFIX.length);
}
const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');
export const isStoredFlyer=p=>typeof p==='string'&&p.startsWith(FLYER_PREFIX)&&FLYER_FILE.test(p.slice(FLYER_PREFIX.length));
async function body(req){
 const rd=req.body?.getReader();if(!rd)invalid();let pieces=[],size=0;
 if(Number(req.headers.get('content-length'))>MAX_FLYER_BYTES){await rd.cancel();throw new FlyerFault(413,'The prepared flyer must be 600 KiB or smaller.')}
 for(;;){let {value,done}=await rd.read();if(done)break;size+=value.length;if(size>MAX_FLYER_BYTES){await rd.cancel();throw new FlyerFault(413,'The prepared flyer must be 600 KiB or smaller.')}pieces.push(value)}
 return combine(pieces);
}
export class D1FlyerStore{
 constructor(db){this.db=db}
 async insert(event_id,f,now){
  const bind=s=>this.db.prepare(s);
  const args=[f.path,event_id,f.digest,f.mime,f.width,f.height,f.size,now,f.content,event_id,MAX_COUNT];
  await this.db.batch([
   bind("DELETE FROM event_flyers WHERE event_id=? AND created_ms<? AND path<>COALESCE((SELECT json_extract(approved_json,'$.flyer') FROM event_publications WHERE event_id=?),'')").bind(event_id,now-TTL,event_id),
   bind('INSERT INTO event_flyers(path,event_id,digest,mime,width,height,size,created_ms,content) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM event_flyers WHERE event_id=?)<? ON CONFLICT(event_id,digest) DO NOTHING').bind(...args)
  ]);
  return await bind('SELECT path,width,height,size FROM event_flyers WHERE event_id=? AND digest=?').bind(event_id,f.digest).first();
 }
 async owns(slug,path){return !!await this.db.prepare('SELECT 1 FROM event_flyers WHERE event_id=? AND path=?').bind(slug,path).first()}
 async read(slug,path,now,publicView,head,sharePath=null){const cols='f.mime,f.size'+(head?'':',f.content');
  const join=" FROM event_flyers f JOIN event_publications p ON p.event_id=f.event_id WHERE f.path=? AND json_extract(p.approved_json,'$.flyer')=f.path";
  if(publicView&&sharePath){
   const t=await this.db.prepare("SELECT p.unlisted_token AS t"+join+" AND p.visibility='unlisted'").bind(path).first();
   if(!t?.t||await unlistedImagePath(path,t.t)!==sharePath)return null;
   return await this.db.prepare("SELECT "+cols+join+" AND p.visibility='unlisted' AND p.unlisted_token=?").bind(path,t.t).first();
  }
  if(publicView)return await this.db.prepare("SELECT "+cols+join+" AND (p.visibility='public' OR (p.visibility='scheduled' AND p.publish_ms<=?))").bind(path,now).first();
  return await this.db.prepare('SELECT '+cols+' FROM event_flyers f WHERE f.path=? AND f.event_id=?').bind(path,slug).first();
 }
}
export class MemoryFlyerStore{
 constructor(catalog){this.catalog=catalog;this.rows=new Map()}
 async insert(slug,f,now){const linked=(await this.catalog.get(slug))?.approved?.flyer;let n=0,found=null;for(const [k,v] of this.rows){if(v.slug!==slug)continue;if(v.at<now-TTL&&k!==linked){this.rows.delete(k);continue}n++;if(v.digest===f.digest)found=v}if(found)return found;if(n>=MAX_COUNT)return null;const v={...f,slug,at:now};this.rows.set(v.path,v);return v}
 async owns(slug,path){return this.rows.get(path)?.slug===slug}
 async read(slug,path,now,publicView,head,sharePath=null){let v=this.rows.get(path);if(!v)return null;if(publicView){let r=await this.catalog.get(v.slug);if(r?.approved?.flyer!==path)return null;if(sharePath){if(r.visibility!=='unlisted'||await unlistedImagePath(path,r.unlistedToken)!==sharePath)return null}else if(!(r.visibility==='public'||r.visibility==='scheduled'&&r.publishMs<=now))return null}else if(v.slug!==slug)return null;return {mime:v.mime,size:v.size,...(head?{}:{content:v.content})}}
}
export async function handleUpload(repo,req,slug,now){const mime=(req.headers.get('content-type')||'').toLowerCase().trim();if(!Object.hasOwn(MIMES,mime))throw new FlyerFault(415,'Choose a JPG, PNG or WebP flyer.');const {width,height,bytes}=imageInfo(await body(req),mime);
 const path=FLYER_PREFIX+hex(crypto.getRandomValues(new Uint8Array(16)))+'.'+MIMES[mime],digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
 const x=await repo.insert(slug,{path,digest,width,height,mime,content:bytes,size:bytes.length},now);if(!x)throw new FlyerFault(429,'Too many recent flyer uploads for this event. Reuse an existing flyer or try again later.');
 return {flyer:x.path,preview:'/api/pass/catalog/events/'+slug+'/flyers/'+x.path.slice(FLYER_PREFIX.length),width:x.width,height:x.height,bytes:x.size};
}
export async function imageResponse(repo,req,slug,path,now,publicView){
 const share=publicView?SHARED_IMAGE.exec(path):null;if(share)path=FLYER_PREFIX+share[2];if(!isStoredFlyer(path))throw new FlyerFault(404,'Not found');const head=req.method==='HEAD';if(!head&&req.method!=='GET')throw new FlyerFault(405,'Method not allowed');
 const f=await repo.read(slug,path,now,publicView,head,share?.[0]||null);if(!f)throw new FlyerFault(404,'Not found');
 return new Response(head?null:new Uint8Array(f.content),{headers:{'Content-Type':f.mime,'Content-Length':String(f.size),'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
}
