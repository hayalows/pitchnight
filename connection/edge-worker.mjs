// Dedicated route Worker: deploy only /connection and /api/connection paths.
export function createConnectionWorker(assets,connectionHandle,neonRoomDb){
 return {
  async fetch(request,env){
   const u=new URL(request.url),path=u.pathname;
   if(path==="/connection")return Response.redirect(u.origin+"/connection/"+u.search,308);
   if(path.startsWith("/api/connection/"))return connectionHandle(request,{OFFSCRIPT_CONNECTION_DB:env.DATABASE_URL?neonRoomDb(env.DATABASE_URL):null,OFFSCRIPT_CONNECTION_HOST_KEY:env.HOST_KEY});
   if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405});
   const item=assets[path];if(!item)return new Response("Not found",{status:404});
   return new Response(request.method==="HEAD"?null:item[0],{headers:{"Content-Type":item[1],"Cache-Control":path==="/connection/"?"no-store":"public, max-age=300","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self'; connect-src 'self'; img-src 'self' data:; frame-src https://docs.google.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}});
  },
  async scheduled(controller,env,ctx){if(env.DATABASE_URL)ctx.waitUntil(neonRoomDb(env.DATABASE_URL).prepare("DELETE FROM connection_rooms WHERE expires_at <= ?").bind(Date.now()).run())}
 };
}