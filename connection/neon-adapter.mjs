// Narrow HTTP adapter for the room service's existing D1-shaped storage contract.
// No credentials in source. All values parameterized. Neon raw result fields are text.
export function neonRoomDb(connectionString) {
  const u=new URL(connectionString);
  if(!u.hostname.endsWith(".neon.tech"))throw Error("Invalid database host");
  const endpoint="https://"+u.hostname.replace(/^[^.]+/,"api")+"/sql";
  async function query(sql,params){
    let i=0;const query=sql.replace(/\?/g,()=>"$"+(++i));
    if(i!==params.length)throw Error("Parameter count mismatch");
    const res=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Neon-Connection-String":connectionString,"Neon-Raw-Text-Output":"true","Neon-Array-Mode":"true"},body:JSON.stringify({query,params:params.map(x=>x===null?null:String(x))}),signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error("Database operation failed");
    const data=await res.json();
    return {rows:(data.rows||[]).map(row=>Object.fromEntries(data.fields.map((f,j)=>[f.name,row[j]]))),changes:Number(data.rowCount||0)};
  }
  return {prepare(sql){return {bind(...params){return {first:async()=>{const r=await query(sql,params);return r.rows[0]??null},run:async()=>({meta:{changes:(await query(sql,params)).changes}})}}}}};
}